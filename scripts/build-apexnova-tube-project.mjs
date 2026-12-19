#!/usr/bin/env node
/**
 * Builds the standalone, pre-compiled, ready-to-run "apexnova-tube" project
 * at /apexnova-tube/ (owned 100% by APEXNOVA, zero third-party links/secrets)
 * AND packages it into /release/apexnova-tube.zip.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'apexnova-tube');
const LEGACY_NOVATUBE_DIR = path.join(ROOT, 'release', 'novatube-project');
const LEGACY_NOVATUBE_ZIP = path.join(ROOT, 'release', 'novatube-project.zip');
const ZIP_PATH = path.join(ROOT, 'release', 'apexnova-tube.zip');

// Clean up any third-party novatube artifacts
fs.rmSync(LEGACY_NOVATUBE_DIR, { recursive: true, force: true });
fs.rmSync(LEGACY_NOVATUBE_ZIP, { force: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const cleanName = name.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const compressed = zlib.deflateRawSync(data, { level: 6 });
    const crc = crc32(data);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0, 6);
    localHdr.writeUInt16LE(8, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(data.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);
    localParts.push(localHdr, nameBuf, compressed);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(data.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);
    centralParts.push(centralHdr, nameBuf);

    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function collectFiles(dirAbs, baseAbs = dirAbs) {
  const out = [];
  if (!fs.existsSync(dirAbs)) return out;
  for (const ent of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = path.join(dirAbs, ent.name);
    const rel = path.relative(baseAbs, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      out.push(...collectFiles(full, baseAbs));
    } else if (ent.isFile()) {
      out.push({ name: `apexnova-tube/${rel}`, data: fs.readFileSync(full) });
    }
  }
  return out;
}

function assertSecretHygiene(entries) {
  const serverSecrets = [
    process.env.GEMINI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.PLUGIN_VAULT_SECRET,
    process.env.FOUNDER_ACCESS_CODE,
  ].filter((v) => typeof v === 'string' && v.length >= 12);

  for (const entry of entries) {
    if (!/\.(js|mjs|css|html|json|webmanifest|txt|md|xml|toml|yml|yaml|ts|tsx|example)$/i.test(entry.name)) {
      continue;
    }
    const text = entry.data.toString('utf8');
    for (const secret of serverSecrets) {
      if (text.includes(secret)) {
        throw new Error(`Refusing apexnova-tube ZIP: ${entry.name} contains a server secret`);
      }
    }
    for (const pat of [/AIza[0-9A-Za-z\-_]{30,}/g, /sk-(?:proj-|live-)[0-9A-Za-z\-_]{20,}/g, /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g]) {
      const match = text.match(pat);
      if (match) {
        throw new Error(`Refusing apexnova-tube ZIP: ${entry.name} matched secret pattern`);
      }
    }
  }
}

function copyFileRel(relPath) {
  const src = path.join(ROOT, relPath);
  const dest = path.join(OUT_DIR, relPath);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing source file required for apexnova-tube project: ${relPath}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Package manifest & metadata
const pkg = {
  name: 'apexnova-tube',
  private: true,
  version: '1.0.0',
  type: 'module',
  description: 'ApexNova Tube — APEXNOVA Own Standalone Creator Video Platform & Upload Studio',
  scripts: {
    start: 'node server.mjs',
    dev: 'vite',
    build: 'vite build',
    preview: 'vite preview',
    lint: 'tsc --noEmit',
  },
  dependencies: {
    'framer-motion': '^14.14.0',
    'lucide-react': '^0.546.0',
    react: '^19.0.1',
    'react-dom': '^19.0.1',
  },
  devDependencies: {
    '@tailwindcss/vite': '^4.3.3',
    '@types/node': '^22.14.0',
    '@types/react': '^19.3.0',
    '@types/react-dom': '^19.3.0',
    '@vitejs/plugin-react': '^6.1.1',
    tailwindcss: '^4.3.3',
    typescript: '^7.0.2',
    vite: '^8.3.0',
  },
};
fs.writeFileSync(path.join(OUT_DIR, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');

fs.writeFileSync(
  path.join(OUT_DIR, 'metadata.json'),
  JSON.stringify(
    {
      name: 'ApexNova Tube',
      description: 'ApexNova Tube — APEXNOVA creator video platform for uploading HD videos up to 150 MB, saving drafts, and customizing channels.',
      requestFramePermissions: [],
      majorCapabilities: [],
    },
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  path.join(OUT_DIR, '.env.example'),
  `# Optional: point ApexNova Tube standalone frontend to your main ApexNova backend server\nPORT=3100\nAPEXNOVA_API_BASE=\nVITE_API_BASE_URL=\n`
);

fs.writeFileSync(
  path.join(OUT_DIR, 'tsconfig.json'),
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        useDefineForClassFields: false,
        module: 'ESNext',
        types: ['vite/client'],
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        skipLibCheck: true,
        moduleResolution: 'bundler',
        isolatedModules: true,
        moduleDetection: 'force',
        allowJs: true,
        jsx: 'react-jsx',
        allowImportingTsExtensions: true,
        noEmit: true,
      },
      exclude: ['dist'],
    },
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  path.join(OUT_DIR, 'vite.config.ts'),
  `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3100,
    host: '0.0.0.0',
  },
  preview: {
    port: 3100,
    host: '0.0.0.0',
  },
});
`
);

fs.writeFileSync(
  path.join(OUT_DIR, 'index.html'),
  `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#060913" />
    <title>ApexNova Tube — Watch, Upload & Creator Studio</title>
    <meta
      name="description"
      content="ApexNova Tube is your own standalone APEXNOVA video platform for HD 150 MB uploads, drafts, channels, and Verified Web UPI promotion."
    />
    <meta property="og:title" content="ApexNova Tube — Creator Video Platform" />
    <meta property="og:description" content="Watch & upload on ApexNova Tube." />
    <link rel="icon" type="image/png" href="./pwa-192x192.png" />
  </head>
  <body class="bg-[#040814] text-[#F4F7FC] antialiased">
    <div id="root"></div>
    <script src="./runtime-config.js"></script>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
);

// Zero-dependency production server serving pre-built dist/ + proxying /api/* when APEXNOVA_API_BASE is set
fs.writeFileSync(
  path.join(OUT_DIR, 'server.mjs'),
  `import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3100);
const API_BASE = String(process.env.APEXNOVA_API_BASE || '').trim().replace(/\\/+$/, '');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', 'http://localhost');

    if (API_BASE && reqUrl.pathname.startsWith('/api/')) {
      const target = API_BASE + reqUrl.pathname + reqUrl.search;
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = { ...req.headers };
      delete headers.host;
      const upstream = await fetch(target, {
        method: req.method,
        headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      });
      res.writeHead(upstream.status, Object.fromEntries(upstream.headers.entries()));
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
      return;
    }

    const cleanPath = decodeURIComponent(reqUrl.pathname).replace(/^\\/+/, '');
    let filePath = path.resolve(DIST_DIR, cleanPath || 'index.html');
    if (!filePath.startsWith(DIST_DIR + path.sep) && filePath !== path.join(DIST_DIR, 'index.html')) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(\`ApexNova Tube running at http://localhost:\${PORT}\`);
});
`
);

fs.writeFileSync(
  path.join(OUT_DIR, 'START_APEXNOVA_TUBE.bat'),
  `@echo off\r\necho Starting ApexNova Tube on http://localhost:3100 ...\r\nstart "" http://localhost:3100\r\nnode server.mjs\r\npause\r\n`
);

fs.writeFileSync(
  path.join(OUT_DIR, 'START_APEXNOVA_TUBE.command'),
  `#!/bin/bash\ncd "$(dirname "$0")"\necho "Starting ApexNova Tube on http://localhost:3100 ..."\nnode server.mjs\n`
);
try {
  fs.chmodSync(path.join(OUT_DIR, 'START_APEXNOVA_TUBE.command'), 0o755);
} catch {
  // ignore chmod failure on non-posix filesystems
}

fs.writeFileSync(
  path.join(OUT_DIR, 'Dockerfile'),
  `FROM node:22-alpine\nWORKDIR /app\nCOPY . .\nENV PORT=3100\nEXPOSE 3100\nCMD ["node", "server.mjs"]\n`
);

fs.writeFileSync(
  path.join(OUT_DIR, 'README.md'),
  `# ApexNova Tube (Standalone Project)

Your own standalone **ApexNova Tube** video platform project — pre-built and ready to run with zero manual setup.

## Run Immediately (No Build Step Required)

- **Windows**: Double-click \`START_APEXNOVA_TUBE.bat\`
- **Mac / Linux**: Run \`./START_APEXNOVA_TUBE.command\` or \`node server.mjs\`

Then open \`http://localhost:3100\`.

To connect this standalone ApexNova Tube server to your main ApexNova backend API:

\`\`\`bash
APEXNOVA_API_BASE=https://your-apexnova-domain.example node server.mjs
\`\`\`

Or develop live with Vite:

\`\`\`bash
npm install
npm run dev
\`\`\`
`
);

// 2. Public assets & runtime config
fs.mkdirSync(path.join(OUT_DIR, 'public'), { recursive: true });
fs.writeFileSync(
  path.join(OUT_DIR, 'public', 'runtime-config.js'),
  `// Optional: point ApexNova Tube standalone frontend to your own ApexNova backend API\nwindow.__APEXNOVA_API_BASE__ = window.__APEXNOVA_API_BASE__ || '';\n`
);
for (const asset of ['favicon.ico', 'favicon-32x32.png', 'pwa-192x192.png', 'pwa-512x512.png', 'icon.svg', 'apple-touch-icon.png']) {
  const src = path.join(ROOT, 'public', asset);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(OUT_DIR, 'public', asset));
  }
}

// 3. Copy source modules cleanly
const filesToCopy = [
  'src/components/CreatorStudioHub.tsx',
  'src/components/MotionPrimitives.tsx',
  'src/lib/aiClient.ts',
  'src/lib/apiBase.ts',
  'src/lib/byokGeminiClient.ts',
  'src/lib/perfMonitor.ts',
  'src/lib/soundEffects.ts',
  'src/lib/playBillingAndAds.ts',
  'src/lib/androidBackBridge.ts',
  'src/lib/safeExternalNav.ts',
  'src/types/apex.ts',
];
for (const rel of filesToCopy) {
  copyFileRel(rel);
}

// Copy Tailwind v4 index.css without katex external dependency
const rawCss = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
const cleanCss = rawCss.replace(/@import\s+["']katex\/dist\/katex\.min\.css["'];?\s*/g, '');
fs.writeFileSync(path.join(OUT_DIR, 'src', 'index.css'), cleanCss);

