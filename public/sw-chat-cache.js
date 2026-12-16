/* ApexNova AI — Privacy-Hardened Service Worker Layer
 * - Never caches private /api/* endpoints, auth tokens, API keys, or sensitive user responses.
 * - Automatically clears stale caches on activation and wipes private offline chat caches on sign-out.
 * - Provides safe offline navigation fallback (/offline.html) and native Web Push support.
 */
const SW_VERSION = 'v2';
const CHAT_CACHE_NAME = `apexnova-sw-chat-history-${SW_VERSION}`;
const SHARE_CACHE_NAME = `apexnova-sw-shared-chats-${SW_VERSION}`;
const OFFLINE_CACHE_NAME = `apexnova-sw-offline-shell-${SW_VERSION}`;
const APP_SHELL_CACHE_NAME = `apexnova-sw-app-shell-${SW_VERSION}`;
const ALLOWED_APEX_CACHES = new Set([
  CHAT_CACHE_NAME,
  SHARE_CACHE_NAME,
  OFFLINE_CACHE_NAME,
  APP_SHELL_CACHE_NAME,
]);
const CACHE_URL_PREFIX = '/__sw-cache__/chat-history';
const OFFLINE_FALLBACK_URL = '/offline.html';

function buildCacheRequest(scopeKey) {
  const safeScope = encodeURIComponent(String(scopeKey || 'guest').slice(0, 128));
  return new Request(`${self.location.origin}${CACHE_URL_PREFIX}?scope=${safeScope}`);
}

/**
 * Redact accidental API key or Bearer token patterns before storing offline chat history.
 */
function redactSensitivePatterns(rawText) {
  if (typeof rawText !== 'string') return rawText;
  return rawText
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/sk-(?:proj-|live-|test-)?[0-9A-Za-z\-_]{20,}/g, '[REDACTED_OPENAI_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]');
}

function hasSensitiveHeaders(request) {
  try {
    return (
      request.headers.has('authorization') ||
      request.headers.has('x-apex-auth-token') ||
      request.headers.has('x-apex-founder-token') ||
      request.headers.has('x-user-gemini-key') ||
      request.headers.has('x-user-openai-key') ||
      request.headers.has('x-goog-api-key') ||
      request.headers.has('x-owner-2fa-token')
    );
  } catch {
    return false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        await cache.addAll([
          OFFLINE_FALLBACK_URL,
          '/pwa-192x192.png',
          '/assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png',
        ]);
      } catch {
        // Ignore offline-page precache failure in restricted environments
      }
      try {
        const shellCache = await caches.open(APP_SHELL_CACHE_NAME);
        await Promise.allSettled([shellCache.add('/'), shellCache.add('/app')]);
      } catch {
        // Best-effort shell cache warm
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((name) => name.startsWith('apexnova-sw-') && !ALLOWED_APEX_CACHES.has(name))
            .map((name) => caches.delete(name))
        );
      } catch {
        // Ignore cache prune errors
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CACHE_CHAT_HISTORY') {
    const scopeKey = data.scopeKey || 'guest';
    const payload = data.payload;
    if (!payload) return;

    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CHAT_CACHE_NAME);
          const sanitizedJson = redactSensitivePatterns(JSON.stringify(payload));
          const response = new Response(sanitizedJson, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'private, no-store',
              'X-ApexNova-Cached-At': String(Date.now()),
            },
          });
          await cache.put(buildCacheRequest(scopeKey), response);
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: true, cachedAt: Date.now() });
          }
        } catch (err) {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: false, error: String(err) });
          }
        }
      })()
    );
    return;
  }

  if (data.type === 'GET_CACHED_CHAT_HISTORY') {
    const scopeKey = data.scopeKey || 'guest';
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CHAT_CACHE_NAME);
          const match = await cache.match(buildCacheRequest(scopeKey));
          const payload = match ? await match.json() : null;
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: true, payload });
          }
        } catch (err) {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: false, payload: null, error: String(err) });
          }
        }
      })()
    );
    return;
  }

  if (data.type === 'CLEAR_CHAT_HISTORY') {
    const scopeKey = data.scopeKey || 'guest';
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(CHAT_CACHE_NAME);
          await cache.delete(buildCacheRequest(scopeKey));
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: true });
          }
        } catch {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: false });
          }
        }
      })()
    );
    return;
  }

  // Wipe ALL private user chat caches on sign-out so shared devices never expose prior users' chats
  if (data.type === 'CLEAR_ALL_PRIVATE_CACHES') {
    event.waitUntil(
      (async () => {
        try {
          await caches.delete(CHAT_CACHE_NAME);
          await caches.delete('apexnova-sw-chat-history-v1');
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: true });
          }
        } catch {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: false });
          }
        }
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never intercept or cache requests carrying auth tokens or personal API keys
  if (hasSensitiveHeaders(req)) {
    return;
  }

  // Explicitly NEVER cache private /api/* routes (messages, auth, vaults, private uploads, payments, keys)
  const isPublicExternalAsset =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/api/assets/public/') || url.pathname === '/api/assets/manifest');

  if (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/api/shares/') &&
    !isPublicExternalAsset
  ) {
    return;
  }

  // Serve locally cached chat history directly from Service Worker CacheStorage
  if (url.origin === self.location.origin && url.pathname === CACHE_URL_PREFIX) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CHAT_CACHE_NAME);
        const cached = await cache.match(req);
        if (cached) return cached;
        return new Response(JSON.stringify({ conversations: [], messagesByConversation: {}, updatedAt: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      })()
    );
    return;
  }

  // Network-first cache for public read-only shared conversations so opened share links work offline
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/shares/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHARE_CACHE_NAME);
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            cache.put(req, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          const cached = await cache.match(req);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ error: 'You are offline and this shared conversation is not cached yet.' }),
            { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // Cache same-origin static assets & public external runtime assets so the full workspace works offline
  const isStaticAsset =
    isPublicExternalAsset ||
    (url.origin === self.location.origin &&
      (url.pathname.startsWith('/assets/') ||
        url.pathname.startsWith('/pwa-') ||
        url.pathname.startsWith('/favicon') ||
        url.pathname === '/manifest.webmanifest' ||
        /\.(?:js|mjs|css|woff2?|png|jpe?g|webp|svg|ico)$/i.test(url.pathname)));

  if (isStaticAsset) {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(APP_SHELL_CACHE_NAME);
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            shellCache.put(req, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          const cached = await shellCache.match(req);
          if (cached) return cached;
          return new Response('', { status: 504 });
        }
      })()
    );
    return;
  }

  // Graceful offline app-shell launch for top-level navigations:
  // serve cached interactive ApexNova AI workspace first, falling back to /offline.html only if uncached
  if (url.origin === self.location.origin && req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(APP_SHELL_CACHE_NAME);
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            const ct = (networkRes.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('text/html')) {
              shellCache.put('/', networkRes.clone()).catch(() => {});
              shellCache.put('/app', networkRes.clone()).catch(() => {});
            }
          }
          return networkRes;
        } catch {
          const cachedWorkspace =
            (await shellCache.match(req)) ||
            (await shellCache.match('/app')) ||
            (await shellCache.match('/')) ||
            (await shellCache.match('/index.html'));
          if (cachedWorkspace) return cachedWorkspace;
          const offlineCache = await caches.open(OFFLINE_CACHE_NAME);
          const fallback = await offlineCache.match(OFFLINE_FALLBACK_URL);
          if (fallback) return fallback;
          return new Response('You are offline. Please reconnect to use ApexNova AI.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
  }
});

