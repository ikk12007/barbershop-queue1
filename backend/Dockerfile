# syntax=docker/dockerfile:1
# ---- stage 1: production dependencies only (all pure JS, no native build tools needed) ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- stage 2: runtime image ----
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY scripts ./scripts

# The official image ships an unprivileged "node" user; never run the API as root.
USER node
EXPOSE 4000

# /health runs SELECT 1, so "healthy" means the API can actually reach PostgreSQL (503 otherwise).
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/health" || exit 1

CMD ["node", "src/server.js"]
