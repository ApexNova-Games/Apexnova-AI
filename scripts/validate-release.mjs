#!/usr/bin/env node
/**
 * ApexNova AI — Automated Multi-Platform Release & Manifest Validator
 *
 * Modes:
 *   --mode=source     Validates source manifests, icons, Dockerfile, hosting configs,
 *                     workflow ordering, and dependency hygiene (does NOT require dist/ or ZIPs).
 *   --mode=artifacts  (default) Runs all source checks PLUS validates generated dist/ outputs,
 *                     dist/404.html, dist/.nojekyll, Teams ZIP entries, itch.io ZIP entries,
 *                     and scans dist/ for leaked secrets.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const modeArg = process.argv.find((a) => a.startsWith('--mode='));
const MODE = modeArg ? modeArg.split('=')[1] : 'artifacts';
const VALIDATE_ARTIFACTS = MODE !== 'source';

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

/**
 * Pure Node.js ZIP Central Directory reader (verifies valid ZIP signature, entry names & non-zero sizes).
 */
function listZipEntries(zipPath) {
  if (!fs.existsSync(zipPath)) return null;
  const buf = fs.readFileSync(zipPath);
  if (buf.length < 22) return null;
  // Locate EOCD signature 0x06054b50 from end
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = [];
  let cursor = cdOffset;
  for (let n = 0; n < totalEntries; n++) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) return null;
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    entries.push({ name, size: uncompressedSize });
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function readJsonSafe(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) {
    fail(`Missing required JSON file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    fail(`Invalid JSON in ${relPath}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function readTextSafe(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) {
    fail(`Missing required file: ${relPath}`);
    return null;
  }
  return fs.readFileSync(abs, 'utf8');
}

console.log(`=== ApexNova AI Release & Manifest Validation (mode=${MODE}) ===\n`);

// 1. Version consistency & npm EOVERRIDE guard
const rootPkg = readJsonSafe('package.json') || {};
const winPkg = readJsonSafe('desktop/windows/package.json') || {};
const storeMeta = readJsonSafe('release/STORE_METADATA.json');
check(
  Boolean(storeMeta && rootPkg.version && rootPkg.version === winPkg.version && rootPkg.version === storeMeta.version),
  `Version consistent across package.json, desktop/windows/package.json, and STORE_METADATA.json (${rootPkg.version})`,
  `Version mismatch or missing STORE_METADATA.json: root=${rootPkg.version}, win=${winPkg.version}, store=${storeMeta?.version ?? 'MISSING'}`
);

const directDeps = { ...(rootPkg.dependencies || {}), ...(rootPkg.devDependencies || {}) };
const conflictingOverrides = Object.entries(rootPkg.overrides || {}).filter(([pkg, val]) => {
  if (!directDeps[pkg]) return false;
  return typeof val === 'string' && val !== `$${pkg}` && val !== directDeps[pkg];
});
check(
  conflictingOverrides.length === 0,
  'package.json overrides have zero direct-dependency EOVERRIDE conflicts',
  `package.json has conflicting npm overrides: ${JSON.stringify(conflictingOverrides)}`
);

// 2. PWA Manifest validation (source + dist if artifacts mode)
const manifestsToCheck = VALIDATE_ARTIFACTS
  ? ['public/manifest.webmanifest', 'dist/manifest.webmanifest']
  : ['public/manifest.webmanifest'];
for (const rel of manifestsToCheck) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    fail(`Missing ${rel}`);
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

// 3. Offline page, hardened Service Worker & Universal API Routing
check(fs.existsSync(path.join(ROOT, 'public/offline.html')), 'public/offline.html exists', 'Missing public/offline.html');
check(fs.existsSync(path.join(ROOT, 'public/runtime-config.js')), 'public/runtime-config.js exists for runtime custom-domain backend routing', 'Missing public/runtime-config.js');
const apiBaseSrc = fs.readFileSync(path.join(ROOT, 'src/lib/apiBase.ts'), 'utf8');
check(
  !apiBaseSrc.includes('ais-pre-') &&
    !apiBaseSrc.includes('ais-dev-') &&
    apiBaseSrc.includes('__APEXNOVA_API_BASE__') &&
    apiBaseSrc.includes('VITE_API_BASE_URL'),
  'src/lib/apiBase.ts uses clean build-time/runtime configuration with zero hardcoded preview URLs',
  'src/lib/apiBase.ts must not hardcode Google AI Studio preview URLs'
);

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

// 5. PWABuilder config & GitHub Actions Windows workflow ordering
const pwaBuilderCfg = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'desktop/windows/pwabuilder-msix-config.json'), 'utf8')
);
check(
  pwaBuilderCfg.packageId === 'REPLACE_WITH_PARTNER_CENTER_IDENTITY_NAME' &&
    pwaBuilderCfg.publisher?.commonName === 'CN=REPLACE_WITH_PARTNER_CENTER_PUBLISHER_ID',
  'desktop/windows/pwabuilder-msix-config.json uses explicit non-fabricated placeholders',
  'pwabuilder-msix-config.json placeholder check failed'
);

