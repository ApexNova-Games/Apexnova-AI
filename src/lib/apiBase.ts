/**
 * Multi-platform API, SSE Streaming & WebSocket Base URL resolver for ApexNova AI.
 *
 * Deployment Architecture:
 *  - Same-origin full-stack deployments (Docker, Cloud Run, Render, Railway, localhost):
 *    Leave VITE_API_BASE_URL and window.__APEXNOVA_API_BASE__ unset -> automatically
 *    uses same-origin `/api/*` and `ws(s)://<current-host>/ws/*`.
 *  - Static frontends (Vercel, Netlify, Cloudflare Pages, GitHub Pages, itch.io, or
 *    ANY custom domain):
 *    Static hosts serve the Vite SPA + Offline Edge AI, and connect to your persistent
 *    Node/Express backend (Render / Railway / Cloud Run / Docker) via ANY of:
 *      1. Runtime `public/runtime-config.js` (`window.__APEXNOVA_API_BASE__ = 'https://api.yourdomain.com'`)
 *      2. HTML `<meta name="apexnova-api-base" content="https://api.yourdomain.com">`
 *      3. Saved user/admin runtime override in `localStorage['apexnova_api_base_url']`
 *      4. Build-time `VITE_API_BASE_URL=https://api.yourdomain.com`
 *
 * Note: Never falls back to an unverified hardcoded preview URL.
 */

declare global {
  interface Window {
    __APEXNOVA_API_BASE__?: string;
  }
}

export function normalizeSafeOrigin(raw: unknown): string {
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
        host === '[::1]' ||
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

function getMetaTagApiBase(): string {
  if (typeof document === 'undefined') return '';
  try {
    const meta = document.querySelector('meta[name="apexnova-api-base"]');
    const content = meta?.getAttribute('content') || '';
    return normalizeSafeOrigin(content);
  } catch {
    return '';
  }
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    if (window.__APEXNOVA_API_BASE__) {
      const runtimeBase = normalizeSafeOrigin(window.__APEXNOVA_API_BASE__);
      if (runtimeBase) return runtimeBase;
    }
    const metaBase = getMetaTagApiBase();
    if (metaBase) return metaBase;
    try {
      const savedBase = window.localStorage?.getItem(RUNTIME_API_BASE_STORAGE_KEY);
      if (savedBase) {
        const safeSaved = normalizeSafeOrigin(savedBase);
        if (safeSaved) return safeSaved;
      }
    } catch {
      // ignore storage restrictions
    }
  }
  return BUILD_API_BASE;
}

export function hasConfiguredExternalApiBase(): boolean {
  return getApiBaseUrl().length > 0;
}

export function setRuntimeApiBaseUrl(url: string): string {
  const normalized = normalizeSafeOrigin(url);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage?.setItem(RUNTIME_API_BASE_STORAGE_KEY, normalized);
      } else {
        window.localStorage?.removeItem(RUNTIME_API_BASE_STORAGE_KEY);
      }
    } catch {
      // ignore storage restrictions
    }
  }
  return normalized;
}

export function clearRuntimeApiBaseUrl(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.removeItem(RUNTIME_API_BASE_STORAGE_KEY);
    } catch {
      // ignore storage restrictions
    }
  }
}

export function isThirdPartyStaticHost(hostname?: string): boolean {
  const host = (
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase();
  if (!host) return false;
  return (
    host === 'itch.io' ||
    host.endsWith('.itch.io') ||
    host.endsWith('.itch.zone') ||
    host.endsWith('.hwcdn.net') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.github.io')
  );
}

export function isCrossOriginApiTarget(): boolean {
  const base = getApiBaseUrl();
  if (!base || typeof window === 'undefined') return false;
  try {
    return new URL(base).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export function resolveFetchCredentials(
  requested?: RequestCredentials
): RequestCredentials | undefined {
  if (isCrossOriginApiTarget() && isThirdPartyStaticHost()) {
    return 'omit';
  }
  return requested;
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
  const targetUrl = apiUrl(input);
  const crossOriginStatic = isCrossOriginApiTarget() && isThirdPartyStaticHost();
  const mergedHeaders = new Headers(init?.headers || undefined);

  // Move Firebase Bearer token from `Authorization` to `X-Apex-Auth-Token` so Google Cloud Run,
  // AI Studio preview proxies, and IAP gateways never misinterpret Firebase JWTs as Cloud IAM
  // credentials and reject requests with an HTML 403 Forbidden.
  const existingAuth = mergedHeaders.get('Authorization');
  if (existingAuth) {
    if (!mergedHeaders.has('X-Apex-Auth-Token')) {
      mergedHeaders.set('X-Apex-Auth-Token', existingAuth);
    }
    mergedHeaders.delete('Authorization');
  }

  const method = (init?.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && !mergedHeaders.has('X-Requested-With')) {
    mergedHeaders.set('X-Requested-With', 'XMLHttpRequest');
  }

  return fetch(targetUrl, {
    ...init,
    credentials: crossOriginStatic ? 'omit' : init?.credentials,
    headers: mergedHeaders,
  });
}
