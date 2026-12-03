/**
 * Multi-platform API & WebSocket Base URL resolver for APEXNOVA AI.
 *
 * - Same-origin web / Cloud Run / Render / Railway: VITE_API_BASE_URL is empty -> uses relative `/api/...`
 * - Static itch.io HTML5 ZIP or offline Capacitor Android/iOS bundles:
 *   Set VITE_API_BASE_URL="https://your-live-server.example.com" at build time
 *   (or inject window.__APEXNOVA_API_BASE__ for runtime host routing).
 */

declare global {
  interface Window {
    __APEXNOVA_API_BASE__?: string;
  }
}

function normalizeSafeOrigin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const host = parsed.hostname.toLowerCase();
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.endsWith('.localhost'));
    if (!isHttps && !isLocalHttp) return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

const BUILD_API_BASE = normalizeSafeOrigin(
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
    : ''
);

export const RUNTIME_API_BASE_STORAGE_KEY = 'apexnova_api_base_url';
export const DEFAULT_HOSTED_API_BASE =
  'https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app';

const STATIC_ONLY_HOST_SUFFIXES = [
  '.itch.zone',
  '.hwcdn.net',
  '.netlify.app',
  '.vercel.app',
  '.pages.dev',
  '.github.io',
];

export function isStaticOnlyHost(hostname: string): boolean {
  const host = (hostname || '').toLowerCase();
  if (!host) return false;
  return (
    host === 'itch.io' ||
    STATIC_ONLY_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    if (window.__APEXNOVA_API_BASE__) {
      const runtimeBase = normalizeSafeOrigin(window.__APEXNOVA_API_BASE__);
      if (runtimeBase) return runtimeBase;
    }
    try {
      const savedBase = window.localStorage?.getItem(RUNTIME_API_BASE_STORAGE_KEY);
      if (savedBase) {
        const safeSaved = normalizeSafeOrigin(savedBase);
        if (safeSaved) return safeSaved;
      }
    } catch {
      // ignore storage restrictions
    }
    if (BUILD_API_BASE) return BUILD_API_BASE;
    if (isStaticOnlyHost(window.location?.hostname || '')) {
      return DEFAULT_HOSTED_API_BASE;
    }
  }
  return BUILD_API_BASE;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function wsUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base) {
    const wsBase = base.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${wsBase}${normalizedPath}`;
  }
  if (typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}${normalizedPath}`;
  }
  return normalizedPath;
}

export function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(input), init);
}
