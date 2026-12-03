#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# APEXNOVA AI — Google Play Store Release Build Script (.aab & .apk)
# Targets Android 16 (API 36) per Google Play policy.
# Requires: Node.js 20+, JDK 17+, Android SDK 36 (ANDROID_HOME), Gradle 8.11+
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="${ROOT_DIR}/android"
PROD_URL="${APEXNOVA_PROD_URL:-https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app}"

echo "=== APEXNOVA AI Android Release Builder (Target SDK 36) ==="
echo "Production URL: ${PROD_URL}"

# 1. Verify required native build tools
if ! command -v java >/dev/null 2>&1; then
  echo "ERROR: Java (JDK 17+) not found. Install JDK 17+ before building Android binaries."
  exit 1
fi

if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" ]]; then
  echo "ERROR: ANDROID_HOME is not set. Install Android Studio / Android SDK 36 first."
  exit 1
fi

if [[ ! -f "${ANDROID_DIR}/keystore.properties" ]]; then
  echo "WARNING: android/keystore.properties not found."
  echo "Copy android/keystore.properties.example -> android/keystore.properties and set your upload keystore credentials."
  echo "Proceeding with unsigned release build check..."
fi

# 2. Build production web bundle
echo "[1/3] Building production web bundle..."
cd "${ROOT_DIR}"
npm run build

# 3. Run Gradle release bundle (.aab) for Google Play Store
echo "[2/3] Building Android App Bundle (.aab) via Gradle..."
cd "${ANDROID_DIR}"
if [[ -x "./gradlew" ]]; then
  GRADLE_CMD="./gradlew"
elif command -v gradle >/dev/null 2>&1; then
  GRADLE_CMD="gradle"
else
  echo "ERROR: Neither ./gradlew nor system gradle found. Open /android in Android Studio to generate the Gradle wrapper."
  exit 1
fi

"${GRADLE_CMD}" clean bundleRelease assembleRelease -PAPEXNOVA_PROD_URL="${PROD_URL}"

echo "[3/3] Build complete!"
echo "Play Store Upload Bundle (.aab): ${ANDROID_DIR}/app/build/outputs/bundle/release/app-release.aab"
echo "Direct Test APK (.apk):          ${ANDROID_DIR}/app/build/outputs/apk/release/app-release.apk"
echo ""
echo "Next Step: Upload app-release.aab to Google Play Console -> Testing -> Closed testing,"
echo "then copy your Play App Signing SHA-256 fingerprint into public/.well-known/assetlinks.json."
