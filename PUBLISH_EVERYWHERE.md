# ApexNova AI — Multi-Platform Publishing Guide

Your ApexNova AI codebase (`v1.0.0`) is configured with the official Neon Robot Chatbot icon across every platform to deploy its production backend server and publish across **Web/PWA**, **itch.io**, **Microsoft Store / Windows**, **Google Play Store (Android)**, **Apple App Store (iOS)**, and additional web/mobile/desktop stores. See `release/RELEASE_GUIDE.md` for the full release kit inventory.

---

## 1. Deploy Your Live Production Server (Required First)
All store builds (itch.io HTML5 ZIP, Android `.aab`, iOS `.ipa`, Windows `.msix`/`.exe`) connect to your live HTTPS server for streaming AI, Live Voice WebSockets, 2-Step Verification, Share links, and Billing verification.

### Required Environment Variables (Set in Cloud Dashboard Secrets)
| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Required — Upstream AI provider API key (server-side only, never exposed to client) |
| `PLUGIN_VAULT_SECRET` | Recommended — Strong 32+ char secret key for AES-256-GCM encryption of user credentials |
| `APP_URL` | Your live HTTPS server URL (e.g. `https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app`) |
| `OWNER_2FA_PIN` | Your 6-to-8 digit Owner 2-Step Verification PIN (recommended for stateless cloud servers) |
| `ALLOWED_ORIGINS` | Optional comma-separated extra HTTPS origins allowed to call `/api/*` |
| `GOOGLE_PLAY_PACKAGE_NAME` | `ai.apexnova.app` (for Android receipt verification) |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Google Play Developer API service account JSON (for live Play Billing) |
| `ADMOB_PUBLISHER_ID` | Your live AdMob Publisher ID for `/app-ads.txt` |

### Deployment Options Included
- **Google Cloud Run / Docker**: `Dockerfile` + `.dockerignore` ready (exposes port `3000`, health check `GET /api/health`).
  ```bash
  gcloud run deploy apexnova-ai --source . --region asia-northeast1 --allow-unauthenticated
  ```
- **Render**: Push repo and create a Blueprint from `render.yaml` (auto-configures build, start, and `/api/health`).
- **Railway**: Push repo and deploy directly using `railway.json` + `Dockerfile`.
- **Verify Live Server**: Open `https://<your-live-domain>/api/health` — it returns `{"ok":true,"status":"healthy",...}`.
- **Firebase Authorized Domains**: Add your deployed domain (and itch.io domain if enabling login there) in **Firebase Console → Authentication → Settings → Authorized domains**.

---

## 2. Publish on itch.io (HTML5 Web App)
1. Run the itch.io packager pointing to your live backend server:
   ```bash
   VITE_API_BASE_URL="https://<your-live-domain>" npm run build:itch
   ```
2. This outputs `release/apexnova-itch-web.zip` with relative asset paths (`base: './'`) and PWA service-worker disabled so it runs cleanly inside itch.io's iframe.
3. On [itch.io/game/new](https://itch.io/game/new):
   - **Kind of project**: `HTML`
   - **Cover image**: Upload `release/assets/itch-cover-630x500.png`
   - **Uploads**: Upload `release/apexnova-itch-web.zip` and check **"This file will be played in the browser"**
   - **Embed options**: Enable **Fullscreen button** and **Automatically start on page load** (or responsive viewport `1280 × 800`).
4. CORS for `*.itch.zone` / `*.hwcdn.net` on public AI routes is already enabled in `server.ts`.

---

## 3. Publish on Microsoft Store & Windows Desktop (`.msix` / `.exe`)
A hardened Electron desktop wrapper is included in `desktop/windows/` (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, strict HTTPS navigation allowlist, Neon Robot `.ico` & Store tile assets).
- **Microsoft Store via PWABuilder (fastest)**: Enter your live HTTPS URL at [pwabuilder.com](https://www.pwabuilder.com/) to generate a Microsoft Store `.msixbundle`.
- **Electron MSIX / Installer (on Windows 10/11)**:
  ```powershell
  cd desktop/windows
  npm install
  $env:APEXNOVA_DESKTOP_URL="https://<your-live-domain>"
  npm run dist:msix   # Microsoft Store MSIX/APPX
  npm run dist:win    # Direct NSIS Setup .exe + Portable .exe
  ```
- See `release/microsoft-store/MICROSOFT_STORE_SUBMISSION.md` for Partner Center Identity fields and Authenticode code-signing notes.

---

## 4. Publish on Google Play Store (Android `.aab`)
Everything in `android/` and `play-store/` is configured for **Application ID `ai.apexnova.app`** and **Target Android 16 (API 36)** with Google Play Billing & AdMob compliance.
1. On a machine with JDK 17 + Android Studio / Android SDK 36:
   - Copy `android/keystore.properties.example` → `android/keystore.properties` and enter your private upload keystore details (never commit this file).
   - Run:
     ```bash
     APEXNOVA_PROD_URL="https://<your-live-domain>" bash scripts/build-android-release.sh
     ```
2. Upload `android/app/build/outputs/bundle/release/app-release.aab` to **Google Play Console**.
3. Follow `play-store/PLAY_STORE_LISTING.md` and `play-store/DATA_SAFETY_AND_COMPLIANCE.md` for store descriptions, privacy policy (`/privacy`), account deletion (`/delete-account`), and `public/.well-known/assetlinks.json` SHA-256 fingerprint.

---

## 5. Publish on Apple App Store (iOS)
`capacitor.config.ts` includes full iOS configuration (`ai.apexnova.app`), plus `scripts/build-ios-release.sh` and `app-store/APP_STORE_SUBMISSION.md`.
1. On macOS with Xcode 16+ and an Apple Developer account ($99/year):
   ```bash
   APEXNOVA_PROD_URL="https://<your-live-domain>" bash scripts/build-ios-release.sh
   npx cap open ios
   ```
2. Complete the signing team, `Info.plist` privacy strings, and App Store Connect checklist in `app-store/APP_STORE_SUBMISSION.md`.

---

## 6. Nintendo Platforms (Nintendo Switch / Switch 2) — NOT SUPPORTED
Nintendo platforms **cannot** be built or packaged from a web/Node.js codebase in this environment:
- **NDA & Developer Approval**: Requires an approved corporate Nintendo Developer Portal account under NDA.
- **Proprietary SDK & Hardware**: Requires the proprietary NintendoSDK, a licensed devkit, and a native C++ or approved engine (Unity/Unreal) client — general web/Electron/Capacitor wrappers are not permitted on Nintendo eShop.
- **Lotcheck Certification**: All Nintendo releases require strict Nintendo Lotcheck certification, controller-first UI compliance, age ratings (ESRB/PEGI/CERO), and policy approval for AI/user-generated content.
- **Store Approval**: Approval on Google Play, Apple App Store, Microsoft Store, itch.io, or Nintendo is never guaranteed and always requires manual review by each platform holder.

