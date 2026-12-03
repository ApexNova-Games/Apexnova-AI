#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# APEXNOVA AI — itch.io HTML5 Web Bundle Builder
# Builds a relative-path static bundle (base: './') wired to your live HTTPS
# backend server and packages release/apexnova-itch-web.zip ready for itch.io.
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASE_DIR="${ROOT_DIR}/release"
ZIP_PATH="${RELEASE_DIR}/apexnova-itch-web.zip"
API_BASE="${VITE_API_BASE_URL:-https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app}"

echo "=== APEXNOVA AI itch.io HTML5 Bundle Builder ==="
echo "Backend API URL: ${API_BASE}"

cd "${ROOT_DIR}"

echo "[1/3] Building static relative-path bundle for itch.io..."
VITE_ITCH_BUILD=true VITE_API_BASE_URL="${API_BASE}" npx vite build

echo "[2/3] Packaging release/apexnova-itch-web.zip..."
mkdir -p "${RELEASE_DIR}"
rm -f "${ZIP_PATH}"

if command -v zip >/dev/null 2>&1; then
  (cd "${ROOT_DIR}/dist" && zip -qr "${ZIP_PATH}" .)
else
  node -e "
    const fs = require('fs');
    const path = require('path');
    const { execFileSync } = require('child_process');
    const distDir = path.resolve('${ROOT_DIR}', 'dist');
    const outZip = '${ZIP_PATH}';
    execFileSync('python3', ['-c',
      'import os, zipfile, sys\n' +
      'src, dst = sys.argv[1], sys.argv[2]\n' +
      'with zipfile.ZipFile(dst, \"w\", zipfile.ZIP_DEFLATED) as zf:\n' +
      '  for root, _, files in os.walk(src):\n' +
      '    for f in files:\n' +
      '      p = os.path.join(root, f)\n' +
      '      zf.write(p, os.path.relpath(p, src))\n',
      distDir, outZip
    ]);
  "
fi

echo "[3/3] Done!"
echo "itch.io Upload ZIP: ${ZIP_PATH}"
echo ""
echo "itch.io Upload Settings:"
echo "  - Kind of project: HTML"
echo "  - Upload: release/apexnova-itch-web.zip"
echo "  - Check: 'This file will be played in the browser'"
echo "  - Viewport: Responsive / 1280x800 + Fullscreen button enabled"
