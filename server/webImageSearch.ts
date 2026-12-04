// Secure server-side Web Image Resolver for inline visual cards in APEXNOVA AI answers.
// Fetches verified public thumbnail images from Wikipedia & Wikimedia Commons with strict URL allowlisting.

export interface WebImageResult {
  title: string;
  query: string;
  imageUrl: string;
  pageUrl: string;
  source: string;
  width?: number;
  height?: number;
}

const ALLOWED_IMAGE_HOSTS = new Set([
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
]);

const ALLOWED_PAGE_HOSTS = new Set([
  'en.wikipedia.org',
  'commons.wikimedia.org',
]);

const CACHE_TTL_MS = 15 * 60_000;
const MAX_CACHE_ENTRIES = 250;
const imageCache = new Map<string, { expiresAt: number; results: WebImageResult[] }>();

function isSafeHttpsUrl(raw: string, allowedHosts: Set<string>): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && allowedHosts.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function sanitizeQuery(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s,'&()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

function setCache(key: string, results: WebImageResult[]): void {
  if (imageCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey !== undefined) imageCache.delete(oldestKey);
  }
  imageCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    results,
  });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 3500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ApexNovaAI/1.0 (https://apexnova.ai; mailto:apexnovagames.offic@gmail.com)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchWikipediaImages(query: string, limit: number): Promise<WebImageResult[]> {
  const endpoint = new URL('https://en.wikipedia.org/w/api.php');
  endpoint.searchParams.set('action', 'query');
  endpoint.searchParams.set('format', 'json');
  endpoint.searchParams.set('generator', 'search');
  endpoint.searchParams.set('gsrsearch', query);
  endpoint.searchParams.set('gsrlimit', String(Math.min(8, Math.max(limit * 2, 4))));
  endpoint.searchParams.set('prop', 'pageimages|info');
  endpoint.searchParams.set('inprop', 'url');
  endpoint.searchParams.set('piprop', 'thumbnail');
  endpoint.searchParams.set('pithumbsize', '520');
  endpoint.searchParams.set('pilicense', 'any');

  const data = (await fetchJsonWithTimeout(endpoint.toString())) as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          fullurl?: string;
          thumbnail?: { source?: string; width?: number; height?: number };
        }
      >;
    };
  } | null;

  const pagesObj = data?.query?.pages;
  if (!pagesObj) return [];

  const pages = Object.values(pagesObj).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const out: WebImageResult[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    const thumb = page.thumbnail?.source;
    const pageUrl = page.fullurl || '';
    if (!thumb || !isSafeHttpsUrl(thumb, ALLOWED_IMAGE_HOSTS)) continue;
    // Skip tiny icons, flags, or SVG diagrams when real photos exist
    if (/\.svg(\.png)?$/i.test(thumb) || (page.thumbnail?.width ?? 0) < 120) continue;
    if (seen.has(thumb)) continue;
    seen.add(thumb);

    out.push({
      title: (page.title || query).trim(),
      query,
      imageUrl: thumb,
      pageUrl: isSafeHttpsUrl(pageUrl, ALLOWED_PAGE_HOSTS)
        ? pageUrl
        : `https://en.wikipedia.org/wiki/${encodeURIComponent((page.title || query).replace(/\s+/g, '_'))}`,
      source: 'Wikipedia',
      width: page.thumbnail?.width,
      height: page.thumbnail?.height,
    });
    if (out.length >= limit) break;
  }

  return out;
}

async function searchCommonsImages(query: string, limit: number): Promise<WebImageResult[]> {
  const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
  endpoint.searchParams.set('action', 'query');
  endpoint.searchParams.set('format', 'json');
  endpoint.searchParams.set('generator', 'search');
  endpoint.searchParams.set('gsrnamespace', '6'); // File namespace
  endpoint.searchParams.set('gsrsearch', `${query} filetype:bitmap`);
  endpoint.searchParams.set('gsrlimit', String(Math.min(8, Math.max(limit * 2, 4))));
  endpoint.searchParams.set('prop', 'imageinfo');
  endpoint.searchParams.set('iiprop', 'url|mime|size');
  endpoint.searchParams.set('iiurlwidth', '520');

  const data = (await fetchJsonWithTimeout(endpoint.toString())) as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          imageinfo?: Array<{
            thumburl?: string;
            descriptionurl?: string;
            mime?: string;
            thumbwidth?: number;
            thumbheight?: number;
          }>;
        }
      >;
    };
  } | null;

  const pagesObj = data?.query?.pages;
  if (!pagesObj) return [];

  const pages = Object.values(pagesObj).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const out: WebImageResult[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const thumb = info?.thumburl;
    const descUrl = info?.descriptionurl || 'https://commons.wikimedia.org/';
    if (!thumb || !isSafeHttpsUrl(thumb, ALLOWED_IMAGE_HOSTS)) continue;
    if (info?.mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(info.mime)) continue;
    if (seen.has(thumb)) continue;
    seen.add(thumb);

    const cleanTitle = (page.title || query)
      .replace(/^File:/i, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 72);

    out.push({
      title: cleanTitle || query,
      query,
      imageUrl: thumb,
      pageUrl: isSafeHttpsUrl(descUrl, ALLOWED_PAGE_HOSTS)
        ? descUrl
        : 'https://commons.wikimedia.org/',
      source: 'Wikimedia Commons',
      width: info?.thumbwidth,
      height: info?.thumbheight,
    });
    if (out.length >= limit) break;
  }

  return out;
}

export async function searchWebImagesForQueries(
  rawQueries: string[],
  maxPerQuery = 1,
  maxTotal = 4
): Promise<WebImageResult[]> {
  const cleanedQueries = Array.from(
    new Set(
      rawQueries
        .map((q) => sanitizeQuery(String(q || '')))
        .filter((q) => q.length >= 2)
    )
  ).slice(0, 6);

  if (cleanedQueries.length === 0) return [];

  const perQueryResults = await Promise.all(
    cleanedQueries.map(async (q) => {
      const cacheKey = `${q.toLowerCase()}::${maxPerQuery}`;
      const cached = imageCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.results;
      }

      let found = await searchWikipediaImages(q, maxPerQuery);
      if (found.length < maxPerQuery) {
        const commons = await searchCommonsImages(q, maxPerQuery - found.length);
        const existing = new Set(found.map((f) => f.imageUrl));
        for (const item of commons) {
          if (!existing.has(item.imageUrl)) {
            found.push(item);
            existing.add(item.imageUrl);
          }
        }
      }

      setCache(cacheKey, found);
      return found;
    })
  );

  const combined: WebImageResult[] = [];
  const seenUrls = new Set<string>();
  for (const list of perQueryResults) {
    for (const item of list) {
      if (seenUrls.has(item.imageUrl)) continue;
      seenUrls.add(item.imageUrl);
      combined.push(item);
      if (combined.length >= maxTotal) return combined;
    }
  }
  return combined;
}
