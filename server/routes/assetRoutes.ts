import fs from 'node:fs';
import type { Express, RequestHandler } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import {
  buildPublicAssetManifestPayload,
  createPrivateSignedDownloadUrl,
  deletePrivateAssetForOwner,
  getExternalStorageStatus,
  getPrivateAssetById,
  listPrivateAssetsForOwner,
  MAX_PRIVATE_UPLOAD_BYTES,
  resolvePublicAssetDiskPath,
  savePrivateAssetRecord,
  verifyPrivateSignedDownloadParams,
} from '../assetStorageService.ts';

export function mountAssetRoutes(
  app: Express,
  deps: { mediaLimiter: RequestHandler }
): void {
  const { mediaLimiter } = deps;

  const privateAssetUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_PRIVATE_UPLOAD_BYTES,
    },
  });

  app.get('/api/assets/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      ...getExternalStorageStatus(),
    });
  });

  app.get('/api/assets/manifest', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json(buildPublicAssetManifestPayload());
  });

  app.get('/api/assets/public/*', (req, res) => {
    try {
      const requestedKey = String((req.params as Record<string, string>)[0] || '');
      if (!requestedKey || requestedKey.includes('..') || requestedKey.includes('\0')) {
        return res.status(400).json({ ok: false, error: 'Invalid asset path.' });
      }
      const { descriptor, absPath } = resolvePublicAssetDiskPath(requestedKey);
      if (!descriptor || !absPath) {
        return res.status(404).json({ ok: false, error: 'External public asset not found.' });
      }
      const stat = fs.statSync(absPath);
      const etag = `"apex-${descriptor.version}-${stat.size}-${Math.floor(stat.mtimeMs)}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', descriptor.cacheControl);
      res.setHeader('Content-Type', descriptor.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
      }
      res.setHeader('Content-Length', String(stat.size));
      return fs.createReadStream(absPath).pipe(res);
    } catch {
      return res.status(400).json({ ok: false, error: 'Unable to serve external asset.' });
    }
  });

  app.post(
    '/api/assets/private/upload',
    mediaLimiter,
    requireAuth,
    (req, res, next) => {
      privateAssetUpload.single('file')(req, res, (err) => {
        if (err) {
          const isSize =
            typeof err === 'object' &&
            err !== null &&
            'code' in err &&
            (err as { code?: string }).code === 'LIMIT_FILE_SIZE';
          return res.status(isSize ? 413 : 400).json({
            ok: false,
            error: isSize
              ? `File exceeds the ${Math.round(MAX_PRIVATE_UPLOAD_BYTES / (1024 * 1024))} MB limit.`
              : err instanceof Error
                ? err.message
                : 'Private asset upload rejected.',
          });
        }
        next();
      });
    },
    (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const file = req.file;
        if (!file) {
          return res.status(400).json({ ok: false, error: 'Please select a file to upload.' });
        }
        const record = savePrivateAssetRecord({
          ownerUid: actor.uid,
          originalName: file.originalname || 'file',
          mimeType: file.mimetype || 'application/octet-stream',
          buffer: file.buffer,
        });
        const signed = createPrivateSignedDownloadUrl({ record, expiresInSeconds: 300 });
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(201).json({
          ok: true,
          asset: {
            id: record.id,
            originalName: record.originalName,
            mimeType: record.mimeType,
            sizeBytes: record.sizeBytes,
            sha256: record.sha256,
            createdAt: record.createdAt,
          },
          signedUrl: signed.url,
          expiresAt: signed.expiresAt,
        });
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode) || 400
            : 400;
        return res.status(statusCode).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Private upload failed.',
        });
      }
    }
  );

  app.get('/api/assets/private/list', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const records = listPrivateAssetsForOwner(actor.uid).map((r) => ({
      id: r.id,
      originalName: r.originalName,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      createdAt: r.createdAt,
    }));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ ok: true, assets: records });
  });

  app.get('/api/assets/private/signed-url', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const id = String(req.query.id || '').trim();
    const ttl = Number(req.query.ttl || 300);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'Missing private asset id.' });
    }
    const record = getPrivateAssetById(id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'Private asset not found.' });
    }
    if (record.ownerUid !== actor.uid) {
      return res.status(403).json({ ok: false, error: 'You do not have permission to access this private asset.' });
    }
    const signed = createPrivateSignedDownloadUrl({
      record,
      expiresInSeconds: Number.isFinite(ttl) ? ttl : 300,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({
      ok: true,
      id: record.id,
      signedUrl: signed.url,
      expiresAt: signed.expiresAt,
    });
  });

  app.delete('/api/assets/private/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const result = deletePrivateAssetForOwner(String(req.params.id || ''), actor.uid);
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true });
  });

  app.get('/api/assets/private/file/:id', (req, res) => {
    const result = verifyPrivateSignedDownloadParams({
      id: String(req.params.id || ''),
      uid: String(req.query.uid || ''),
      exp: String(req.query.exp || ''),
      sig: String(req.query.sig || ''),
    });
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    const stat = fs.statSync(result.filePath);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', result.record.mimeType);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.record.originalName.replace(/["\\\r\n]/g, '_')}"`
    );
    return fs.createReadStream(result.filePath).pipe(res);
  });
}
