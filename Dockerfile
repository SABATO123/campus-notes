# Stage 1: Install production dependencies
FROM node:24-slim AS deps

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev --no-audit --no-fund

# Stage 2: Build the production application image
FROM node:24-slim

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    NOTES_FILE=/data/notes.json

COPY --from=deps /app/node_modules ./node_modules

COPY src ./src
COPY public ./public
COPY seed ./seed
COPY archives ./archives
COPY package.json ./

RUN mkdir -p /data && chown -R node:node /app /data

USER node

EXPOSE 3000

CMD ["node", "src/server.js"]
