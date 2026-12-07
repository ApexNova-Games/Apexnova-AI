#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WIN_DIR="$ROOT_DIR/desktop/windows"

echo "=== ApexNova AI — Windows Desktop Release Builder ==="
echo ""

if [ ! -f "$WIN_DIR/package.json" ]; then
  echo "ERROR: desktop/windows/package.json is missing." >&2
  exit 1
fi

echo "1) Verifying web core builds cleanly..."
(cd "$ROOT_DIR" && npm run build)

if ! command -v wine >/dev/null 2>&1 && [[ "$(uname -s)" != MINGW* && "$(uname -s)" != CYGWIN* && "$(uname -s)" != MSYS* ]]; then
  echo ""
  echo "NOTICE: Windows NSIS/Portable installer packaging requires Windows 10/11 (recommended)"
  echo "        or Linux with Wine + electron-builder installed."
  echo ""
  echo "To build the signed Windows .exe installer on your Windows PC:"
  echo "  1. cd desktop/windows"
  echo "  2. npm install"
  echo "  3. set APEXNOVA_DESKTOP_URL=https://your-production-server.onrender.com"
  echo "  4. npm run dist:win"
  echo ""
  echo "Output will be written to: release/windows/"
  echo "Optional Authenticode signing: set CSC_LINK and CSC_KEY_PASSWORD before npm run dist:win."
  exit 0
fi

echo "2) Installing desktop dependencies & packaging Windows NSIS/Portable installer..."
(cd "$WIN_DIR" && npm install && npm run dist:win)
echo "Done! Check release/windows/ for the generated Windows installer."