// 4. Standalone main.tsx & App.tsx
fs.writeFileSync(
  path.join(OUT_DIR, 'src', 'main.tsx'),
  `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`
);

fs.writeFileSync(
  path.join(OUT_DIR, 'src', 'App.tsx'),
  `import React, { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Globe, KeyRound, Play, Tv } from 'lucide-react';
import { CreatorStudioHub, type StudioTab } from './components/CreatorStudioHub';
import { getApiBaseUrl, setRuntimeApiBaseUrl } from './lib/apiBase';

function parseRoute(pathname: string): {
  tab: StudioTab;
  watchId: string | null;
  channelHandle: string | null;
} {
  const clean = pathname.replace(/\\/+$/, '') || '/';
  const lower = clean.toLowerCase();
  if (lower === '/upload' || lower === '/videos/upload' || lower === '/apexnova-tube/upload') {
    return { tab: 'upload', watchId: null, channelHandle: null };
  }
  if (lower === '/content' || lower === '/videos/content' || lower === '/apexnova-tube/content') {
    return { tab: 'content', watchId: null, channelHandle: null };
  }
  if (lower === '/dashboard' || lower === '/videos/dashboard' || lower === '/apexnova-tube/dashboard') {
    return { tab: 'dashboard', watchId: null, channelHandle: null };
  }
  if (lower === '/channels' || lower === '/apexnova-tube/channels') {
    return { tab: 'channels', watchId: null, channelHandle: null };
  }
  const ch = clean.match(/^\\/(?:channel|c)\\/@?([a-zA-Z0-9_.-]{2,48})$/i);
  if (ch) {
    return { tab: 'discover', watchId: null, channelHandle: ch[1] };
  }
  const vid = clean.match(/^\\/(?:videos|watch|apexnova-tube)\\/([a-zA-Z0-9_-]{3,80})$/i);
  if (vid) {
    return { tab: 'discover', watchId: vid[1], channelHandle: null };
  }
  return { tab: 'discover', watchId: null, channelHandle: null };
}

export default function App() {
  const initial = parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/');
  const [studioOpen, setStudioOpen] = useState(true);
  const [tab, setTab] = useState<StudioTab>(initial.tab);
  const [watchId, setWatchId] = useState<string | null>(initial.watchId);
  const [channelHandle, setChannelHandle] = useState<string | null>(initial.channelHandle);
  const [idToken, setIdToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('apexnova_tube_auth_token') || null;
    } catch {
      return null;
    }
  });
  const [apiInput, setApiInput] = useState<string>(() => getApiBaseUrl() || '');
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenDraft, setTokenDraft] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#040814] text-[#F4F7FC] flex flex-col items-center justify-center p-4">
        <div className="max-w-lg w-full rounded-2xl border border-[#1E2B4A] bg-[#0B1120] p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899] flex items-center justify-center shadow-lg">
            <Tv className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">ApexNova Tube</h1>
          <p className="text-xs text-[#9BB0D4] leading-relaxed">
            Your own APEXNOVA Creator Video Platform — chunked 150 MB uploads, drafts, replacement edits, and custom channels.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Open ApexNova Tube</span>
            </button>
            <button
              type="button"
              onClick={() => setTokenModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-[#1E2B4A] bg-[#0F172A] text-xs font-semibold text-[#C5D2E8] inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-[#2E7BFF]" />
              <span>Backend / Sign-In</span>
            </button>
          </div>
        </div>

        {studioOpen && (
          <CreatorStudioHub
            open={studioOpen}
            onClose={() => setStudioOpen(false)}
            idToken={idToken}
            currentUid={null}
            currentEmail={null}
            currentDisplayName="APEXNOVA Creator"
            onRequireSignIn={() => setTokenModalOpen(true)}
            onUsePromptInChat={(promptText) => {
              navigator.clipboard?.writeText(promptText).catch(() => undefined);
              setToast('Prompt copied to clipboard!');
            }}
            initialWatchId={watchId}
            initialChannelHandle={channelHandle}
            initialTab={tab}
            onConsumedDeepLink={() => {
              setWatchId(null);
              setChannelHandle(null);
            }}
            onWatchChange={(vid) => setWatchId(vid)}
            onTabChange={(next) => setTab(next)}
            onChannelChange={(ch) => setChannelHandle(ch)}
            onNotify={(msg) => setToast(msg)}
          />
        )}

        {tokenModalOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-md rounded-2xl border border-[#1E2B4A] bg-[#0B1120] p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold">
                <KeyRound className="w-4 h-4 text-[#2E7BFF]" />
                <span>ApexNova Tube Backend & Creator Token</span>
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#9BB0D4]">
                  ApexNova Backend URL (blank = same-origin /api)
                </label>
                <input
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  placeholder="https://your-apexnova-server.example"
                  className="w-full px-3 py-2 rounded-xl border border-[#1E2B4A] bg-[#070B16] text-xs"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#9BB0D4]">
                  Creator Auth Bearer Token (optional for uploads & drafts)
                </label>
                <input
                  type="password"
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                  placeholder="Paste your ApexNova auth token"
                  className="w-full px-3 py-2 rounded-xl border border-[#1E2B4A] bg-[#070B16] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTokenModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#1E2B4A] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRuntimeApiBaseUrl(apiInput);
                    if (tokenDraft.trim()) {
                      try {
                        window.localStorage.setItem('apexnova_tube_auth_token', tokenDraft.trim());
                      } catch {
                        // ignore
                      }
                      setIdToken(tokenDraft.trim());
                    }
                    setTokenModalOpen(false);
                    setToast('ApexNova Tube settings saved!');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                >
                  Save Settings
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-xl bg-[#0F172A] border border-[#2E7BFF]/45 text-xs font-semibold text-white shadow-xl">
            {toast}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
`
);

// 5. Pre-compile dist/ directly inside apexnova-tube/ so the user can start it with zero build work!
execFileSync('npx', ['vite', 'build'], { cwd: OUT_DIR, stdio: 'inherit' });

// 6. Verify standalone TypeScript check inside apexnova-tube/
execFileSync('npx', ['tsc', '--noEmit'], { cwd: OUT_DIR, stdio: 'inherit' });

// 7. Build secret-free ready-to-run ZIP archive (includes source + pre-built dist/ + server.mjs)
const entries = collectFiles(OUT_DIR);
assertSecretHygiene(entries);
const zipBuffer = buildZip(entries);
fs.mkdirSync(path.dirname(ZIP_PATH), { recursive: true });
fs.writeFileSync(ZIP_PATH, zipBuffer);

console.log(
  `[OK] Built ready-to-run "apexnova-tube" project (${entries.length} files, pre-built dist/ + server.mjs) -> apexnova-tube/ & release/apexnova-tube.zip (${(zipBuffer.length / 1024).toFixed(1)} KB)`
);