/* ApexNova AI — Native Phone & Multi-Device Web Push Notifications (Calls, Messages, AI Replies & Broadcasts) */
self.addEventListener('push', (event) => {
  let payload = {
    kind: 'announcement',
    title: 'ApexNova AI',
    body: 'You have a new notification.',
    url: '/app',
    tag: 'apexnova-general',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    requireInteraction: false,
    vibrate: [160, 60, 160],
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    }
  } catch {
    try {
      const txt = event.data ? event.data.text() : '';
      if (txt) payload.body = txt;
    } catch {
      // ignore
    }
  }

  const isCall = payload.kind === 'call';
  const options = {
    body: payload.body,
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    tag: payload.tag || `apex-${payload.kind || 'notify'}`,
    renotify: true,
    requireInteraction: isCall || Boolean(payload.requireInteraction),
    vibrate: payload.vibrate || (isCall ? [500, 200, 500, 200, 500, 200, 600] : [160, 60, 160]),
    silent: false,
    data: {
      url: payload.url || '/app',
      kind: payload.kind,
      serverId: payload.serverId || null,
      callerName: payload.callerName || null,
      videoEnabled: Boolean(payload.videoEnabled),
    },
    actions: isCall
      ? [
          { action: 'answer', title: '📞 Answer Call' },
          { action: 'decline', title: 'Decline' },
        ]
      : [
          { action: 'open', title: 'Open APEXNOVA' },
        ],
  };

  event.waitUntil(self.registration.showNotification(payload.title || 'ApexNova AI', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'decline') {
    return;
  }
  const data = event.notification.data || {};
  const targetUrl = new URL(data.url || '/app', self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'APEX_NOTIFICATION_CLICK',
            ...data,
          });
          if ('navigate' in client && data.url && data.url !== '/app') {
            try {
              await client.navigate(targetUrl);
            } catch {
              // fallback handled by postMessage
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
