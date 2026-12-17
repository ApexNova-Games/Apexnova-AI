import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps } from 'firebase-admin/app';
import {
  EXTERNAL_ASSET_CATALOG,
  getExternalAssetByKey,
  getExternalAssetList,
  type ExternalAssetDescriptor,
} from '../src/config/assetManifest.ts';
import '../src/lib/firebase-admin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
export const EXTERNAL_ASSETS_ROOT = path.resolve(ROOT_DIR, 'external-assets');
export const EXTERNAL_PRIVATE_DIR = path.resolve(EXTERNAL_ASSETS_ROOT, 'private');
const PRIVATE_INDEX_FILE = path.resolve(EXTERNAL_PRIVATE_DIR, 'index.json');

fs.mkdirSync(EXTERNAL_PRIVATE_DIR, { recursive: true });

export type ExternalStorageProviderId = 'r2' | 's3' | 'gcs' | 'firebase' | 'local';

export interface PrivateAssetRecord {
  id: string;
  ownerUid: string;
  storedFileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  provider: ExternalStorageProviderId;
  remoteKey?: string;
  createdAt: number;
}

export interface ExternalStorageStatus {
  activeProvider: ExternalStorageProviderId;
  externalCdnConfigured: boolean;
  cdnBaseUrl: string | null;
  bucketName: string | null;
  missingEnvVars: string[];
  publicAssetsCount: number;
  publicAssetsBytes: number;
  privateAssetsCount: number;
  privateSigningMode: 'configured_secret' | 'ephemeral_runtime_secret';
  providers: {
    r2: { configured: boolean; missing: string[]; bucket: string | null };
    s3: { configured: boolean; missing: string[]; bucket: string | null; cloudFrontDomain: string | null };
    gcs: { configured: boolean; missing: string[]; bucket: string | null };
    firebase: { configured: boolean; missing: string[]; bucket: string | null };
  };
}

// Ephemeral fallback signing key per process if ASSET_SIGNING_SECRET is not provided in env
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): { secret: string; configured: boolean } {
  const configured = (process.env.ASSET_SIGNING_SECRET || process.env.PLUGIN_VAULT_SECRET || '').trim();
  if (configured.length >= 16) {
    return { secret: configured, configured: true };
  }
  return { secret: EPHEMERAL_SIGNING_SECRET, configured: false };
}

const ALLOWED_PRIVATE_UPLOAD_MIMES: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/avif': ['.avif'],
  'application/pdf': ['.pdf'],
  'application/json': ['.json'],
  'text/plain': ['.txt', '.md'],
  'text/markdown': ['.md', '.txt'],
  'text/csv': ['.csv'],
  'audio/mpeg': ['.mp3'],
  'audio/wav': ['.wav'],
  'audio/webm': ['.webm'],
  'video/mp4': ['.mp4'],
  'video/webm': ['.webm'],
};

const BLOCKED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.ps1',
  '.php',
  '.jsp',
  '.asp',
  '.dll',
  '.so',
]);

export const MAX_PRIVATE_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB verified limit

function getFirebaseConfigBucket(): string | null {
  try {
    const cfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { storageBucket?: string };
    return typeof raw.storageBucket === 'string' && raw.storageBucket.trim() ? raw.storageBucket.trim() : null;
  } catch {
    return null;
  }
}

function sanitizeCdnBaseUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getExternalStorageStatus(): ExternalStorageStatus {
  const r2Missing: string[] = [];
  if (!process.env.R2_ACCOUNT_ID?.trim()) r2Missing.push('R2_ACCOUNT_ID');
  if (!process.env.R2_ACCESS_KEY_ID?.trim()) r2Missing.push('R2_ACCESS_KEY_ID');
  if (!process.env.R2_SECRET_ACCESS_KEY?.trim()) r2Missing.push('R2_SECRET_ACCESS_KEY');
  if (!process.env.R2_BUCKET?.trim()) r2Missing.push('R2_BUCKET');
  const r2Configured = r2Missing.length === 0;

  const s3Missing: string[] = [];
  if (!process.env.S3_REGION?.trim()) s3Missing.push('S3_REGION');
  if (!process.env.S3_BUCKET?.trim()) s3Missing.push('S3_BUCKET');
  if (!process.env.S3_ACCESS_KEY_ID?.trim()) s3Missing.push('S3_ACCESS_KEY_ID');
  if (!process.env.S3_SECRET_ACCESS_KEY?.trim()) s3Missing.push('S3_SECRET_ACCESS_KEY');
  const s3Configured = s3Missing.length === 0;

  const gcsBucket = process.env.GCS_BUCKET?.trim() || null;
  const hasGcpCreds = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim());
  const gcsMissing: string[] = [];
  if (!gcsBucket) gcsMissing.push('GCS_BUCKET');
  if (!hasGcpCreds) gcsMissing.push('GOOGLE_APPLICATION_CREDENTIALS');
  const gcsConfigured = gcsMissing.length === 0;

  const fbBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim() || getFirebaseConfigBucket();
  const fbAdminReady = getApps().length > 0;
  const firebaseMissing: string[] = [];
  if (!fbBucket) firebaseMissing.push('FIREBASE_STORAGE_BUCKET');
  if (!fbAdminReady) firebaseMissing.push('GOOGLE_APPLICATION_CREDENTIALS');
  const firebaseConfigured = Boolean(fbBucket && fbAdminReady && hasGcpCreds);

  const requested = (process.env.ASSET_STORAGE_PROVIDER || 'auto').trim().toLowerCase();
  let activeProvider: ExternalStorageProviderId = 'local';
  if (requested === 'r2' && r2Configured) activeProvider = 'r2';
  else if (requested === 's3' && s3Configured) activeProvider = 's3';
  else if (requested === 'gcs' && gcsConfigured) activeProvider = 'gcs';
  else if (requested === 'firebase' && firebaseConfigured) activeProvider = 'firebase';
  else if (requested === 'auto') {
    if (r2Configured) activeProvider = 'r2';
    else if (s3Configured) activeProvider = 's3';
    else if (gcsConfigured) activeProvider = 'gcs';
    else if (firebaseConfigured) activeProvider = 'firebase';
    else activeProvider = 'local';
  }

  const cdnBaseUrl = sanitizeCdnBaseUrl(
    process.env.ASSET_CDN_BASE_URL ||
      (process.env.CLOUDFRONT_DOMAIN ? `https://${process.env.CLOUDFRONT_DOMAIN.replace(/^https?:\/\//, '')}` : '')
  );

  const publicAssets = getExternalAssetList();
  const publicAssetsBytes = publicAssets.reduce((sum, item) => sum + item.approxBytes, 0);
  const privateList = readPrivateIndex();
  const signingInfo = getSigningSecret();

  const missingEnvVars: string[] = [];
  if (activeProvider === 'local') {
    if (!cdnBaseUrl) missingEnvVars.push('ASSET_CDN_BASE_URL');
    missingEnvVars.push(
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET'
    );
  }
  if (!signingInfo.configured) {
    missingEnvVars.push('ASSET_SIGNING_SECRET');
  }

  const bucketName =
    activeProvider === 'r2'
      ? process.env.R2_BUCKET?.trim() || null
      : activeProvider === 's3'
        ? process.env.S3_BUCKET?.trim() || null
        : activeProvider === 'gcs'
          ? gcsBucket
          : activeProvider === 'firebase'
            ? fbBucket
            : 'local-external-assets';

  return {
    activeProvider,
    externalCdnConfigured: Boolean(cdnBaseUrl || activeProvider !== 'local'),
    cdnBaseUrl,
    bucketName,
    missingEnvVars: Array.from(new Set(missingEnvVars)),
    publicAssetsCount: publicAssets.length,
    publicAssetsBytes,
    privateAssetsCount: privateList.length,
    privateSigningMode: signingInfo.configured ? 'configured_secret' : 'ephemeral_runtime_secret',
    providers: {
      r2: {
        configured: r2Configured,
        missing: r2Missing,
        bucket: process.env.R2_BUCKET?.trim() || null,
      },
      s3: {
        configured: s3Configured,
        missing: s3Missing,
        bucket: process.env.S3_BUCKET?.trim() || null,
        cloudFrontDomain: process.env.CLOUDFRONT_DOMAIN?.trim() || null,
      },
      gcs: {
        configured: gcsConfigured,
        missing: gcsMissing,
        bucket: gcsBucket,
      },
      firebase: {
        configured: firebaseConfigured,
        missing: firebaseMissing,
        bucket: fbBucket,
      },
    },
  };
}

/**
 * Pure Node.js AWS Signature Version 4 presigner (works identically for Cloudflare R2 & Amazon S3
 * without adding heavyweight AWS SDK packages to package.json).
 */
