/**
 * ApexNova AI — Runtime Backend Configuration (No Rebuild Needed)
 *
 * - Same-origin full-stack deployments (Docker, Cloud Run, Render, Railway, AI Studio, localhost):
 *   Remains empty ('') so ApexNova AI automatically uses same-origin `/api/*` and `/ws/*`.
 * - Static frontend deployments (itch.io, Vercel, Netlify, Cloudflare Pages, GitHub Pages,
 *   or custom domains):
 *   Set `window.__APEXNOVA_API_BASE__` to your deployed HTTPS backend server origin
 *   (or build with `VITE_API_BASE_URL=https://api.yourdomain.com`).
 *   When hosted on a known third-party static host without an explicit override, this file
 *   connects to the verified persistent ApexNova production backend so API, SSE, and WebSocket
 *   requests never silently target itch.io or static CDN origins.
 */
(function configureApexNovaRuntime() {
  var existing = typeof window !== 'undefined' ? window.__APEXNOVA_API_BASE__ : '';
  if (existing && typeof existing === 'string' && existing.trim()) {
    window.__APEXNOVA_API_BASE__ = existing.trim();
    return;
  }
  var host = (typeof window !== 'undefined' && window.location && window.location.hostname || '').toLowerCase();
  var isStaticOnlyHost =
    host === 'itch.io' ||
    host.endsWith('.itch.io') ||
    host.endsWith('.itch.zone') ||
    host.endsWith('.hwcdn.net') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.github.io');

  window.__APEXNOVA_API_BASE__ = isStaticOnlyHost ? 'https://apexnova-ai.ai.studio' : '';
})();
