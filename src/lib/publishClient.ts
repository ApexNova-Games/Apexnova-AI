import { apiFetch } from './apiBase';

export type PublishedPageKind =
  | 'website'
  | 'game'
  | 'video'
  | 'image'
  | 'audio'
  | 'document'
  | 'code'
  | 'prompt';

export interface PublishedPageItem {
  slug: string;
  ownerUid?: string;
  ownerName: string;
  title: string;
  description: string;
  kind: PublishedPageKind;
  htmlContent?: string | null;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  linkedCreationId?: string | null;
  isPublished: boolean;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export const RESERVED_FRONTEND_SLUGS = new Set([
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
]);

export function sanitizeSlugInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Extracts a potential custom published page slug from the root pathname (e.g. /my-cool-app).
 * Returns null for any built-in ApexNova route or multi-segment path.
 */
export function extractCustomSlugFromPathname(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || !clean.startsWith('/')) return null;
  const segments = clean.slice(1).split('/');
  if (segments.length !== 1) return null;
  const seg = segments[0].toLowerCase();
  if (!seg || seg.startsWith('@') || seg.includes('.')) return null;
  if (RESERVED_FRONTEND_SLUGS.has(seg)) return null;
  if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(seg)) return null;
  return seg;
}

export async function checkPublishSlugApi(slug: string): Promise<{
  slug: string;
  available: boolean;
  reason: string | null;
}> {
  const clean = sanitizeSlugInput(slug);
  const res = await apiFetch(`/api/publish/check/${encodeURIComponent(clean || 'a')}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not check URL availability.');
  return {
    slug: String(data.slug || clean),
    available: Boolean(data.available),
    reason: data.reason || null,
  };
}

export async function fetchMyPublishedPagesApi(idToken: string): Promise<PublishedPageItem[]> {
  const res = await apiFetch('/api/publish/mine', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not load your published links.');
  return Array.isArray(data.pages) ? (data.pages as PublishedPageItem[]) : [];
}

export async function fetchPublishedPageBySlugApi(slug: string): Promise<PublishedPageItem | null> {
  const res = await apiFetch(`/api/publish/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not load published page.');
  return (data.page as PublishedPageItem) || null;
}

export async function publishCustomPageApi(params: {
  idToken: string;
  displayName?: string;
  slug: string;
  title: string;
  description?: string;
  kind: PublishedPageKind;
  htmlContent?: string | null;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  linkedCreationId?: string | null;
  isPublished?: boolean;
}): Promise<PublishedPageItem> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/publish', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not publish link.');
  return data.page as PublishedPageItem;
}

export async function deletePublishedPageApi(idToken: string, slug: string): Promise<void> {
  const res = await apiFetch(`/api/publish/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error || 'Could not delete link.');
}
