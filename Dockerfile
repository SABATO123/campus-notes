
# Stage 1: Install production dependencies
FROM node:24-slim AS deps

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

# Prepare the application data directory
RUN mkdir -p /data \
    && chown 65532:0 /data \
    && chmod 0755 /data

# Stage 2: Build the production image
FROM gcr.io/distroless/nodejs24-debian13

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/campus-notes.db

# Copy dependencies
COPY --from=deps --chown=65532:0 /app/node_modules ./node_modules

# Copy application files
COPY --chown=65532:0 src ./src
COPY --chown=65532:0 public ./public
COPY --chown=65532:0 seed ./seed

# Copy prepared data directory
COPY --from=deps --chown=65532:0 /data /data

# Run as a non-root user
USER 65532

EXPOSE 3000

# Docker health check
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
    CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["src/server.js"]
