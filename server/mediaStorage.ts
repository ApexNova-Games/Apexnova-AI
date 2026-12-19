import fs from 'node:fs';
import path from 'node:path';
import { asc, eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { uploadedMediaAssets, uploadedMediaChunks } from '../src/db/schema.ts';

const PERSIST_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB slices for clean Postgres bytea writes
const activeHydrations = new Map<string, Promise<boolean>>();

function isSafeMediaFilename(name: string): boolean {
  return Boolean(name) && /^[a-z0-9\-_]+\.[a-z0-9]+$/i.test(name);
}

/**
 * Persists a finalized uploaded media file into Cloud SQL PostgreSQL (chunked bytea)
 * so videos, images, thumbnails, and audio survive ephemeral container restarts.
 */
export async function persistUploadedMediaFile(params: {
  filename: string;
  ownerUid: string;
  originalName: string;
  mimeType: string;
  mediaType: string;
  filePath: string;
}): Promise<boolean> {
  if (!isSafeMediaFilename(params.filename) || !fs.existsSync(params.filePath)) {
    return false;
  }

  try {
    const stat = fs.statSync(params.filePath);
    if (!stat.isFile() || stat.size <= 0) return false;

    const totalChunks = Math.max(1, Math.ceil(stat.size / PERSIST_CHUNK_BYTES));

    await db
      .insert(uploadedMediaAssets)
      .values({
        filename: params.filename,
        ownerUid: params.ownerUid.slice(0, 128),
        originalName: params.originalName.slice(0, 180),
        mimeType: params.mimeType.slice(0, 120),
        mediaType: params.mediaType.slice(0, 32),
        sizeBytes: stat.size,
        chunkCount: totalChunks,
      })
      .onConflictDoUpdate({
        target: uploadedMediaAssets.filename,
        set: {
          ownerUid: params.ownerUid.slice(0, 128),
          originalName: params.originalName.slice(0, 180),
          mimeType: params.mimeType.slice(0, 120),
          mediaType: params.mediaType.slice(0, 32),
          sizeBytes: stat.size,
          chunkCount: totalChunks,
        },
      });

    await db
      .delete(uploadedMediaChunks)
      .where(eq(uploadedMediaChunks.filename, params.filename));

    const fd = fs.openSync(params.filePath, 'r');
    try {
      let chunkIndex = 0;
      let offset = 0;
      while (offset < stat.size) {
        const readLen = Math.min(PERSIST_CHUNK_BYTES, stat.size - offset);
        const buf = Buffer.allocUnsafe(readLen);
        const bytesRead = fs.readSync(fd, buf, 0, readLen, offset);
        if (bytesRead <= 0) break;
        const slice = bytesRead === readLen ? buf : buf.subarray(0, bytesRead);
        await db.insert(uploadedMediaChunks).values({
          filename: params.filename,
          chunkIndex,
          data: slice,
        });
        offset += bytesRead;
        chunkIndex += 1;
      }
    } finally {
      fs.closeSync(fd);
    }

    return true;
  } catch (err) {
    console.warn(
      '[MediaStorage] Failed to persist uploaded media to Cloud SQL:',
      err instanceof Error ? err.message : String(err)
    );
    return false;
  }
}

/**
 * Restores an uploaded media file from Cloud SQL PostgreSQL back into local cache
 * when ephemeral container disk no longer contains the file.
 */
export async function hydrateUploadedMediaFile(
  filename: string,
  targetFilePath: string,
  uploadsRootDir: string
): Promise<boolean> {
  if (!isSafeMediaFilename(filename)) return false;

  const resolvedRoot = path.resolve(uploadsRootDir);
  const resolvedTarget = path.resolve(targetFilePath);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return false;
  }
  if (fs.existsSync(resolvedTarget)) {
    return true;
  }

  const pending = activeHydrations.get(filename);
  if (pending) {
    return pending;
  }

  const job = (async () => {
    try {
      const [asset] = await db
        .select()
        .from(uploadedMediaAssets)
        .where(eq(uploadedMediaAssets.filename, filename))
        .limit(1);
      if (!asset) return false;

      const chunks = await db
        .select({
          chunkIndex: uploadedMediaChunks.chunkIndex,
          data: uploadedMediaChunks.data,
        })
        .from(uploadedMediaChunks)
        .where(eq(uploadedMediaChunks.filename, filename))
        .orderBy(asc(uploadedMediaChunks.chunkIndex));

      if (chunks.length === 0) return false;

      fs.mkdirSync(resolvedRoot, { recursive: true });
      const tmpPath = path.resolve(
        resolvedRoot,
        `.restore-${filename}-${process.pid}-${Date.now()}.tmp`
      );
      if (!tmpPath.startsWith(resolvedRoot + path.sep)) {
        return false;
      }

      const fd = fs.openSync(tmpPath, 'w');
      try {
        for (const chunk of chunks) {
          const buf = Buffer.isBuffer(chunk.data)
            ? chunk.data
            : Buffer.from(chunk.data as Uint8Array);
          fs.writeSync(fd, buf);
        }
      } catch (err) {
        fs.closeSync(fd);
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          // ignore
        }
        throw err;
      }
      fs.closeSync(fd);

      fs.renameSync(tmpPath, resolvedTarget);
      return true;
    } catch (err) {
      console.warn(
        '[MediaStorage] Failed to hydrate uploaded media from Cloud SQL:',
        err instanceof Error ? err.message : String(err)
      );
      return false;
    } finally {
      activeHydrations.delete(filename);
    }
  })();

  activeHydrations.set(filename, job);
  return job;
}

export async function hasPersistedMediaAsset(filename: string): Promise<boolean> {
  if (!isSafeMediaFilename(filename)) return false;
  try {
    const [row] = await db
      .select({ filename: uploadedMediaAssets.filename })
      .from(uploadedMediaAssets)
      .where(eq(uploadedMediaAssets.filename, filename))
      .limit(1);
    return Boolean(row);
  } catch {
    return false;
  }
}