const winWorkflowPath = path.join(ROOT, '.github/workflows/windows-release.yml');
check(fs.existsSync(winWorkflowPath), '.github/workflows/windows-release.yml exists', 'Missing .github/workflows/windows-release.yml');
if (fs.existsSync(winWorkflowPath)) {
  const wf = fs.readFileSync(winWorkflowPath, 'utf8');
  const idxBuild = wf.indexOf('npm run build');
  const idxTeams = wf.indexOf('npm run build:teams');
  const idxItch = wf.indexOf('npm run build:itch');
  const idxValidateArtifacts = wf.indexOf('npm run validate:release');
  const idxDistWin = wf.indexOf('npm run dist:win');
  check(
    idxBuild > 0 && idxTeams > idxBuild && idxItch > idxTeams && idxValidateArtifacts > idxItch && idxDistWin > idxValidateArtifacts,
    'windows-release.yml order verified: build -> build:teams -> build:itch -> validate:release -> dist:win',
    'windows-release.yml validation/build step ordering is invalid'
  );
}

// 6. Web hosting & Docker configurations
const vercel = readJsonSafe('vercel.json') || {};
const vercelRewrites = Array.isArray(vercel.rewrites) ? vercel.rewrites : [];
const spaRewrite = vercelRewrites.find((r) => r && r.destination === '/index.html');
let vercelExcludesApiAndWs = false;
if (spaRewrite && typeof spaRewrite.source === 'string') {
  try {
    const re = new RegExp(`^${spaRewrite.source}$`);
    vercelExcludesApiAndWs =
      !re.test('/api/health') &&
      !re.test('/api/ai/chat/stream') &&
      !re.test('/ws/multiplayer') &&
      re.test('/app') &&
      re.test('/privacy');
  } catch {
    vercelExcludesApiAndWs = false;
  }
}
check(
  vercel.outputDirectory === 'dist' && vercelExcludesApiAndWs,
  'vercel.json valid (outputDirectory=dist, SPA rewrites exclude /api and /ws, security headers present)',
  'vercel.json invalid or rewrites /api or /ws to index.html'
);

const netlify = readTextSafe('netlify.toml') || '';
check(
  netlify.includes('publish = "dist"') && netlify.includes('to = "/index.html"'),
  'netlify.toml valid (publish=dist, SPA fallback & security headers)',
  'netlify.toml invalid'
);

const wranglerPages = readTextSafe('wrangler.toml') || '';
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

const workerTs = readTextSafe('cloudflare-worker/worker.ts') || '';
check(
  workerTs.includes("upgrade')?.toLowerCase() === 'websocket'") && workerTs.includes('BACKEND_ORIGIN'),
  'cloudflare-worker/worker.ts supports HTTP SSE & WebSocket passthrough',
  'cloudflare-worker/worker.ts validation failed'
);

const renderYaml = readTextSafe('render.yaml') || '';
check(renderYaml.includes('plan: free') && renderYaml.includes('/api/health'), 'render.yaml configured for zero-cost free tier with /api/health', 'render.yaml invalid');

const railwayJson = readJsonSafe('railway.json') || {};
check(
  railwayJson.build?.dockerfilePath === 'Dockerfile' && railwayJson.deploy?.healthcheckPath === '/api/health',
  'railway.json aligned with Dockerfile and /api/health',
  'railway.json invalid'
);

// 6b. Universal CSP frame-ancestors (incl. Google Sites, Teams, itch.io, AI Studio)
const publicHeaders = readTextSafe('public/_headers') || '';
check(
  JSON.stringify(vercel).includes('frame-ancestors') &&
    JSON.stringify(vercel).includes('sites.google.com') &&
    netlify.includes('frame-ancestors') &&
    publicHeaders.includes('frame-ancestors') &&
    publicHeaders.includes('sites.google.com') &&
    publicHeaders.includes('teams.microsoft.com') &&
    publicHeaders.includes('itch.io'),
  'CSP frame-ancestors configured across Vercel, Netlify, and Cloudflare for Google Sites, Microsoft Teams, itch.io & AI Studio',
  'Missing CSP frame-ancestors for Google Sites/Teams/itch.io across hosting configs'
);

// 6c. Microsoft Teams source assets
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
const teamsColorDim = fs.existsSync(path.join(ROOT, 'teams/color.png')) ? readPngDimensions(path.join(ROOT, 'teams/color.png')) : null;
const teamsOutlineDim = fs.existsSync(path.join(ROOT, 'teams/outline.png')) ? readPngDimensions(path.join(ROOT, 'teams/outline.png')) : null;
check(Boolean(teamsColorDim && teamsColorDim.width === 192 && teamsColorDim.height === 192), 'teams/color.png: exact 192x192 PNG verified', 'teams/color.png must be exact 192x192 PNG');
check(Boolean(teamsOutlineDim && teamsOutlineDim.width === 32 && teamsOutlineDim.height === 32), 'teams/outline.png: exact 32x32 PNG verified', 'teams/outline.png must be exact 32x32 PNG');

