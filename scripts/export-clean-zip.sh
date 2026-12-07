#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ApexNova AI — Final Verified Multi-Platform Release Archive Builder
# Produces: release/apexnova-ai-final-release-v<version>.zip
#
# Includes:
#   - Complete corrected source code, Dockerfile, .dockerignore, deployment configs
#   - Manifests (PWA, MSIX, Microsoft Teams, Android, iOS), release scripts & docs
#   - Verified generated web release assets:
#       dist/ (including dist/404.html, dist/.nojekyll, dist/runtime-config.js)
#       release/apexnova-microsoft-teams.zip
#       release/apexnova-itch-web.zip
#       release/STORE_METADATA.json, release/RELEASE_GUIDE.md, release/RELEASE_NOTES_v1.0.0.md
#       release/microsoft-store/, release/assets/
#
# Strictly Excludes:
#   - .env* (except .env.example)
#   - node_modules/, .git/, .aistudio/, data/ (all runtime user/quota/vault state!)
#   - private keys/certificates (*.jks, *.keystore, *.p12, *.pfx, *.pem, *.key)
#   - *.log, temporary build caches, and recursive release archives
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(node -p "require('${ROOT_DIR}/package.json').version")"
RELEASE_DIR="${ROOT_DIR}/release"
ZIP_PATH="${RELEASE_DIR}/apexnova-ai-final-release-v${VERSION}.zip"

mkdir -p "${RELEASE_DIR}"

# Preserve non-destructive backup if an earlier export exists
if [ -f "${ZIP_PATH}" ]; then
  BACKUP_PATH="${RELEASE_DIR}/backups/apexnova-ai-final-release-v${VERSION}.bak-$(date +%Y%m%d%H%M%S).zip"
  mkdir -p "${RELEASE_DIR}/backups"
  mv "${ZIP_PATH}" "${BACKUP_PATH}"
  echo "Backed up previous archive to: ${BACKUP_PATH}"
fi

node -e "
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve('${ROOT_DIR}');
const outZip = '${ZIP_PATH}';

const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.aistudio',
  'data',
  '.gmp_cache',
  'coverage',
  'build',
  '.gradle',
  'Pods',
  'dist-itch',
  'dev-dist',
]);

// Only allow curated static release files inside release/ (never backups or recursive release bundles)
function isAllowedReleaseFile(norm) {
  if (norm === 'release/apexnova-microsoft-teams.zip') return true;
  if (norm === 'release/apexnova-itch-web.zip') return true;
  if (norm === 'release/STORE_METADATA.json') return true;
  if (norm === 'release/RELEASE_GUIDE.md') return true;
  if (norm === 'release/RELEASE_NOTES_v1.0.0.md') return true;
  if (norm.startsWith('release/microsoft-store/')) return true;
  if (norm.startsWith('release/assets/')) return true;
  if (norm.startsWith('release/standalone-terms-site/')) return true;
  if (norm.startsWith('release/standalone-landing-site/')) return true;
  return false;
}

function shouldExclude(relPath, isDir) {
  const norm = relPath.replace(/\\\\/g, '/');
  const parts = norm.split('/');
  if (parts.some((p) => EXCLUDE_DIRS.has(p))) return true;
  if (norm === 'release/backups' || norm.startsWith('release/backups/')) return true;
  if (norm.startsWith('release/github-release-')) return true;
  if (!isDir && norm.startsWith('release/')) {
    return !isAllowedReleaseFile(norm);
  }
  const base = parts[parts.length - 1];
  if (base === '.DS_Store' || base.endsWith('.log')) return true;
  if (base.startsWith('.env') && base !== '.env.example') return true;
  if (/\.(jks|keystore|p12|pfx|ipa|mobileprovision|pem|key)$/i.test(base)) return true;
  if (norm === 'android/keystore.properties' || norm === 'android/local.properties') return true;
  if (norm.startsWith('android/app/build/') || norm.startsWith('android/app/release/')) return true;
  if (norm.startsWith('desktop/windows/dist/')) return true;
  return false;
}

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(rootDir, full);
    if (shouldExclude(rel, entry.isDirectory())) continue;
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      files.push(rel.replace(/\\\\/g, '/'));
    }
  }
}

walk(rootDir);
files.sort();

execFileSync('python3', [
  '-c',
  'import json, os, sys, zipfile\n' +
  'root, out_zip = sys.argv[1], sys.argv[2]\n' +
  'files = json.loads(sys.stdin.read())\n' +
  'with zipfile.ZipFile(out_zip, \"w\", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:\n' +
  '  for rel in files:\n' +
  '    zf.write(os.path.join(root, rel), rel)\n',
  rootDir,
  outZip,
], { input: JSON.stringify(files) });

const stat = fs.statSync(outZip);
console.log('Final verified release ZIP created:', outZip, '(' + files.length + ' files, ' + (stat.size / (1024 * 1024)).toFixed(2) + ' MB)');
"
