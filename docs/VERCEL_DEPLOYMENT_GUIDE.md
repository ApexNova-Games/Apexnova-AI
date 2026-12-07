# ApexNova AI — Vercel Deployment Guide (Frontend + Persistent Backend)

## Architecture Overview
Vercel static hosting serves the Vite production frontend (`dist/`), **not** the stateful Express + WebSocket server (`server.ts`).

To run ApexNova AI in production on Vercel with full AI streaming (SSE), guest quota enforcement, BYOK proxies, file parsing, multiplayer WebSockets, and persistent storage:

1. **Deploy or point to the persistent `server.ts` backend**:
   - **Option A (Live Published AI Studio / Cloud Run Backend)**: `https://apexnova-ai.ai.studio` (already verified live with `/api/health`, SSE streaming, and WebSockets).
   - **Option B (Self-Hosted Docker / Render / Railway)**: Deploy this repository's `Dockerfile`, `render.yaml`, or `railway.json` on your own persistent host exposing port `3000` with healthcheck `/api/health`.

2. **Configure Vercel Environment Variables**:
   In Vercel Project Settings → Environment Variables, set:
   - `VITE_API_BASE_URL` = `https://apexnova-ai.ai.studio` (or your deployed backend HTTPS origin, with no trailing slash).
   - *(Optional)* `VITE_GOOGLE_MAPS_API_KEY` = your domain-restricted browser Maps key.
   - **Never** add private server secrets (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `PLUGIN_VAULT_SECRET`, `FOUNDER_ACCESS_CODE`) with a `VITE_` prefix.

3. **Configure Backend CORS & Firebase Auth Domains**:
   - On your persistent backend, set `ALLOWED_ORIGINS=https://your-app.vercel.app,https://your-custom-domain.com`.
   - Note: `*.vercel.app` origins are already permitted for public AI/guest/media endpoints using stateless cross-origin requests; adding your exact domain to `ALLOWED_ORIGINS` also enables credentialed cookies and auth routes.
   - In **Firebase Console → Authentication → Settings → Authorized domains**, add `your-app.vercel.app` and your custom domain so Google Sign-In works seamlessly.

4. **Vercel Build & Routing Settings (Already Configured in `vercel.json`)**:
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **SPA Rewrite**: `"/((?!api|ws|assets|runtime-config\\.js|sw-chat-cache\\.js|manifest\\.webmanifest|offline\\.html|robots\\.txt|sitemap\\.xml|app-ads\\.txt|favicon\\.ico|icon\\.svg|pwa-).*)"` → `/index.html` (ensures `/api/*` and `/ws/*` are **never** rewritten to `index.html`).
   - **Security Headers**: `Content-Security-Policy` (`frame-ancestors` includes Google Sites, Microsoft Teams, itch.io, and AI Studio), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

5. **Post-Deploy Verification Checklist**:
   - Visit `https://your-app.vercel.app` and confirm DevTools Network shows API requests going to your configured `VITE_API_BASE_URL` (NOT returning HTML from Vercel).
   - Verify `GET <BACKEND>/api/health` returns `200 OK` with `aiConfigured: true`.
   - Send a Guest or BYOK chat message and confirm streaming SSE chunks arrive cleanly.
   - Test Sign-In and refresh to confirm persistence.
