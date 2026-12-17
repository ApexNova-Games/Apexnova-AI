#!/usr/bin/env node
/**
 * ApexNova AI — All-Platform Release Folders & Secret-Free ZIP Packager
 * Generates organized directories under release/<target>/ AND clean secret-free ZIP archives
 * under release/apexnova-<target>.zip for all 13 deployment & store targets:
 *   web, itch-io, play-store, app-store, microsoft-store, microsoft-teams,
 *   vercel, netlify, github, cloudflare, nintendo, playstation, xbox
 *
 * Keeps release/<target>/ lightweight on disk by reading dist/ directly into ZIP memory
 * instead of duplicating hundreds of extracted dist/ files across 8 folders.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const RELEASE_DIR = path.join(ROOT, 'release');
const DIST_DIR = path.join(ROOT, 'dist');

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

function getAllowedPublicKeys() {
  const allowed = new Set();
  try {
    const fbCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8'));
    if (typeof fbCfg.apiKey === 'string' && fbCfg.apiKey) allowed.add(fbCfg.apiKey);
  } catch {
    // ignore
  }
  if (process.env.VITE_GOOGLE_MAPS_API_KEY) {
    allowed.add(process.env.VITE_GOOGLE_MAPS_API_KEY.trim());
  }
  return allowed;
}

const FORBIDDEN_FILENAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  'serviceAccountKey.json',
  'google-services.json',
]);

function isExcludedPath(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const base = path.basename(norm);
  if (FORBIDDEN_FILENAMES.has(base)) return true;
  if (/\.(keystore|jks|p12|pfx|mobileprovision|pem|key)$/i.test(base)) return true;
  if (/(^|\/)(node_modules|\.git|\.gradle|build|\.cxx|DerivedData|dist-itch)(\/|$)/.test(norm)) return true;
  return false;
}

function copySafeItem(srcAbs, destAbs) {
  if (!fs.existsSync(srcAbs)) return false;
  const rel = path.relative(ROOT, srcAbs);
  if (isExcludedPath(rel)) return false;

  const stat = fs.statSync(srcAbs);
  if (stat.isDirectory()) {
    fs.mkdirSync(destAbs, { recursive: true });
    for (const ent of fs.readdirSync(srcAbs, { withFileTypes: true })) {
      copySafeItem(path.join(srcAbs, ent.name), path.join(destAbs, ent.name));
    }
    return true;
  }
  if (stat.isFile()) {
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.copyFileSync(srcAbs, destAbs);
    return true;
  }
  return false;
}

function collectFilesFromDir(dirAbs, prefix = '', baseAbs = dirAbs) {
  const out = [];
  if (!fs.existsSync(dirAbs)) return out;
  for (const ent of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, ent.name);
    const rel = path.relative(baseAbs, full).replace(/\\/g, '/');
    if (isExcludedPath(rel)) continue;
    if (ent.isDirectory()) {
      out.push(...collectFilesFromDir(full, prefix, baseAbs));
    } else if (ent.isFile()) {
      out.push({
        name: prefix ? `${prefix.replace(/\/+$/, '')}/${rel}` : rel,
        data: fs.readFileSync(full),
      });
    }
  }
  return out;
}

function assertSecretHygiene(targetName, entries) {
  const allowed = getAllowedPublicKeys();
  const serverSecrets = [
    process.env.GEMINI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.PLUGIN_VAULT_SECRET,
    process.env.FOUNDER_ACCESS_CODE,
  ].filter((v) => typeof v === 'string' && v.length >= 12);

  for (const entry of entries) {
    if (!/\.(js|css|html|json|webmanifest|txt|md|xml|toml|yml|yaml|ts)$/i.test(entry.name)) continue;
    const text = entry.data.toString('utf8');
    const mapsMatch = text.match(/"VITE_GOOGLE_MAPS_API_KEY"\s*:\s*"(AIza[0-9A-Za-z\-_]{30,})"/);
    if (mapsMatch && mapsMatch[1] && mapsMatch[1] !== process.env.GEMINI_API_KEY) {
      allowed.add(mapsMatch[1]);
    }
    for (const secret of serverSecrets) {
      if (text.includes(secret)) {
        throw new Error(`[${targetName}] Refusing ZIP: ${entry.name} contains a server secret`);
      }
    }
    for (const pat of [/AIza[0-9A-Za-z\-_]{30,}/g, /sk-(?:proj-|live-)[0-9A-Za-z\-_]{20,}/g, /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g]) {
      for (const match of text.match(pat) || []) {
        if (!allowed.has(match)) {
          throw new Error(`[${targetName}] Refusing ZIP: ${entry.name} matched secret pattern`);
        }
      }
    }
  }
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/ does not exist yet. Run "npm run build" before running build-all-targets.mjs.');
  process.exit(1);
}

const TARGETS = [
  {
    id: 'web',
    title: 'Web Production Bundle (apexnova.ai.ai.studio & Standalone)',
    zipName: 'apexnova-web.zip',
    billingMode: 'web_upi_apexnova_games',
    kind: 'production_web',
    includeDistPrefix: 'dist',
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'public/runtime-config.js'), path.join(dir, 'runtime-config.js'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Web Production Bundle\n\n- Archive \`release/apexnova-web.zip\` contains the full \`dist/\` static SPA bundle.\n- Web Checkout uses Verified Web UPI (**Paying to: ApexNova Games**, no private UPI ID exposed to buyers).\n`
      );
    },
  },
  {
    id: 'itch-io',
    title: 'itch.io HTML5 Web Bundle',
    zipName: 'apexnova-itch-web.zip',
    zipAlreadyExists: true,
    billingMode: 'web_upi_apexnova_games',
    kind: 'store_web_bundle',
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'release/assets/itch-cover-630x500.png'), path.join(dir, 'itch-cover-630x500.png'));
      copySafeItem(path.join(ROOT, 'scripts/build-itch-bundle.mjs'), path.join(dir, 'build-itch-bundle.mjs'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — itch.io HTML5 Release\n\n- Upload \`release/apexnova-itch-web.zip\` (relative \`./assets/\` paths + \`runtime-config.js\` pointing API traffic to \`https://apexnova-ai.ai.studio\`).\n- Store cover asset: \`itch-cover-630x500.png\` (exact 630x500 PNG).\n- Checkout on itch.io uses Verified Web UPI (**Paying to: ApexNova Games**, zero exposed UPI ID).\n`
      );
    },
  },
  {
    id: 'play-store',
    title: 'Google Play Store Android (API 36) + Play Billing',
    zipName: 'apexnova-play-store.zip',
    billingMode: 'google_play_billing',
    kind: 'mobile_store',
    extraZipSources: [
      { src: path.join(ROOT, 'android'), prefix: 'android' },
      { src: path.join(ROOT, 'play-store'), prefix: 'play-store' },
    ],
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'capacitor.config.ts'), path.join(dir, 'capacitor.config.ts'));
      copySafeItem(path.join(ROOT, 'scripts/build-android-release.sh'), path.join(dir, 'build-android-release.sh'));
      copySafeItem(path.join(ROOT, 'play-store/PLAY_CONSOLE_DECLARATIONS.md'), path.join(dir, 'PLAY_CONSOLE_DECLARATIONS.md'));
      copySafeItem(path.join(ROOT, 'release/assets/app-icon-512.png'), path.join(dir, 'app-icon-512.png'));
      copySafeItem(path.join(ROOT, 'release/assets/play-feature-graphic-1024x500.png'), path.join(dir, 'play-feature-graphic-1024x500.png'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Google Play Store Package\n\n- Archive \`release/apexnova-play-store.zip\` contains \`android/\`, \`play-store/\`, \`capacitor.config.ts\`, icons, and build scripts.\n- In Android Play runtime (\`isAndroidPlayApp === true\`), all digital subscriptions and creator boosts use Google Play Billing strictly.\n`
      );
    },
  },
  {
    id: 'app-store',
    title: 'Apple App Store iOS Submission Kit',
    zipName: 'apexnova-app-store.zip',
    billingMode: 'apple_iap_or_web',
    kind: 'mobile_store',
    extraZipSources: [
      { src: path.join(ROOT, 'ios'), prefix: 'ios' },
      { src: path.join(ROOT, 'app-store'), prefix: 'app-store' },
    ],
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'capacitor.config.ts'), path.join(dir, 'capacitor.config.ts'));
      copySafeItem(path.join(ROOT, 'scripts/build-ios-release.sh'), path.join(dir, 'build-ios-release.sh'));
      copySafeItem(path.join(ROOT, 'app-store/APP_STORE_SUBMISSION.md'), path.join(dir, 'APP_STORE_SUBMISSION.md'));
      copySafeItem(path.join(ROOT, 'release/assets/app-icon-1024.png'), path.join(dir, 'app-icon-1024.png'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Apple App Store Kit\n\n- Archive \`release/apexnova-app-store.zip\` includes Capacitor iOS workspace, \`AppIcon-1024.png\`, and \`APP_STORE_SUBMISSION.md\`.\n`
      );
    },
  },
  {
    id: 'microsoft-store',
    title: 'Microsoft Store Windows MSIX / Desktop Kit',
    zipName: 'apexnova-microsoft-store.zip',
    billingMode: 'web_upi_apexnova_games',
    kind: 'desktop_store',
    preserveExisting: true,
    extraZipSources: [{ src: path.join(ROOT, 'desktop/windows'), prefix: 'desktop/windows' }],
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'desktop/windows/msix/AppxManifest.xml'), path.join(dir, 'AppxManifest.xml'));
      copySafeItem(path.join(ROOT, 'desktop/windows/pwabuilder-msix-config.json'), path.join(dir, 'pwabuilder-msix-config.json'));
      copySafeItem(path.join(ROOT, 'scripts/build-windows-release.sh'), path.join(dir, 'build-windows-release.sh'));
      copySafeItem(path.join(ROOT, 'release/assets/app-icon-512.png'), path.join(dir, 'app-icon-512.png'));
      if (!fs.existsSync(path.join(dir, 'README.md'))) {
        fs.writeFileSync(
          path.join(dir, 'README.md'),
          `# ApexNova AI — Microsoft Store Package\n\n- Includes \`AppxManifest.xml\`, exact MSIX tile PNGs (inside \`release/apexnova-microsoft-store.zip\`), and \`MICROSOFT_STORE_SUBMISSION.md\`.\n`
        );
      }
    },
  },
  {
    id: 'microsoft-teams',
    title: 'Microsoft Teams App Package',
    zipName: 'apexnova-microsoft-teams.zip',
    zipAlreadyExists: true,
    billingMode: 'web_upi_apexnova_games',
    kind: 'enterprise_store',
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'teams'), dir);
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Microsoft Teams App Package\n\n- Sideload or publish \`release/apexnova-microsoft-teams.zip\` directly in Teams Admin Center / Developer Portal.\n- Contains schema v1.19 \`manifest.json\`, \`color.png\` (192x192), and \`outline.png\` (32x32).\n`
      );
    },
  },
  {
    id: 'vercel',
    title: 'Vercel Deployment Bundle',
    zipName: 'apexnova-vercel.zip',
    billingMode: 'web_upi_apexnova_games',
    kind: 'cloud_host',
    includeDistPrefix: 'dist',
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'vercel.json'), path.join(dir, 'vercel.json'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Vercel Package\n\n- Includes \`vercel.json\` and full \`dist/\` inside \`release/apexnova-vercel.zip\`.\n`
      );
    },
  },
  {
    id: 'netlify',
    title: 'Netlify Deployment Bundle',
    zipName: 'apexnova-netlify.zip',
    billingMode: 'web_upi_apexnova_games',
    kind: 'cloud_host',
    includeDistPrefix: 'dist',
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'netlify.toml'), path.join(dir, 'netlify.toml'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Netlify Package\n\n- Includes \`netlify.toml\` and full \`dist/\` inside \`release/apexnova-netlify.zip\`.\n`
      );
    },
  },
  {
    id: 'github',
    title: 'GitHub Pages & Actions Release Kit',
    zipName: 'apexnova-github.zip',
    billingMode: 'web_upi_apexnova_games',
    kind: 'cloud_host',
    includeDistPrefix: 'dist',
    extraZipSources: [{ src: path.join(ROOT, '.github/workflows'), prefix: '.github/workflows' }],
    setup: (dir) => {
      copySafeItem(path.join(ROOT, '.github/workflows/deploy-pages.yml'), path.join(dir, 'deploy-pages.yml'));
      copySafeItem(path.join(ROOT, '.github/workflows/windows-release.yml'), path.join(dir, 'windows-release.yml'));
      copySafeItem(path.join(ROOT, 'scripts/prepare-github-release.sh'), path.join(dir, 'prepare-github-release.sh'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — GitHub Release & Pages Package\n\n- Includes GitHub Actions workflows and full static \`dist/\` inside \`release/apexnova-github.zip\`.\n`
      );
    },
  },
  {
    id: 'cloudflare',
    title: 'Cloudflare Pages & Worker Proxy Bundle',
    zipName: 'apexnova-cloudflare.zip',
    billingMode: 'web_upi_apexnova_games',
    kind: 'cloud_host',
    includeDistPrefix: 'dist',
    extraZipSources: [{ src: path.join(ROOT, 'cloudflare-worker'), prefix: 'cloudflare-worker' }],
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'wrangler.toml'), path.join(dir, 'wrangler.toml'));
      copySafeItem(path.join(ROOT, 'cloudflare-worker/worker.ts'), path.join(dir, 'worker.ts'));
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Cloudflare Pages & Worker Package\n\n- Deploy via \`wrangler.toml\` + \`cloudflare-worker/worker.ts\` + \`dist/\` packaged in \`release/apexnova-cloudflare.zip\`.\n`
      );
    },
  },
  {
    id: 'nintendo',
    title: 'Nintendo Switch Gamepad / Web Companion Kit',
    zipName: 'apexnova-nintendo.zip',
    billingMode: 'companion_web_gamepad',
    kind: 'console_companion',
    includeDistPrefix: 'web-app',
    setup: (dir) => {
      fs.writeFileSync(
        path.join(dir, 'CONTROLLER_KIT.json'),
        JSON.stringify(
          {
            platform: 'Nintendo Switch',
            mode: 'Web Gamepad API & Responsive Handheld Companion',
            controllerSupport: ['Joy-Con', 'Switch Pro Controller', 'Standard W3C Gamepad API'],
            nativeBinaryNote: 'Nintendo Switch native .nsp compilation requires an approved Nintendo Developer Portal NDA & proprietary SDK.',
          },
          null,
          2
        )
      );
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Nintendo Companion Kit\n\n- Honest Console Companion Package: prebuilt web runtime in \`release/apexnova-nintendo.zip\` + Joy-Con / Pro Controller W3C Gamepad mappings.\n- Note: Official native Nintendo Switch \`.nsp\` console packages require an approved Nintendo Developer Portal NDA and proprietary SDK.\n`
      );
    },
  },
  {
    id: 'playstation',
    title: 'PlayStation DualSense / Web Companion Kit',
    zipName: 'apexnova-playstation.zip',
    billingMode: 'companion_web_gamepad',
    kind: 'console_companion',
    includeDistPrefix: 'web-app',
    setup: (dir) => {
      fs.writeFileSync(
        path.join(dir, 'CONTROLLER_KIT.json'),
        JSON.stringify(
          {
            platform: 'PlayStation (PS4 / PS5)',
            mode: 'Web Gamepad API & DualSense Companion',
            controllerSupport: ['DualSense', 'DualShock 4', 'Standard W3C Gamepad API'],
            nativeBinaryNote: 'Native PlayStation .pkg console binaries require Sony Interactive Entertainment Partners NDA & DevKit SDK.',
          },
          null,
          2
        )
      );
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — PlayStation Companion Kit\n\n- Honest Console Companion Package: prebuilt web runtime in \`release/apexnova-playstation.zip\` + DualSense controller layout metadata.\n- Note: Official native PlayStation \`.pkg\` builds require Sony Interactive Entertainment Partners DevKit/NDA access.\n`
      );
    },
  },
  {
    id: 'xbox',
    title: 'Xbox UWP / Edge WebView2 & Controller Companion Kit',
    zipName: 'apexnova-xbox.zip',
    billingMode: 'companion_web_gamepad',
    kind: 'console_companion',
    includeDistPrefix: 'web-app',
    setup: (dir) => {
      copySafeItem(path.join(ROOT, 'desktop/windows/msix/AppxManifest.xml'), path.join(dir, 'AppxManifest.xml'));
      fs.writeFileSync(
        path.join(dir, 'CONTROLLER_KIT.json'),
        JSON.stringify(
          {
            platform: 'Xbox (Series X|S / One / PC)',
            mode: 'UWP Edge WebView2 & Xbox Wireless Controller Companion',
            controllerSupport: ['Xbox Wireless Controller', 'Xbox Adaptive Controller', 'UWP WASM/PWA'],
            nativeBinaryNote: 'Signed Xbox console store submissions require Microsoft Partner Center ID@Xbox / Xbox Creators Program enrollment.',
          },
          null,
          2
        )
      );
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ApexNova AI — Xbox UWP & Companion Kit\n\n- Includes prebuilt web app (inside \`release/apexnova-xbox.zip\`), UWP \`AppxManifest.xml\` starter, and Xbox controller mapping metadata.\n- Console store publication requires Microsoft Partner Center Xbox Creators / ID@Xbox signing.\n`
      );
    },
  },
];

console.log('=== ApexNova AI All-Platform Release & ZIP Generator ===');
const indexRecords = [];

for (const target of TARGETS) {
  const folderAbs = path.join(RELEASE_DIR, target.id);
  if (!target.preserveExisting) {
    fs.rmSync(folderAbs, { recursive: true, force: true });
  }
  fs.mkdirSync(folderAbs, { recursive: true });
  target.setup(folderAbs);

  const zipAbs = path.join(RELEASE_DIR, target.zipName);
  let zipSizeBytes = 0;
  let fileCount = 0;

  if (target.zipAlreadyExists && fs.existsSync(zipAbs)) {
    zipSizeBytes = fs.statSync(zipAbs).size;
    fileCount = collectFilesFromDir(folderAbs).length;
  } else {
    const entries = [...collectFilesFromDir(folderAbs)];
    if (target.includeDistPrefix) {
      entries.push(...collectFilesFromDir(DIST_DIR, target.includeDistPrefix));
    }
    for (const extra of target.extraZipSources || []) {
      entries.push(...collectFilesFromDir(extra.src, extra.prefix));
    }
    assertSecretHygiene(target.id, entries);
    const zipBuf = buildZip(entries);
    fs.writeFileSync(zipAbs, zipBuf);
    zipSizeBytes = zipBuf.length;
    fileCount = entries.length;
  }

  indexRecords.push({
    id: target.id,
    title: target.title,
    kind: target.kind,
    billingMode: target.billingMode,
    folder: `release/${target.id}`,
    zip: `release/${target.zipName}`,
    zipSizeBytes,
    fileCount,
  });
  console.log(
    `  [OK] ${target.id.padEnd(16)} -> folder: release/${target.id} | zip: release/${target.zipName} (${(zipSizeBytes / 1024).toFixed(1)} KB, ${fileCount} files)`
  );
}

const indexPayload = {
  generatedAt: new Date().toISOString(),
  count: indexRecords.length,
  targets: indexRecords,
};
fs.writeFileSync(path.join(RELEASE_DIR, 'TARGETS_INDEX.json'), JSON.stringify(indexPayload, null, 2));
console.log(`\nGenerated release/TARGETS_INDEX.json covering all ${indexRecords.length} platform targets.`);
