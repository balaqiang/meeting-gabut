FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --ignore-scripts

COPY colyseus-server ./colyseus-server
COPY room-actions.js ./room-actions.js
COPY src/shared.js ./src/shared.js

ENV NODE_ENV=production
ENV PORT=2567
ENV HOST=0.0.0.0
EXPOSE 2567

CMD ["node", "colyseus-server/index.js"]
