/**
 * ApexNova AI — Cloudflare Worker Edge Proxy (Optional Split-Deploy Bridge)
 *
 * Forwards /api/* (including Server-Sent Events streaming) and /ws/* (native WebSocket
 * upgrade for multiplayer rooms & WebRTC call signaling) to a persistent Node.js backend
 * (e.g., Render Free, Railway, or Google Cloud Run) while keeping zero secrets in the Worker.
 */

export interface Env {
  /** Base HTTPS origin of the persistent APEXNOVA Node server, e.g. https://apexnova-api.onrender.com */
  BACKEND_ORIGIN: string;
  /** Optional static frontend origin (Cloudflare Pages URL) if fronting both SPA + API on one domain */
  FRONTEND_ORIGIN?: string;
}

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
]);

function isBackendPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/ws/') ||
    pathname === '/privacy' ||
    pathname === '/delete-account'
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incomingUrl = new URL(request.url);

    if (!env.BACKEND_ORIGIN) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'BACKEND_ORIGIN Worker variable is not configured.',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }

    const useBackend = isBackendPath(incomingUrl.pathname);
    const targetBase = useBackend ? env.BACKEND_ORIGIN : env.FRONTEND_ORIGIN || env.BACKEND_ORIGIN;

    let targetOrigin: URL;
    try {
      targetOrigin = new URL(targetBase);
    } catch {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid target origin configuration.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, targetOrigin);

    // Native WebSocket upgrade passthrough for /ws/multiplayer and /ws/live-voice
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      const wsHeaders = new Headers(request.headers);
      wsHeaders.set('X-Forwarded-Host', incomingUrl.host);
      wsHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));
      return fetch(upstreamUrl.toString(), {
        method: request.method,
        headers: wsHeaders,
      });
    }

    const forwardHeaders = new Headers();
    request.headers.forEach((value, key) => {
      if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
        forwardHeaders.set(key, value);
      }
    });
    forwardHeaders.set('X-Forwarded-Host', incomingUrl.host);
    forwardHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));

    const init: RequestInit = {
      method: request.method,
      headers: forwardHeaders,
      redirect: 'manual',
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
    }

    const upstreamResponse = await fetch(upstreamUrl.toString(), init);

    // Preserve SSE streaming and never buffer or cache /api/* responses at the Cloudflare edge
    const responseHeaders = new Headers(upstreamResponse.headers);
    if (useBackend) {
      responseHeaders.set('Cache-Control', 'no-store, private');
      responseHeaders.set('X-Accel-Buffering', 'no');
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  },
};
