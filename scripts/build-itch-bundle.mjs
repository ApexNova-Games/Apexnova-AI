#!/usr/bin/env node
/**
 * ApexNova AI — Cross-Platform itch.io HTML5 Web Bundle Builder
 * Builds into an isolated temp directory (dist-itch) with relative asset paths (base: './')
 * so it never overwrites the standard PWA dist/ directory, packages release/apexnova-itch-web.zip
 * using pure Node.js (works on Linux, macOS, and Windows), and cleans up dist-itch/.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'dist-itch');
const OUT_ZIP = path.join(ROOT, 'release', 'apexnova-itch-web.zip');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name.replace(/\\/g, '/'), 'utf8');
    const compressed = zlib.deflateRawSync(data, { level: 6 });
    const crc = crc32(data);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0, 6);
    localHdr.writeUInt16LE(8, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(data.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    localParts.push(localHdr, nameBuf, compressed);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(data.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);

    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function collectFiles(dir, baseDir = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...collectFiles(full, baseDir));
    } else if (ent.isFile()) {
      out.push({
        name: path.relative(baseDir, full).replace(/\\/g, '/'),
        data: fs.readFileSync(full),
      });
    }
  }
  return out;
}

const ITCH_API_BASE = (process.env.VITE_API_BASE_URL || 'https://apexnova-ai.ai.studio').replace(/\/+$/, '');
console.log('=== ApexNova AI itch.io HTML5 Bundle Builder ===');
console.log(`Configured itch.io Production Backend API Base: ${ITCH_API_BASE}`);

fs.rmSync(OUT_DIR, { recursive: true, force: true });

try {
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  execFileSync(process.execPath, [viteBin, 'build', '--outDir', 'dist-itch', '--emptyOutDir'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_ITCH_BUILD: 'true',
      VITE_API_BASE_URL: ITCH_API_BASE,
    },
  });

  // Write explicit production runtime-config.js inside dist-itch so itch.io NEVER sends API calls to itch.io itself
  const runtimeCfgPath = path.join(OUT_DIR, 'runtime-config.js');
  fs.writeFileSync(
    runtimeCfgPath,
    `window.__APEXNOVA_API_BASE__ = window.__APEXNOVA_API_BASE__ || ${JSON.stringify(ITCH_API_BASE)};\n`,
    'utf8'
  );

  const indexHtmlPath = path.join(OUT_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error('dist-itch/index.html was not produced');
  }
  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  if (!indexHtml.includes('./assets/')) {
    throw new Error('itch.io index.html must use relative ./assets/ paths');
  }
  if (/(?:src|href)="\/(?:assets|pwa-|favicon|apple-touch-icon|icon\.svg|runtime-config\.js)/i.test(indexHtml)) {
    throw new Error('itch.io index.html contains root-relative asset paths that break inside itch.io subfolders');
  }
  // Verify every ./relative asset referenced in index.html actually exists in dist-itch
  for (const match of indexHtml.matchAll(/(?:src|href)="(\.\/[^"?#]+)"/gi)) {
    const relAsset = match[1].replace(/^\.\//, '');
    if (!fs.existsSync(path.join(OUT_DIR, relAsset))) {
      throw new Error(`itch.io index.html references missing asset: ${relAsset}`);
    }
  }

  // Scan every text file going into the itch.io ZIP for server secrets before packaging
  const allowedPublicKeys = new Set();
  try {
    const fbCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8'));
    if (typeof fbCfg.apiKey === 'string' && fbCfg.apiKey) allowedPublicKeys.add(fbCfg.apiKey);
  } catch {
    // ignore
  }
  if (process.env.VITE_GOOGLE_MAPS_API_KEY) {
    allowedPublicKeys.add(process.env.VITE_GOOGLE_MAPS_API_KEY.trim());
  }
  const serverSecrets = [
    process.env.GEMINI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.PLUGIN_VAULT_SECRET,
    process.env.FOUNDER_ACCESS_CODE,
  ].filter((v) => typeof v === 'string' && v.length >= 12);

  fs.mkdirSync(path.dirname(OUT_ZIP), { recursive: true });
  const entries = collectFiles(OUT_DIR);
  for (const entry of entries) {
    if (!/\.(js|css|html|json|webmanifest|txt)$/i.test(entry.name)) continue;
    const text = entry.data.toString('utf8');
    // Allowlist Vite-injected scoped public VITE_GOOGLE_MAPS_API_KEY (never matches server GEMINI_API_KEY)
    const mapsMatch = text.match(/"VITE_GOOGLE_MAPS_API_KEY"\s*:\s*"(AIza[0-9A-Za-z\-_]{30,})"/);
    if (mapsMatch && mapsMatch[1] && mapsMatch[1] !== process.env.GEMINI_API_KEY) {
      allowedPublicKeys.add(mapsMatch[1]);
    }
    for (const secret of serverSecrets) {
      if (text.includes(secret)) {
        throw new Error(`Refusing to package itch.io ZIP: ${entry.name} contains a server secret`);
      }
    }
    for (const pat of [/AIza[0-9A-Za-z\-_]{30,}/g, /sk-(?:proj-|live-)[0-9A-Za-z\-_]{20,}/g, /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g]) {
      for (const m of text.match(pat) || []) {
        if (!allowedPublicKeys.has(m)) {
          throw new Error(`Refusing to package itch.io ZIP: ${entry.name} matched secret pattern`);
        }
      }
    }
  }

  const zipBuf = buildZip(entries);
  fs.writeFileSync(OUT_ZIP, zipBuf);

  console.log(
    `Created ${path.relative(ROOT, OUT_ZIP)} (${entries.length} files, ${(zipBuf.length / (1024 * 1024)).toFixed(2)} MB) — secret scan clean`
  );
} finally {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
}
