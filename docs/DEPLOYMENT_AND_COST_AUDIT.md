# APEXNOVA AI — Multi-Platform Web Hosting Compatibility & Zero-Cost Audit

> **Policy:** Zero paid subscriptions, zero billing activations, and zero fabricated deployment claims. Every platform below is evaluated honestly against APEXNOVA AI's real runtime architecture.

## 1. Architecture Summary

APEXNOVA AI consists of two cooperating layers:
1. **Static React + Vite + PWA Frontend (`dist/`)**:
   - Can deploy directly to any HTTPS static edge CDN (**Vercel**, **Netlify**, **Cloudflare Pages**).
   - Includes `manifest.webmanifest`, Workbox service worker (`sw.js`), privacy-hardened offline/push layer (`sw-chat-cache.js`), and `/offline.html`.
2. **Stateful Node.js + Express Backend (`server.ts`)**:
   - Handles server-side Gemini & OpenAI API proxies (SSE streaming), BYOK validation, Guest Mode quota enforcement, encrypted user API key vault (`data/user-api-keys-vault.json`), native WebSockets (`/ws/multiplayer` for groups, DMs, WebRTC voice/video call signaling; `/ws/live-voice` for Gemini Live), file uploads (`multer` + `data/uploads/`), Web Push (`web-push`), and optional PostgreSQL (`DATABASE_URL`).
   - **Important Architectural Constraint:** Serverless-only static hosts (Vercel Hobby, Netlify Free, Cloudflare Pages) **cannot natively run long-lived stateful WebSocket rooms (`/ws/multiplayer`) or local disk vaults (`data/`) inside serverless functions**. Therefore, on those platforms, you deploy the **frontend (`dist/`)** to the CDN and run **`server.ts` on a persistent Node host** (e.g., Render Free via `render.yaml`, Google Cloud Run, or Railway) — or run both together on a single persistent Node container (`Dockerfile` / `render.yaml`).

---

## 2. Platform-by-Platform Readiness Matrix

### A. Vercel (`vercel.json`) — **READY WITH LIMITATIONS (Split-Deploy)**
- **Frontend (`dist/`)**: Deploys directly (`npm run build`, output `dist`) with automatic HTTPS, SPA fallback rewrites, security headers, and `no-cache` headers on service workers & manifest.
- **Backend / WebSockets**: Vercel Serverless Functions do **not** support persistent native WebSocket servers (`/ws/multiplayer`) or local persistent filesystem writes (`data/`).
- **Recommended Architecture**: Deploy `dist/` to Vercel Free (Hobby) + deploy `server.ts` to Render Free (`render.yaml`) or Cloud Run, and set `VITE_API_BASE_URL` (or custom domain reverse proxy) to point to the backend.
- **Free Tier Limits**: 100 GB bandwidth/month, non-commercial Hobby tier; zero cost.

### B. Netlify (`netlify.toml`, `public/_headers`, `public/_redirects`) — **READY WITH LIMITATIONS (Split-Deploy)**
- **Frontend (`dist/`)**: Deploys directly (`npm run build`, publish `dist`) with SPA `/* -> /index.html 200` fallback and strict security/SW headers.
- **Backend / WebSockets**: Netlify Functions are short-lived stateless functions and do **not** support native WebSocket rooms or persistent disk vaults.
- **Recommended Architecture**: Same clean split-deploy — Netlify Free for the global CDN frontend + Render Free / Cloud Run for `server.ts`.
- **Free Tier Limits**: 100 GB bandwidth/month, 300 build minutes/month; zero cost.

### C. Cloudflare Pages (`wrangler.toml`, `public/_headers`, `public/_redirects`) — **READY WITH LIMITATIONS (Split-Deploy)**
- **Frontend (`dist/`)**: Deploys directly (`npx wrangler pages deploy dist`) with unlimited static bandwidth on Cloudflare's free tier, SPA fallback, and strict headers.
- **Backend / WebSockets**: Pages Functions alone cannot run the Express + `ws` server directly without refactoring to Durable Objects.
- **Recommended Architecture**: Deploy `dist/` on Cloudflare Pages + optionally front your persistent `server.ts` backend with `cloudflare-worker/worker.ts`.
- **Free Tier Limits**: Unlimited static requests/bandwidth, 500 builds/month; zero cost.

