#!/usr/bin/env bash
# ==============================================================================
# ApexNova AI — GitHub Release & Multi-Platform Clean Bundle Packager
# ==============================================================================
# Produces versioned, secret-free release artifacts in:
#   release/github-release-v1.0.0/
#   release/apexnova-ai-release-bundle-v1.0.0.zip
#   release/SHA256SUMS.txt
# Automatically audits every generated ZIP for .env files, private keys,
# node_modules, and leaked API key patterns.
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(node -p "require('./package.json').version")"
REL_DIR="$ROOT_DIR/release/github-release-v${VERSION}"
BUNDLE_ZIP="$ROOT_DIR/release/apexnova-ai-release-bundle-v${VERSION}.zip"

echo "[1/6] Building production Web + PWA bundle (dist/)..."
npm run build

echo "[2/6] Exporting clean source archive..."
bash scripts/export-clean-zip.sh

echo "[3/6] Building itch.io HTML5 archive..."
bash scripts/build-itch-bundle.sh

echo "[4/6] Restoring standard production Web + PWA dist/ (base: '/')..."
npm run build

echo "[5/6] Assembling versioned GitHub Release directory ($REL_DIR)..."
rm -rf "$REL_DIR"
mkdir -p "$REL_DIR"

# Copy clean source & itch HTML5 archives
cp "$ROOT_DIR/release/apexnova-ai-clean-source.zip" "$REL_DIR/apexnova-ai-clean-source-v${VERSION}.zip"
cp "$ROOT_DIR/release/apexnova-itch-web.zip" "$REL_DIR/apexnova-ai-itch-html5-v${VERSION}.zip"

# Package production dist/ static web + PWA bundle and Windows packaging kit via Python zipfile
python3 - <<PY
import os, zipfile

root = os.getcwd()
rel_dir = os.path.join(root, "release", f"github-release-v${VERSION}")

def zip_dir(src_dir, out_zip, skip_prefixes=()):
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for cur, dirs, files in os.walk(src_dir):
            dirs[:] = sorted(d for d in dirs if d not in ("node_modules", ".git", "dist"))
            for fname in sorted(files):
                if fname.startswith(".env") and fname != ".env.example":
                    continue
                if fname.endswith((".key", ".pem", ".pfx", ".p12", ".jks", ".keystore")):
                    continue
                full = os.path.join(cur, fname)
                rel = os.path.relpath(full, src_dir).replace("\\\\", "/")
                if any(rel.startswith(p) for p in skip_prefixes):
                    continue
                zf.write(full, rel)

# 1. Production Web + PWA dist/ bundle
zip_dir(os.path.join(root, "dist"), os.path.join(rel_dir, f"apexnova-ai-web-dist-v${VERSION}.zip"))

