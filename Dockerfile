FROM apify/actor-node:22

COPY package*.json ./
RUN npm install --omit=dev --audit=false --fund=false

COPY . ./

CMD npm start --silent