export function presignS3OrR2Url(opts: {
  method: 'GET' | 'PUT';
  endpointHost: string;
  bucket: string;
  objectKey: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  expiresInSeconds?: number;
}): string {
  const expires = Math.max(30, Math.min(3600, Math.floor(opts.expiresInSeconds ?? 300)));
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${opts.region}/s3/aws4_request`;

  const encodedKey = opts.objectKey
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const canonicalUri = `/${encodeURIComponent(opts.bucket)}/${encodedKey}`;

  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${opts.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': 'host',
  };

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
    .join('&');

  const canonicalHeaders = `host:${opts.endpointHost}\n`;
  const canonicalRequest = [
    opts.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const hashedRequest = crypto.createHash('sha256').update(canonicalRequest).digest('hex');
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    hashedRequest,
  ].join('\n');

  const hmac = (key: Buffer | string, data: string) =>
    crypto.createHmac('sha256', key).update(data).digest();
  const kDate = hmac(`AWS4${opts.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, opts.region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return `https://${opts.endpointHost}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function resolvePublicAssetRuntimeUrl(asset: ExternalAssetDescriptor): string {
  const status = getExternalStorageStatus();
  const versionSuffix = `?v=${encodeURIComponent(asset.version)}`;
  if (!asset.inExternalDir && asset.publicUrlFallback) {
    if (status.cdnBaseUrl) {
      return `${status.cdnBaseUrl}/${asset.key.replace(/^\/+/, '')}${versionSuffix}`;
    }
    return `${asset.publicUrlFallback}${versionSuffix}`;
  }
  if (status.cdnBaseUrl) {
    return `${status.cdnBaseUrl}/${asset.key.replace(/^\/+/, '')}${versionSuffix}`;
  }
  return `/api/assets/public/${asset.key.replace(/^\/+/, '')}${versionSuffix}`;
}

export function resolvePublicAssetDiskPath(requestKey: string): {
  descriptor: ExternalAssetDescriptor | null;
  absPath: string | null;
} {
  const decoded = decodeURIComponent(requestKey || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!decoded || decoded.includes('..') || decoded.includes('\0')) {
    return { descriptor: null, absPath: null };
  }
  const descriptor = getExternalAssetByKey(decoded) || null;
  if (!descriptor || descriptor.access !== 'public' || !descriptor.inExternalDir) {
    return { descriptor: null, absPath: null };
  }
  const resolved = path.resolve(EXTERNAL_ASSETS_ROOT, descriptor.key);
  if (!resolved.startsWith(EXTERNAL_ASSETS_ROOT + path.sep) || !fs.existsSync(resolved)) {
    return { descriptor: null, absPath: null };
  }
  return { descriptor, absPath: resolved };
}

export function buildPublicAssetManifestPayload() {
  const status = getExternalStorageStatus();
  const assets = Object.fromEntries(
    Object.values(EXTERNAL_ASSET_CATALOG).map((entry) => [
      entry.id,
      {
        ...entry,
        url: resolvePublicAssetRuntimeUrl(entry),
      },
    ])
  );
  return {
    ok: true,
    version: status.publicAssetsCount ? Object.values(EXTERNAL_ASSET_CATALOG)[0].version : '2026.12.1',
    provider: status.activeProvider,
    cdnBaseUrl: status.cdnBaseUrl,
    externalCdnConfigured: status.externalCdnConfigured,
    assets,
  };
}

function readPrivateIndex(): PrivateAssetRecord[] {
  try {
    if (!fs.existsSync(PRIVATE_INDEX_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(PRIVATE_INDEX_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as PrivateAssetRecord[]) : [];
  } catch {
    return [];
  }
}

function writePrivateIndex(records: PrivateAssetRecord[]): void {
  fs.mkdirSync(EXTERNAL_PRIVATE_DIR, { recursive: true });
  const tmp = `${PRIVATE_INDEX_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmp, PRIVATE_INDEX_FILE);
}

export function validatePrivateAssetUpload(params: {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): { ok: true; safeExt: string; normalizedMime: string; safeDisplayName: string } | { ok: false; status: number; error: string } {
  const rawName = path.basename(String(params.originalName || 'file')).replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  const ext = path.extname(rawName).toLowerCase();
  const normalizedMime = String(params.mimeType || '').split(';')[0].trim().toLowerCase();

  if (!params.buffer || params.buffer.length === 0) {
    return { ok: false, status: 400, error: 'Uploaded file is empty.' };
  }
  if (params.buffer.length > MAX_PRIVATE_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: `File exceeds the ${Math.round(MAX_PRIVATE_UPLOAD_BYTES / (1024 * 1024))} MB limit.` };
  }
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, status: 400, error: 'File extension is blocked for security reasons.' };
  }
  const allowedExts = ALLOWED_PRIVATE_UPLOAD_MIMES[normalizedMime];
  if (!allowedExts || !allowedExts.includes(ext)) {
    return {
      ok: false,
      status: 400,
      error: `MIME type (${normalizedMime || 'unknown'}) does not match an allowed extension (${ext}).`,
    };
  }
  return {
    ok: true,
    safeExt: ext,
    normalizedMime,
    safeDisplayName: rawName || `asset${ext}`,
  };
}

