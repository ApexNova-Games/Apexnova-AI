#!/usr/bin/env node
/**
 * ApexNova AI — Release Metadata & Store Submission Pack Generator
 * Generates/updates release/STORE_METADATA.json, release/RELEASE_GUIDE.md,
 * release/RELEASE_NOTES_v1.0.0.md, and release/microsoft-store/MICROSOFT_STORE_SUBMISSION.md
 * synchronized with package.json version.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version || '1.0.0';

const releaseDir = path.join(ROOT, 'release');
const msStoreDir = path.join(releaseDir, 'microsoft-store');
fs.mkdirSync(msStoreDir, { recursive: true });

const storeMetadata = {
  appName: 'ApexNova AI',
  shortName: 'APEXNOVA',
  version,
  packageId: 'ai.apexnova.app',
  publisher: 'ApexNova AI',
  contactEmail: 'apexnovagames.offic@gmail.com',
  primaryUrl: 'https://apexnova-ai.ai.studio',
  privacyPolicyUrl: 'https://apexnova-ai.ai.studio/privacy',
  termsUrl: 'https://apexnova-ai.ai.studio/terms',
  dataDeletionUrl: 'https://apexnova-ai.ai.studio/delete-data',
  tagline: 'Turn questions, ideas and goals into useful results.',
  categories: ['Productivity', 'Utilities', 'Education', 'Developer Tools'],
  platforms: {
    itchIo: {
      artifact: 'release/apexnova-itch-web.zip',
      backendDefault: 'https://apexnova-ai.ai.studio',
      relativeAssets: true,
    },
    vercel: {
      outputDirectory: 'dist',
      requiresExternalBackend: true,
      backendEnvVar: 'VITE_API_BASE_URL',
      guide: 'docs/VERCEL_DEPLOYMENT_GUIDE.md',
    },
    microsoftTeams: {
      artifact: 'release/apexnova-microsoft-teams.zip',
      manifestVersion: '1.19',
    },
    docker: {
      dockerfile: 'Dockerfile',
      port: 3000,
      healthcheck: '/api/health',
    },
  },
  updatedAt: '2026-12-06',
};

fs.writeFileSync(
  path.join(releaseDir, 'STORE_METADATA.json'),
  JSON.stringify(storeMetadata, null, 2) + '\n',
  'utf8'
);

const releaseGuide = `# ApexNova AI — Multi-Platform Release Guide (v${version})

## 1. itch.io HTML5 Web Release (Priority #1)
- Artifact: \`release/apexnova-itch-web.zip\`
- Built with \`npm run build:itch\` (\`base: './'\`, \`index.html\` at ZIP root, relative \`./assets/\` paths).
- Backend connectivity is configured via \`VITE_API_BASE_URL\` at build time and \`runtime-config.js\` at runtime (defaulting to \`https://apexnova-ai.ai.studio\` on third-party static hosts so API calls never target \`itch.io\`).
- Upload \`release/apexnova-itch-web.zip\` on itch.io, select **HTML**, check **"This file will be played in the browser"**, and enable **Mobile friendly**.

## 2. Vercel Frontend + Persistent Backend (Priority #2)
- Full step-by-step instructions: \`docs/VERCEL_DEPLOYMENT_GUIDE.md\`.
- Deploy the persistent Express/WebSocket server (\`server.ts\`) using \`Dockerfile\`, Cloud Run, Render (\`render.yaml\`), or Railway (\`railway.json\`).
- Set \`VITE_API_BASE_URL\` in Vercel Project Environment Variables to your live backend HTTPS origin and include your Vercel origin in backend \`ALLOWED_ORIGINS\`.

## 3. Microsoft Teams & Store Packages
- Microsoft Teams ZIP: \`release/apexnova-microsoft-teams.zip\` (\`npm run build:teams\`).
- Microsoft Store MSIX submission guide: \`release/microsoft-store/MICROSOFT_STORE_SUBMISSION.md\`.

## 4. Verification Commands
- \`npm run lint\`
- \`npm run build\`
- \`npm run build:teams\`
- \`npm run build:itch\`
- \`npm run validate:release\`
- \`npm test\`
`;

fs.writeFileSync(path.join(releaseDir, 'RELEASE_GUIDE.md'), releaseGuide, 'utf8');

const releaseNotes = `# ApexNova AI v${version} — Release Notes

## Highlights
- **Mobile-First Redesign (320px to Desktop)**: Clean chat-first home screen, clutter-free top bar, and a three-line navigation drawer organized into 8 expandable categories (\`AI Tools\`, \`Create\`, \`Research\`, \`Productivity\`, \`Projects and Files\`, \`Communication\`, \`Account and Settings\`, \`Privacy and Safety\`).
- **Scrollbars & Responsive Ergonomics**: Independent scroll containers (\`100dvh\`, safe-area insets), visible usable scrollbars, horizontal scroll protection for tables/code/media on 320px phones.
- **Real Media Studio**: Provider-backed Google Gemini & OpenAI image generation plus asynchronous Google Gemini Omni Flash video generation with mandatory explicit cost consent and live provider status polling.
- **Distinctive Workflows**: Goal-to-Result trackable step workflows and One Request, Multiple Outputs pack generator.
- **Multi-Platform Hardening**: Crash-proof release validator, verified \`release/apexnova-itch-web.zip\`, Vercel deployment guide, Docker full-stack runtime fixes, and Google Sites \`frame-ancestors\` CSP support for \`/privacy\`.
`;

fs.writeFileSync(path.join(releaseDir, 'RELEASE_NOTES_v1.0.0.md'), releaseNotes, 'utf8');

const msStoreSubmission = `# ApexNova AI — Microsoft Store Submission Guide (v${version})

- **Package ID**: \`ai.apexnova.app\`
- **Contact Email**: \`apexnovagames.offic@gmail.com\`
- **Privacy Policy**: \`https://apexnova-ai.ai.studio/privacy\`
- **Terms of Service**: \`https://apexnova-ai.ai.studio/terms\`

## Partner Center Placeholders
Before packaging the signed MSIX bundle, replace the explicit Partner Center placeholders in:
- \`desktop/windows/msix/AppxManifest.xml\`
- \`desktop/windows/pwabuilder-msix-config.json\`

All 7 required Windows MSIX visual tile assets in \`desktop/windows/msix/Assets/\` are validated for exact PNG dimensions by \`npm run validate:release\`.
`;

fs.writeFileSync(
  path.join(msStoreDir, 'MICROSOFT_STORE_SUBMISSION.md'),
  msStoreSubmission,
  'utf8'
);

console.log(`Generated release metadata and guides for ApexNova AI v${version}.`);
