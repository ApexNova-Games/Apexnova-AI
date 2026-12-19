import type { Express, RequestHandler } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { publishedPages } from '../../src/db/schema.ts';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import { screenStudioContentSafety } from '../studioSafety.ts';

export const RESERVED_PUBLISH_SLUGS = new Set([
  'app',
  'api',
  'tube',
  'apexnova-tube',
  'apexnovatube',
  'videos',
  'video',
  'watch',
  'studio',
  'studio-feed',
  'pricing',
  'shop',
  'plans',
  'billing',
  'settings',
  'profile',
  'login',
  'signup',
  'auth',
  'admin',
  'owner',
  'privacy',
  'terms',
  'contact',
  'about',
  'features',
  'insights',
  'assets',
  'share',
  'channel',
  'channels',
  'gamepilot',
  'library',
  'news',
  'offline',
  'tutorial',
  'feedback',
  'files',
  'projects',
  'search',
  'help',
  'docs',
  'support',
  'home',
  'website',
  'ws',
  'health',
  'delete-account',
  'delete-data',
  'robots',
  'sitemap',
  'manifest',
  'favicon',
  'sw',
  'p',
  'c',
]);

export const VALID_PUBLISH_KINDS = new Set([
  'website',
  'game',
  'video',
  'image',
  'audio',
  'document',
  'code',
  'prompt',
]);

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
const MAX_HTML_BYTES = 1_500_000;

export function normalizeSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function validatePublishSlug(raw: string): { ok: true; slug: string } | { ok: false; error: string } {
  const slug = normalizeSlug(raw);
  if (!slug || slug.length < 3) {
    return { ok: false, error: 'URL slug must be at least 3 characters (letters, numbers, or hyphens).' };
  }
  if (!SLUG_REGEX.test(slug)) {
    return {
      ok: false,
      error: 'URL slug may only contain lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen.',
    };
  }
  if (RESERVED_PUBLISH_SLUGS.has(slug)) {
    return { ok: false, error: `/${slug} is reserved by ApexNova. Please choose another link name.` };
  }
  return { ok: true, slug };
}

function isSafeExternalOrLocalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/assets/')) return trimmed.slice(0, 400);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 600);
    }
    return null;
  } catch {
    return null;
  }
}

export interface MountPublishedPageRoutesDeps {
  socialLimiter: RequestHandler;
}

