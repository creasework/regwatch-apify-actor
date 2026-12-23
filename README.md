# Competitor Pricing & Terms-of-Service Extractor + Diff Monitor (`RegWatch`)

Extract structured pricing tiers (`EUR`, `USD`, `GBP`, `CHF`), plan headings, clean copy, SHA-256 fingerprints, and price-change deltas (`$29 -> $39/mo`) from public competitor URLs — with **zero LLM hallucinations**.

Built and operated by **[Creasework](https://creasework.com)** (`hello@creasework.com`). Powered by **[RegWatch](https://regwatch.creasework.com)**.

### Want Hourly / 15-Min Alerts + Independent RFC 3161 Proof (No Cron Setup)?
Switch to turnkey **RegWatch** monitoring (Slack, Discord & HMAC-SHA256 webhooks — **20% off first 3 mo via `FOUNDING20` auto-applied · 2 months free** on annual billing):

- **Solo — €7.20/mo** *(reg. €9/mo, €90/yr)*: 3 tracked pages, daily checks, 300 API extracts/mo → [View Solo](https://regwatch.creasework.com/pricing?ref=apify)
- **Starter — €23.20/mo** *(reg. €29/mo, €290/yr)*: 10 tracked pages, daily checks, 500 API extracts/mo → [View Starter](https://regwatch.creasework.com/pricing?ref=apify)
- **Pro — €63.20/mo** *(reg. €79/mo, €790/yr, Recommended)*: 50 tracked pages, hourly checks, **RFC 3161 `freetsa.org` timestamp proofs\***, 3,000 API extracts/mo → [View Pro](https://regwatch.creasework.com/pricing?ref=apify)
- **Agency — €159.20/mo** *(reg. €199/mo, €1,990/yr)*: 250 tracked pages, 15-minute checks, RFC 3161 proofs (36-mo archive), 15,000 API extracts/mo → [All plans & 10s live demo](https://regwatch.creasework.com/pricing)

> *\*Technical independent `freetsa.org` RFC 3161 timestamp over the SHA-256 fingerprint — not a notary, bailiff, or eIDAS-qualified timestamp. Processing runs on Creasework's dedicated server (OVHcloud Canada) with zero third-party LLM/AI API calls.*

## Features
- **Multi-currency price extraction:** Detects `EUR`, `USD`, `GBP`, `CHF` amounts (including European `1.299,00 €` decimals), intervals (`/mo`, `/yr`), and adjacent tier headings (`Starter`, `Pro`, `Growth`, `Enterprise`).
- **Cross-run price deltas:** Persists SHA-256 hashes & prices in the `regwatch-snapshots` Apify KV store so scheduled runs emit `changed: true` and structured `price_changes[]`.
- **BYO API Key:** Pass your direct `RegWatch` key in `apiKey` to bypass Apify PPE charges and use your flat monthly quota. Leave blank to auto-mint a free key (1 weekly watch + `15` extracts/mo).
- **CLI companion:** Use [`creasework/regwatch-cli`](https://github.com/creasework/regwatch-cli) from any terminal or CI pipeline.

## Output Schema
```json
{
  "url": "https://example.com/pricing",
  "kind": "pricing",
  "ok": true,
  "title": "Pricing — Example",
  "prices": [{ "plan": "Starter", "currency": "USD", "amount": 29, "interval": "month", "display": "$29/mo" }],
  "plans": ["Starter", "Pro"],
  "word_count": 412,
  "sha256": "a1b2c3...",
  "changed": true,
  "price_changes": [{ "type": "changed", "plan": "Starter", "from": 29, "to": 39, "delta": 10, "summary": "Starter: $29/mo -> $39/mo" }],
  "extracted_at": "2026-12-20T12:00:00.000Z"
}
```

## Pricing (PPE)
When using the Actor without a BYO `apiKey`, Apify charges `page_extracted` strictly after a verified HTTP 200 extraction (`ok: true`). Failed or blocked URLs are never charged.

## Support
Email: `hello@creasework.com` · Docs & OpenAPI 3.1: `https://regwatch.creasework.com/openapi.json`

> **Founding Member rate:** 20% off first 3 months auto-applied at checkout via `FOUNDING20`.
