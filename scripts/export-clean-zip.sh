#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# APEXNOVA AI — Clean, Secret-Free Source Archive Builder
# Produces release/apexnova-ai-clean-source.zip excluding .env, private keys,
# node_modules, dist, release, .git, and runtime data vaults.
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASE_DIR="${ROOT_DIR}/release"
ZIP_PATH="${RELEASE_DIR}/apexnova-ai-clean-source.zip"

mkdir -p "${RELEASE_DIR}"
rm -f "${ZIP_PATH}"

node -e "
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve('${ROOT_DIR}');
const outZip = '${ZIP_PATH}';

const EXCLUDE_DIRS = new Set([
  'node_modules',
  'dist',
  'release',
  '.git',
  'data',
  '.gmp_cache',
  'coverage',
  'build',
  '.gradle',
  'Pods',
]);

function shouldExclude(relPath) {
  const norm = relPath.replace(/\\\\/g, '/');
  const parts = norm.split('/');
  if (parts.some((p) => EXCLUDE_DIRS.has(p))) return true;
  const base = parts[parts.length - 1];
  if (base === '.DS_Store' || base.endsWith('.log')) return true;
  if (base.startsWith('.env') && base !== '.env.example') return true;
  if (/\.(jks|keystore|p12|ipa|mobileprovision|pem|key)$/i.test(base)) return true;
  if (norm === 'android/keystore.properties' || norm === 'android/local.properties') return true;
  if (norm.startsWith('android/app/build/') || norm.startsWith('android/app/release/')) return true;
  if (norm.startsWith('public/assets/aistudio/.env')) return true;
  return false;
}

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(rootDir, full);
    if (shouldExclude(rel)) continue;
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      files.push(rel);
    }
  }
}

walk(rootDir);

execFileSync('python3', [
  '-c',
  'import json, os, sys, zipfile\n' +
  'root, out_zip = sys.argv[1], sys.argv[2]\n' +
  'files = json.loads(sys.stdin.read())\n' +
  'with zipfile.ZipFile(out_zip, \"w\", zipfile.ZIP_DEFLATED) as zf:\n' +
  '  for rel in files:\n' +
  '    zf.write(os.path.join(root, rel), rel)\n',
  rootDir,
  outZip,
], { input: JSON.stringify(files) });

const stat = fs.statSync(outZip);
console.log('Clean source archive created:', outZip, '(' + files.length + ' files, ' + (stat.size / (1024 * 1024)).toFixed(2) + ' MB)');
"