# 2. Windows Packaging Kit (Electron wrapper + AppxManifest.xml + MSIX tiles + PWABuilder config + GitHub Actions workflow)
win_kit_zip = os.path.join(rel_dir, f"apexnova-ai-windows-packaging-kit-v${VERSION}.zip")
with zipfile.ZipFile(win_kit_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for cur, dirs, files in os.walk(os.path.join(root, "desktop/windows")):
        dirs[:] = sorted(d for d in dirs if d not in ("node_modules", "dist"))
        for fname in sorted(files):
            if fname.endswith((".key", ".pem", ".pfx", ".p12")):
                continue
            full = os.path.join(cur, fname)
            rel = os.path.relpath(full, root).replace("\\\\", "/")
            zf.write(full, rel)
    extra_files = [
        ".github/workflows/windows-release.yml",
        "scripts/build-windows-release.sh",
        "scripts/validate-release.mjs",
        "release/microsoft-store/MICROSOFT_STORE_SUBMISSION.md",
        "release/STORE_METADATA.json",
    ]
    for ef in extra_files:
        full = os.path.join(root, ef)
        if os.path.exists(full):
            zf.write(full, ef)
print("Packaged web-dist and windows-packaging-kit ZIPs.")
PY

# Copy / generate Release Notes & Installation/Troubleshooting Guide
cp "$ROOT_DIR/release/RELEASE_NOTES_v1.0.0.md" "$REL_DIR/RELEASE_NOTES_v${VERSION}.md"
cat > "$REL_DIR/INSTALL_AND_TROUBLESHOOTING.md" <<'EOF'
# ApexNova AI v1.0.0 — Installation, System Requirements & Troubleshooting Guide

## 1. System Requirements
- **Web / PWA (Recommended):** Any modern browser (Chrome, Edge, Safari, Firefox) over HTTPS. Click **Install App** in the sidebar or browser address bar to install natively on Windows, macOS, Android, or iOS.
- **Windows Desktop (Electron / MSIX):** Windows 10 (build 19041+) or Windows 11 (64-bit / x64), 4 GB RAM minimum, internet connection for live AI chat.
- **Self-Hosting Server:** Node.js v20+ (v22 recommended).

## 2. Installing on Windows
1. **PWA Instant Install (Zero Cost, Available Now):** Open your deployed HTTPS ApexNova AI URL in Microsoft Edge or Google Chrome → click the **Install** icon in the address bar (or **Install App** in the APEXNOVA sidebar).
2. **Native Windows `.exe` / Portable `.exe` / `.msix`:** Trigger the included `.github/workflows/windows-release.yml` workflow on GitHub Actions (`windows-latest`) or run `cd desktop/windows && npm install && npm run dist:win && npm run dist:msix` on a Windows 10/11 machine.
   - **Unsigned Test Builds vs. Production Signed Builds:** Packages built without `WIN_CSC_LINK` are **unsigned test builds** (Windows SmartScreen will warn until signed). For public distribution, sign with a trusted Authenticode certificate or submit to Microsoft Partner Center.
3. **Uninstalling:**
   - **PWA:** Edge/Chrome → `edge://apps` or Windows Settings → Apps → Installed apps → **ApexNova AI** → Uninstall.
   - **Windows NSIS / MSIX:** Windows Settings → Apps → Installed apps → **ApexNova AI** → Uninstall.

## 3. API Keys (Free & Paid Options)
- **Google Gemini API:** Includes a **FREE tier** (no credit card required) at https://aistudio.google.com/apikey, plus optional paid tiers for higher limits.
- **OpenAI API:** Free account creation (with optional pay-as-you-go paid credits) at https://platform.openai.com/api-keys.
- **Guest Mode:** Includes 5 free daily questions with zero key setup.

## 4. Privacy Policy & Support
- **Built-in Privacy Policy Route:** `/privacy` on your deployed HTTPS domain (`https://REPLACE_WITH_YOUR_PRODUCTION_HTTPS_DOMAIN/privacy`).
- **Account Data Deletion Route:** `/delete-account` (`https://REPLACE_WITH_YOUR_PRODUCTION_HTTPS_DOMAIN/delete-account`).
- **Support Contact:** `khamesravansh@gmail.com`

## 5. Troubleshooting
- **Blank page when double-clicking `index.html`:** Browsers restrict ES modules over `file://`. Run `npm install && npm run dev` and open `http://localhost:3000`.
- **WebSockets or Live Voice not connecting on static CDN (Vercel / Netlify / Cloudflare Pages):** Deploy `server.ts` on a persistent Node host (`render.yaml` / Railway / Cloud Run) and connect via `VITE_API_BASE_URL` or `cloudflare-worker/worker.ts`.
- **Stale PWA after update:** Refresh once — the service worker calls `skipWaiting()` and automatically purges legacy caches on activation.
EOF

# Generate real SHA-256 checksums for all release artifacts
(
  cd "$REL_DIR"
  sha256sum apexnova-ai-*.zip RELEASE_NOTES_v*.md INSTALL_AND_TROUBLESHOOTING.md > SHA256SUMS.txt
)
cp "$REL_DIR/SHA256SUMS.txt" "$ROOT_DIR/release/SHA256SUMS.txt"

# Build master distributable release bundle ZIP
rm -f "$BUNDLE_ZIP"
python3 - <<PY
import os, zipfile

rel_dir = os.path.join(os.getcwd(), "release", f"github-release-v${VERSION}")
out_zip = os.path.join(os.getcwd(), "release", f"apexnova-ai-release-bundle-v${VERSION}.zip")
with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for fname in sorted(os.listdir(rel_dir)):
        zf.write(os.path.join(rel_dir, fname), f"apexnova-ai-v${VERSION}/{fname}")
print(f"Created master bundle: {out_zip}")
PY

echo "[6/6] Running automated secret & hygiene audit across every release ZIP..."
python3 - <<PY
import glob, json, os, re, zipfile

FORBIDDEN_PATH_PARTS = ("node_modules/", ".git/", "data/owner-2fa.json", "data/vapid-keys.json", "data/user-api-keys-vault.json")
FORBIDDEN_EXTS = (".key", ".pem", ".pfx", ".p12", ".jks", ".keystore")
SECRET_REGEXES = [
    re.compile(rb"AIza[0-9A-Za-z\-_]{30,}"),
    re.compile(rb"sk-(?:proj-|live-)[0-9A-Za-z\-_]{20,}"),
    re.compile(rb"-----BEGIN (?:RSA |EC )?PRIVATE KEY-----"),
]

public_fb_key = b""
if os.path.exists("firebase-applet-config.json"):
    with open("firebase-applet-config.json", "r", encoding="utf-8") as f:
        public_fb_key = (json.load(f).get("apiKey") or "").encode("utf-8")

env_secrets = [
    os.environ.get(k, "").encode("utf-8")
    for k in ("GEMINI_API_KEY", "OPENAI_API_KEY", "PLUGIN_VAULT_SECRET", "FOUNDER_ACCESS_CODE")
    if len(os.environ.get(k, "")) >= 12
]

zips = sorted(glob.glob(f"release/github-release-v${VERSION}/*.zip")) + [f"release/apexnova-ai-release-bundle-v${VERSION}.zip"]
errors = []
for zp in zips:
    with zipfile.ZipFile(zp, "r") as zf:
        for name in zf.namelist():
            base = os.path.basename(name)
            if base.startswith(".env") and base != ".env.example":
                errors.append(f"{zp}: forbidden env file {name}")
            if any(part in name for part in FORBIDDEN_PATH_PARTS):
                errors.append(f"{zp}: forbidden path {name}")
            if name.lower().endswith(FORBIDDEN_EXTS):
                errors.append(f"{zp}: forbidden key/cert file {name}")
            if name.lower().endswith((".js", ".ts", ".tsx", ".json", ".toml", ".xml", ".md", ".html", ".webmanifest", ".yml")):
                raw = zf.read(name)
                for sec in env_secrets:
                    if sec in raw:
                        errors.append(f"{zp}: server env secret found in {name}")
                for rx in SECRET_REGEXES:
                    for m in rx.findall(raw):
                        if public_fb_key and m == public_fb_key:
                            continue
                        errors.append(f"{zp}: potential secret pattern in {name}")

if errors:
    print("SECRET AUDIT FAILED:")
    for e in errors:
        print("  -", e)
    raise SystemExit(1)
print(f"SECRET AUDIT PASSED across {len(zips)} ZIP archives (0 leaked private/server secrets, 0 .env files, 0 node_modules).")
PY

echo ""
echo "=== Release artifacts ready in $REL_DIR ==="
cat "$REL_DIR/SHA256SUMS.txt"