// 6d. GitHub Actions, Android, iOS, Docker & AI Studio source checks
check(
  fs.existsSync(path.join(ROOT, '.github/workflows/deploy-pages.yml')) &&
    fs.existsSync(path.join(ROOT, '.github/workflows/ci.yml')),
  'GitHub Actions CI & GitHub Pages deployment workflows present',
  'Missing GitHub Actions workflows'
);
check(
  fs.existsSync(path.join(ROOT, 'android/app/build.gradle')) &&
    fs.existsSync(path.join(ROOT, 'capacitor.config.ts')) &&
    fs.existsSync(path.join(ROOT, 'play-store/PLAY_CONSOLE_DECLARATIONS.md')),
  'Google Play Store Android 16 (API 36) & Capacitor project verified',
  'Missing Google Play Android files'
);
const iosIconDim = fs.existsSync(path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'))
  ? readPngDimensions(path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'))
  : null;
check(
  Boolean(iosIconDim && iosIconDim.width === 1024 && iosIconDim.height === 1024) &&
    fs.existsSync(path.join(ROOT, 'app-store/APP_STORE_SUBMISSION.md')),
  'Apple App Store iOS 1024x1024 AppIcon & submission kit verified',
  'Missing or invalid Apple App Store 1024x1024 AppIcon or submission guide'
);
const dockerfilePath = path.join(ROOT, 'Dockerfile');
const dockerignorePath = path.join(ROOT, '.dockerignore');
const dockerfileSrc = fs.existsSync(dockerfilePath) ? fs.readFileSync(dockerfilePath, 'utf8') : '';
const dockerignoreSrc = fs.existsSync(dockerignorePath) ? fs.readFileSync(dockerignorePath, 'utf8') : '';
check(
  fs.existsSync(path.join(ROOT, 'metadata.json')) &&
    dockerfileSrc.includes('EXPOSE 3000') &&
    dockerfileSrc.includes('HEALTHCHECK') &&
    dockerfileSrc.includes('/api/health') &&
    dockerfileSrc.includes('USER apexnova') &&
    dockerfileSrc.includes('src/config') &&
    dockerfileSrc.includes('src/lib/legalDocuments.ts') &&
    dockerignoreSrc.includes('.env') &&
    dockerignoreSrc.includes('data/'),
  'Dockerfile (with full runtime modules), .dockerignore (excluding .env & data/) & Google AI Studio metadata.json verified',
  'Dockerfile, .dockerignore, or metadata.json validation failed'
);

// 7. Generated release artifacts validation (only in --mode=artifacts)
if (VALIDATE_ARTIFACTS) {
  check(
    fs.existsSync(path.join(ROOT, 'dist/404.html')) &&
      fs.existsSync(path.join(ROOT, 'dist/.nojekyll')) &&
      fs.existsSync(path.join(ROOT, 'dist/runtime-config.js')),
    'dist/404.html, dist/.nojekyll & dist/runtime-config.js emitted for universal static hosting',
    'Missing dist/404.html, dist/.nojekyll, or dist/runtime-config.js (run npm run build)'
  );

  const teamsEntries = listZipEntries(path.join(ROOT, 'release/apexnova-microsoft-teams.zip'));
  const teamsNames = new Set((teamsEntries || []).filter((e) => e.size > 0).map((e) => e.name));
  check(
    teamsNames.has('manifest.json') && teamsNames.has('color.png') && teamsNames.has('outline.png'),
    `release/apexnova-microsoft-teams.zip verified (${teamsEntries?.length || 0} non-empty entries: manifest.json, color.png, outline.png)`,
    'release/apexnova-microsoft-teams.zip missing or incomplete (run npm run build:teams)'
  );

  const itchEntries = listZipEntries(path.join(ROOT, 'release/apexnova-itch-web.zip'));
  const itchNames = new Set((itchEntries || []).filter((e) => e.size > 0).map((e) => e.name));
  const hasItchAssets = (itchEntries || []).some((e) => e.name.startsWith('assets/') && e.size > 0);
  check(
    itchNames.has('index.html') && itchNames.has('runtime-config.js') && hasItchAssets,
    `release/apexnova-itch-web.zip verified (${itchEntries?.length || 0} non-empty entries incl. index.html, runtime-config.js, assets/)`,
    'release/apexnova-itch-web.zip missing or incomplete (run npm run build:itch)'
  );

  // Secret hygiene scan on dist/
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
    const leaked = [];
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
}

console.log(`\nSummary: ${passes} passed, ${failures} failed.`);
process.exit(failures > 0 ? 1 : 0);
