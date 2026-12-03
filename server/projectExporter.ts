import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'data',
  '.git',
  '.aistudio',
  '.cache',
  '.vscode',
  '.idea',
  'tmp',
  'temp',
  'coverage',
]);

const EXCLUDED_FILE_PATTERNS = [
  /^\.env($|\.(?!example$).*)/i, // exclude .env, .env.local, .env.production, etc. (keep .env.example)
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /service[-_]?account.*\.json$/i,
  /\.log$/i,
  /\.zip$/i,
  /^\.DS_Store$/,
  /^Thumbs\.db$/i,
];

// Precompute IEEE 802.3 CRC32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(mtime: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, mtime.getFullYear());
  const month = mtime.getMonth() + 1;
  const day = mtime.getDate();
  const hours = mtime.getHours();
  const minutes = mtime.getMinutes();
  const seconds = Math.floor(mtime.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

interface ZipEntry {
  relPath: string;
  data: Buffer;
  mtime: Date;
}

function collectProjectFiles(rootDir: string, currentDir = rootDir, acc: ZipEntry[] = []): ZipEntry[] {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;

    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      collectProjectFiles(rootDir, fullPath, acc);
    } else if (entry.isFile()) {
      if (EXCLUDED_FILE_PATTERNS.some((rx) => rx.test(entry.name))) continue;
      const stat = fs.statSync(fullPath);
      // Guard against accidentally archiving massive binary artifacts (> 10 MB)
      if (stat.size > 10 * 1024 * 1024) continue;
      acc.push({
        relPath,
        data: fs.readFileSync(fullPath),
        mtime: stat.mtime,
      });
    }
  }
  return acc;
}

function buildZipFromEntries(
  rootFolder: string,
  files: ZipEntry[]
): { buffer: Buffer; fileCount: number } {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const zipPath = `${rootFolder}/${file.relPath}`;
    const nameBuf = Buffer.from(zipPath, 'utf8');
    const uncompressed = file.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const checksum = crc32(uncompressed);
    const { dosTime, dosDate } = toDosTimeDate(file.mtime);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt16LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return {
    buffer: Buffer.concat([...localParts, centralDirectory, eocd]),
    fileCount: files.length,
  };
}

/**
 * Builds a standards-compliant PKZIP (.zip) archive buffer of the APEXNOVA AI
 * project source code using Node's built-in zlib (Deflate) with zero external dependencies.
 * Never includes .env secrets, node_modules, dist, or git history.
 */
export function buildProjectZipBuffer(rootDir: string): { buffer: Buffer; fileCount: number } {
  const files = collectProjectFiles(rootDir).sort((a, b) => a.relPath.localeCompare(b.relPath));
  return buildZipFromEntries('apexnova-ai', files);
}

/**
 * Packages an arbitrary list of in-memory Studio files into a clean downloadable .zip buffer.
 */
export function buildCustomFilesZipBuffer(
  folderName: string,
  files: Array<{ path: string; content: string }>
): { buffer: Buffer; fileCount: number } {
  const now = new Date();
  const safeFolder =
    folderName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 60) || 'apexnova-studio-project';

  const entries: ZipEntry[] = [];
  for (const f of files.slice(0, 30)) {
    const cleanRel = String(f.path || '')
      .replace(/^[/\\]+/, '')
      .replace(/\.\./g, '')
      .slice(0, 120);
    if (!cleanRel) continue;
    entries.push({
      relPath: cleanRel,
      data: Buffer.from(String(f.content ?? ''), 'utf8'),
      mtime: now,
    });
  }
  return buildZipFromEntries(safeFolder, entries);
}