### D. Cloudflare Workers (`cloudflare-worker/worker.ts`, `cloudflare-worker/wrangler.toml`) — **READY WITH LIMITATIONS (Edge Reverse Proxy)**
- **Role**: Acts as a zero-secret unified edge proxy forwarding `/api/*` (preserving SSE streaming with `no-store`) and `/ws/*` (native WebSocket upgrade passthrough) to `BACKEND_ORIGIN` while serving static frontend routes from `FRONTEND_ORIGIN`.
- **Free Tier Limits**: 100,000 requests/day on Workers Free; zero cost. Requires setting `BACKEND_ORIGIN` and `FRONTEND_ORIGIN` via `wrangler.toml` or Cloudflare Dashboard.

### E. Full-Stack Persistent Node Hosts (`render.yaml`, `Dockerfile`, `railway.json`) — **READY (Recommended Single-Service Deploy)**
- **Render Free (`render.yaml`)**: Explicitly configured with `plan: free`, builds Vite (`npm run build`), runs `npm start` (`node server.ts`), supports HTTPS, SSE streaming, and native WebSockets (`/ws/multiplayer`) in a single free service. *Limitation:* Free tier spins down after ~15 min idle (cold start ~30–50s) and local disk resets on redeploy (use Firebase Firestore + optional external PostgreSQL `DATABASE_URL` for durable cloud storage).
- **Docker / Google Cloud Run (`Dockerfile`)**: Multi-stage non-root Node 22 container serving both `dist/` and `server.ts` with WebSocket support.

---

## 3. Zero-Cost & Third-Party Service Audit

| Component | Current Implementation | Paid Billing Required? | Notes |
|---|---|---|---|
| **AI Providers (BYOK)** | Google Gemini (Free Tier + optional paid) & OpenAI (Free starter / optional paid) | **No** | Users bring their own free Gemini key or use 5 daily Guest questions. |
| **Firebase Auth & Firestore** | Firebase Spark / AI Studio provisioned project | **No** | Free tier generous daily reads/writes; `firestore.rules` audited (0 ESLint errors). |
| **WebRTC Voice & Video Calls** | Public Google STUN servers (`stun.l.google.com:19302`) | **No** | Zero paid TURN server configured; direct P2P works on standard NATs (strict corporate symmetric NATs would require an optional external TURN server). |
| **Web Push Notifications** | Self-hosted `web-push` with VAPID keys | **No** | 100% free open W3C Push API; no paid push vendor. |
| **File Storage & Vaults** | Local `data/` + AES-256-GCM encryption + Firestore sync | **No** | Ephemeral on container redeploy unless backed by volume or `DATABASE_URL`. |
| **CI & Windows Builds** | GitHub Actions (`ci.yml` + `windows-release.yml`) | **No** | Free on public GitHub repos (and free monthly minutes on private repos). |

---

## 4. Environment Variables Reference (Never Commit Secrets)

Configure secrets ONLY in your host's encrypted Environment Variables / Secrets dashboard (never inside `dist/`, git, or release ZIPs). See `.env.example` for the full template:
- `GEMINI_API_KEY` — Server Gemini key (for Founder & Guest Mode)
- `OPENAI_API_KEY` — Optional server OpenAI key (for Founder & Guest Mode)
- `FOUNDER_ACCESS_CODE` — Optional server-side Founder unlock code
- `PLUGIN_VAULT_SECRET` — Dedicated 32+ char secret for AES-256-GCM server vaults (recommended in production so keys survive restarts)
- `ALLOWED_ORIGINS` — Comma-separated HTTPS frontend origins allowed for credentialed CORS
- `DATABASE_URL` — Optional external PostgreSQL connection string
