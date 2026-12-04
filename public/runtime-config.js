/**
 * APEXNOVA AI — Optional Runtime Backend Configuration (No Rebuild Needed)
 *
 * - Same-origin full-stack deployments (Docker, Cloud Run, Render, Railway, localhost):
 *   Leave empty ('') — APEXNOVA AI automatically uses same-origin `/api/*` and `/ws/*`.
 * - Static frontend deployments (Vercel, Netlify, Cloudflare Pages, GitHub Pages,
 *   itch.io, or custom domains):
 *   Set `window.__APEXNOVA_API_BASE__` to your deployed HTTPS backend server origin
 *   (e.g., 'https://api.yourdomain.com' or 'https://apexnova-ai.onrender.com').
 *   Static hosting serves the SPA + Offline Edge AI; Express APIs, SSE streaming,
 *   and persistent WebSockets require a running Node/Docker backend server.
 */
window.__APEXNOVA_API_BASE__ = window.__APEXNOVA_API_BASE__ || '';