export function savePrivateAssetRecord(params: {
  ownerUid: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): PrivateAssetRecord {
  const validation = validatePrivateAssetUpload(params);
  if (!validation.ok) {
    const err = new Error(validation.error) as Error & { statusCode?: number };
    err.statusCode = validation.status;
    throw err;
  }

  const id = `pa_${crypto.randomBytes(12).toString('hex')}`;
  const storedFileName = `${id}${validation.safeExt}`;
  const absTarget = path.resolve(EXTERNAL_PRIVATE_DIR, storedFileName);
  if (!absTarget.startsWith(EXTERNAL_PRIVATE_DIR + path.sep)) {
    throw new Error('Resolved private storage path escaped confinement directory.');
  }

  fs.mkdirSync(EXTERNAL_PRIVATE_DIR, { recursive: true });
  fs.writeFileSync(absTarget, params.buffer);

  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const record: PrivateAssetRecord = {
    id,
    ownerUid: params.ownerUid,
    storedFileName,
    originalName: validation.safeDisplayName,
    mimeType: validation.normalizedMime,
    sizeBytes: params.buffer.length,
    sha256,
    provider: 'local',
    createdAt: Date.now(),
  };

  const existing = readPrivateIndex();
  existing.unshift(record);
  writePrivateIndex(existing.slice(0, 500));
  return record;
}

export function listPrivateAssetsForOwner(ownerUid: string): PrivateAssetRecord[] {
  return readPrivateIndex().filter((r) => r.ownerUid === ownerUid);
}

export function getPrivateAssetById(id: string): PrivateAssetRecord | undefined {
  if (!/^pa_[a-f0-9]{16,32}$/i.test(id)) return undefined;
  return readPrivateIndex().find((r) => r.id === id);
}

export function deletePrivateAssetForOwner(id: string, ownerUid: string): { ok: true } | { ok: false; status: number; error: string } {
  const index = readPrivateIndex();
  const target = index.find((r) => r.id === id);
  if (!target) return { ok: false, status: 404, error: 'Private asset not found.' };
  if (target.ownerUid !== ownerUid) {
    return { ok: false, status: 403, error: 'You do not have permission to delete this asset.' };
  }
  const absFile = path.resolve(EXTERNAL_PRIVATE_DIR, target.storedFileName);
  if (absFile.startsWith(EXTERNAL_PRIVATE_DIR + path.sep) && fs.existsSync(absFile)) {
    fs.unlinkSync(absFile);
  }
  writePrivateIndex(index.filter((r) => r.id !== id));
  return { ok: true };
}

export function createPrivateSignedDownloadUrl(params: {
  record: PrivateAssetRecord;
  expiresInSeconds?: number;
}): { url: string; expiresAt: number } {
  const ttlSec = Math.max(60, Math.min(900, Math.floor(params.expiresInSeconds ?? 300)));
  const expiresAt = Date.now() + ttlSec * 1000;
  const { secret } = getSigningSecret();
  const payload = `${params.record.id}:${params.record.ownerUid}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const url = `/api/assets/private/file/${encodeURIComponent(params.record.id)}?uid=${encodeURIComponent(
    params.record.ownerUid
  )}&exp=${expiresAt}&sig=${sig}`;
  return { url, expiresAt };
}

export function verifyPrivateSignedDownloadParams(params: {
  id: string;
  uid: string;
  exp: string;
  sig: string;
}): { ok: true; record: PrivateAssetRecord; filePath: string } | { ok: false; status: number; error: string } {
  const expMs = Number(params.exp);
  if (!params.id || !params.uid || !params.sig || !Number.isFinite(expMs)) {
    return { ok: false, status: 403, error: 'Invalid signed asset parameters.' };
  }
  if (Date.now() > expMs) {
    return { ok: false, status: 403, error: 'Signed asset URL has expired.' };
  }

  const record = getPrivateAssetById(params.id);
  if (!record || record.ownerUid !== params.uid) {
    return { ok: false, status: 403, error: 'Access denied for requested private asset.' };
  }

  const { secret } = getSigningSecret();
  const payload = `${record.id}:${record.ownerUid}:${expMs}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const gotBuf = Buffer.from(String(params.sig), 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (gotBuf.length !== expBuf.length || !crypto.timingSafeEqual(gotBuf, expBuf)) {
    return { ok: false, status: 403, error: 'Signed asset signature mismatch.' };
  }

  const absFile = path.resolve(EXTERNAL_PRIVATE_DIR, record.storedFileName);
  if (!absFile.startsWith(EXTERNAL_PRIVATE_DIR + path.sep) || !fs.existsSync(absFile)) {
    return { ok: false, status: 404, error: 'Private asset file is no longer available on disk.' };
  }
  return { ok: true, record, filePath: absFile };
}
