import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const isItchBuild = process.env.VITE_ITCH_BUILD === 'true';
  const isBuild = command === 'build';

  return {
    base: isItchBuild ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      ...(isBuild && !isItchBuild
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'favicon.ico',
                'favicon-32x32.png',
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
                'offline.html',
                '.well-known/assetlinks.json',
              ],
        manifest: {
          id: '/',
          name: 'ApexNova AI — Intelligence Beyond Limits',
          short_name: 'ApexNova AI',
          description:
            'Next-generation multimodal AI workspace for ultra-fast chat, Apex Council multi-mind reasoning, conversational voice, live coding studio, and web research.',
          theme_color: '#060913',
          background_color: '#040814',
          display: 'standalone',
          orientation: 'any',
          start_url: '/app',
          scope: '/',
          categories: ['productivity', 'education', 'utilities'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'New Chat',
              short_name: 'New Chat',
              description: 'Start an instant conversation with ApexNova AI',
              url: '/app',
              icons: [{src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Talk Live',
              short_name: 'Talk Live',
              description: 'Open full-screen Conversational Voice mode',
              url: '/app?launch=voice',
              icons: [{src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Apex Council',
              short_name: 'Council',
              description: 'Summon 3 AI minds for live debate & consensus',
              url: '/app?launch=council',
              icons: [{src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png'}],
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-chat-cache.js'],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/ws\//,
            /^\/__sw-cache__\//,
            /^\/privacy$/,
            /^\/terms$/,
            /^\/delete-account$/,
            /^\/app-ads\.txt$/,
            /^\/\.well-known\//,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          // Disabled in Vite dev server because vite-plugin-pwa's registerDevSW calls
          // import.meta.hot.send() before HMR connects (and when DISABLE_HMR=true),
          // triggering Vite 8's SendBeforeConnectError. Production builds remain full PWAs.
          enabled: false,
          type: 'module',
        },
            }),
          ]
        : []),
      // Emit universal static-host SPA fallback without duplicating raw src/assets into dist/
      {
        name: 'emit-spa-static-fallbacks',
        apply: 'build',
        configResolved(config) {
          (this as unknown as { _outDir?: string })._outDir = path.resolve(
            import.meta.dirname,
            config.build.outDir || 'dist'
          );
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir =
            (this as unknown as { _outDir?: string })._outDir ||
            path.resolve(import.meta.dirname, 'dist');
          // Emit universal static-host SPA fallback (GitHub Pages / Cloudflare / Netlify / S3)
          const indexHtml = path.join(distDir, 'index.html');
          if (fs.existsSync(indexHtml)) {
            fs.copyFileSync(indexHtml, path.join(distDir, '404.html'));
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
          }
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'framer-motion',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
      ],
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('@google/genai')) return 'vendor-genai';
            if (id.includes('@googlemaps') || id.includes('google-maps')) return 'vendor-maps';
            if (id.includes('dompurify')) return 'vendor-sanitize';
            if (id.includes('sucrase')) return 'vendor-ts-sandbox';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('framer-motion') || id.includes('/motion/')) return 'vendor-motion';
            if (id.includes('jspdf') || id.includes('xlsx') || id.includes('mammoth') || id.includes('jszip')) {
              return 'vendor-docs';
            }
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('firebase')) return 'vendor-firebase';
            if (
              id.includes('react-markdown') ||
              id.includes('remark-') ||
              id.includes('rehype-') ||
              id.includes('katex') ||
              id.includes('prism-react-renderer') ||
              id.includes('micromark') ||
              id.includes('mdast') ||
              id.includes('hast') ||
              id.includes('unist')
            ) {
              return 'vendor-markdown';
            }
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) {
              return 'vendor-react';
            }
          },
        },
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      port: 3000,
      host: '0.0.0.0',
    },
  };
});
