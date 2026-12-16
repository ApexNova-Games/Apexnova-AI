# ==============================================================================
# APEXNOVA AI — Production Multi-Platform Server Image
# Works on Google Cloud Run, Railway, Render, Fly.io, AWS App Runner, and Docker
# ==============================================================================
FROM node:22-slim AS builder

WORKDIR /app
COPY package.json package-lock.json* bun.lock* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi

COPY . .
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Create non-root runtime user for container hardening
RUN groupadd -r apexnova && useradd -r -g apexnova apexnova

COPY package.json package-lock.json* bun.lock* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev --no-audit --no-fund; fi

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/external-assets ./external-assets
COPY --from=builder /app/server ./server
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src/types ./src/types
COPY --from=builder /app/src/db ./src/db
COPY --from=builder /app/src/config ./src/config
COPY --from=builder /app/src/lib/legalDocuments.ts ./src/lib/legalDocuments.ts
COPY --from=builder /app/src/lib/firebase-admin.ts ./src/lib/firebase-admin.ts
COPY --from=builder /app/src/lib/regionalPricing.ts ./src/lib/regionalPricing.ts
COPY --from=builder /app/src/middleware ./src/middleware
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json

RUN mkdir -p /app/data && chown -R apexnova:apexnova /app/data
USER apexnova

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.ts"]
