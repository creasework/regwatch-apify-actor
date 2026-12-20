'use strict';
// RegWatch Competitor Pricing & ToS Extractor + Diff Monitor — Apify Actor (Creasework)
// Calls https://regwatch.creasework.com/v1/extract with zero LLM hallucinations.

const crypto = require('crypto');
const { Actor } = require('apify');

const DEFAULT_BASE = 'https://regwatch.creasework.com';
const MAX_URLS = 100;
const VALID_KINDS = new Set(['pricing', 'legal', 'changelog', 'general']);

function normalizeUrls(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const u = typeof item === 'string' ? item.trim() : (item && typeof item.url === 'string' ? item.url.trim() : '');
    if (u && /^https?:\/\//i.test(u)) out.push(u);
    if (out.length >= MAX_URLS) break;
  }
  return out;
}

function kvKeyFor(url) {
  return 'snap_' + crypto.createHash('sha256').update(url).digest('hex').slice(0, 32);
}

function computePriceChanges(prevPrices, currPrices) {
  const prev = Array.isArray(prevPrices) ? prevPrices : [];
  const curr = Array.isArray(currPrices) ? currPrices : [];
  const changes = [];
  const sig = p => `${p.currency}|${p.amount}|${p.interval || ''}|${p.plan || ''}`;
  const prevByPlan = new Map();
  const currByPlan = new Map();
  for (const p of prev) if (p.plan) prevByPlan.set(`${p.plan}|${p.currency}|${p.interval || ''}`, p);
  for (const p of curr) if (p.plan) currByPlan.set(`${p.plan}|${p.currency}|${p.interval || ''}`, p);

  const matchedPrev = new Set();
  const matchedCurr = new Set();
  for (const [k, c] of currByPlan.entries()) {
    const p = prevByPlan.get(k);
    if (!p) continue;
    matchedPrev.add(sig(p));
    matchedCurr.add(sig(c));
    if (p.amount !== c.amount) {
      changes.push({
        type: 'changed',
        plan: c.plan,
        currency: c.currency,
        interval: c.interval,
        from: p.amount,
        to: c.amount,
        delta: Number((c.amount - p.amount).toFixed(2)),
        summary: `${c.plan}: ${p.display} -> ${c.display}`,
      });
    }
  }
  const prevMap = new Map(prev.map(p => [sig(p), p]));
  const currMap = new Map(curr.map(p => [sig(p), p]));
  for (const [k, c] of currMap.entries()) {
    if (!matchedCurr.has(k) && !prevMap.has(k)) {
      changes.push({ type: 'added', plan: c.plan, currency: c.currency, interval: c.interval, to: c.amount, summary: `Added ${c.plan ? c.plan + ': ' : ''}${c.display}` });
    }
  }
  for (const [k, p] of prevMap.entries()) {
    if (!matchedPrev.has(k) && !currMap.has(k)) {
      changes.push({ type: 'removed', plan: p.plan, currency: p.currency, interval: p.interval, from: p.amount, summary: `Removed ${p.plan ? p.plan + ': ' : ''}${p.display}` });
    }
  }
  return changes;
}

async function mintFreeKey(base) {
  const res = await fetch(`${base}/v1/keys/free`, { method: 'POST', signal: AbortSignal.timeout(15000) });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {}
  if (!res.ok || !data.key) {
    throw new Error(`Could not mint free RegWatch key (HTTP ${res.status}): ${data.error || text.slice(0, 160)}. Provide apiKey from ${base}/pricing?ref=apify`);
  }
  return data.key;
}

async function main() {
  await Actor.init();
  try {
    const input = (await Actor.getInput()) || {};
    const base = String(process.env.REGWATCH_BASE_URL || DEFAULT_BASE).replace(/\/+$/, '');
    const urls = normalizeUrls(input.urls);
    if (!urls.length) {
      throw new Error('Provide at least one public http(s) URL in "urls".');
    }

    const kindRaw = String(input.kind || 'pricing').toLowerCase();
    const kind = VALID_KINDS.has(kindRaw) ? kindRaw : 'pricing';
    const trackKv = input.previousSnapshotKv !== false;
    const byoKey = String(input.apiKey || process.env.REGWATCH_API_KEY || '').trim();
    const usedOwnKey = Boolean(byoKey);
    const apiKey = byoKey || (await mintFreeKey(base));
    const kv = trackKv ? await Actor.openKeyValueStore('regwatch-snapshots') : null;

    let succeeded = 0;
    let failed = 0;

    for (const url of urls) {
      try {
        const res = await fetch(`${base}/v1/extract`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ url }),
          signal: AbortSignal.timeout(25000),
        });
        const text = await res.text();
        let data = null;
        try { data = JSON.parse(text); } catch {}

        if (!res.ok || !data || data.error) {
          failed++;
          await Actor.pushData({
            url,
            kind,
            ok: false,
            status: res.status,
            error: (data && data.error) || text.slice(0, 200),
            upgrade_url: `${base}/buy/instant?pack=pro_monthly&ref=apify`,
            extracted_at: new Date().toISOString(),
          });
          continue;
        }

        const prices = Array.isArray(data.prices) ? data.prices : [];
        const plans = [...new Set(prices.map(p => p.plan).filter(Boolean))];
        let changed = null;
        let priceChanges = [];

        if (kv) {
          const snapKey = kvKeyFor(data.url || url);
          const prev = await kv.getValue(snapKey);
          if (prev && prev.sha256) {
            priceChanges = computePriceChanges(prev.prices, prices);
            changed = prev.sha256 !== data.sha256 || priceChanges.length > 0;
          } else {
            changed = false; // baseline capture
          }
          await kv.setValue(snapKey, { sha256: data.sha256, prices, extracted_at: new Date().toISOString() });
        }

        await Actor.pushData({
          url: data.url || url,
          kind,
          ok: true,
          title: data.title || '',
          prices,
          plans,
          word_count: data.word_count ?? 0,
          sha256: data.sha256 || '',
          changed,
          price_changes: priceChanges,
          preview_text: data.preview_text || '',
          extracted_at: new Date().toISOString(),
        });

        // Charge PPE strictly AFTER a verified successful extraction (bypassed for BYO apiKey).
        if (!usedOwnKey && typeof Actor.charge === 'function') {
          try {
            await Actor.charge({ eventName: 'page_extracted', count: 1 });
          } catch {}
        }
        succeeded++;
      } catch (err) {
        failed++;
        await Actor.pushData({
          url,
          kind,
          ok: false,
          error: String(err && err.message ? err.message : err).slice(0, 200),
          extracted_at: new Date().toISOString(),
        });
      }
    }

    console.log(`RegWatch Actor finished: ${succeeded} extracted, ${failed} failed (kind=${kind}).`);
  } finally {
    await Actor.exit();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