export function mountPublishedPageRoutes(
  app: Express,
  deps: MountPublishedPageRoutesDeps
): void {
  const { socialLimiter } = deps;

  // Check if a custom slug is valid & available
  app.get('/api/publish/check/:slug', socialLimiter, async (req, res) => {
    const validated = validatePublishSlug(String(req.params.slug || ''));
    if (!validated.ok) {
      return res.json({ ok: true, available: false, reason: validated.error, slug: normalizeSlug(String(req.params.slug || '')) });
    }
    try {
      const existing = await db
        .select({ slug: publishedPages.slug, ownerUid: publishedPages.ownerUid })
        .from(publishedPages)
        .where(eq(publishedPages.slug, validated.slug))
        .limit(1);
      return res.json({
        ok: true,
        slug: validated.slug,
        available: existing.length === 0,
        reason: existing.length === 0 ? null : 'This URL slug is already taken.',
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to check URL availability.' });
    }
  });

  // List current user's published custom-URL pages
  app.get('/api/publish/mine', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const rows = await db
        .select()
        .from(publishedPages)
        .where(eq(publishedPages.ownerUid, actor.uid))
        .orderBy(desc(publishedPages.updatedAt))
        .limit(100);
      return res.json({ ok: true, pages: rows });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load published links.' });
    }
  });

  // Public gallery of recently published live pages
  app.get('/api/publish/public', socialLimiter, async (_req, res) => {
    try {
      const rows = await db
        .select({
          slug: publishedPages.slug,
          title: publishedPages.title,
          description: publishedPages.description,
          kind: publishedPages.kind,
          ownerName: publishedPages.ownerName,
          thumbnailUrl: publishedPages.thumbnailUrl,
          viewsCount: publishedPages.viewsCount,
          updatedAt: publishedPages.updatedAt,
        })
        .from(publishedPages)
        .where(eq(publishedPages.isPublished, true))
        .orderBy(desc(publishedPages.updatedAt))
        .limit(40);
      return res.json({ ok: true, pages: rows });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load published gallery.' });
    }
  });

  // Get a single published page by slug & increment view count
  app.get('/api/publish/:slug', socialLimiter, async (req, res) => {
    const slug = normalizeSlug(String(req.params.slug || ''));
    if (!slug || RESERVED_PUBLISH_SLUGS.has(slug)) {
      return res.status(404).json({ error: 'Published page not found.' });
    }
    try {
      const rows = await db
        .select()
        .from(publishedPages)
        .where(eq(publishedPages.slug, slug))
        .limit(1);
      const page = rows[0];
      if (!page || !page.isPublished) {
        return res.status(404).json({ error: 'Published page not found.' });
      }
      await db
        .update(publishedPages)
        .set({ viewsCount: sql`${publishedPages.viewsCount} + 1` })
        .where(eq(publishedPages.slug, slug))
        .catch(() => undefined);
      return res.json({
        ok: true,
        page: {
          slug: page.slug,
          ownerUid: page.ownerUid,
          ownerName: page.ownerName,
          title: page.title,
          description: page.description,
          kind: page.kind,
          htmlContent: page.htmlContent,
          mediaUrl: page.mediaUrl,
          thumbnailUrl: page.thumbnailUrl,
          linkedCreationId: page.linkedCreationId,
          isPublished: page.isPublished,
          viewsCount: page.viewsCount + 1,
          createdAt: page.createdAt,
          updatedAt: page.updatedAt,
        },
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load published page.' });
    }
  });

  // Create or update a published custom-slug page (owner-only updates)
  app.post('/api/publish', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const validated = validatePublishSlug(String(body.slug || ''));
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      const title = String(body.title || '').trim().slice(0, 140);
      if (title.length < 2) {
        return res.status(400).json({ error: 'Please provide a title (at least 2 characters).' });
      }
      const description = String(body.description || '').trim().slice(0, 2000);
      const rawKind = String(body.kind || 'website').toLowerCase();
      const kind = VALID_PUBLISH_KINDS.has(rawKind) ? rawKind : 'website';
      const htmlContent =
        typeof body.htmlContent === 'string' && body.htmlContent.length > 0
          ? body.htmlContent.slice(0, MAX_HTML_BYTES)
          : null;
      const mediaUrl = isSafeExternalOrLocalUrl(body.mediaUrl);
      const thumbnailUrl = isSafeExternalOrLocalUrl(body.thumbnailUrl);
      const linkedCreationId =
        typeof body.linkedCreationId === 'string' && body.linkedCreationId.trim()
          ? body.linkedCreationId.trim().slice(0, 100)
          : null;
      const isPublished = body.isPublished === false ? false : true;

      if (!htmlContent && !mediaUrl && !linkedCreationId && description.length < 4) {
        return res.status(400).json({
          error: 'Add HTML/code content, an uploaded media file, a linked ApexNova Tube video, or page description.',
        });
      }

      const safety = screenStudioContentSafety({
        title,
        description,
      });
      if (!safety.safe) {
        return res.status(403).json({ error: safety.reason || 'Content failed ApexNova safety checks.' });
      }

      const existingRows = await db
        .select()
        .from(publishedPages)
        .where(eq(publishedPages.slug, validated.slug))
        .limit(1);
      const existing = existingRows[0];
      if (existing && existing.ownerUid !== actor.uid && !actor.isOwnerAdmin) {
        return res.status(409).json({
          error: `/${validated.slug} is already owned by another creator. Please pick a different slug.`,
        });
      }

      const ownerName =
        String(req.headers['x-apex-display-name'] || '').trim().slice(0, 60) ||
        actor.displayName ||
        'APEXNOVA Creator';

      if (existing) {
        const [updated] = await db
          .update(publishedPages)
          .set({
            title,
            description,
            kind,
            htmlContent,
            mediaUrl,
            thumbnailUrl,
            linkedCreationId,
            isPublished,
            ownerName,
            updatedAt: new Date(),
          })
          .where(eq(publishedPages.slug, validated.slug))
          .returning();
        return res.json({ ok: true, page: updated, updated: true });
      }

      const [created] = await db
        .insert(publishedPages)
        .values({
          slug: validated.slug,
          ownerUid: actor.uid,
          ownerEmail: actor.email || '',
          ownerName,
          title,
          description,
          kind,
          htmlContent,
          mediaUrl,
          thumbnailUrl,
          linkedCreationId,
          isPublished,
        })
        .returning();

      return res.status(201).json({ ok: true, page: created, updated: false });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to publish page.' });
    }
  });

  // Delete a published page (owner or admin only)
  app.delete('/api/publish/:slug', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const slug = normalizeSlug(String(req.params.slug || ''));
    if (!slug) return res.status(400).json({ error: 'Invalid slug.' });
    try {
      const actor = req.user!;
      const existingRows = await db
        .select()
        .from(publishedPages)
        .where(eq(publishedPages.slug, slug))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) return res.status(404).json({ error: 'Published page not found.' });
      if (existing.ownerUid !== actor.uid && !actor.isOwnerAdmin) {
        return res.status(403).json({ error: 'You do not have permission to delete this published link.' });
      }
      await db.delete(publishedPages).where(eq(publishedPages.slug, slug));
      return res.json({ ok: true, deletedSlug: slug });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete published page.' });
    }
  });
}
