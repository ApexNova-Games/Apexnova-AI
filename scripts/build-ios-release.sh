#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ApexNova AI — Apple App Store (iOS) Capacitor Sync & Release Helper
# Requires: macOS with Xcode 16+, CocoaPods, Node.js 20+, Apple Developer Account
# Bundle ID: ai.apexnova.app
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROD_URL="${APEXNOVA_PROD_URL:-https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app}"

echo "=== ApexNova AI iOS App Store Release Prep ==="
echo "Production Backend URL: ${PROD_URL}"

cd "${ROOT_DIR}"

echo "[1/3] Building production web assets..."
VITE_API_BASE_URL="${PROD_URL}" npm run build

if ! npx --no-install cap --version >/dev/null 2>&1; then
  echo ""
  echo "INFO: @capacitor/cli and @capacitor/ios are installed on your macOS build machine:"
  echo "  npm install --save-dev @capacitor/cli && npm install @capacitor/core @capacitor/ios"
  echo "  npx cap add ios"
  echo "  npx cap sync ios"
  echo "  npx cap open ios"
  exit 0
fi

if [[ ! -d "${ROOT_DIR}/ios" ]]; then
  echo "[2/3] Initializing native iOS Xcode project..."
  npx cap add ios
fi

echo "[3/3] Syncing web bundle & capacitor.config.ts into ios/..."
APEXNOVA_PROD_URL="${PROD_URL}" npx cap sync ios

echo ""
echo "Ready for Xcode! Run: npx cap open ios"
echo "Then select Any iOS Device (arm64) -> Product -> Archive -> Distribute App -> App Store Connect."
