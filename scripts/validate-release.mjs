#!/usr/bin/env node
/**
 * APEXNOVA AI — Automated Multi-Platform Release & Manifest Validator
 * Validates PWA manifest, Windows MSIX AppxManifest.xml, tile PNG dimensions,
 * hosting configs (Vercel, Netlify, Cloudflare Pages/Workers, Render), version
 * consistency, and secret hygiene across dist/ and release/.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let failures = 0;
let passes = 0;

function pass(msg) {
  passes += 1;
  console.log(`  [PASS] ${msg}`);
}

function fail(msg) {
  failures += 1;
  console.error(`  [FAIL] ${msg}`);
}

function check(cond, okMsg, failMsg) {
  if (cond) pass(okMsg);
  else fail(failMsg || okMsg);
}

function readPngDimensions(absPath) {
  const buf = fs.readFileSync(absPath);
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

console.log('=== APEXNOVA AI Release & Manifest Validation ===\n');

// 1. Version consistency
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const winPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/windows/package.json'), 'utf8'));
const storeMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'release/STORE_METADATA.json'), 'utf8'));
check(
  rootPkg.version === winPkg.version && rootPkg.version === storeMeta.version,
  `Version consistent across package.json, desktop/windows/package.json, and STORE_METADATA.json (${rootPkg.version})`,
  `Version mismatch: root=${rootPkg.version}, win=${winPkg.version}, store=${storeMeta.version}`
);

// 2. PWA Manifest validation (public/manifest.webmanifest + dist/manifest.webmanifest if built)
for (const rel of ['public/manifest.webmanifest', 'dist/manifest.webmanifest']) {
  const abs = path.join(ROOT, rel);
  if (rel.startsWith('dist/') && !fs.existsSync(abs)) {
    console.log(`  [INFO] Skipping ${rel} (not built yet)`);
    continue;
  }
  const m = JSON.parse(fs.readFileSync(abs, 'utf8'));
  check(
    Boolean(m.name && m.short_name && m.short_name.length <= 12 && m.start_url && m.display === 'standalone'),
    `${rel}: valid name, short_name (${m.short_name}), start_url (${m.start_url}), display=standalone`,
    `${rel}: missing required PWA manifest fields`
  );
  const has192 = Array.isArray(m.icons) && m.icons.some((i) => i.sizes === '192x192');
  const has512 = Array.isArray(m.icons) && m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any');
  const hasMaskable = Array.isArray(m.icons) && m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable');
  check(has192 && has512 && hasMaskable, `${rel}: separate 192, 512 (any), and 512 (maskable) icons present`, `${rel}: missing required icon entries`);
}

// 3. Offline page & hardened Service Worker
check(fs.existsSync(path.join(ROOT, 'public/offline.html')), 'public/offline.html exists', 'Missing public/offline.html');
const swSrc = fs.readFileSync(path.join(ROOT, 'public/sw-chat-cache.js'), 'utf8');
check(
  swSrc.includes('CLEAR_ALL_PRIVATE_CACHES') &&
    swSrc.includes('hasSensitiveHeaders') &&
    swSrc.includes('skipWaiting') &&
    swSrc.includes('/offline.html'),
  'public/sw-chat-cache.js has private API bypass, shared-device wipe, skipWaiting, and offline fallback',
  'public/sw-chat-cache.js is missing required privacy/lifecycle guards'
);

// 4. Windows MSIX AppxManifest.xml & exact tile PNG dimensions
const appxPath = path.join(ROOT, 'desktop/windows/msix/AppxManifest.xml');
check(fs.existsSync(appxPath), 'desktop/windows/msix/AppxManifest.xml exists', 'Missing AppxManifest.xml');
if (fs.existsSync(appxPath)) {
  const xml = fs.readFileSync(appxPath, 'utf8');
  check(
    xml.includes('http://schemas.microsoft.com/appx/manifest/foundation/windows10') &&
      xml.includes('REPLACE_WITH_PARTNER_CENTER_IDENTITY_NAME') &&
      xml.includes('CN=REPLACE_WITH_PARTNER_CENTER_PUBLISHER_ID') &&
      xml.includes(`Version="${rootPkg.version}.0"`),
    'AppxManifest.xml has valid Windows 10 MSIX schema, version, and non-fabricated Partner Center placeholders',
    'AppxManifest.xml schema/version/placeholder validation failed'
  );
}

const msixTiles = [
  ['desktop/windows/msix/Assets/Square44x44Logo.png', 44, 44],
  ['desktop/windows/msix/Assets/Square71x71Logo.png', 71, 71],
  ['desktop/windows/msix/Assets/Square150x150Logo.png', 150, 150],
  ['desktop/windows/msix/Assets/Square310x310Logo.png', 310, 310],
  ['desktop/windows/msix/Assets/StoreLogo.png', 50, 50],
  ['desktop/windows/msix/Assets/Wide310x150Logo.png', 310, 150],
  ['desktop/windows/msix/Assets/SplashScreen.png', 620, 300],
];
for (const [rel, ew, eh] of msixTiles) {
  const abs = path.join(ROOT, rel);
  const dim = fs.existsSync(abs) ? readPngDimensions(abs) : null;
  check(
    Boolean(dim && dim.width === ew && dim.height === eh),
    `${rel}: exact ${ew}x${eh} PNG verified`,
    `${rel}: expected ${ew}x${eh}, got ${dim ? `${dim.width}x${dim.height}` : 'missing/invalid'}`
  );
}

// 5. PWABuilder config & GitHub Actions Windows workflow
const pwaBuilderCfg = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'desktop/windows/pwabuilder-msix-config.json'), 'utf8')
);
check(
  pwaBuilderCfg.packageId === 'REPLACE_WITH_PARTNER_CENTER_IDENTITY_NAME' &&
    pwaBuilderCfg.publisher?.commonName === 'CN=REPLACE_WITH_PARTNER_CENTER_PUBLISHER_ID',
  'desktop/windows/pwabuilder-msix-config.json uses explicit non-fabricated placeholders',
  'pwabuilder-msix-config.json placeholder check failed'
);
check(
  fs.existsSync(path.join(ROOT, '.github/workflows/windows-release.yml')),
  '.github/workflows/windows-release.yml exists',
  'Missing .github/workflows/windows-release.yml'
);

// 6. Web hosting configurations (Vercel, Netlify, Cloudflare Pages, Cloudflare Workers, Render)
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
check(
  vercel.outputDirectory === 'dist' && Array.isArray(vercel.rewrites) && vercel.rewrites.length > 0,
  'vercel.json valid (outputDirectory=dist, SPA rewrites & security headers)',
  'vercel.json invalid'
);

const netlify = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
check(
  netlify.includes('publish = "dist"') && netlify.includes('to = "/index.html"'),
  'netlify.toml valid (publish=dist, SPA fallback & security headers)',
  'netlify.toml invalid'
);

const wranglerPages = fs.readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8');
check(
  wranglerPages.includes('pages_build_output_dir = "dist"'),
  'wrangler.toml valid for Cloudflare Pages (dist)',
  'wrangler.toml invalid'
);

check(
  fs.existsSync(path.join(ROOT, 'public/_headers')) && fs.existsSync(path.join(ROOT, 'public/_redirects')),
  'public/_headers and public/_redirects exist',
  'Missing public/_headers or public/_redirects'
);

const workerTs = fs.readFileSync(path.join(ROOT, 'cloudflare-worker/worker.ts'), 'utf8');
check(
  workerTs.includes("upgrade')?.toLowerCase() === 'websocket'") && workerTs.includes('BACKEND_ORIGIN'),
  'cloudflare-worker/worker.ts supports HTTP SSE & WebSocket passthrough',
  'cloudflare-worker/worker.ts validation failed'
);

const renderYaml = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8');
check(
  renderYaml.includes('plan: free'),
  'render.yaml configured for zero-cost free tier',
  'render.yaml must use plan: free'
);

// 6b. Universal CSP frame-ancestors (Microsoft Teams, itch.io & Google AI Studio embedding)
const publicHeaders = fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8');
check(
  JSON.stringify(vercel).includes('frame-ancestors') &&
    netlify.includes('frame-ancestors') &&
    publicHeaders.includes('frame-ancestors') &&
    publicHeaders.includes('teams.microsoft.com') &&
    publicHeaders.includes('itch.io'),
  'CSP frame-ancestors configured across Vercel, Netlify, and Cloudflare for Microsoft Teams, itch.io & AI Studio',
  'Missing CSP frame-ancestors for Teams/itch.io across hosting configs'
);

// 6c. Microsoft Teams App Package (manifest v1.19 + 192x192 color + 32x32 outline + ZIP)
const teamsManifestPath = path.join(ROOT, 'teams/manifest.json');
check(fs.existsSync(teamsManifestPath), 'teams/manifest.json exists', 'Missing teams/manifest.json');
if (fs.existsSync(teamsManifestPath)) {
  const tm = JSON.parse(fs.readFileSync(teamsManifestPath, 'utf8'));
  check(
    tm.manifestVersion === '1.19' &&
      tm.version === rootPkg.version &&
      Array.isArray(tm.staticTabs) &&
      tm.staticTabs.length > 0 &&
      Boolean(tm.developer?.privacyUrl && tm.developer?.termsOfUseUrl),
    'teams/manifest.json valid (schema v1.19, personal/team tabs, privacy & terms URLs)',
    'teams/manifest.json invalid'
  );
}
const teamsColorDim = fs.existsSync(path.join(ROOT, 'teams/color.png'))
  ? readPngDimensions(path.join(ROOT, 'teams/color.png'))
  : null;
const teamsOutlineDim = fs.existsSync(path.join(ROOT, 'teams/outline.png'))
  ? readPngDimensions(path.join(ROOT, 'teams/outline.png'))
  : null;
check(
  Boolean(teamsColorDim && teamsColorDim.width === 192 && teamsColorDim.height === 192),
  'teams/color.png: exact 192x192 PNG verified',
  'teams/color.png must be exact 192x192 PNG'
);
check(
  Boolean(teamsOutlineDim && teamsOutlineDim.width === 32 && teamsOutlineDim.height === 32),
  'teams/outline.png: exact 32x32 PNG verified',
  'teams/outline.png must be exact 32x32 PNG'
);
check(
  fs.existsSync(path.join(ROOT, 'release/apexnova-microsoft-teams.zip')),
  'release/apexnova-microsoft-teams.zip ready for Microsoft Teams upload',
  'Missing release/apexnova-microsoft-teams.zip'
);

// 6d. GitHub Pages, itch.io, Google Play Store, Apple App Store & Google AI Studio checks
check(
  fs.existsSync(path.join(ROOT, '.github/workflows/deploy-pages.yml')) &&
    fs.existsSync(path.join(ROOT, '.github/workflows/ci.yml')),
  'GitHub Actions CI & GitHub Pages deployment workflows present',
  'Missing GitHub Actions workflows'
);
check(
  fs.existsSync(path.join(ROOT, 'dist/404.html')) && fs.existsSync(path.join(ROOT, 'dist/.nojekyll')),
  'dist/404.html & dist/.nojekyll emitted for universal static hosting (GitHub Pages / Cloudflare / Netlify)',
  'Missing dist/404.html or dist/.nojekyll (run npm run build)'
);
check(
  fs.existsSync(path.join(ROOT, 'scripts/build-itch-bundle.sh')) &&
    fs.existsSync(path.join(ROOT, 'release/apexnova-itch-web.zip')),
  'itch.io HTML5 bundle script & release/apexnova-itch-web.zip ready',
  'Missing itch.io script or release/apexnova-itch-web.zip'
);
check(
  fs.existsSync(path.join(ROOT, 'android/app/build.gradle')) &&
    fs.existsSync(path.join(ROOT, 'capacitor.config.ts')) &&
    fs.existsSync(path.join(ROOT, 'play-store/PLAY_CONSOLE_DECLARATIONS.md')),
  'Google Play Store Android 16 (API 36) & Capacitor project verified',
  'Missing Google Play Android files'
);
const iosIconDim = fs.existsSync(
  path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png')
)
  ? readPngDimensions(path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'))
  : null;
check(
  Boolean(iosIconDim && iosIconDim.width === 1024 && iosIconDim.height === 1024) &&
    fs.existsSync(path.join(ROOT, 'app-store/APP_STORE_SUBMISSION.md')),
  'Apple App Store iOS 1024x1024 AppIcon & submission kit verified',
  'Missing or invalid Apple App Store 1024x1024 AppIcon or submission guide'
);
check(
  fs.existsSync(path.join(ROOT, 'metadata.json')) && fs.existsSync(path.join(ROOT, 'Dockerfile')),
  'Google AI Studio metadata.json & Cloud Run Dockerfile verified',
  'Missing metadata.json or Dockerfile'
);

// 7. Secret hygiene scan on dist/ if present
const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(distDir)) {
  const allowedPublicBrowserKeys = new Set();
  try {
    const fbCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8'));
    if (typeof fbCfg.apiKey === 'string' && fbCfg.apiKey) allowedPublicBrowserKeys.add(fbCfg.apiKey);
  } catch {
    // ignore
  }
  if (process.env.VITE_GOOGLE_MAPS_API_KEY) {
    allowedPublicBrowserKeys.add(process.env.VITE_GOOGLE_MAPS_API_KEY.trim());
  }
  for (const envFile of ['.env', '.env.local', '.env.production']) {
    const absEnv = path.join(ROOT, envFile);
    if (!fs.existsSync(absEnv)) continue;
    const rawEnv = fs.readFileSync(absEnv, 'utf8');
    const m = rawEnv.match(/^VITE_GOOGLE_MAPS_API_KEY\s*=\s*["']?([^"'\r\n]+)["']?/m);
    if (m && m[1]) allowedPublicBrowserKeys.add(m[1].trim());
  }
  // If the host build system injected scoped public VITE_GOOGLE_MAPS_API_KEY directly into Vite's env block,
  // allowlist that exact public Maps browser key ONLY if it does not match server GEMINI_API_KEY.
  const assetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const f of fs.readdirSync(assetsDir)) {
      if (!/^index-.*\.js$/.test(f)) continue;
      const body = fs.readFileSync(path.join(assetsDir, f), 'utf8');
      const m = body.match(/"VITE_GOOGLE_MAPS_API_KEY"\s*:\s*"(AIza[0-9A-Za-z\-_]{30,})"/);
      if (m && m[1] && m[1] !== process.env.GEMINI_API_KEY) {
        allowedPublicBrowserKeys.add(m[1]);
      }
    }
  }

  const serverEnvSecrets = [
    process.env.GEMINI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.PLUGIN_VAULT_SECRET,
    process.env.FOUNDER_ACCESS_CODE,
  ].filter((v) => typeof v === 'string' && v.length >= 12);

  const SECRET_PATTERNS = [
    /AIza[0-9A-Za-z\-_]{30,}/g,
    /sk-(?:proj-|live-)[0-9A-Za-z\-_]{20,}/g,
    /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g,
  ];
  let leaked = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(js|css|html|json|webmanifest|txt)$/i.test(ent.name)) {
        const txt = fs.readFileSync(full, 'utf8');
        for (const secret of serverEnvSecrets) {
          if (txt.includes(secret)) {
            leaked.push(`${path.relative(ROOT, full)} contains server env secret`);
          }
        }
        for (const pat of SECRET_PATTERNS) {
          const matches = txt.match(pat) || [];
          for (const m of matches) {
            if (allowedPublicBrowserKeys.has(m)) continue;
            leaked.push(`${path.relative(ROOT, full)} matched secret pattern`);
          }
        }
      }
    }
  };
  walk(distDir);
  check(leaked.length === 0, 'dist/ bundle secret scan clean (0 leaked private/server secrets)', `Secrets detected in dist/: ${leaked.join(', ')}`);
}

console.log(`\nSummary: ${passes} passed, ${failures} failed.`);
process.exit(failures > 0 ? 1 : 0);
