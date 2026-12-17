#!/usr/bin/env node
/**
 * Builds the standalone "novatube" Vite + React + TypeScript project
 * under release/novatube-project/ and packages it into release/novatube-project.zip.
 * Pre-configured with https://novatube.ai.studio branding & zero server secrets.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'release', 'novatube-project');
const ZIP_PATH = path.join(ROOT, 'release', 'novatube-project.zip');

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
    if (ent.name === 'node_modules' || ent.name === 'dist' || ent.name === '.git') continue;
    const full = path.join(dirAbs, ent.name);
    const rel = path.relative(baseAbs, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      out.push(...collectFiles(full, baseAbs));
    } else if (ent.isFile()) {
      out.push({ name: `novatube/${rel}`, data: fs.readFileSync(full) });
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
    if (!/\.(js|css|html|json|webmanifest|txt|md|xml|toml|yml|yaml|ts|tsx|example)$/i.test(entry.name)) {
      continue;
    }
    const text = entry.data.toString('utf8');
    for (const secret of serverSecrets) {
      if (text.includes(secret)) {
        throw new Error(`Refusing novatube ZIP: ${entry.name} contains a server secret`);
      }
    }
    for (const pat of [/AIza[0-9A-Za-z\-_]{30,}/g, /sk-(?:proj-|live-)[0-9A-Za-z\-_]{20,}/g, /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g]) {
      const match = text.match(pat);
      if (match) {
        throw new Error(`Refusing novatube ZIP: ${entry.name} matched secret pattern`);
      }
    }
  }
}

function copyFileRel(relPath) {
  const src = path.join(ROOT, relPath);
  const dest = path.join(OUT_DIR, relPath);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing source file required for novatube project: ${relPath}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Package manifest & metadata
const pkg = {
  name: 'novatube',
  private: true,
  version: '1.0.0',
  type: 'module',
  description: 'NovaTube — Standalone Creator Video Platform & Upload Studio (https://novatube.ai.studio)',
  homepage: 'https://novatube.ai.studio',
  scripts: {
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
      name: 'novatube',
      description: 'NovaTube Creator Video Platform — Watch, upload up to 150 MB videos, manage drafts, and customize channels.',
      requestFramePermissions: [],
      majorCapabilities: [],
    },
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  path.join(OUT_DIR, '.env.example'),
  `# Base URL of the ApexNova / NovaTube backend API (set when hosting statically)\nVITE_API_BASE_URL=\nVITE_PUBLIC_ORIGIN=https://novatube.ai.studio\n`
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
    port: 3000,
    host: '0.0.0.0',
  },
  preview: {
    port: 3000,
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
    <title>NovaTube — Watch, Upload & Creator Studio</title>
    <meta
      name="description"
      content="NovaTube is a standalone creator video platform for uploading HD videos up to 150 MB, saving drafts, customizing channels, and watching on novatube.ai.studio."
    />
    <meta property="og:title" content="NovaTube — Creator Video Platform" />
    <meta property="og:description" content="Watch & upload on NovaTube (https://novatube.ai.studio)." />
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

fs.writeFileSync(
  path.join(OUT_DIR, 'README.md'),
  `# NovaTube (Standalone Project)

Standalone creator video platform extracted from **ApexNova AI** and pre-configured for **https://novatube.ai.studio**.

## Quick Start

\`\`\`bash
npm install
npm run dev
\`\`\`

Open \`http://localhost:3000\`, or point \`VITE_API_BASE_URL\` in \`.env\` (or \`public/runtime-config.js\`) to your deployed backend API server.

## Watch Online

Official hosted link: **https://novatube.ai.studio**
`
);

// 2. Public assets & runtime config
fs.mkdirSync(path.join(OUT_DIR, 'public'), { recursive: true });
fs.writeFileSync(
  path.join(OUT_DIR, 'public', 'runtime-config.js'),
  `// Optional: point NovaTube standalone frontend to your backend API origin\nwindow.__APEXNOVA_API_BASE__ = window.__APEXNOVA_API_BASE__ || '';\n`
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
import { ExternalLink, Globe, KeyRound, Tv } from 'lucide-react';
import { CreatorStudioHub, type StudioTab } from './components/CreatorStudioHub';
import { getApiBaseUrl, setRuntimeApiBaseUrl } from './lib/apiBase';

const NOVATUBE_PUBLIC_URL = 'https://novatube.ai.studio';

function parseRoute(pathname: string): {
  tab: StudioTab;
  watchId: string | null;
  channelHandle: string | null;
} {
  const clean = pathname.replace(/\\/+$/, '') || '/';
  const lower = clean.toLowerCase();
  if (lower === '/upload' || lower === '/videos/upload') {
    return { tab: 'upload', watchId: null, channelHandle: null };
  }
  if (lower === '/content' || lower === '/videos/content') {
    return { tab: 'content', watchId: null, channelHandle: null };
  }
  if (lower === '/dashboard' || lower === '/videos/dashboard') {
    return { tab: 'dashboard', watchId: null, channelHandle: null };
  }
  if (lower === '/channels' || lower === '/novatube/channels') {
    return { tab: 'channels', watchId: null, channelHandle: null };
  }
  const ch = clean.match(/^\\/(?:channel|c)\\/@?([a-zA-Z0-9_.-]{2,48})$/i);
  if (ch) {
    return { tab: 'discover', watchId: null, channelHandle: ch[1] };
  }
  const vid = clean.match(/^\\/(?:videos|watch|novatube)\\/([a-zA-Z0-9_-]{3,80})$/i);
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
      return window.localStorage.getItem('novatube_auth_token') || null;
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
          <h1 className="text-xl font-bold tracking-tight">NovaTube Standalone</h1>
          <p className="text-xs text-[#9BB0D4] leading-relaxed">
            Connected video hub ready for watching, chunked 150 MB uploads, draft management, and custom channels.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] text-white text-xs font-bold"
            >
              Launch NovaTube Studio
            </button>
            <a
              href={NOVATUBE_PUBLIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl border border-pink-500/45 bg-pink-500/10 text-pink-200 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Watch on novatube.ai.studio</span>
            </a>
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
            currentDisplayName="NovaTube Creator"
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
                <span>NovaTube Backend & Creator Token</span>
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#9BB0D4]">
                  Backend API Base URL (blank = same-origin /api)
                </label>
                <input
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  placeholder="https://apexnova-ai.ai.studio"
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
                  placeholder="Paste Firebase / ApexNova auth token"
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
                        window.localStorage.setItem('novatube_auth_token', tokenDraft.trim());
                      } catch {
                        // ignore
                      }
                      setIdToken(tokenDraft.trim());
                    }
                    setTokenModalOpen(false);
                    setToast('NovaTube connection settings saved!');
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

// 5. Build secret-free ZIP archive
const entries = collectFiles(OUT_DIR);
assertSecretHygiene(entries);
const zipBuffer = buildZip(entries);
fs.writeFileSync(ZIP_PATH, zipBuffer);

console.log(
  `[OK] Built standalone "novatube" project (${entries.length} files) -> release/novatube-project/ & release/novatube-project.zip (${(zipBuffer.length / 1024).toFixed(1)} KB)`
);
