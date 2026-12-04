# APEXNOVA AI — Priority 1 Release Guide: itch.io & Netlify

## 1. itch.io HTML5 Release (`release/apexnova-itch-web.zip`)
- **Artifact**: `release/apexnova-itch-web.zip`
- **Structure**: `index.html` at the ZIP root, relative `./assets/*`, `./runtime-config.js`, icons, and images; zero server secrets bundled.
- **itch.io Project Settings**:
  - **Kind of project**: `HTML`
  - **Upload**: `release/apexnova-itch-web.zip` and check **"This file will be played in the browser"**
  - **Viewport**: `1280 × 800` (or auto-detect responsive), check **Fullscreen button** and **Mobile friendly**
- **Connecting Your Live Production Backend**:
  - Set `VITE_API_BASE_URL=https://<your-backend-domain>` before rebuilding, **or** set `window.__APEXNOVA_API_BASE__ = 'https://<your-backend-domain>'` inside `runtime-config.js`.
  - Without an external backend configured, itch.io still boots cleanly into **Offline Edge AI** mode.
  - On your backend server (`server.ts`), `itch.io`, `*.itch.zone`, and `*.hwcdn.net` are already allowed for public/BYOK/guest AI routes, and `Content-Security-Policy: frame-ancestors` permits itch.io iframe embedding without disabling clickjacking protection.

## 2. Netlify Production Release (`dist/` + `netlify.toml`)
- **Publish Directory**: `dist`
- **Build Command**: `npm run build`
- **Node Version**: `22` (configured automatically in `netlify.toml`)
- **SPA Routing & Headers**:
  - `netlify.toml` and `public/_redirects` route SPA paths (`/*`) to `/index.html` (`200`) while serving static files first.
  - `netlify.toml` and `public/_headers` apply `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (camera, microphone, geolocation, fullscreen), `Content-Security-Policy: frame-ancestors`, immutable asset caching, and `no-cache` for `/runtime-config.js`, `/sw.js`, `/sw-chat-cache.js`, and `/manifest.webmanifest`.
- **Netlify Environment Variables** (Site Configuration → Environment Variables):
  | Variable | Required? | Purpose |
  |---|---|---|
  | `VITE_API_BASE_URL` | Recommended | HTTPS origin of your persistent Node backend (`server.ts` on Cloud Run / Render Free / Railway / Docker), e.g. `https://api.yourdomain.com`. Routes all `/api/*`, **SSE streaming**, and **WebSocket** (`wss://.../ws/*`) traffic directly to your backend with zero localhost dependency. |
  | `VITE_PRIVACY_POLICY_URL` | Optional | Custom public Privacy Policy URL (defaults to `/privacy`). |
  | `VITE_GOOGLE_MAPS_API_KEY` | Optional | Domain-restricted public Maps JS browser key for Maps Explorer. |
  - **Never** add `GEMINI_API_KEY`, `OPENAI_API_KEY`, `PLUGIN_VAULT_SECRET`, or `FOUNDER_CODE` to Netlify frontend env vars — keep those strictly on your persistent Node backend.
- **Custom Domain Compatibility**:
  - Works on any custom HTTPS domain (`https://app.yourdomain.com`).
  - Add your custom domain to:
    1. Your backend server's `ALLOWED_ORIGINS` env var (comma-separated, e.g. `https://app.yourdomain.com`).
    2. **Firebase Console → Authentication → Settings → Authorized domains** (so Google Sign-In works on your custom domain).
  - Or update `dist/runtime-config.js` (`window.__APEXNOVA_API_BASE__ = 'https://api.yourdomain.com'`) without rebuilding.
