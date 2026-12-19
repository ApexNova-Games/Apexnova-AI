import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type RequestHandler } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import { createRateLimiter } from '../rateLimiter.ts';
import { hydrateUploadedMediaFile, persistUploadedMediaFile } from '../mediaStorage.ts';

export interface MountMediaUploadRoutesDeps {
  rootDir: string;
  mediaLimiter: RequestHandler;
}

export const ALLOWED_MEDIA_EXTS = new Set([
  '.mp4',
  '.webm',
  '.mov',
  '.m4v',
  '.mkv',
  '.avi',
  '.ogg',
  '.ogv',
  '.mp3',
  '.wav',
  '.m4a',
  '.aac',
  '.flac',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.avif',
  '.bmp',
  '.ico',
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.zip',
]);

export const BLOCKED_MEDIA_MIMES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
]);

const CONTENT_TYPE_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.ogg': 'audio/ogg',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.zip': 'application/zip',
};

export function mountMediaUploadRoutes(app: Express, deps: MountMediaUploadRoutesDeps): void {
  const { rootDir, mediaLimiter } = deps;
  const uploadsDir = path.resolve(rootDir, 'data/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const mediaDiskStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_MEDIA_EXTS.has(rawExt) ? rawExt : '.txt';
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      cb(null, `${id}${safeExt}`);
    },
  });

  const mediaUpload = multer({
    storage: mediaDiskStorage,
    limits: {
      fileSize: 150 * 1024 * 1024, // 150 MB validated video/media cap
    },
    fileFilter: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const mime = (file.mimetype || '').toLowerCase();
      if (BLOCKED_MEDIA_MIMES.has(mime) || (rawExt && !ALLOWED_MEDIA_EXTS.has(rawExt))) {
        cb(
          new Error(
            'Unsupported or unsafe file type. Allowed: images, audio, video, PDF, TXT, MD, CSV, JSON, ZIP (max 150 MB).'
          )
        );
        return;
      }
      cb(null, true);
    },
  });

  app.post(
    '/api/uploads/media',
    mediaLimiter,
    requireAuth,
    (req, res, next) => {
      mediaUpload.single('file')(req, res, (err) => {
        if (err) {
          const isSizeErr =
            typeof err === 'object' &&
            err !== null &&
            'code' in err &&
            (err as { code?: string }).code === 'LIMIT_FILE_SIZE';
          const msg = isSizeErr
            ? 'File is too large. Maximum upload size is 150 MB.'
            : err instanceof Error
              ? err.message
              : 'File upload rejected.';
          return res.status(isSizeErr ? 413 : 400).json({ error: msg });
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const uploaded = req.file;
        if (!uploaded) {
          return res.status(400).json({ error: 'Please select a file to upload.' });
        }
        const mime = (uploaded.mimetype || 'application/octet-stream').toLowerCase();
        const mediaType: 'image' | 'video' | 'audio' | 'file' = mime.startsWith('image/')
          ? 'image'
          : mime.startsWith('video/')
            ? 'video'
            : mime.startsWith('audio/')
              ? 'audio'
              : 'file';

        const persistedToDatabase = await persistUploadedMediaFile({
          filename: uploaded.filename,
          ownerUid: actor.uid,
          originalName: (uploaded.originalname || uploaded.filename).slice(0, 180),
          mimeType: mime,
          mediaType,
          filePath: uploaded.path,
        });

        return res.status(201).json({
          ok: true,
          url: `/api/uploads/media/${encodeURIComponent(uploaded.filename)}`,
          filename: uploaded.filename,
          originalName: (uploaded.originalname || uploaded.filename).slice(0, 180),
          mimeType: mime,
          mediaType,
          sizeBytes: uploaded.size,
          persistedToDatabase,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Media upload failed.',
        });
      }
    }
  );

  const uploadChunkLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 240,
    label: 'Media upload chunks',
  });
  const chunkUploadsRoot = path.join(uploadsDir, '.chunks');
  if (!fs.existsSync(chunkUploadsRoot)) {
    fs.mkdirSync(chunkUploadsRoot, { recursive: true });
  }
  const MEDIA_CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB chunks safely stay far below Cloud Run 32 MiB limit
  const MAX_CHUNKED_MEDIA_BYTES = 150 * 1024 * 1024; // 150 MB max

  app.post(
    '/api/uploads/media/chunk/init',
    uploadChunkLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const rawFilename = String(req.body?.filename || 'upload.bin').trim();
        const rawExt = path.extname(rawFilename).toLowerCase();
        const mime = String(req.body?.mimeType || 'application/octet-stream').toLowerCase();
        const sizeBytes = Number(req.body?.sizeBytes || 0);
        const totalChunks = Number(req.body?.totalChunks || 0);

        if (BLOCKED_MEDIA_MIMES.has(mime) || (rawExt && !ALLOWED_MEDIA_EXTS.has(rawExt))) {
          return res.status(400).json({
            error:
              'Unsupported or unsafe file type. Allowed: images, audio, video, PDF, TXT, MD, CSV, JSON, ZIP (max 150 MB).',
          });
        }
        if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_CHUNKED_MEDIA_BYTES) {
          return res.status(413).json({
            error: 'File is too large or empty. Maximum upload size is 150 MB.',
          });
        }
        if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 80) {
          return res.status(400).json({ error: 'Invalid chunk count for media upload.' });
        }

        // Cleanup stale abandoned chunk sessions older than 2 hours
        try {
          const entries = fs.readdirSync(chunkUploadsRoot);
          const cutoff = Date.now() - 2 * 60 * 60 * 1000;
          for (const entry of entries) {
            const dir = path.join(chunkUploadsRoot, entry);
            const stat = fs.statSync(dir);
            if (stat.isDirectory() && stat.mtimeMs < cutoff) {
              fs.rmSync(dir, { recursive: true, force: true });
            }
          }
        } catch {
          // ignore cleanup failure
        }

        const safeExt = ALLOWED_MEDIA_EXTS.has(rawExt) ? rawExt : '.bin';
        const uploadId = `up_${Date.now().toString(36)}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
        const sessionDir = path.join(chunkUploadsRoot, uploadId);
        fs.mkdirSync(sessionDir, { recursive: true });
        fs.writeFileSync(
          path.join(sessionDir, 'meta.json'),
          JSON.stringify({
            uid: actor.uid,
            originalName: rawFilename.slice(0, 180),
            safeExt,
            mimeType: mime,
            sizeBytes,
            totalChunks,
            createdAt: Date.now(),
          })
        );

        return res.json({
          ok: true,
          uploadId,
          chunkSize: MEDIA_CHUNK_SIZE,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not initialize chunked upload.',
        });
      }
    }
  );

  app.post(
    '/api/uploads/media/chunk/:uploadId/:chunkIndex',
    uploadChunkLimiter,
    requireAuth,
    express.raw({ type: '*/*', limit: '8mb' }),
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const uploadId = String(req.params.uploadId || '').trim();
        const chunkIndex = Number(req.params.chunkIndex);
        if (!/^up_[a-z0-9_]+$/i.test(uploadId)) {
          return res.status(400).json({ error: 'Invalid upload session ID.' });
        }
        const sessionDir = path.resolve(chunkUploadsRoot, uploadId);
        const metaPath = path.join(sessionDir, 'meta.json');
        if (!sessionDir.startsWith(chunkUploadsRoot + path.sep) || !fs.existsSync(metaPath)) {
          return res.status(404).json({ error: 'Upload session not found or expired.' });
        }
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
          uid: string;
          totalChunks: number;
        };
        if (meta.uid !== actor.uid) {
          return res.status(403).json({ error: 'Unauthorized upload session.' });
        }
        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
          return res.status(400).json({ error: 'Invalid chunk index.' });
        }
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'Empty chunk payload.' });
        }
        const chunkFile = path.join(sessionDir, `chunk_${String(chunkIndex).padStart(4, '0')}`);
        fs.writeFileSync(chunkFile, req.body);
        return res.json({ ok: true, chunkIndex, bytesReceived: req.body.length });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Chunk upload failed.',
        });
      }
    }
  );

  app.post(
    '/api/uploads/media/chunk/:uploadId/complete',
    uploadChunkLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const uploadId = String(req.params.uploadId || '').trim();
        if (!/^up_[a-z0-9_]+$/i.test(uploadId)) {
          return res.status(400).json({ error: 'Invalid upload session ID.' });
        }
        const sessionDir = path.resolve(chunkUploadsRoot, uploadId);
        const metaPath = path.join(sessionDir, 'meta.json');
        if (!sessionDir.startsWith(chunkUploadsRoot + path.sep) || !fs.existsSync(metaPath)) {
          return res.status(404).json({ error: 'Upload session not found or expired.' });
        }
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
          uid: string;
          originalName: string;
          safeExt: string;
          mimeType: string;
          sizeBytes: number;
          totalChunks: number;
        };
        if (meta.uid !== actor.uid) {
          return res.status(403).json({ error: 'Unauthorized upload session.' });
        }

        const safeExt = ALLOWED_MEDIA_EXTS.has(meta.safeExt) ? meta.safeExt : '.mp4';
        const finalFilename = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${safeExt}`;
        const finalPath = path.resolve(uploadsDir, finalFilename);

        let totalWritten = 0;
        const fd = fs.openSync(finalPath, 'w');
        try {
          for (let i = 0; i < meta.totalChunks; i++) {
            const chunkPath = path.join(sessionDir, `chunk_${String(i).padStart(4, '0')}`);
            if (!fs.existsSync(chunkPath)) {
              throw new Error(`Missing upload chunk ${i + 1}/${meta.totalChunks}. Please retry upload.`);
            }
            const buf = fs.readFileSync(chunkPath);
            totalWritten += buf.length;
            if (totalWritten > MAX_CHUNKED_MEDIA_BYTES) {
              throw new Error('File exceeds maximum allowed size of 150 MB.');
            }
            fs.writeSync(fd, buf);
          }
        } catch (err) {
          fs.closeSync(fd);
          try {
            if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
          } catch {
            // ignore
          }
          throw err;
        }
        fs.closeSync(fd);

        try {
          fs.rmSync(sessionDir, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }

        const mime = (meta.mimeType || 'application/octet-stream').toLowerCase();
        const mediaType: 'image' | 'video' | 'audio' | 'file' = mime.startsWith('image/')
          ? 'image'
          : mime.startsWith('video/')
            ? 'video'
            : mime.startsWith('audio/')
              ? 'audio'
              : 'file';

        const persistedToDatabase = await persistUploadedMediaFile({
          filename: finalFilename,
          ownerUid: actor.uid,
          originalName: meta.originalName,
          mimeType: mime,
          mediaType,
          filePath: finalPath,
        });

        return res.status(201).json({
          ok: true,
          url: `/api/uploads/media/${encodeURIComponent(finalFilename)}`,
          filename: finalFilename,
          originalName: meta.originalName,
          mimeType: mime,
          mediaType,
          sizeBytes: totalWritten,
          persistedToDatabase,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to finalize chunked media upload.',
        });
      }
    }
  );

  app.get('/api/uploads/media/:filename', async (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName || !/^[a-z0-9\-_]+\.[a-z0-9]+$/i.test(safeName)) {
      return res.status(400).json({ error: 'Invalid media filename.' });
    }
    const ext = path.extname(safeName).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return res.status(403).json({ error: 'File type is not allowed.' });
    }

    let filePath = path.resolve(uploadsDir, safeName);
    if (!filePath.startsWith(uploadsDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid media path.' });
    }

    if (!fs.existsSync(filePath)) {
      // Auto-hydrate from Cloud SQL PostgreSQL if ephemeral container restarted
      const hydrated = await hydrateUploadedMediaFile(safeName, filePath, uploadsDir);
      if (!hydrated || !fs.existsSync(filePath)) {
        // Resilient fallback for official ApexNova Studio icon assets
        const bundledIcon = path.resolve(
          rootDir,
          'public/assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png'
        );
        if (
          (safeName === 'mx4vp297-44i357sw.png' || safeName === 'mx4vpnt0-jn4qtkix.png') &&
          fs.existsSync(bundledIcon)
        ) {
          filePath = bundledIcon;
        } else {
          return res.status(404).json({ error: 'Media file not found.' });
        }
      }
    }

    const stat = fs.statSync(filePath);
    const contentType = CONTENT_TYPE_MAP[ext] || 'application/octet-stream';
    const inlineSafe =
      contentType.startsWith('image/') ||
      contentType.startsWith('video/') ||
      contentType.startsWith('audio/');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (!inlineSafe) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (isNaN(start) || isNaN(end) || start > end || end >= stat.size) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
        return res.end();
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      res.setHeader('Content-Type', contentType);
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Type', contentType);
    return fs.createReadStream(filePath).pipe(res);
  });
}
