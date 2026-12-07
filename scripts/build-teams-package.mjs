#!/usr/bin/env node
/**
 * ApexNova AI — Cross-Platform Microsoft Teams App Package Builder
 * Works on Linux, macOS, and Windows (pure Node.js, no external zip binary required).
 * Validates teams/manifest.json, teams/color.png (192x192), and teams/outline.png (32x32),
 * then emits release/apexnova-microsoft-teams.zip.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const TEAMS_DIR = path.join(ROOT, 'teams');
const OUT_ZIP = path.join(ROOT, 'release', 'apexnova-microsoft-teams.zip');

function readPngDims(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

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
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0, 6);
    localHdr.writeUInt16LE(8, 8); // deflate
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

const manifestPath = path.join(TEAMS_DIR, 'manifest.json');
const colorPath = path.join(TEAMS_DIR, 'color.png');
const outlinePath = path.join(TEAMS_DIR, 'outline.png');

for (const p of [manifestPath, colorPath, outlinePath]) {
  if (!fs.existsSync(p)) {
    console.error(`Missing required Microsoft Teams asset: ${path.relative(ROOT, p)}`);
    process.exit(1);
  }
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!manifest.manifestVersion || !manifest.version || !manifest.id) {
  console.error('Invalid teams/manifest.json: missing manifestVersion, version, or id');
  process.exit(1);
}

const colorDims = readPngDims(colorPath);
const outlineDims = readPngDims(outlinePath);
if (!colorDims || colorDims.width !== 192 || colorDims.height !== 192) {
  console.error(`teams/color.png must be exact 192x192 PNG, got ${JSON.stringify(colorDims)}`);
  process.exit(1);
}
if (!outlineDims || outlineDims.width !== 32 || outlineDims.height !== 32) {
  console.error(`teams/outline.png must be exact 32x32 PNG, got ${JSON.stringify(outlineDims)}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT_ZIP), { recursive: true });
const zipBuf = buildZip([
  { name: 'manifest.json', data: fs.readFileSync(manifestPath) },
  { name: 'color.png', data: fs.readFileSync(colorPath) },
  { name: 'outline.png', data: fs.readFileSync(outlinePath) },
]);
fs.writeFileSync(OUT_ZIP, zipBuf);

console.log(
  `Created ${path.relative(ROOT, OUT_ZIP)} (${zipBuf.length} bytes: manifest.json, color.png 192x192, outline.png 32x32)`
);
