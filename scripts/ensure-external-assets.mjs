#!/usr/bin/env node
/**
 * ApexNova AI — External Assets & Store Graphics Builder
 * 1. Moves unbundled JPGs out of src/assets/images/ -> external-assets/images/ and removes src/assets/.
 * 2. Generates external-assets/datasets/web3d-templates.json with full interactive WebGL/Three.js starters.
 * 3. Generates exact-dimension PNG branding graphics in release/assets/ for stores & itch.io.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const SRC_ASSETS = path.join(ROOT, 'src', 'assets');
const SRC_IMAGES = path.join(SRC_ASSETS, 'images');
const EXT_IMAGES = path.join(ROOT, 'external-assets', 'images');
const EXT_DATASETS = path.join(ROOT, 'external-assets', 'datasets');
const RELEASE_ASSETS = path.join(ROOT, 'release', 'assets');

fs.mkdirSync(EXT_IMAGES, { recursive: true });
fs.mkdirSync(EXT_DATASETS, { recursive: true });
fs.mkdirSync(RELEASE_ASSETS, { recursive: true });

// 1. Move heavy static images out of src/assets/images -> external-assets/images
let movedCount = 0;
if (fs.existsSync(SRC_IMAGES)) {
  for (const name of fs.readdirSync(SRC_IMAGES)) {
    const src = path.join(SRC_IMAGES, name);
    if (!fs.statSync(src).isFile()) continue;
    const dst = path.join(EXT_IMAGES, name);
    fs.copyFileSync(src, dst);
    fs.unlinkSync(src);
    movedCount += 1;
  }
}
if (fs.existsSync(SRC_ASSETS)) {
  fs.rmSync(SRC_ASSETS, { recursive: true, force: true });
}

// 2. Write interactive Web3D Templates Dataset
const makeThreeHtml = (title, accentHex, tagline, geometryExpr) => ({
  path: 'index.html',
  language: 'html',
  content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — ApexNova Web3D</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { min-height: 100vh; background: radial-gradient(circle at 20% 20%, ${accentHex}33, #050814 68%); color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; overflow: hidden; }
    #hud { position: fixed; inset: 0; pointer-events: none; display: flex; flex-direction: column; justify-content: space-between; padding: 28px; }
    h1 { font-size: clamp(1.6rem, 3.6vw, 3rem); font-weight: 800; letter-spacing: -0.02em; }
    p { max-width: 52ch; color: #cbd5e1; margin-top: 8px; font-size: 0.98rem; line-height: 1.5; }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; background: ${accentHex}29; border: 1px solid ${accentHex}66; color: #fff; margin-bottom: 12px; }
    canvas { display: block; width: 100vw; height: 100vh; }
  </style>
</head>
<body>
  <canvas id="scene"></canvas>
  <div id="hud">
    <div>
      <span class="badge">ApexNova Web3D Studio</span>
      <h1>${title}</h1>
      <p>${tagline}</p>
    </div>
    <p style="font-size:12px;opacity:.75;">Interactive Three.js PBR Stage · Move pointer to orbit camera</p>
  </div>
  <script type="module">
    import * as THREE from 'https://unpkg.com/three@0.170.0/build/three.module.js';
    const canvas = document.getElementById('scene');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0.6, 4.4);
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const key = new THREE.DirectionalLight(${accentHex.replace('#', '0x')}, 3.2);
    key.position.set(3, 4, 4);
    scene.add(key);
    const rim = new THREE.PointLight(0x38bdf8, 4, 15);
    rim.position.set(-3, -1, 2);
    scene.add(rim);
    const mesh = new THREE.Mesh(${geometryExpr}, new THREE.MeshPhysicalMaterial({ color: ${accentHex.replace('#', '0x')}, metalness: 0.65, roughness: 0.18, clearcoat: 1.0 }));
    scene.add(mesh);
    let tx = 0, ty = 0;
    window.addEventListener('pointermove', (e) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 0.9;
      ty = (e.clientY / window.innerHeight - 0.5) * 0.5;
    });
    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
    const clock = new THREE.Clock();
    (function animate() {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      mesh.rotation.y += 0.012 + (tx - mesh.rotation.y * 0.1) * 0.02;
      mesh.rotation.x = Math.sin(t * 0.6) * 0.14 - ty * 0.5;
      mesh.position.y = Math.sin(t * 1.4) * 0.12;
      renderer.render(scene, camera);
    })();
  </script>
</body>
</html>`,
});

const dataset = {
  version: '2026.12.1',
  templates: [
    {
      id: 'web3d-beverage-brand',
      name: '3D Beverage Brand',
      category: 'Consumer 3D',
      tagline: 'Interactive metallic 3D beverage can with live flavor color swatches and camera views.',
      previewGradient: 'linear-gradient(135deg, #be123c 0%, #4c0519 100%)',
      promptHint: 'Customize this 3D beverage brand landing page with neon berry lighting, flavor picker, and floating droplets.',
      files: [
        makeThreeHtml(
          'Nova Fizz Zero',
          '#e11d48',
          'Interactive metallic 3D beverage can with live flavor lighting.',
          'new THREE.CylinderGeometry(0.65, 0.65, 1.85, 48)'
        ),
      ],
    },
    {
      id: 'web3d-flagship-headphones',
      name: '3D Flagship Headphones',
      category: 'Hardware 3D',
      tagline: 'Spatial studio headphones showcase with metallic clearcoat shaders and orbit controls.',
      previewGradient: 'linear-gradient(135deg, #1d4ed8 0%, #090e1f 100%)',
      promptHint: 'Upgrade this 3D flagship headphones showcase with acoustic wave rings and studio finish toggles.',
      files: [
        makeThreeHtml(
          'Apex Studio Pro X',
          '#2563eb',
          'Spatial studio acoustics hardware stage with clearcoat reflection.',
          'new THREE.TorusGeometry(0.9, 0.24, 32, 80)'
        ),
      ],
    },
    {
      id: 'web3d-portfolio-tunnel',
      name: '3D Cylindrical Portfolio Tunnel',
      category: 'Creative Agency',
      tagline: 'Immersive WebGL depth tunnel for design studios, creative directors, and case studies.',
      previewGradient: 'linear-gradient(135deg, #7c3aed 0%, #090616 100%)',
      promptHint: 'Customize this 3D portfolio tunnel with interactive project rings and camera glide controls.',
      files: [
        makeThreeHtml(
          'Orbital Portfolio Tunnel',
          '#7c3aed',
          'Immersive WebGL torus knot spatial centerpiece for creative agencies.',
          'new THREE.TorusKnotGeometry(0.72, 0.22, 128, 32)'
        ),
      ],
    },
    {
      id: 'web3d-artisan-cafe',
      name: '3D Artisan Café',
      category: 'Hospitality 3D',
      tagline: 'Warm 3D specialty coffee storefront with roast selector and tactile lighting.',
      previewGradient: 'linear-gradient(135deg, #b45309 0%, #1c120a 100%)',
      promptHint: 'Customize this 3D specialty coffee website with seasonal espresso drinks and warm golden lighting.',
      files: [
        makeThreeHtml(
          'Roast & Velvet 3D',
          '#d97706',
          'Tactile specialty coffee showcase with warm golden metallic specular lighting.',
          'new THREE.CylinderGeometry(0.7, 0.52, 1.35, 48)'
        ),
      ],
    },
  ],
};

fs.writeFileSync(
  path.join(EXT_DATASETS, 'web3d-templates.json'),
  JSON.stringify(dataset, null, 2) + '\n',
  'utf8'
);

// 3. Pure Node exact-dimension PNG renderer for Store & itch.io artwork
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodeGradientBrandPng(width, height, topColor, bottomColor, accentColor) {
  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);
  const ringOuter = minDim * 0.34;
  const ringInner = minDim * 0.23;

  for (let y = 0; y < height; y++) {
    const ty = y / Math.max(1, height - 1);
    const rowOff = y * stride;
    raw[rowOff] = 0;
    for (let x = 0; x < width; x++) {
      const tx = x / Math.max(1, width - 1);
      const blend = 0.65 * ty + 0.35 * tx;
      let r = Math.round(topColor[0] + (bottomColor[0] - topColor[0]) * blend);
      let g = Math.round(topColor[1] + (bottomColor[1] - topColor[1]) * blend);
      let b = Math.round(topColor[2] + (bottomColor[2] - topColor[2]) * blend);

      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= ringOuter && dist >= ringInner) {
        const edge = 0.85;
        r = Math.round(r * (1 - edge) + accentColor[0] * edge);
        g = Math.round(g * (1 - edge) + accentColor[1] * edge);
        b = Math.round(b * (1 - edge) + accentColor[2] * edge);
      } else if (dist < ringInner * 0.45) {
        r = 255;
        g = 255;
        b = 255;
      }

      const px = rowOff + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

const storePngs = [
  ['app-icon-512.png', 512, 512, [11, 22, 48], [30, 58, 138], [56, 189, 248]],
  ['app-icon-1024.png', 1024, 1024, [11, 22, 48], [46, 123, 255], [96, 165, 250]],
  ['itch-cover-630x500.png', 630, 500, [15, 23, 42], [49, 46, 129], [56, 189, 248]],
  ['play-feature-graphic-1024x500.png', 1024, 500, [6, 11, 22], [37, 99, 235], [56, 189, 248]],
];

for (const [name, w, h, c1, c2, ac] of storePngs) {
  fs.writeFileSync(path.join(RELEASE_ASSETS, name), encodeGradientBrandPng(w, h, c1, c2, ac));
}

const extCount = fs.readdirSync(EXT_IMAGES).length;
console.log(
  `External assets ready: moved ${movedCount} JPGs (${extCount} total in external-assets/images/), built web3d-templates.json (${dataset.templates.length} templates), generated ${storePngs.length} PNGs in release/assets/.`
);
