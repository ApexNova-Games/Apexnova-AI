#!/usr/bin/env node
/**
 * ApexNova AI — External Object Storage Sync Utility
 * Syncs `external-assets/` to Cloudflare R2 or Amazon S3 when credentials are provided in `.env`,
 * setting immutable Cache-Control headers and exact Content-Type per asset.
 * When credentials are not configured, exits with an honest, explicit setup summary.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const EXTERNAL_DIR = path.join(ROOT, 'external-assets');

function loadEnvLocal() {
  for (const fname of ['.env', '.env.local']) {
    const abs = path.join(ROOT, fname);
    if (!fs.existsSync(abs)) continue;
    const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      if (process.env[m[1]] !== undefined) continue;
      const val = m[2].replace(/^['"]|['"]$/g, '').trim();
      process.env[m[1]] = val;
    }
  }
}

function walkPublicAssets(dir, baseDir = dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (rel === 'private' || rel.startsWith('private/')) continue;
    if (ent.isDirectory()) {
      files.push(...walkPublicAssets(full, baseDir));
    } else if (ent.isFile()) {
      const ext = path.extname(ent.name).toLowerCase();
      const mimeType =
        ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : ext === '.json'
                ? 'application/json; charset=utf-8'
                : 'application/octet-stream';
      const buf = fs.readFileSync(full);
      files.push({
        key: rel,
        absPath: full,
        mimeType,
        size: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        cacheControl: rel.startsWith('images/')
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=86400',
      });
    }
  }
  return files;
}

function signS3PutHeaders({ host, bucket, key, region, accessKeyId, secretAccessKey, contentType, payloadSha256 }) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const encodedKey = key
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodedKey}`;
  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadSha256}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = ['PUT', canonicalUri, '', canonicalHeaders, signedHeaders, payloadSha256].join('\n');
  const reqHash = crypto.createHash('sha256').update(canonicalRequest).digest('hex');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, reqHash].join('\n');

  const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const sig = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadSha256,
      'x-amz-date': amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`,
    },
  };
}

async function main() {
  loadEnvLocal();
  const assets = walkPublicAssets(EXTERNAL_DIR);
  const totalKb = (assets.reduce((s, a) => s + a.size, 0) / 1024).toFixed(1);
  console.log(`=== ApexNova AI External Asset Sync ===`);
  console.log(`Discovered ${assets.length} public external assets (${totalKb} KB) in external-assets/\n`);

  const hasR2 =
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET;
  const hasS3 =
    process.env.S3_REGION &&
    process.env.S3_BUCKET &&
    process.env.S3_ACCESS_KEY_ID &&
    process.env.S3_SECRET_ACCESS_KEY;

  if (!hasR2 && !hasS3) {
    console.log('No live Cloudflare R2 or Amazon S3 upload credentials configured.');
    console.log('Missing environment variables for Cloudflare R2 (recommended zero-egress CDN):');
    console.log('  - R2_ACCOUNT_ID');
    console.log('  - R2_ACCESS_KEY_ID');
    console.log('  - R2_SECRET_ACCESS_KEY');
    console.log('  - R2_BUCKET');
    console.log('  - ASSET_CDN_BASE_URL (e.g. https://cdn.yourdomain.com)');
    console.log('\nRuntime currently serves all external-assets/* via /api/assets/public/* fallback cleanly.');
    process.exit(0);
  }

  const host = hasR2
    ? `${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`
    : `s3.${process.env.S3_REGION.trim()}.amazonaws.com`;
  const bucket = (hasR2 ? process.env.R2_BUCKET : process.env.S3_BUCKET).trim();
  const region = hasR2 ? 'auto' : process.env.S3_REGION.trim();
  const accessKeyId = (hasR2 ? process.env.R2_ACCESS_KEY_ID : process.env.S3_ACCESS_KEY_ID).trim();
  const secretAccessKey = (hasR2 ? process.env.R2_SECRET_ACCESS_KEY : process.env.S3_SECRET_ACCESS_KEY).trim();

  let uploaded = 0;
  for (const asset of assets) {
    const body = fs.readFileSync(asset.absPath);
    const signed = signS3PutHeaders({
      host,
      bucket,
      key: asset.key,
      region,
      accessKeyId,
      secretAccessKey,
      contentType: asset.mimeType,
      payloadSha256: asset.sha256,
    });
    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: {
        ...signed.headers,
        'Cache-Control': asset.cacheControl,
      },
      body,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Upload failed for ${asset.key} (${res.status}): ${txt.slice(0, 200)}`);
    }
    uploaded += 1;
    console.log(`  [UPLOADED] ${asset.key} (${(asset.size / 1024).toFixed(1)} KB)`);
  }
  console.log(`\nSuccessfully synced ${uploaded} assets to ${bucket}.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
