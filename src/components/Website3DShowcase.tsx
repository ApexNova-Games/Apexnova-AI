import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Flame,
  Globe,
  Maximize2,
  Minimize2,
  Move,
  Orbit,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { AIModeId } from '../types/apex';
import { DeathRaySoundEngine } from '../lib/deathRayAudio';
import { ShootingStarLoadingScreen } from './ShootingStarLoadingScreen';

export interface Website3DShowcaseProps {
  isDark: boolean;
  fullScreen?: boolean;
  autoPlayCutscene?: boolean;
  aiWorking?: boolean;
  aiStatusLabel?: string;
  onToggleFullScreen?: () => void;
  onCloseFullScreen?: () => void;
  onOpenArcade?: () => void;
  onLaunchFeature: (opts: {
    action: 'ai' | 'creator' | 'multiplayer' | 'contact';
    mode?: AIModeId;
    prompt?: string;
  }) => void;
}

type RealmId = 'space' | 'surface';
type CameraPresetId = 'overview' | 'galaxy' | 'fleet' | 'surface';
type StationCode = 'SS-01' | 'SS-02' | 'SS-03' | 'SS-04' | 'SS-05' | 'SS-06' | 'SS-07';
type CutscenePhase =
  | 'idle'
  | 'galaxy'
  | 'harvesting'
  | 'charging'
  | 'inbound'
  | 'groundzero'
  | 'pullback'
  | 'aftermath';

interface FleetStationSpec {
  id: string;
  code: StationCode;
  isFlagship?: boolean;
  title: string;
  subtitle: string;
  ctaLabel: string;
  colorHex: number;
  beamOuterHex: number;
  accentCss: string;
  stationPos: [number, number, number];
  starPos?: [number, number, number];
  galaxyOriginPos?: [number, number, number];
  starColorHex?: number;
  inspectCamOffset: [number, number, number];
  action: 'ai' | 'creator' | 'multiplayer' | 'contact';
  mode?: AIModeId;
  prompt?: string;
}

const FLEET_STATIONS: FleetStationSpec[] = [
  {
    id: 'ss01',
    code: 'SS-01',
    isFlagship: true,
    title: 'SS-01 · The Shooting Star Flagship',
    subtitle: 'Primary orbital dreadnought combining all 6 star-harvesters into a planet-piercing crimson Void beam.',
    ctaLabel: 'Launch APEXNOVA Core',
    colorHex: 0xff1e3c,
    beamOuterHex: 0xff4818,
    accentCss: '#FF2A48',
    stationPos: [4.5, 3.3, -0.8],
    inspectCamOffset: [-2.6, 2.2, 7.6],
    action: 'ai',
    mode: 'thinking',
    prompt: 'Show me everything ApexNova AI can build, analyze, and create.',
  },
  {
    id: 'max2',
    code: 'SS-02',
    title: 'SS-02 · Max 2 Reasoning Relay',
    subtitle: 'Siphons blue-giant stellar plasma into an electric sapphire beam powering deep reasoning.',
    ctaLabel: 'Launch Max 2 AI',
    colorHex: 0x38bdf8,
    beamOuterHex: 0x1d4ed8,
    accentCss: '#38BDF8',
    stationPos: [-7.4, 7.6, -5.8],
    starPos: [-16.0, 14.2, -15.0],
    galaxyOriginPos: [-19.5, 13.8, -34.0],
    starColorHex: 0x93c5fd,
    inspectCamOffset: [1.8, 1.4, 5.2],
    action: 'ai',
    mode: 'thinking',
    prompt: 'Design a futuristic full-stack architecture for a real-time multiplayer AI platform.',
  },
  {
    id: 'gameforge',
    code: 'SS-03',
    title: 'SS-03 · GameForge Kinetic Relay',
    subtitle: 'Channels violet nebula telemetry into playable 60fps HTML5 & 3D web game builds.',
    ctaLabel: 'Open GameForge',
    colorHex: 0xa855f7,
    beamOuterHex: 0x6d28d9,
    accentCss: '#A855F7',
    stationPos: [-2.8, 9.4, -7.5],
    starPos: [-7.0, 16.8, -18.5],
    galaxyOriginPos: [-14.2, 16.4, -36.5],
    starColorHex: 0xd8b4fe,
    inspectCamOffset: [1.6, 1.4, 5.4],
    action: 'ai',
    mode: 'coding',
    prompt:
      'Build a smooth 60fps single-file HTML5 neon space starfighter arcade game with particle explosions and high-score tracking.',
  },
  {
    id: 'studio',
    code: 'SS-04',
    title: 'SS-04 · Creator Broadcast Relay',
    subtitle: 'Powers infinite creator channels, video publishing, end screens & hyper-magenta beams.',
    ctaLabel: 'Enter Creator Studio',
    colorHex: 0xf472b6,
    beamOuterHex: 0xdb2777,
    accentCss: '#F472B6',
    stationPos: [2.9, 9.8, -8.3],
    starPos: [6.8, 17.5, -20.0],
    galaxyOriginPos: [-8.5, 14.6, -35.8],
    starColorHex: 0xf9a8d4,
    inspectCamOffset: [-1.4, 1.4, 5.4],
    action: 'creator',
  },
  {
    id: 'research',
    code: 'SS-05',
    title: 'SS-05 · Deep Research Collector',
    subtitle: 'Harvests stellar bandwidth for live web grounding, citations & cyan quantum lances.',
    ctaLabel: 'Run Live Research',
    colorHex: 0x22d3ee,
    beamOuterHex: 0x0891b2,
    accentCss: '#22D3EE',
    stationPos: [8.8, 8.8, -6.5],
    starPos: [17.0, 15.6, -16.5],
    galaxyOriginPos: [-6.4, 10.4, -32.2],
    starColorHex: 0x67e8f9,
    inspectCamOffset: [-2.2, 1.4, 5.2],
    action: 'ai',
    mode: 'research',
    prompt: 'Summarize the latest breakthroughs in quantum computing and fusion energy with verified sources.',
  },
  {
    id: 'multiplayer',
    code: 'SS-06',
    title: 'SS-06 · Multiplayer Comms Relay',
    subtitle: 'Links unique @usernames, WebRTC voice/video rooms, stories & emerald ion beams.',
    ctaLabel: 'Open Multiplayer Hub',
    colorHex: 0x34d399,
    beamOuterHex: 0x059669,
    accentCss: '#34D399',
    stationPos: [11.4, 5.4, -3.2],
    starPos: [21.5, 9.8, -12.0],
    galaxyOriginPos: [-11.5, 8.4, -31.8],
    starColorHex: 0x6ee7b7,
    inspectCamOffset: [-2.6, 1.4, 5.0],
    action: 'multiplayer',
  },
  {
    id: 'offline',
    code: 'SS-07',
    title: 'SS-07 · Offline Edge Reserve',
    subtitle: 'Siphons golden solar fusion for on-device compute resilience & Solar-Gold Starbreaker rays.',
    ctaLabel: 'Try Offline Workspace',
    colorHex: 0xfbbf24,
    beamOuterHex: 0xd97706,
    accentCss: '#FBBF24',
    stationPos: [-10.0, 4.5, -2.6],
    starPos: [-20.0, 8.5, -10.5],
    galaxyOriginPos: [-17.8, 9.6, -32.5],
    starColorHex: 0xfde047,
    inspectCamOffset: [2.4, 1.5, 5.2],
    action: 'ai',
    mode: 'instant',
    prompt: 'Calculate (25 * 4) + sqrt(144) and convert 100 km to miles',
  },
];

const RELAY_STATIONS = FLEET_STATIONS.filter((s) => !s.isFlagship);

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; realm: RealmId; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: 'Orbital Space', realm: 'space', pos: [-2.8, 4.8, 17.5], target: [0.6, 0.2, -2.0] },
  galaxy: { label: 'Spiral Galaxy', realm: 'space', pos: [-10.5, 12.2, 16.5], target: [-6.0, 8.5, -18.0] },
  fleet: { label: 'SS-01..07 Fleet', realm: 'space', pos: [1.5, 6.2, 11.2], target: [3.2, 4.6, -3.2] },
  surface: { label: 'Inside Earth → Void', realm: 'surface', pos: [0, 7.2, 26.5], target: [0, 5.5, 0] },
};

// Reusable module-scoped math scratch objects (Zero GC inside 60fps loop!)
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpForward = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _tmpUp = new THREE.Vector3(0, 1, 0);
const _tmpMove = new THREE.Vector3();
const _tmpObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _tmpColorB = new THREE.Color();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Smooth 2D value noise & domain-warped FBM for NASA-grade organic continents, reefs, mountains & cyclones */
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return val;
}

/** High-resolution 1024x512 NASA-grade Planet Earth Albedo + Elevation/CityLights Data Maps */
function createIMAXEarthTextures(maxAniso: number): {
  albedoTex: THREE.CanvasTexture;
  dataTex: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const cAlb = document.createElement('canvas');
  cAlb.width = w;
  cAlb.height = h;
  const ctxAlb = cAlb.getContext('2d');

  const cData = document.createElement('canvas');
  cData.width = w;
  cData.height = h;
  const ctxData = cData.getContext('2d');

  if (ctxAlb && ctxData) {
    const imgAlb = ctxAlb.createImageData(w, h);
    const imgData = ctxData.createImageData(w, h);
    const alb = imgAlb.data;
    const dat = imgData.data;

    for (let y = 0; y < h; y++) {
      const v = y / h;
      const lat = Math.abs(v - 0.5) * 2;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const angle = u * Math.PI * 2;
        const cx = Math.cos(angle) * 2.15 + 4.3;
        const cz = Math.sin(angle) * 2.15 + 4.3;
        const cy = v * 4.4;

        const warpX = fbm(cx * 0.9 + 2.1, cz * 0.9 + cy * 0.8, 3) * 0.65;
        const warpY = fbm(cx * 0.9 + 7.4, cz * 0.9 - cy * 0.7, 3) * 0.65;

        const elev = fbm(cx + warpX + cy * 0.3, cz + warpY + cy * 0.92, 6);
        const ridgeRaw = 1.0 - Math.abs(fbm(cx * 2.8 + 15.0, cz * 2.8 + cy * 2.4, 4) * 2.0 - 1.0);
        const mountainRidge = ridgeRaw * ridgeRaw;
        const moisture = fbm(cx * 1.7 + 9.6, cz * 1.7 + cy * 1.3, 4);
        const cityCluster = fbm(cx * 14.0 + 3.1, cz * 14.0 + cy * 12.0, 3);
        const citySparkle = hash2(Math.floor(x * 0.85), Math.floor(y * 0.85));

        let r = 0;
        let g = 0;
        let b = 0;
        let specAlpha = 255;
        let heightByte = 0;
        let cityByte = 0;
        let iceByte = 0;

        if (lat > 0.845 - elev * 0.085) {
          r = 232;
          g = 242;
          b = 252;
          specAlpha = 105;
          heightByte = 150;
          iceByte = 255;
        } else if (elev < 0.502) {
          const depth = Math.max(0, Math.min(1, elev / 0.502));
          const shelf = Math.pow(Math.max(0, (depth - 0.82) / 0.18), 1.6);
          r = Math.round(5 + depth * 14 + shelf * 28);
          g = Math.round(22 + depth * 64 + shelf * 92);
          b = Math.round(68 + depth * 102 + shelf * 56);
          specAlpha = 255;
          heightByte = 0;
        } else {
          const landH = (elev - 0.502) / 0.498;
          const combinedH = Math.min(1, landH * 0.72 + mountainRidge * 0.46 * Math.min(1, landH * 2.8));
          heightByte = Math.round(Math.max(12, Math.min(255, combinedH * 255)));
          specAlpha = 22;

          if (combinedH > 0.66) {
            const snow = Math.min(1, (combinedH - 0.66) / 0.18);
            r = Math.round(126 + snow * 104);
            g = Math.round(122 + snow * 114);
            b = Math.round(118 + snow * 124);
            iceByte = Math.round(snow * 180);
          } else if (moisture < 0.44 && lat < 0.56) {
            r = Math.round(162 + combinedH * 52);
            g = Math.round(134 + combinedH * 40);
            b = Math.round(86 + combinedH * 26);
          } else if (landH < 0.045) {
            r = 152;
            g = 148;
            b = 104;
          } else {
            const forestDark = 1.0 - combinedH * 0.45;
            r = Math.round((20 + combinedH * 58) * forestDark);
            g = Math.round((76 + moisture * 78 - combinedH * 14) * (0.85 + forestDark * 0.15));
            b = Math.round((26 + combinedH * 24) * forestDark);
          }

          if (lat < 0.68 && combinedH < 0.42) {
            const coastalBoost = landH < 0.14 ? 1.38 : 0.92;
            const urban = (cityCluster * coastalBoost - 0.56) * 3.8;
            if (urban > 0.12 && citySparkle > 0.34) {
              cityByte = Math.min(255, Math.round(urban * (0.55 + citySparkle * 0.85) * 255));
            }
          }
        }

        const idx = (y * w + x) * 4;
        alb[idx] = r;
        alb[idx + 1] = g;
        alb[idx + 2] = b;
        alb[idx + 3] = specAlpha;

        dat[idx] = heightByte;
        dat[idx + 1] = cityByte;
        dat[idx + 2] = iceByte;
        dat[idx + 3] = 255;
      }
    }
    ctxAlb.putImageData(imgAlb, 0, 0);
    ctxData.putImageData(imgData, 0, 0);
  }

  const albedoTex = new THREE.CanvasTexture(cAlb);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.ClampToEdgeWrapping;
  albedoTex.anisotropy = maxAniso;

  const dataTex = new THREE.CanvasTexture(cData);
  dataTex.colorSpace = THREE.NoColorSpace;
  dataTex.wrapS = THREE.RepeatWrapping;
  dataTex.wrapT = THREE.ClampToEdgeWrapping;
  dataTex.anisotropy = maxAniso;

  return { albedoTex, dataTex };
}

function createIMAXCloudsTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const a = u * Math.PI * 2;
        const cx = Math.cos(a) * 3.2 + 12.0;
        const cz = Math.sin(a) * 3.2 + 12.0;
        const cy = v * 5.6;
        const swirl = Math.sin(v * 11.0 + Math.cos(a * 2.0) * 1.4) * 0.55;
        const wisp = fbm(cx + swirl, cz + cy, 6);
        const fine = fbm(cx * 2.4 + 4.1, cz * 2.4 + cy * 2.1, 4);
        const raw = wisp * 0.72 + fine * 0.28;
        const cloudAlpha = Math.max(0, Math.min(1, (raw - 0.505) * 3.9));

        const idx = (y * w + x) * 4;
        data[idx] = 248;
        data[idx + 1] = 252;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(cloudAlpha * 238);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createAerospaceHullTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const cb = document.createElement('canvas');
  cb.width = size;
  cb.height = size;
  const ctxb = cb.getContext('2d');

  if (ctx && ctxb) {
    ctx.fillStyle = '#1d2433';
    ctx.fillRect(0, 0, size, size);
    ctxb.fillStyle = '#808080';
    ctxb.fillRect(0, 0, size, size);

    const tiles = 8;
    const step = size / tiles;
    for (let gy = 0; gy < tiles; gy++) {
      for (let gx = 0; gx < tiles; gx++) {
        const shade = 24 + Math.round(hash2(gx * 3.7, gy * 5.3) * 28);
        ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 18})`;
        ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);

        const bShade = 115 + Math.round(hash2(gx * 7.1, gy * 2.9) * 35);
        ctxb.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
        ctxb.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
        ctxb.strokeStyle = '#303030';
        ctxb.lineWidth = 2;
        ctxb.strokeRect(gx * step + 1, gy * step + 1, step - 2, step - 2);

        ctx.fillStyle = '#64748b';
        ctx.fillRect(gx * step + 5, gy * step + 5, 2, 2);
        ctx.fillRect((gx + 1) * step - 7, gy * step + 5, 2, 2);
        ctx.fillRect(gx * step + 5, (gy + 1) * step - 7, 2, 2);
        ctx.fillRect((gx + 1) * step - 7, (gy + 1) * step - 7, 2, 2);
      }
    }

    ctx.fillStyle = 'rgba(217, 119, 6, 0.35)';
    ctx.fillRect(0, size * 0.44, size, 12);
    ctx.fillStyle = 'rgba(225, 29, 72, 0.42)';
    ctx.fillRect(0, size * 0.72, size, 6);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(cb);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createAerospaceSolarTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, size, size);
    const cols = 10;
    const rows = 24;
    const cw = (size - 20) / cols;
    const ch = (size - 20) / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = 10 + col * cw;
        const y = 10 + r * ch;
        const grad = ctx.createLinearGradient(x, y, x + cw, y + ch);
        grad.addColorStop(0, '#5c2408');
        grad.addColorStop(0.42, '#c25e0a');
        grad.addColorStop(0.85, '#f59e0b');
        grad.addColorStop(1, '#fde68a');
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + cw * 0.48, y + 1, 1, ch - 2);
      }
    }
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, size - 6, size - 6);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(size / 2 - 3, 0, 6, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createAnamorphicFlareTexture(core: string, mid: string, edge: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const rad = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.48);
    rad.addColorStop(0, core);
    rad.addColorStop(0.18, mid);
    rad.addColorStop(0.55, edge);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    const hGrad = ctx.createLinearGradient(0, cy, size, cy);
    hGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.28, edge);
    hGrad.addColorStop(0.45, mid);
    hGrad.addColorStop(0.5, core);
    hGrad.addColorStop(0.55, mid);
    hGrad.addColorStop(0.72, edge);
    hGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, cy - 3, size, 6);

    const vGrad = ctx.createLinearGradient(cx, 0, cx, size);
    vGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vGrad.addColorStop(0.38, mid);
    vGrad.addColorStop(0.5, core);
    vGrad.addColorStop(0.62, mid);
    vGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(cx - 1.5, 0, 3, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNebulaPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.32, 'rgba(205,224,255,0.42)');
    g.addColorStop(0.7, 'rgba(130,165,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVolumetricBeamMaterial(
  coreHex: number,
  outerHex: number,
  speed = 5.5
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uOuterColor: { value: new THREE.Color(outerHex) },
      uSpeed: { value: speed },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uCoreColor;
      uniform vec3 uOuterColor;
      uniform float uSpeed;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float core = pow(facing, 2.2);
        float halo = pow(facing, 0.72);
        float flow1 = sin(vUv.y * 28.0 - uTime * uSpeed + vUv.x * 6.28318 * 2.0) * 0.5 + 0.5;
        float flow2 = sin(vUv.y * 54.0 - uTime * (uSpeed * 1.65) - vUv.x * 6.28318 * 3.0) * 0.5 + 0.5;
        float surge = 0.72 + 0.28 * (flow1 * 0.65 + flow2 * 0.35);
        float tipFade = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.96, vUv.y);
        vec3 col = mix(uOuterColor, uCoreColor, core) * surge * 1.38;
        gl_FragColor = vec4(col, halo * tipFade * uOpacity);
      }
    `,
  });
}

function orientBeamBetween(mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  mesh.position.copy(from);
  mesh.lookAt(to);
  mesh.scale.z = from.distanceTo(to);
}

/**
 * True 3D Procedural GLSL Blackbody Volumetric Fire Shader
 * - 3D Value-Noise FBM vertex displacement (boiling turbulent fireball / mushroom plume / pyroclastic wave)
 * - Astrophysically accurate Blackbody Heat Ramp:
 *   6500K White-Blue Plasma Core -> 4200K Solar Gold -> 2400K Roaring Orange -> 1400K Crimson -> Volcanic Ash Soot
 */
function createVolumetricFireMaterial(opts?: {
  turbulence?: number;
  speed?: number;
  heatBias?: number;
  smokeRim?: number;
}): THREE.ShaderMaterial {
  const turbulence = opts?.turbulence ?? 0.34;
  const speed = opts?.speed ?? 1.85;
  const heatBias = opts?.heatBias ?? 0.08;
  const smokeRim = opts?.smokeRim ?? 0.55;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uTurbulence: { value: turbulence },
      uSpeed: { value: speed },
      uHeatBias: { value: heatBias },
      uSmokeRim: { value: smokeRim },
      uTintColor: { value: new THREE.Color(0xff3818) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uTurbulence;
      uniform float uSpeed;
      varying vec3 vObjPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying float vNoiseDisp;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 3; i++) {
          v += a * noise3(p);
          p = p * 2.04 + vec3(13.1, 7.7, 5.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 flow = position * 0.55 + vec3(0.0, -uTime * uSpeed, 0.0);
        float n = fbm3(flow);
        vNoiseDisp = n;
        vec3 displaced = position + normal * ((n - 0.45) * uTurbulence * max(length(position), 1.0));
        vObjPos = displaced;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vWorldNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uSpeed;
      uniform float uHeatBias;
      uniform float uSmokeRim;
      uniform vec3 uTintColor;
      varying vec3 vObjPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying float vNoiseDisp;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.11, 0.23, 0.37));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.12 + vec3(4.2, -2.7, 9.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (uIntensity <= 0.004) discard;
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        float facing = abs(dot(N, V));

        vec3 sampleP = vObjPos * 0.85 + vec3(sin(uTime * 0.6) * 0.4, -uTime * (uSpeed * 1.15), cos(uTime * 0.5) * 0.4);
        float f1 = fbm3(sampleP);
        float f2 = fbm3(sampleP * 2.15 + vec3(f1 * 1.8));
        float turb = f1 * 0.62 + f2 * 0.38;

        // Core is super-incandescent, billowing outer billows cool into fiery cracks & volcanic soot
        float heat = clamp(turb * 1.28 + facing * 0.32 - (1.0 - facing) * uSmokeRim * 0.55 + uHeatBias, 0.0, 1.0);

        vec3 soot = vec3(0.055, 0.028, 0.025);
        vec3 crimson = mix(vec3(0.85, 0.09, 0.02), uTintColor * 0.9, 0.35);
        vec3 orange = mix(vec3(2.05, 0.48, 0.04), uTintColor * 1.35 + vec3(0.7, 0.25, 0.0), 0.28);
        vec3 gold = vec3(2.65, 1.68, 0.38);
        vec3 whiteHot = vec3(2.95, 2.85, 2.65);

        vec3 col = mix(soot, crimson, smoothstep(0.16, 0.36, heat));
        col = mix(col, orange, smoothstep(0.36, 0.58, heat));
        col = mix(col, gold, smoothstep(0.58, 0.80, heat));
        col = mix(col, whiteHot, smoothstep(0.80, 0.96, heat));

        // Glowing internal fissure veins peeking through rolling ash billows
        float crack = pow(clamp(1.0 - abs(f2 * 2.0 - 1.0), 0.0, 1.0), 6.0);
        col += orange * crack * 0.85;

        float softEdge = pow(facing, 0.62) * smoothstep(0.08, 0.42, turb + 0.14);
        float alpha = clamp(softEdge * uIntensity * 1.18, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Galactic Shooting-Star Comet Plasma Trail Shader (for QuadraticBezierCurve3 TubeGeometry)
 * Renders a blazing star-wake streaming out of the 3D Spiral Galaxy arms toward Earth's Constellation!
 */
function createCometTrailMaterial(coreHex: number, tailHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHeadProgress: { value: 0 },
      uOpacity: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uTailColor: { value: new THREE.Color(tailHex) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uHeadProgress;
      uniform float uOpacity;
      uniform vec3 uCoreColor;
      uniform vec3 uTailColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        if (uOpacity <= 0.004 || vUv.x > uHeadProgress) discard;
        float distBehind = uHeadProgress - vUv.x;
        float tailLen = 0.56;
        float tailMask = clamp(1.0 - distBehind / tailLen, 0.0, 1.0);
        tailMask = pow(tailMask, 1.65);

        float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float filament = 0.68 + 0.32 * sin(vUv.x * 48.0 - uTime * 16.0 + vUv.y * 12.566);
        float headBoost = exp(-distBehind * 18.0);

        vec3 col = mix(uTailColor, uCoreColor, clamp(tailMask * 0.75 + headBoost, 0.0, 1.0)) * (1.25 + headBoost * 1.8) * filament;
        float alpha = tailMask * pow(facing, 0.85) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export const Website3DShowcase: React.FC<Website3DShowcaseProps> = ({
  fullScreen = false,
  autoPlayCutscene = false,
  aiWorking = false,
  aiStatusLabel,
  onToggleFullScreen,
  onCloseFullScreen,
  onOpenArcade,
  onLaunchFeature,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<DeathRaySoundEngine | null>(null);

  // Zero-re-render DOM refs for locked 60fps tactical HUD updates
  const timerElRef = useRef<HTMLSpanElement | null>(null);
  const countdownElRef = useRef<HTMLSpanElement | null>(null);
  const chargePctElRef = useRef<HTMLSpanElement | null>(null);
  const chargeBarElRef = useRef<HTMLDivElement | null>(null);
  const activeRelaysElRef = useRef<HTMLSpanElement | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [activeRealm, setActiveRealm] = useState<RealmId>('space');
  const [cutscenePhase, setCutscenePhase] = useState<CutscenePhase>(
    autoPlayCutscene ? 'galaxy' : 'idle'
  );
  const [soundMuted, setSoundMuted] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [showFlightPad, setShowFlightPad] = useState(false);
  const [selectedStation, setSelectedStation] = useState<FleetStationSpec>(FLEET_STATIONS[0]);
  const [hoveredStationId, setHoveredStationId] = useState<string | null>(null);

  const stateRef = useRef({
    cameraTransition: null as { pos: THREE.Vector3; target: THREE.Vector3 } | null,
    selectedStation: FLEET_STATIONS[0],
    realm: 'space' as RealmId,
    cutsceneActive: autoPlayCutscene,
    cutsceneTime: 0,
    earthDestroyed: false,
    keys: {
      forward: false,
      backward: false,
      left: false,
      right: false,
      up: false,
      down: false,
      boost: false,
    },
    phaseReported: (autoPlayCutscene ? 'galaxy' : 'idle') as CutscenePhase,
    snapCameraNow: null as { pos: THREE.Vector3; target: THREE.Vector3 } | null,
  });

  useEffect(() => {
    stateRef.current.selectedStation = selectedStation;
  }, [selectedStation]);

  const getAudioEngine = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new DeathRaySoundEngine();
    }
    return audioRef.current;
  }, []);

  useEffect(() => {
    if (autoPlayCutscene) {
      const engine = getAudioEngine();
      engine.setMuted(soundMuted);
      engine.playCutsceneScore();
    }
  }, [autoPlayCutscene, getAudioEngine, soundMuted]);

  const toggleSoundMute = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    getAudioEngine().setMuted(next);
  };

  const switchToRealmAndCamera = useCallback((realm: RealmId, pos: [number, number, number], target: [number, number, number], instant = false) => {
    const switchingRealm = stateRef.current.realm !== realm;
    stateRef.current.realm = realm;
    setActiveRealm(realm);
    if (instant || switchingRealm) {
      stateRef.current.snapCameraNow = {
        pos: new THREE.Vector3(...pos),
        target: new THREE.Vector3(...target),
      };
      stateRef.current.cameraTransition = null;
    } else {
      stateRef.current.cameraTransition = {
        pos: new THREE.Vector3(...pos),
        target: new THREE.Vector3(...target),
      };
    }
  }, []);

  const applyCameraPreset = useCallback(
    (presetId: CameraPresetId) => {
      setCameraPreset(presetId);
      const p = CAMERA_PRESETS[presetId];
      switchToRealmAndCamera(p.realm, p.pos, p.target, false);
    },
    [switchToRealmAndCamera]
  );

  // Instant SS-01 through SS-07 Station Switcher!
  const selectFleetStation = useCallback(
    (station: FleetStationSpec) => {
      setSelectedStation(station);
      stateRef.current.selectedStation = station;
      setCameraPreset('fleet');
      const [sx, sy, sz] = station.stationPos;
      const [ox, oy, oz] = station.inspectCamOffset;
      switchToRealmAndCamera('space', [sx + ox, sy + oy, sz + oz], [sx, sy, sz], false);
    },
    [switchToRealmAndCamera]
  );

  const triggerDeathRayCutscene = useCallback(() => {
    stateRef.current.cutsceneActive = true;
    stateRef.current.cutsceneTime = 0;
    stateRef.current.earthDestroyed = false;
    stateRef.current.cameraTransition = null;
    stateRef.current.realm = 'space';
    stateRef.current.snapCameraNow = {
      pos: new THREE.Vector3(-18.8, 16.8, -5.5),
      target: new THREE.Vector3(-8.2, 9.8, -26.0),
    };
    stateRef.current.phaseReported = 'galaxy';
    setActiveRealm('space');
    setCutscenePhase('galaxy');
    const engine = getAudioEngine();
    engine.setMuted(soundMuted);
    engine.playCutsceneScore();
  }, [getAudioEngine, soundMuted]);

  const skipCutsceneToFreeRoam = useCallback(() => {
    stateRef.current.cutsceneActive = false;
    stateRef.current.earthDestroyed = true;
    stateRef.current.phaseReported = 'aftermath';
    setCutscenePhase('aftermath');
    audioRef.current?.stopAll();
    applyCameraPreset('overview');
  }, [applyCameraPreset]);

  const resetEarthAndFleet = useCallback(() => {
    stateRef.current.cutsceneActive = false;
    stateRef.current.cutsceneTime = 0;
    stateRef.current.earthDestroyed = false;
    stateRef.current.phaseReported = 'idle';
    setCutscenePhase('idle');
    audioRef.current?.stopAll();
    applyCameraPreset('overview');
  }, [applyCameraPreset]);

  const setFlightKey = (
    dir: 'forward' | 'backward' | 'left' | 'right' | 'up' | 'down',
    active: boolean
  ) => {
    stateRef.current.keys[dir] = active;
    if (active) stateRef.current.cameraTransition = null;
  };

  useEffect(() => {
    const mountEl = containerRef.current;
    if (!mountEl) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.45));
    const maxAniso = isSoftwareGl ? 1 : Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    const initWidth = Math.max(mountEl.clientWidth, 320);
    const initHeight = Math.max(mountEl.clientHeight, 320);
    renderer.setSize(initWidth, initHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010205);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.88;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, initWidth / initHeight, 0.08, 340);
    camera.position.set(-2.8, 4.8, 17.5);

    // FULL 360° FREE-ROAM CONTROLS (Works in BOTH Orbital Space AND Inside Earth → Down into the Void!)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.072;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.rotateSpeed = 0.88;
    controls.zoomSpeed = 1.28;
    controls.panSpeed = 1.15;
    controls.minDistance = 1.2;
    controls.maxDistance = 95.0;
    controls.minPolarAngle = 0.02;
    controls.maxPolarAngle = Math.PI - 0.02;
    controls.target.set(0.6, 0.2, -2.0);
    controls.addEventListener('start', () => {
      stateRef.current.cameraTransition = null;
    });

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    // =========================================================================
    // SHARED LIGHTING & OPTICAL TEXTURES
    // =========================================================================
    scene.add(new THREE.HemisphereLight(0xc2dcff, 0x050812, 0.62));
    const SUN_DIR = new THREE.Vector3(-0.68, 0.52, 0.52).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff4df, 2.75);
    sunLight.position.copy(SUN_DIR).multiplyScalar(48);
    scene.add(sunLight);

    const earthBounce = new THREE.DirectionalLight(0x38bdf8, 0.92);
    earthBounce.position.set(-2.5, -14, 4);
    scene.add(earthBounce);

    const blastLight = new THREE.PointLight(0xff2842, 0, 56, 1.2);
    scene.add(blastLight);

    const redFlareTex = trackTex(
      createAnamorphicFlareTexture('rgba(255,255,255,1)', 'rgba(255,38,64,0.88)', 'rgba(180,10,30,0.22)')
    );
    const blueFlareTex = trackTex(
      createAnamorphicFlareTexture('rgba(255,255,255,1)', 'rgba(96,175,255,0.86)', 'rgba(30,64,210,0.2)')
    );
    const goldFlareTex = trackTex(
      createAnamorphicFlareTexture('rgba(255,255,240,1)', 'rgba(251,191,36,0.85)', 'rgba(217,119,6,0.2)')
    );
    const nebulaPuffTex = trackTex(createNebulaPuffTexture());

    // Custom GLSL Circular Optical Diffraction Star Shader (shared by Galaxy, Deep Space & Void!)
    const starPointsUniforms = { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } };
    const galStarMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: starPointsUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
        vertexShader: `
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          uniform float uPixelRatio;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vColor = color;
            vTwinkle = 0.78 + 0.22 * sin(uTime * 2.4 + aPhase);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp((aSize * 62.0 * uPixelRatio) / max(-mvPos.z, 1.0), 1.5, 22.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vec2 p = gl_PointCoord - 0.5;
            float d = length(p);
            if (d > 0.5) discard;
            float core = exp(-d * d * 24.0);
            float halo = exp(-d * d * 7.0) * 0.45;
            float spike = (exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 5.0)) * 0.28;
            float alpha = clamp((core + halo + spike) * vTwinkle, 0.0, 1.0);
            vec3 col = mix(vColor, vec3(1.0), core * 0.65);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );

    // 360° Background Deep-Space Starfield (Visible in BOTH Space AND straight down inside the Void Hole!)
    const bgStarCount = 2400;
    const bgPos = new Float32Array(bgStarCount * 3);
    const bgCol = new Float32Array(bgStarCount * 3);
    const bgSize = new Float32Array(bgStarCount);
    const bgPhase = new Float32Array(bgStarCount);
    const starPalette = [0xffffff, 0xcbdfff, 0xfff1d6, 0x93c5fd, 0xfed7aa];
    for (let i = 0; i < bgStarCount; i++) {
      const r = 95 + Math.random() * 105;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      bgPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      bgPos[i * 3 + 1] = r * Math.cos(ph);
      bgPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      _tmpColor.setHex(starPalette[i % starPalette.length]);
      bgCol[i * 3] = _tmpColor.r;
      bgCol[i * 3 + 1] = _tmpColor.g;
      bgCol[i * 3 + 2] = _tmpColor.b;
      bgSize[i] = 1.5 + Math.pow(Math.random(), 2.8) * 3.8;
      bgPhase[i] = Math.random() * Math.PI * 2;
    }
    const bgStarGeo = trackGeo(new THREE.BufferGeometry());
    bgStarGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
    bgStarGeo.setAttribute('color', new THREE.BufferAttribute(bgCol, 3));
    bgStarGeo.setAttribute('aSize', new THREE.BufferAttribute(bgSize, 1));
    bgStarGeo.setAttribute('aPhase', new THREE.BufferAttribute(bgPhase, 1));
    scene.add(new THREE.Points(bgStarGeo, galStarMat));

    // =========================================================================
    // DUAL REALM CONTAINERS:
    //   1) spaceWorld   -> 3D Spiral Galaxy + Planet Earth (with Punch-Through Void Hole) + SS-01..SS-07 Fleet
    //   2) surfaceWorld -> TRUE INSIDE-EARTH REALISTIC LANDSCAPE LOOKING STRAIGHT UP AT THE RAY
    //                      + BOTTOMLESS MOLTEN CHASM OPENING STRAIGHT DOWN INTO THE COSMIC VOID!
    // =========================================================================
    const spaceWorld = new THREE.Group();
    const surfaceWorld = new THREE.Group();
    surfaceWorld.visible = false;
    scene.add(spaceWorld, surfaceWorld);

    // =========================================================================
    // REALM 1: SPACE WORLD — 3D VOLUMETRIC SPIRAL GALAXY
    // =========================================================================
    const galaxyGroup = new THREE.Group();
    galaxyGroup.position.set(-12.8, 11.8, -34.5);
    galaxyGroup.rotation.set(0.74, 0.24, -0.34);
    spaceWorld.add(galaxyGroup);

    const GALAXY_STARS = isSoftwareGl ? 3200 : 12000;
    const galPos = new Float32Array(GALAXY_STARS * 3);
    const galCol = new Float32Array(GALAXY_STARS * 3);
    const galSize = new Float32Array(GALAXY_STARS);
    const galPhase = new Float32Array(GALAXY_STARS);

    const cCore = new THREE.Color(0xfff3d4);
    const cWarmGold = new THREE.Color(0xffcfa0);
    const cInnerBlue = new THREE.Color(0x88c8ff);
    const cOuterViolet = new THREE.Color(0x6366f1);
    const cH2Pink = new THREE.Color(0xf472b6);

    for (let i = 0; i < GALAXY_STARS; i++) {
      const arm = i % 4;
      const dist = Math.pow(Math.random(), 1.55) * 34;
      const spin = dist * 0.34;
      const armAngle = (arm / 4) * Math.PI * 2 + spin;
      const spread = (0.32 + dist * 0.095) * (Math.random() - 0.5) * 2.5;
      const yThick = (Math.random() - 0.5) * (3.0 / (1 + dist * 0.14));

      galPos[i * 3] = Math.cos(armAngle) * dist + spread;
      galPos[i * 3 + 1] = yThick;
      galPos[i * 3 + 2] = Math.sin(armAngle) * dist + (Math.random() - 0.5) * 2.4;

      const t = Math.min(1, dist / 30);
      if (t < 0.18) _tmpColor.copy(cCore).lerp(cWarmGold, t / 0.18);
      else if (Math.random() > 0.87) _tmpColor.copy(cH2Pink);
      else _tmpColor.copy(cInnerBlue).lerp(cOuterViolet, (t - 0.18) / 0.82);

      galCol[i * 3] = _tmpColor.r;
      galCol[i * 3 + 1] = _tmpColor.g;
      galCol[i * 3 + 2] = _tmpColor.b;
      galSize[i] = (0.55 + Math.pow(Math.random(), 3.2) * 3.6) * (t < 0.2 ? 1.35 : 1.0);
      galPhase[i] = Math.random() * Math.PI * 2;
    }

    const galGeo = trackGeo(new THREE.BufferGeometry());
    galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
    galGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
    galGeo.setAttribute('aSize', new THREE.BufferAttribute(galSize, 1));
    galGeo.setAttribute('aPhase', new THREE.BufferAttribute(galPhase, 1));
    galaxyGroup.add(new THREE.Points(galGeo, galStarMat));

    const galCoreSprite = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: nebulaPuffTex,
          color: 0xffe8bf,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      )
    );
    galCoreSprite.scale.set(17.5, 17.5, 1);
    galaxyGroup.add(galCoreSprite);

    const nebulaColors = [0x38bdf8, 0x818cf8, 0xf472b6, 0x60a5fa, 0xfbbf24];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 8;
      const r = 4.2 + i * 1.05;
      const puff = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: nebulaPuffTex,
            color: nebulaColors[i % nebulaColors.length],
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.23,
            depthWrite: false,
          })
        )
      );
      puff.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 1.6, Math.sin(a) * r);
      const sc = 8.5 + (i % 4) * 3.4;
      puff.scale.set(sc, sc, 1);
      galaxyGroup.add(puff);
    }

    // =========================================================================
    // REALM 1: SPACE PLANET EARTH WITH REAL-TIME 3D PUNCH-THROUGH HOLE TO VOID!
    // =========================================================================
    const EARTH_CENTER = new THREE.Vector3(-2.4, -12.6, -2.6);
    const EARTH_RADIUS = 10.6;
    const impactNormal = new THREE.Vector3(0.08, 0.94, 0.33).normalize();
    const IMPACT_POINT = EARTH_CENTER.clone().addScaledVector(impactNormal, EARTH_RADIUS);

    const earthGroup = new THREE.Group();
    earthGroup.position.copy(EARTH_CENTER);
    spaceWorld.add(earthGroup);

    const { albedoTex: earthTex, dataTex: earthDataTex } = createIMAXEarthTextures(maxAniso);
    trackTex(earthTex);
    trackTex(earthDataTex);
    const cloudsTex = trackTex(createIMAXCloudsTexture(maxAniso));

    const earthUniforms = {
      uEarthMap: { value: earthTex },
      uDataMap: { value: earthDataTex },
      uCloudMap: { value: cloudsTex },
      uSunDir: { value: SUN_DIR.clone() },
      uImpactDir: { value: impactNormal.clone() },
      uCraterDepth: { value: 0.0 },
      uFireWave: { value: 0.0 },
      uTime: { value: 0.0 },
      uEarthSpin: { value: 0.0 },
      uCloudSpin: { value: 0.0 },
    };

    const earthShaderMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: earthUniforms,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform vec3 uImpactDir;
          uniform float uCraterDepth;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          varying vec3 vLocalDir;
          varying float vImpactAngle;

          void main() {
            vUv = uv;
            vec3 dir = normalize(position);
            vLocalDir = dir;
            float angle = acos(clamp(dot(dir, normalize(uImpactDir)), -1.0, 1.0));
            vImpactAngle = angle;

            // Real-time 3D planetary crust collapse plunging downward toward the Void!
            float craterBowl = smoothstep(0.36, 0.08, angle);
            float craterRim = exp(-pow((angle - 0.31) / 0.052, 2.0));
            float jag = sin(dir.x * 58.0 + dir.y * 23.0) * cos(dir.z * 54.0) * 0.16;
            float disp = (-2.35 * craterBowl * (1.0 + jag) + 0.36 * craterRim * (1.0 + jag * 0.5)) * uCraterDepth;

            vec3 displaced = position + dir * disp;
            vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
            vWorldPos = worldPos.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * dir);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform sampler2D uEarthMap;
          uniform sampler2D uDataMap;
          uniform sampler2D uCloudMap;
          uniform vec3 uSunDir;
          uniform float uCraterDepth;
          uniform float uFireWave;
          uniform float uTime;
          uniform float uEarthSpin;
          uniform float uCloudSpin;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          varying vec3 vLocalDir;
          varying float vImpactAngle;

          float magmaCracks(vec3 p, float t) {
            vec3 q = p * 18.0 + vec3(sin(p.z * 14.0 + t * 0.08), cos(p.x * 16.0), sin(p.y * 15.0)) * 1.45;
            float f1 = abs(sin(q.x + sin(q.z * 1.3)));
            float f2 = abs(sin(q.z * 1.15 - cos(q.x * 1.25)));
            float f3 = abs(sin((q.x + q.y * 0.8) * 0.9 + sin(q.z * 1.6)));
            return pow(clamp(1.0 - min(f1, min(f2, f3)), 0.0, 1.0), 7.5);
          }

          void main() {
            // TRUE PUNCH-THROUGH HOLE STRAIGHT INTO THE COSMIC VOID!
            float jagEdge = sin(vLocalDir.x * 48.0) * cos(vLocalDir.z * 48.0) * 0.018;
            float voidRadius = 0.175 * smoothstep(0.18, 0.95, uCraterDepth);
            if (voidRadius > 0.005 && vImpactAngle < voidRadius + jagEdge) {
              discard;
            }

            vec2 spunUv = vec2(fract(vUv.x + uEarthSpin), vUv.y);
            vec4 texel = texture2D(uEarthMap, spunUv);
            vec4 dataSample = texture2D(uDataMap, spunUv);
            vec3 albedo = texel.rgb;
            float oceanMask = texel.a;
            float cityLight = dataSample.g;

            float epsU = 0.0018;
            float epsV = 0.0036;
            float hL = texture2D(uDataMap, vec2(fract(spunUv.x - epsU), spunUv.y)).r;
            float hR = texture2D(uDataMap, vec2(fract(spunUv.x + epsU), spunUv.y)).r;
            float hD = texture2D(uDataMap, vec2(spunUv.x, clamp(spunUv.y - epsV, 0.0, 1.0))).r;
            float hU = texture2D(uDataMap, vec2(spunUv.x, clamp(spunUv.y + epsV, 0.0, 1.0))).r;

            vec3 N = normalize(vWorldNormal);
            vec3 T = normalize(cross(vec3(0.0, 1.0, 0.001), N));
            vec3 B = cross(N, T);
            vec3 bumpedN = normalize(N + T * ((hL - hR) * 1.65) + B * ((hD - hU) * 1.65));

            vec3 L = normalize(uSunDir);
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 H = normalize(L + V);

            float ndotl = dot(bumpedN, L);
            float diff = max(ndotl, 0.0);

            vec2 cloudUv = vec2(fract(vUv.x + uCloudSpin - 0.0055), clamp(vUv.y - 0.004, 0.0, 1.0));
            float cloudShadow = texture2D(uCloudMap, cloudUv).a * mix(1.0, smoothstep(0.24, 0.44, vImpactAngle), uCraterDepth);
            float sunOcclusion = 1.0 - cloudShadow * 0.48;

            float specTight = pow(max(dot(N, H), 0.0), 72.0) * oceanMask * 0.92 * diff * sunOcclusion;
            float specBroad = pow(max(dot(N, H), 0.0), 16.0) * oceanMask * 0.22 * diff * sunOcclusion;

            float twilight = exp(-pow((ndotl + 0.02) / 0.14, 2.0));
            vec3 sunsetGlow = vec3(1.0, 0.38, 0.14) * twilight * 0.34;

            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
            vec3 dayColor = albedo * (0.14 + diff * 1.24 * sunOcclusion) + vec3(1.0, 0.96, 0.88) * (specTight + specBroad);
            dayColor += sunsetGlow * (0.45 + 0.55 * (1.0 - oceanMask));
            dayColor += vec3(0.24, 0.65, 1.0) * fresnel * (0.38 + diff * 0.62);

            float nightFactor = smoothstep(0.12, -0.22, ndotl);
            float empKill = mix(1.0, smoothstep(0.32, 0.68, vImpactAngle), uCraterDepth);
            float twinkle = 0.88 + 0.12 * sin(uTime * 3.5 + vUv.x * 180.0);
            vec3 color = dayColor + vec3(1.0, 0.78, 0.38) * cityLight * nightFactor * empKill * 1.45 * twinkle;

            if (uCraterDepth > 0.004) {
              float d = uCraterDepth;
              float scorch = smoothstep(0.56, 0.27, vImpactAngle) * d;
              float rimRing = exp(-pow((vImpactAngle - 0.31) / 0.055, 2.0)) * d;
              float holeLip = smoothstep(voidRadius + 0.11, voidRadius, vImpactAngle) * d;

              float veins = magmaCracks(vLocalDir, uTime);
              float fineVeins = magmaCracks(vLocalDir * 1.9 + vec3(3.1), uTime * 1.4);
              float crackMask = smoothstep(0.76, 0.15, vImpactAngle) * (veins * 1.2 + fineVeins * 0.55) * d;

              color = mix(color, vec3(0.035, 0.015, 0.014), scorch * 0.95);
              float pulse = 0.84 + 0.16 * sin(uTime * 5.6 - vImpactAngle * 26.0);
              color += vec3(1.6, 0.25, 0.04) * pulse * (holeLip * 1.9 + rimRing * 1.35 + crackMask * 1.95);
              color += vec3(2.4, 1.2, 0.2) * pulse * (holeLip * holeLip * 1.4 + crackMask * 0.95);
              color = mix(color, vec3(2.9, 2.5, 1.8), clamp(holeLip * holeLip * 0.85, 0.0, 1.0));

              // Expanding global superheated pyroclastic shock-front racing across continents & oceans!
              if (uFireWave > 0.01) {
                float waveRadius = 0.22 + uFireWave * 1.45;
                float waveBand = exp(-pow((vImpactAngle - waveRadius) / 0.095, 2.0)) * (1.0 - uFireWave * 0.65);
                float trailingGlow = smoothstep(waveRadius + 0.04, 0.16, vImpactAngle) * (1.0 - uFireWave * 0.72) * 0.42;
                color += vec3(2.6, 0.92, 0.16) * waveBand * 1.65;
                color += vec3(1.5, 0.28, 0.04) * trailingGlow;
              }
            }

            gl_FragColor = vec4(color, 1.0);
          }
        `,
      })
    );
    earthGroup.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(EARTH_RADIUS, 112, 84)), earthShaderMat));

    // Glowing Molten Planetary Bore-Shaft lining the punch-through Void Hole visible from Space!
    const spaceShaftUniforms = { uTime: { value: 0 }, uDepth: { value: 0 } };
    const spaceShaftMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: spaceShaftUniforms,
        side: THREE.BackSide,
        transparent: true,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uDepth;
          varying vec2 vUv;
          void main() {
            float strata = sin(vUv.y * 38.0 + sin(vUv.x * 18.0) * 1.5) * 0.5 + 0.5;
            float lava = pow(strata, 3.0) * smoothstep(0.08, 0.85, vUv.y);
            // Deeper toward bottom fades into pitch-black abyssal Cosmic Void!
            float abyssFade = smoothstep(0.0, 0.45, vUv.y);
            vec3 basalt = vec3(0.05, 0.02, 0.025) * abyssFade;
            vec3 molten = vec3(2.2, 0.52, 0.08) * lava * (0.85 + 0.15 * sin(uTime * 5.0 - vUv.y * 12.0));
            vec3 voidEdge = vec3(0.22, 0.08, 0.45) * (1.0 - abyssFade) * 0.55;
            gl_FragColor = vec4(basalt + molten + voidEdge, uDepth);
          }
        `,
      })
    );
    const spaceShaftGeo = trackGeo(new THREE.CylinderGeometry(1.92, 1.35, 14.0, 32, 8, true));
    spaceShaftGeo.rotateX(Math.PI / 2);
    const spaceVoidShaft = new THREE.Mesh(spaceShaftGeo, spaceShaftMat);
    spaceVoidShaft.position.copy(EARTH_CENTER).addScaledVector(impactNormal, EARTH_RADIUS - 6.8);
    spaceVoidShaft.lookAt(IMPACT_POINT.clone().addScaledVector(impactNormal, 5));
    spaceVoidShaft.visible = false;
    spaceWorld.add(spaceVoidShaft);

    const cloudUniforms = {
      uCloudMap: { value: cloudsTex },
      uSunDir: { value: SUN_DIR.clone() },
      uImpactDir: { value: impactNormal.clone() },
      uCraterDepth: { value: 0.0 },
      uFireWave: { value: 0.0 },
      uCloudSpin: { value: 0.0 },
    };
    const cloudMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: cloudUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying float vImpactAngle;
          uniform vec3 uImpactDir;
          void main() {
            vUv = uv;
            vec3 dir = normalize(position);
            vImpactAngle = acos(clamp(dot(dir, normalize(uImpactDir)), -1.0, 1.0));
            vWorldNormal = normalize(mat3(modelMatrix) * dir);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uCloudMap;
          uniform vec3 uSunDir;
          uniform float uCraterDepth;
          uniform float uFireWave;
          uniform float uCloudSpin;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying float vImpactAngle;
          void main() {
            vec2 uvSpin = vec2(fract(vUv.x + uCloudSpin), vUv.y);
            vec4 c = texture2D(uCloudMap, uvSpin);
            float ndotl = dot(normalize(vWorldNormal), normalize(uSunDir));
            float diff = max(ndotl, 0.0);
            float twilight = exp(-pow((ndotl + 0.03) / 0.14, 2.0));
            float hole = mix(1.0, smoothstep(0.25, 0.45, vImpactAngle), uCraterDepth);
            float fireRim = smoothstep(0.66, 0.25, vImpactAngle) * uCraterDepth;
            float waveRadius = 0.22 + uFireWave * 1.45;
            float waveIgnite = exp(-pow((vImpactAngle - waveRadius) / 0.11, 2.0)) * (1.0 - uFireWave * 0.55) * step(0.01, uFireWave);
            vec3 litCloud = vec3(0.96, 0.98, 1.0) * (0.14 + diff * 1.05) + vec3(1.0, 0.45, 0.18) * twilight * 0.48;
            vec3 col = mix(litCloud, vec3(2.2, 0.65, 0.14), clamp(fireRim * 0.9 + waveIgnite * 1.1, 0.0, 1.0));
            gl_FragColor = vec4(col, clamp(c.a * 0.86 + waveIgnite * 0.55, 0.0, 0.96) * hole);
          }
        `,
      })
    );
    earthGroup.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(EARTH_RADIUS + 0.15, 72, 54)), cloudMat));

    // DUAL-LAYER MULTI-SCATTERING ATMOSPHERE:
    // Layer 1 (FrontSide): Rayleigh Blue Horizon + Warm Mie Sunset Crescent + Superheated Fire-Wave Ionization Shell!
    const atmoInnerUniforms = {
      uSunDir: { value: SUN_DIR.clone() },
      uImpactDir: { value: impactNormal.clone() },
      uCraterDepth: { value: 0.0 },
      uFireWave: { value: 0.0 },
      uTime: { value: 0.0 },
    };
    const atmoInnerMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: atmoInnerUniforms,
        transparent: true,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexShader: `
          uniform vec3 uImpactDir;
          varying vec3 vNormal;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          varying float vImpactAngle;
          void main() {
            vec3 dir = normalize(position);
            vImpactAngle = acos(clamp(dot(dir, normalize(uImpactDir)), -1.0, 1.0));
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vWorldNormal = normalize(mat3(modelMatrix) * dir);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          uniform float uCraterDepth;
          uniform float uFireWave;
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          varying float vImpactAngle;
          void main() {
            float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 3.4);
            float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
            float daySide = smoothstep(-0.22, 0.45, sunDot);
            float terminator = exp(-pow((sunDot + 0.03) / 0.15, 2.0));

            vec3 rayleigh = vec3(0.22, 0.64, 1.0) * (0.28 + daySide * 0.92);
            vec3 mieSunset = vec3(1.0, 0.44, 0.14) * terminator * 0.85;
            vec3 col = rayleigh + mieSunset;

            // Global superheated ionization shockwave ripping across Earth's atmosphere!
            float impactHeat = smoothstep(0.95, 0.18, vImpactAngle) * uCraterDepth;
            float waveR = 0.22 + uFireWave * 1.48;
            float shockFront = exp(-pow((vImpactAngle - waveR) / 0.12, 2.0)) * (1.0 - uFireWave * 0.52) * step(0.01, uFireWave);
            col = mix(col, vec3(2.3, 0.56, 0.14), clamp(impactHeat * 0.72 + shockFront, 0.0, 1.0));

            float alpha = clamp(fresnel * (0.68 + impactHeat * 0.35) + shockFront * 0.52, 0.0, 0.95);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    earthGroup.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(EARTH_RADIUS + 0.34, 64, 48)), atmoInnerMat));

    // Layer 2 (BackSide): Outer Thermosphere Glow + Animated Polar Aurora Borealis Curtains + Global Ionization Halo!
    const atmoUniforms = {
      uColor: { value: new THREE.Color(0x38bdf8) },
      uSunDir: { value: SUN_DIR.clone() },
      uImpactDir: { value: impactNormal.clone() },
      uIntensity: { value: 1.08 },
      uCraterDepth: { value: 0.0 },
      uTime: { value: 0.0 },
    };
    const atmoMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: atmoUniforms,
        transparent: true,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexShader: `
          uniform vec3 uImpactDir;
          varying vec3 vNormal;
          varying vec3 vWorldNormal;
          varying vec3 vLocalDir;
          varying vec3 vViewDir;
          varying float vImpactAngle;
          void main() {
            vec3 dir = normalize(position);
            vLocalDir = dir;
            vImpactAngle = acos(clamp(dot(dir, normalize(uImpactDir)), -1.0, 1.0));
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vWorldNormal = normalize(mat3(modelMatrix) * dir);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform vec3 uSunDir;
          uniform float uIntensity;
          uniform float uCraterDepth;
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vWorldNormal;
          varying vec3 vLocalDir;
          varying vec3 vViewDir;
          varying float vImpactAngle;
          void main() {
            float rim = pow(clamp(0.76 - dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0), 3.1);
            float sunBoost = 0.48 + 0.78 * smoothstep(-0.25, 0.5, dot(normalize(vWorldNormal), normalize(uSunDir)));

            // Shimmering Polar Aurora Borealis / Australis curtains in upper thermosphere
            float polarBand = exp(-pow((abs(vLocalDir.y) - 0.76) / 0.11, 2.0));
            float curtain = 0.5 + 0.5 * sin(atan(vLocalDir.z, vLocalDir.x) * 11.0 + uTime * 1.45 + sin(vLocalDir.y * 18.0));
            vec3 aurora = mix(vec3(0.12, 0.95, 0.62), vec3(0.45, 0.35, 1.0), curtain) * polarBand * curtain * 0.55 * (1.0 - uCraterDepth * 0.65);

            // Fiery thermospheric ionization flare around the planetary impact breach
            float impactIon = smoothstep(0.88, 0.14, vImpactAngle) * uCraterDepth;
            vec3 col = uColor * uIntensity * sunBoost + aurora + vec3(2.2, 0.45, 0.08) * impactIon * 0.85;
            gl_FragColor = vec4(col, clamp(rim * 0.98 + polarBand * curtain * 0.14, 0.0, 1.0));
          }
        `,
      })
    );
    earthGroup.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(EARTH_RADIUS + 1.08, 64, 48)), atmoMat));

    // ORBITAL 3D VOLUMETRIC GLSL BLACKBODY FIREBALL & RISING PLASMA PLUME (Space Impact!)
    const spaceFireballMat = trackMat(createVolumetricFireMaterial({ turbulence: 0.36, speed: 2.1, heatBias: 0.18, smokeRim: 0.45 }));
    const spaceFireballMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.15, 36, 28)), spaceFireballMat);
    spaceFireballMesh.position.copy(IMPACT_POINT).addScaledVector(impactNormal, 0.55);
    spaceFireballMesh.visible = false;
    spaceWorld.add(spaceFireballMesh);

    const spaceFirePlumeMat = trackMat(createVolumetricFireMaterial({ turbulence: 0.42, speed: 1.55, heatBias: -0.02, smokeRim: 0.72 }));
    const spaceFirePlumeGeo = trackGeo(new THREE.CylinderGeometry(2.25, 0.95, 5.2, 32, 18, true));
    spaceFirePlumeGeo.rotateX(Math.PI / 2);
    spaceFirePlumeGeo.translate(0, 0, 2.4);
    const spaceFirePlumeMesh = new THREE.Mesh(spaceFirePlumeGeo, spaceFirePlumeMat);
    spaceFirePlumeMesh.position.copy(IMPACT_POINT).addScaledVector(impactNormal, 0.35);
    spaceFirePlumeMesh.lookAt(IMPACT_POINT.clone().addScaledVector(impactNormal, 10));
    spaceFirePlumeMesh.visible = false;
    spaceWorld.add(spaceFirePlumeMesh);

    const plumeSprites: Array<{ sprite: THREE.Sprite; baseH: number; spread: THREE.Vector3; phase: number; isFire: boolean }> = [];
    for (let i = 0; i < 16; i++) {
      const isFire = i < 7;
      const sp = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: nebulaPuffTex,
            color: isFire ? (i % 2 === 0 ? 0xff5a1f : 0xffaa2b) : 0x3b221e,
            blending: isFire ? THREE.AdditiveBlending : THREE.NormalBlending,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        )
      );
      spaceWorld.add(sp);
      plumeSprites.push({
        sprite: sp,
        baseH: 0.55 + (i / 16) * 4.4,
        spread: new THREE.Vector3((Math.random() - 0.5) * 2.5, 0, (Math.random() - 0.5) * 2.5),
        phase: Math.random() * Math.PI * 2,
        isFire,
      });
    }

    const shockwaveMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff5a22,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const shockwaveRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.76, 1.0, 72)), shockwaveMat);
    shockwaveRing.position.copy(IMPACT_POINT).addScaledVector(impactNormal, 0.26);
    shockwaveRing.lookAt(IMPACT_POINT.clone().addScaledVector(impactNormal, 6));
    spaceWorld.add(shockwaveRing);

    const impactFlare = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: redFlareTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      )
    );
    impactFlare.position.copy(IMPACT_POINT).addScaledVector(impactNormal, 0.58);
    spaceWorld.add(impactFlare);

    // =========================================================================
    // REALM 1: NASA / ILM AEROSPACE FLAGSHIP SS-01 + RELAYS SS-02..SS-07
    // =========================================================================
    const SS01_POS = new THREE.Vector3(...FLEET_STATIONS[0].stationPos);
    const ss01Group = new THREE.Group();
    ss01Group.position.copy(SS01_POS);
    ss01Group.lookAt(IMPACT_POINT);
    spaceWorld.add(ss01Group);

    const { map: hullMap, bumpMap: hullBump } = createAerospaceHullTexture(maxAniso);
    trackTex(hullMap);
    trackTex(hullBump);
    const solarTex = trackTex(createAerospaceSolarTexture(maxAniso));

    const titaniumDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: hullMap,
        bumpMap: hullBump,
        bumpScale: 0.035,
        color: 0x334155,
        metalness: 0.86,
        roughness: 0.3,
      })
    );
    const titaniumBrightMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: hullMap,
        bumpMap: hullBump,
        bumpScale: 0.02,
        color: 0x94a3b8,
        metalness: 0.94,
        roughness: 0.2,
      })
    );
    const kaptonGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        metalness: 0.92,
        roughness: 0.22,
        clearcoat: 0.85,
        clearcoatRoughness: 0.15,
      })
    );
    const solarPanelMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: solarTex,
        emissive: 0x7c2d12,
        emissiveIntensity: 0.32,
        metalness: 0.7,
        roughness: 0.22,
        clearcoat: 0.75,
        clearcoatRoughness: 0.16,
      })
    );

    const aftCoreGeo = trackGeo(new THREE.CylinderGeometry(1.02, 1.32, 3.1, 28));
    aftCoreGeo.rotateX(Math.PI / 2);
    const aftCore = new THREE.Mesh(aftCoreGeo, titaniumDarkMat);
    aftCore.position.z = -1.75;
    ss01Group.add(aftCore);

    const kaptonCollarGeo = trackGeo(new THREE.CylinderGeometry(1.08, 1.08, 0.42, 28));
    kaptonCollarGeo.rotateX(Math.PI / 2);
    const kaptonCollar = new THREE.Mesh(kaptonCollarGeo, kaptonGoldMat);
    kaptonCollar.position.z = -0.35;
    ss01Group.add(kaptonCollar);

    const bridgeTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 0.95, 16)), titaniumDarkMat);
    bridgeTower.position.set(0, 1.18, -2.55);
    const bridgeWindow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.45, 0.48, 0.14, 16)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }))
    );
    bridgeWindow.position.set(0, 1.48, -2.55);
    ss01Group.add(bridgeTower, bridgeWindow);

    const barrelCoreGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.64, 5.05, 28));
    barrelCoreGeo.rotateX(Math.PI / 2);
    const barrelCore = new THREE.Mesh(barrelCoreGeo, titaniumBrightMat);
    barrelCore.position.z = 1.9;
    ss01Group.add(barrelCore);

    const railGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 4.95, 10));
    railGeo.rotateX(Math.PI / 2);
    const conduitMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x3f0c18 }));
    const conduitGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 4.75, 8));
    conduitGeo.rotateX(Math.PI / 2);
    [
      [0.74, 0],
      [-0.74, 0],
      [0, 0.74],
      [0, -0.74],
    ].forEach(([rx, ry]) => {
      const rail = new THREE.Mesh(railGeo, titaniumBrightMat);
      rail.position.set(rx, ry, 1.95);
      const conduit = new THREE.Mesh(conduitGeo, conduitMat);
      conduit.position.set(rx * 0.82, ry * 0.82, 1.95);
      ss01Group.add(rail, conduit);
    });

    const dishGeo = trackGeo(new THREE.SphereGeometry(1.22, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.44));
    const collectorDish = new THREE.Mesh(dishGeo, titaniumBrightMat);
    collectorDish.position.set(0, 1.38, -1.25);
    collectorDish.rotation.x = -Math.PI * 0.56;
    const dishTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.18, 0.045, 10, 32)), kaptonGoldMat);
    dishTrim.position.set(0, 1.56, -1.38);
    dishTrim.rotation.x = Math.PI * 0.44;
    const collectorCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    const collectorNode = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 18, 18)), collectorCoreMat);
    collectorNode.position.set(0, 1.82, -1.56);
    ss01Group.add(collectorDish, dishTrim, collectorNode);

    const nozzleGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.36, 0.62, 20));
    nozzleGeo.rotateX(Math.PI / 2);
    const plumeMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const plumeCoreMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const plumeGeo = trackGeo(new THREE.ConeGeometry(0.24, 1.35, 16));
    plumeGeo.rotateX(-Math.PI / 2);
    const plumeInnerGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.72, 12));
    plumeInnerGeo.rotateX(-Math.PI / 2);
    [
      [-0.58, 0.58],
      [0.58, 0.58],
      [-0.58, -0.58],
      [0.58, -0.58],
    ].forEach(([tx, ty]) => {
      const nozzle = new THREE.Mesh(nozzleGeo, titaniumBrightMat);
      nozzle.position.set(tx, ty, -3.55);
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(tx, ty, -4.45);
      const innerPlume = new THREE.Mesh(plumeInnerGeo, plumeCoreMat);
      innerPlume.position.set(tx, ty, -4.18);
      ss01Group.add(nozzle, plume, innerPlume);
    });

    const wingBoomGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.12, 6.6, 12));
    const wingSheetGeo = trackGeo(new THREE.BoxGeometry(0.045, 5.2, 1.48));
    const wingCrossbarGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 3.15, 8));
    wingCrossbarGeo.rotateX(Math.PI / 2);
    const tipLightGeo = trackGeo(new THREE.SphereGeometry(0.095, 12, 12));
    const tipRedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b5c }));
    const tipWhiteMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));

    [Math.PI / 4, -Math.PI / 4, (Math.PI * 3) / 4, -(Math.PI * 3) / 4].forEach((ang, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, -1.78);
      pivot.rotation.z = ang;
      const boom = new THREE.Mesh(wingBoomGeo, titaniumBrightMat);
      boom.position.y = 3.35;
      const sheetA = new THREE.Mesh(wingSheetGeo, solarPanelMat);
      sheetA.position.set(0, 3.55, -0.84);
      const sheetB = new THREE.Mesh(wingSheetGeo, solarPanelMat);
      sheetB.position.set(0, 3.55, 0.84);
      const barMid = new THREE.Mesh(wingCrossbarGeo, titaniumBrightMat);
      barMid.position.set(0, 3.55, 0);
      const barTip = new THREE.Mesh(wingCrossbarGeo, titaniumBrightMat);
      barTip.position.set(0, 6.18, 0);
      const tipLight = new THREE.Mesh(tipLightGeo, idx % 2 === 0 ? tipRedMat : tipWhiteMat);
      tipLight.position.set(0, 6.65, 0);
      pivot.add(boom, sheetA, sheetB, barMid, barTip, tipLight);
      ss01Group.add(pivot);
    });

    const accRingGeo = trackGeo(new THREE.TorusGeometry(0.86, 0.095, 14, 36));
    const accRingArmorGeo = trackGeo(new THREE.TorusGeometry(0.99, 0.065, 10, 36));
    const accRingMats: THREE.MeshBasicMaterial[] = [];
    const accArmorMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const zPos = -0.22 + i * 0.64;
      const armorRing = new THREE.Mesh(accRingArmorGeo, titaniumDarkMat);
      armorRing.position.z = zPos;
      accArmorMeshes.push(armorRing);
      const plasmaMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x3b0d18 }));
      accRingMats.push(plasmaMat);
      const plasmaRing = new THREE.Mesh(accRingGeo, plasmaMat);
      plasmaRing.position.z = zPos;
      ss01Group.add(armorRing, plasmaRing);
    }

    const MUZZLE_LOCAL_Z = 4.72;
    const muzzleOrbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 }));
    const muzzleOrb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.6, 24, 24)), muzzleOrbMat);
    muzzleOrb.position.z = MUZZLE_LOCAL_Z;
    ss01Group.add(muzzleOrb);

    const muzzleFlare = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: redFlareTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
        })
      )
    );
    muzzleFlare.position.z = MUZZLE_LOCAL_Z + 0.1;
    muzzleFlare.scale.set(3.4, 3.4, 1);
    ss01Group.add(muzzleFlare);

    const hitProxyGeo = trackGeo(new THREE.SphereGeometry(1.45, 10, 10));
    const hitProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
    const hitProxies: THREE.Object3D[] = [];
    const ss01Hit = new THREE.Mesh(hitProxyGeo, hitProxyMat);
    ss01Hit.scale.setScalar(2.0);
    ss01Hit.userData.stationId = FLEET_STATIONS[0].id;
    ss01Hit.layers.set(1);
    ss01Group.add(ss01Hit);
    hitProxies.push(ss01Hit);

    ss01Group.updateMatrixWorld(true);
    const MUZZLE_WORLD = new THREE.Vector3(0, 0, MUZZLE_LOCAL_Z).applyMatrix4(ss01Group.matrixWorld);
    const COLLECTOR_WORLD = new THREE.Vector3(0, 1.82, -1.56).applyMatrix4(ss01Group.matrixWorld);
    const BEAM_LENGTH = IMPACT_POINT.distanceTo(MUZZLE_WORLD);

    const relayBodyGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 1.22, 20));
    relayBodyGeo.rotateX(Math.PI / 2);
    const relayGoldBandGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 20));
    relayGoldBandGeo.rotateX(Math.PI / 2);
    const relayDishGeo = trackGeo(new THREE.SphereGeometry(0.48, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42));
    const relayWingGeo = trackGeo(new THREE.BoxGeometry(2.65, 0.04, 0.68));
    const relayRingGeo = trackGeo(new THREE.TorusGeometry(0.48, 0.055, 10, 28));
    const starSphereGeo = trackGeo(new THREE.SphereGeometry(0.92, 24, 24));
    const unitBeamGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 1.0, 14, 1, true));
    unitBeamGeo.rotateX(Math.PI / 2);
    unitBeamGeo.translate(0, 0, 0.5);

    const relayEntries: Array<{
      spec: FleetStationSpec;
      group: THREE.Group;
      siphonBeam: THREE.Mesh;
      siphonMat: THREE.ShaderMaterial;
      relayBeam: THREE.Mesh;
      relayMat: THREE.ShaderMaterial;
      starMesh: THREE.Mesh;
      starFlare: THREE.Sprite;
      starCorona: THREE.Sprite;
      stationHome: THREE.Vector3;
      starHome: THREE.Vector3;
      galaxyOrigin: THREE.Vector3;
      launchCurve: THREE.QuadraticBezierCurve3;
      cometTrailMesh: THREE.Mesh;
      cometTrailMat: THREE.ShaderMaterial;
    }> = [];

    RELAY_STATIONS.forEach((spec, idx) => {
      const stationHome = new THREE.Vector3(...spec.stationPos);
      const starHome = new THREE.Vector3(...(spec.starPos || [0, 16, -18]));
      const galaxyOrigin = new THREE.Vector3(...(spec.galaxyOriginPos || [-12.8, 12.2, -34.5]));
      // High sweeping celestial arc from Spiral Galaxy arm out into Earth's orbital Constellation!
      const ctrlMid = galaxyOrigin
        .clone()
        .lerp(starHome, 0.5)
        .add(new THREE.Vector3((idx - 2.5) * 2.4, 5.2 + (idx % 2) * 2.6, 4.2));
      const launchCurve = new THREE.QuadraticBezierCurve3(galaxyOrigin, ctrlMid, starHome);

      const cometTrailMat = trackMat(
        createCometTrailMaterial(0xffffff, spec.starColorHex || spec.colorHex)
      );
      const cometTrailGeo = trackGeo(new THREE.TubeGeometry(launchCurve, 44, 0.24, 10, false));
      const cometTrailMesh = new THREE.Mesh(cometTrailGeo, cometTrailMat);
      cometTrailMesh.visible = false;
      spaceWorld.add(cometTrailMesh);

      const starMesh = new THREE.Mesh(starSphereGeo, trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })));
      starMesh.position.copy(starHome);
      const starFlare = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: spec.code === 'SS-07' ? goldFlareTex : blueFlareTex,
            color: spec.starColorHex || spec.colorHex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.96,
            depthWrite: false,
          })
        )
      );
      starFlare.position.copy(starHome);
      starFlare.scale.set(7.4, 7.4, 1);

      const starCorona = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: nebulaPuffTex,
            color: spec.starColorHex || spec.colorHex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.52,
            depthWrite: false,
          })
        )
      );
      starCorona.position.copy(starHome);
      starCorona.scale.set(11.5, 11.5, 1);
      spaceWorld.add(starMesh, starFlare, starCorona);

      const group = new THREE.Group();
      group.position.copy(stationHome);
      group.lookAt(COLLECTOR_WORLD);

      const body = new THREE.Mesh(relayBodyGeo, titaniumDarkMat);
      const goldBand = new THREE.Mesh(relayGoldBandGeo, kaptonGoldMat);
      goldBand.position.z = -0.18;
      const wings = new THREE.Mesh(relayWingGeo, solarPanelMat);
      const rearDish = new THREE.Mesh(relayDishGeo, titaniumBrightMat);
      rearDish.position.z = -0.72;
      rearDish.rotation.x = Math.PI * 0.5;
      const ring = new THREE.Mesh(relayRingGeo, trackMat(new THREE.MeshBasicMaterial({ color: spec.colorHex })));
      ring.position.z = 0.48;

      const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
      hitProxy.userData.stationId = spec.id;
      hitProxy.layers.set(1);

      group.add(body, goldBand, wings, rearDish, ring, hitProxy);
      spaceWorld.add(group);
      hitProxies.push(hitProxy);

      const siphonMat = trackMat(createVolumetricBeamMaterial(0xffffff, spec.starColorHex || spec.colorHex, 7.5));
      const siphonBeam = new THREE.Mesh(unitBeamGeo, siphonMat);
      orientBeamBetween(siphonBeam, starHome, stationHome);
      spaceWorld.add(siphonBeam);

      const relayMat = trackMat(createVolumetricBeamMaterial(0xffffff, spec.colorHex, 10.5));
      const relayBeam = new THREE.Mesh(unitBeamGeo, relayMat);
      orientBeamBetween(relayBeam, stationHome, COLLECTOR_WORLD);
      spaceWorld.add(relayBeam);

      relayEntries.push({
        spec,
        group,
        siphonBeam,
        siphonMat,
        relayBeam,
        relayMat,
        starMesh,
        starFlare,
        starCorona,
        stationHome,
        starHome,
        galaxyOrigin,
        launchCurve,
        cometTrailMesh,
        cometTrailMat,
      });
    });

    // 900 Sparkling Galactic Star-Wake Particles streaming out of the Spiral Galaxy behind the 6 Anchor Stars!
    const WAKE_COUNT = isSoftwareGl ? 360 : 900;
    const wakePos = new Float32Array(WAKE_COUNT * 3);
    const wakeCol = new Float32Array(WAKE_COUNT * 3);
    const wakeSize = new Float32Array(WAKE_COUNT);
    const wakePhase = new Float32Array(WAKE_COUNT);
    const wakeMeta: Array<{ starIdx: number; lag: number; jitter: THREE.Vector3 }> = [];
    for (let i = 0; i < WAKE_COUNT; i++) {
      const starIdx = i % relayEntries.length;
      const spec = relayEntries[starIdx].spec;
      _tmpColor.setHex(spec.starColorHex || spec.colorHex);
      wakeCol[i * 3] = _tmpColor.r;
      wakeCol[i * 3 + 1] = _tmpColor.g;
      wakeCol[i * 3 + 2] = _tmpColor.b;
      wakeSize[i] = 1.0 + Math.random() * 2.6;
      wakePhase[i] = Math.random() * Math.PI * 2;
      wakeMeta.push({
        starIdx,
        lag: Math.random() * 0.42,
        jitter: new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4),
      });
    }
    const wakeGeo = trackGeo(new THREE.BufferGeometry());
    wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
    wakeGeo.setAttribute('color', new THREE.BufferAttribute(wakeCol, 3));
    wakeGeo.setAttribute('aSize', new THREE.BufferAttribute(wakeSize, 1));
    wakeGeo.setAttribute('aPhase', new THREE.BufferAttribute(wakePhase, 1));
    const galacticWakePoints = new THREE.Points(wakeGeo, galStarMat);
    galacticWakePoints.frustumCulled = false;
    galacticWakePoints.visible = false;
    spaceWorld.add(galacticWakePoints);

    // Orbital Space Death Ray (Dynamic color matches selected SS-01..SS-07!)
    const laserGroup = new THREE.Group();
    laserGroup.position.copy(MUZZLE_WORLD);
    laserGroup.lookAt(IMPACT_POINT);
    spaceWorld.add(laserGroup);

    const makeBeamGeo = (rTop: number, rBot: number, len: number) => {
      const g = trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, 20, 1, true));
      g.rotateX(Math.PI / 2);
      g.translate(0, 0, len / 2);
      return g;
    };

    const deathBeamGroup = new THREE.Group();
    deathBeamGroup.visible = false;
    laserGroup.add(deathBeamGroup);

    const beamInnerMat = trackMat(createVolumetricBeamMaterial(0xffffff, 0xffe4e6, 18.0));
    const beamMidMat = trackMat(createVolumetricBeamMaterial(0xff8095, 0xff1030, 14.0));
    const beamOuterMat = trackMat(createVolumetricBeamMaterial(0xff5218, 0xd91028, 9.5));
    const beamInner = new THREE.Mesh(makeBeamGeo(0.38, 0.56, BEAM_LENGTH), beamInnerMat);
    const beamMid = new THREE.Mesh(makeBeamGeo(0.95, 1.42, BEAM_LENGTH), beamMidMat);
    const beamOuter = new THREE.Mesh(makeBeamGeo(1.78, 2.65, BEAM_LENGTH), beamOuterMat);
    deathBeamGroup.add(beamInner, beamMid, beamOuter);

    const pulseRings: THREE.Mesh[] = [];
    const pulseRingGeo = trackGeo(new THREE.TorusGeometry(1.25, 0.09, 10, 32));
    const pulseRingMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xffc2ce, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    for (let i = 0; i < 7; i++) {
      const pr = new THREE.Mesh(pulseRingGeo, pulseRingMat);
      pr.position.z = (i / 7) * BEAM_LENGTH;
      deathBeamGroup.add(pr);
      pulseRings.push(pr);
    }

    // 320 Orbital Space Jagged Crust Chunks erupting from the punch-through hole
    const SPACE_DEBRIS_COUNT = 320;
    const rawRockGeo = new THREE.IcosahedronGeometry(0.25, 1);
    const posAttr = rawRockGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const j = 0.68 + 0.64 * hash2(vx * 11.3 + vy * 7.1, vz * 13.7);
      posAttr.setXYZ(i, vx * j, vy * j, vz * j);
    }
    rawRockGeo.computeVertexNormals();
    const debrisGeo = trackGeo(rawRockGeo);

    const debrisMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x451a14,
        emissive: 0xff4210,
        emissiveIntensity: 1.35,
        roughness: 0.82,
        metalness: 0.14,
      })
    );
    const spaceDebrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, SPACE_DEBRIS_COUNT);
    spaceDebrisMesh.frustumCulled = false;
    spaceDebrisMesh.visible = false;
    spaceWorld.add(spaceDebrisMesh);

    const spaceDebrisData: Array<{ vel: THREE.Vector3; rot: THREE.Vector3; sc: THREE.Vector3; delay: number; orb: THREE.Vector3 }> = [];
    for (let i = 0; i < SPACE_DEBRIS_COUNT; i++) {
      const vel = impactNormal
        .clone()
        .multiplyScalar((0.8 + Math.random() * 2.6) * 5.0)
        .add(new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.15) * 2.8, (Math.random() - 0.5) * 16));
      const bs = 0.28 + Math.pow(Math.random(), 1.6) * 1.55;
      spaceDebrisData.push({
        vel,
        rot: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4),
        sc: new THREE.Vector3(bs * (0.7 + Math.random() * 0.6), bs * (0.6 + Math.random() * 0.7), bs * (0.7 + Math.random() * 0.6)),
        delay: Math.random() * 1.1,
        orb: new THREE.Vector3((Math.random() - 0.5) * 10.5, 0.55 + Math.random() * 5.0, (Math.random() - 0.5) * 10.5),
      });
      _tmpColor.setHex(i % 3 === 0 ? 0xff9248 : i % 3 === 1 ? 0xd94e28 : 0x5c2c24);
      spaceDebrisMesh.setColorAt(i, _tmpColor);
    }
    if (spaceDebrisMesh.instanceColor) spaceDebrisMesh.instanceColor.needsUpdate = true;

    // =========================================================================
    // REALM 2: TRUE "INSIDE EARTH → BOTTOMLESS HOLE TO THE COSMIC VOID" WORLD!
    //   - Photorealistic Earth landscape, atmospheric sky dome, volumetric clouds overhead,
    //     vertical beam coming straight down from the heavens, red targeting circle,
    //     AND a real-time jagged bottomless magma-rimmed hole opening straight through
    //     Earth's crust & mantle down into the pitch-black starry Cosmic Void!
    // =========================================================================

    // 2A. Atmospheric Rayleigh + Mie Twilight Sky Dome (With fiery storm transition & overhead plasma corona!)
    const skyUniforms = {
      uTime: { value: 0 },
      uFireTint: { value: 0 },
      uLightning: { value: 0 },
      uBeamColor: { value: new THREE.Color(0xff2240) },
    };
    const skyMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uFireTint;
          uniform float uLightning;
          uniform vec3 uBeamColor;
          varying vec3 vDir;
          void main() {
            // Below horizon (y < -0.02): PURE COSMIC VOID BLACK so looking down the hole shows deep space stars!
            if (vDir.y < -0.02) {
              float voidGlow = smoothstep(-0.35, -0.02, vDir.y);
              vec3 abyss = mix(vec3(0.003, 0.004, 0.012), vec3(0.045, 0.014, 0.09), voidGlow * 0.52);
              gl_FragColor = vec4(abyss, 1.0);
              return;
            }
            float h = clamp(vDir.y, 0.0, 1.0);
            // Physically inspired Rayleigh zenith -> warm golden-amber Mie horizon -> apocalyptic fiery storm sky!
            vec3 zenith = mix(vec3(0.008, 0.022, 0.075), vec3(0.16, 0.024, 0.032), uFireTint * 0.88);
            vec3 midSky = mix(vec3(0.045, 0.13, 0.32), uBeamColor * 0.42 + vec3(0.28, 0.06, 0.02), uFireTint * 0.9);
            vec3 horizon = mix(vec3(0.24, 0.36, 0.56), uBeamColor * 0.65 + vec3(0.55, 0.18, 0.05), uFireTint);
            float mieWarm = exp(-pow(h / 0.16, 2.0));
            vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.32, h));
            sky = mix(sky, zenith, smoothstep(0.22, 0.88, h));
            sky += vec3(0.95, 0.48, 0.18) * mieWarm * (0.28 + uFireTint * 0.55);

            // Overhead atmospheric beam scatter & storm lightning flash!
            float overhead = pow(h, 5.2);
            sky += uBeamColor * overhead * (0.32 + uFireTint * 0.95);
            sky += vec3(0.75, 0.88, 1.0) * uLightning * pow(h, 1.5) * 0.42;
            gl_FragColor = vec4(sky, 1.0);
          }
        `,
      })
    );
    surfaceWorld.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(145, 40, 28)), skyMat));

    // 2A-2. The 6 Galactic Constellation Stars visible shining straight down through Earth's upper twilight atmosphere!
    const surfaceSkyStars: THREE.Sprite[] = [];
    RELAY_STATIONS.forEach((spec, idx) => {
      const ang = (idx / RELAY_STATIONS.length) * Math.PI * 2 + 0.35;
      const rad = 24 + (idx % 2) * 14;
      const skyStar = new THREE.Sprite(
        trackMat(
          new THREE.SpriteMaterial({
            map: spec.code === 'SS-07' ? goldFlareTex : blueFlareTex,
            color: spec.starColorHex || spec.colorHex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
          })
        )
      );
      skyStar.position.set(Math.cos(ang) * rad, 86 + (idx % 3) * 8, Math.sin(ang) * rad - 18);
      skyStar.scale.set(14, 14, 1);
      surfaceWorld.add(skyStar);
      surfaceSkyStars.push(skyStar);
    });

    // 2B. DUAL-LAYER VOLUMETRIC ATMOSPHERE CLOUD DECKS OVERHEAD:
    //     Layer 1 (y = 25): Dense dark storm cumulonimbus violently under-lit fiery orange from Ground Zero + swirling eye + storm lightning!
    const surfCloudUniforms = {
      uTime: { value: 0 },
      uCloudMap: { value: cloudsTex },
      uBeamPower: { value: 0 },
      uFireGlow: { value: 0 },
      uLightning: { value: 0 },
      uBeamColor: { value: new THREE.Color(0xff2a48) },
    };
    const surfCloudMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: surfCloudUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 vUv;
          varying vec2 vLocalXZ;
          varying float vDist;
          void main() {
            vUv = uv;
            vLocalXZ = position.xy;
            vDist = length(position.xy);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform sampler2D uCloudMap;
          uniform float uBeamPower;
          uniform float uFireGlow;
          uniform float uLightning;
          uniform vec3 uBeamColor;
          varying vec2 vUv;
          varying vec2 vLocalXZ;
          varying float vDist;
          void main() {
            // Swirling cyclonic vortex pull around the descending sky-piercing beam!
            float ang = atan(vLocalXZ.y, vLocalXZ.x);
            float swirl = (uBeamPower * 0.55) / (0.35 + vDist * 0.045);
            vec2 rotUv = vec2(
              cos(swirl) * (vUv.x - 0.5) - sin(swirl) * (vUv.y - 0.5) + 0.5,
              sin(swirl) * (vUv.x - 0.5) + cos(swirl) * (vUv.y - 0.5) + 0.5
            );
            vec2 uv1 = fract(rotUv * 1.45 + vec2(uTime * 0.011, uTime * 0.005));
            vec2 uv2 = fract(rotUv * 2.3 - vec2(uTime * 0.007, -uTime * 0.009));
            float c = clamp(texture2D(uCloudMap, uv1).a * 0.72 + texture2D(uCloudMap, uv2).a * 0.45, 0.0, 1.0);
            float outerFade = smoothstep(82.0, 24.0, vDist);

            // Vaporize a glowing circular eye right where the orbital laser punches through!
            float holeRadius = 4.2 + uBeamPower * 13.5;
            float punchHole = smoothstep(holeRadius * 0.62, holeRadius * 1.48, vDist);
            float rimLit = exp(-pow((vDist - holeRadius) / 5.2, 2.0)) * (0.45 + uBeamPower * 1.45);
            float underFire = smoothstep(48.0, holeRadius, vDist) * uFireGlow;

            // Crackling procedural cloud-rim storm lightning arcs!
            float bolt = pow(max(0.0, sin(ang * 13.0 + uTime * 22.0) * cos(vDist * 0.45 - uTime * 15.0)), 8.0) * uLightning * smoothstep(42.0, holeRadius, vDist);

            vec3 stormDark = vec3(0.24, 0.32, 0.48);
            vec3 fireUnder = mix(vec3(2.1, 0.68, 0.14), uBeamColor * 1.6 + vec3(0.75, 0.25, 0.05), 0.45);
            vec3 col = mix(stormDark, fireUnder, clamp(rimLit * 0.95 + underFire * 0.85, 0.0, 1.0));
            col += vec3(0.85, 0.94, 1.0) * bolt * 2.2;
            gl_FragColor = vec4(col, c * 0.9 * outerFade * punchHole);
          }
        `,
      })
    );
    const surfCloudDeck = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(176, 176, 1, 1)), surfCloudMat);
    surfCloudDeck.rotation.x = Math.PI / 2;
    surfCloudDeck.position.y = 25;
    surfaceWorld.add(surfCloudDeck);

    //     Layer 2 (y = 43): High-altitude sunlit silver-blue cirrus veil glowing crimson-gold at the beam collar!
    const surfCirrusUniforms = {
      uTime: { value: 0 },
      uCloudMap: { value: cloudsTex },
      uBeamPower: { value: 0 },
      uBeamColor: { value: new THREE.Color(0xff2a48) },
    };
    const surfCirrusMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: surfCirrusUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 vUv;
          varying float vDist;
          void main() {
            vUv = uv;
            vDist = length(position.xy);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform sampler2D uCloudMap;
          uniform float uBeamPower;
          uniform vec3 uBeamColor;
          varying vec2 vUv;
          varying float vDist;
          void main() {
            vec2 uv1 = fract(vUv * 1.85 - vec2(uTime * 0.006, uTime * 0.003));
            float c = texture2D(uCloudMap, uv1).a;
            float outerFade = smoothstep(95.0, 32.0, vDist);
            float holeR = 5.5 + uBeamPower * 16.0;
            float punchHole = smoothstep(holeR * 0.65, holeR * 1.5, vDist);
            float collar = exp(-pow((vDist - holeR) / 6.0, 2.0)) * (0.35 + uBeamPower * 1.25);
            vec3 col = mix(vec3(0.68, 0.78, 0.94), uBeamColor * 1.45 + vec3(0.85, 0.42, 0.12), clamp(collar, 0.0, 1.0));
            gl_FragColor = vec4(col, c * 0.56 * outerFade * punchHole);
          }
        `,
      })
    );
    const surfCirrusDeck = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(200, 200, 1, 1)), surfCirrusMat);
    surfCirrusDeck.rotation.x = Math.PI / 2;
    surfCirrusDeck.position.y = 43;
    surfaceWorld.add(surfCirrusDeck);

    // 2C. REALISTIC EARTH SURFACE TERRAIN WITH REAL-TIME BOTTOMLESS CHASM TO THE COSMIC VOID!
    const surfTerrainUniforms = {
      uTime: { value: 0 },
      uVoidHole: { value: 0 }, // 0 = intact lush valley, 1 = gigantic bottomless chasm straight into the Cosmic Void!
      uBeamColor: { value: new THREE.Color(0xff2a48) },
    };
    const surfTerrainGeo = trackGeo(new THREE.PlaneGeometry(160, 160, 128, 128));
    surfTerrainGeo.rotateX(-Math.PI / 2);
    // Sculpt photorealistic organic mountains on the horizon + lush central plain around Ground Zero
    const tPos = surfTerrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const z = tPos.getZ(i);
      const r = Math.hypot(x, z);
      const plainBlend = THREE.MathUtils.smoothstep(r, 14, 58);
      const mtn = fbm(x * 0.045 + 10.2, z * 0.045 + 6.4, 5) * 19.5 * plainBlend;
      const rolling = (fbm(x * 0.11 + 3.1, z * 0.11 + 8.7, 4) - 0.5) * 2.4;
      tPos.setY(i, Math.max(-0.4, mtn + rolling * (0.25 + plainBlend * 0.75)));
    }
    surfTerrainGeo.computeVertexNormals();

    const surfTerrainMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: surfTerrainUniforms,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uVoidHole;
          varying vec3 vWorldPos;
          varying vec3 vNormal;
          varying float vDist;
          void main() {
            vec3 p = position;
            float r = length(p.xz);
            vDist = r;
            // Jagged organic cliff rim that buckles upward slightly then plunges sheerly into the abyss!
            float ang = atan(p.z, p.x);
            float jag = sin(ang * 9.0) * 0.95 + cos(ang * 17.0) * 0.55;
            float holeR = 13.5 * uVoidHole + jag * uVoidHole;
            float rimLift = exp(-pow((r - (holeR + 2.8)) / 2.6, 2.0)) * 2.2 * uVoidHole;
            float cliffDrop = smoothstep(holeR + 3.2, holeR - 0.5, r) * -7.5 * uVoidHole;
            p.y += rimLift + cliffDrop;

            vec4 wp = modelMatrix * vec4(p, 1.0);
            vWorldPos = wp.xyz;
            vNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uVoidHole;
          uniform vec3 uBeamColor;
          varying vec3 vWorldPos;
          varying vec3 vNormal;
          varying float vDist;

          void main() {
            // LITERALLY PUNCH A BOTTOMLESS JAGGED HOLE THROUGH EARTH TO THE COSMIC VOID!!
            float ang = atan(vWorldPos.z, vWorldPos.x);
            float jag = sin(ang * 9.0) * 0.95 + cos(ang * 17.0) * 0.55 + sin(ang * 29.0) * 0.25;
            float holeR = 13.2 * smoothstep(0.06, 0.95, uVoidHole) + jag * uVoidHole;
            if (uVoidHole > 0.05 && vDist < holeR) {
              discard;
            }

            vec3 N = normalize(vNormal);
            vec3 L = normalize(vec3(-0.5, 0.8, 0.4));
            float diff = max(dot(N, L), 0.0);

            // Realistic photorealistic terrain biomes: lush valley meadow -> rocky slopes -> snow-capped peaks!
            float h = vWorldPos.y;
            float micro = sin(vWorldPos.x * 1.4) * cos(vWorldPos.z * 1.4) * 0.08;
            vec3 grass = vec3(0.11, 0.26, 0.12) + micro;
            vec3 rock = vec3(0.24, 0.23, 0.25) + micro * 0.6;
            vec3 snow = vec3(0.84, 0.89, 0.95);

            vec3 col = mix(grass, rock, smoothstep(2.5, 7.5, h));
            col = mix(col, snow, smoothstep(10.5, 15.5, h));
            col *= (0.28 + diff * 0.95);

            // Distance atmospheric perspective haze blending mountains seamlessly into horizon
            float fogT = smoothstep(32.0, 78.0, vDist);
            vec3 fogCol = mix(vec3(0.12, 0.22, 0.42), uBeamColor * 0.42 + vec3(0.22, 0.06, 0.03), uVoidHole);
            col = mix(col, fogCol, fogT * 0.85);

            // Scorched molten basalt + spiderwebbing magma fissures encircling the Void Chasm!
            if (uVoidHole > 0.01) {
              float scorch = smoothstep(holeR + 14.0, holeR + 1.5, vDist) * uVoidHole;
              float lipFire = smoothstep(holeR + 4.8, holeR, vDist) * uVoidHole;
              float crack = pow(1.0 - abs(sin(ang * 14.0 + vDist * 0.55)), 9.0) * smoothstep(holeR + 18.0, holeR, vDist) * uVoidHole;
              col = mix(col, vec3(0.04, 0.018, 0.018), scorch * 0.92);
              float pulse = 0.86 + 0.14 * sin(uTime * 6.0 - vDist * 0.8);
              col += (vec3(1.8, 0.35, 0.06) + uBeamColor * 0.65) * pulse * (lipFire * 1.65 + crack * 1.85);
              col = mix(col, vec3(2.6, 2.2, 1.5), clamp(lipFire * lipFire * 0.7, 0.0, 1.0));
            }

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    surfaceWorld.add(new THREE.Mesh(surfTerrainGeo, surfTerrainMat));

    // 2D. DEEP BOTTOMLESS GEOLOGICAL CHASM WALLS GOING STRAIGHT DOWN INTO THE STARRY COSMIC VOID!!
    //     Shows glowing molten strata, fractured bedrock ledges, and at y = -72 opens right into pitch-black starry SPACE VOID!
    const voidShaftUniforms = { uTime: { value: 0 }, uVoidHole: { value: 0 }, uBeamColor: { value: new THREE.Color(0xff2a48) } };
    const voidShaftGeo = trackGeo(new THREE.CylinderGeometry(13.2, 10.4, 72, 64, 24, true));
    const vsPos = voidShaftGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < vsPos.count; i++) {
      const vx = vsPos.getX(i);
      const vy = vsPos.getY(i);
      const vz = vsPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const jag = (Math.sin(ang * 9) * 0.92 + Math.cos(ang * 17) * 0.5 + Math.sin(vy * 0.35 + ang * 5) * 0.65);
      const r = Math.hypot(vx, vz) + jag;
      vsPos.setX(i, Math.cos(ang) * r);
      vsPos.setZ(i, Math.sin(ang) * r);
    }
    voidShaftGeo.computeVertexNormals();

    const voidShaftMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms: voidShaftUniforms,
        side: THREE.BackSide,
        transparent: true,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vPos;
          void main() {
            vUv = uv;
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uVoidHole;
          uniform vec3 uBeamColor;
          varying vec2 vUv;
          varying vec3 vPos;
          void main() {
            // vUv.y = 1.0 at Earth's surface crust -> 0.0 at bottomless Cosmic Void abyss!
            float crust = smoothstep(0.75, 1.0, vUv.y);
            float mantle = smoothstep(0.22, 0.78, vUv.y);
            float strata = sin(vUv.y * 55.0 + sin(vUv.x * 32.0) * 1.8) * 0.5 + 0.5;
            float magmaRiver = pow(strata, 3.8) * mantle;
            float verticalCrack = pow(1.0 - abs(sin(vUv.x * 62.83 + sin(vUv.y * 18.0) * 1.4)), 10.0) * mantle;

            vec3 rockWall = mix(vec3(0.015, 0.01, 0.03), vec3(0.09, 0.04, 0.035), mantle);
            vec3 lavaGlow = (vec3(2.2, 0.48, 0.06) + uBeamColor * 0.4) * (magmaRiver * 1.35 + verticalCrack * 1.65) * (0.85 + 0.15 * sin(uTime * 5.0 - vUv.y * 18.0));
            // At the very bottom (vUv.y -> 0.0), dissolve smoothly into the starry Cosmic Void with violet-blue void aura!
            float voidDissolve = smoothstep(0.0, 0.24, vUv.y);
            vec3 voidAura = vec3(0.18, 0.06, 0.42) * (1.0 - voidDissolve) * 0.85;
            vec3 col = rockWall + lavaGlow + voidAura + vec3(0.25, 0.12, 0.06) * crust;
            gl_FragColor = vec4(col, voidDissolve * smoothstep(0.05, 0.35, uVoidHole));
          }
        `,
      })
    );
    const surfaceVoidShaft = new THREE.Mesh(voidShaftGeo, voidShaftMat);
    surfaceVoidShaft.position.y = -36.5;
    surfaceVoidShaft.visible = false;
    surfaceWorld.add(surfaceVoidShaft);

    // Glowing Cosmic Void Portal Energy Nebula swirling far down at the bottom of the hole (y = -68)
    const voidAbyssStarsCount = 650;
    const vaPos = new Float32Array(voidAbyssStarsCount * 3);
    const vaCol = new Float32Array(voidAbyssStarsCount * 3);
    const vaSize = new Float32Array(voidAbyssStarsCount);
    const vaPhase = new Float32Array(voidAbyssStarsCount);
    for (let i = 0; i < voidAbyssStarsCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 14.5;
      vaPos[i * 3] = Math.cos(a) * r;
      vaPos[i * 3 + 1] = -20 - Math.random() * 68;
      vaPos[i * 3 + 2] = Math.sin(a) * r;
      _tmpColor.setHex(i % 3 === 0 ? 0xa855f7 : i % 3 === 1 ? 0x38bdf8 : 0xffffff);
      vaCol[i * 3] = _tmpColor.r;
      vaCol[i * 3 + 1] = _tmpColor.g;
      vaCol[i * 3 + 2] = _tmpColor.b;
      vaSize[i] = 1.2 + Math.random() * 3.0;
      vaPhase[i] = Math.random() * Math.PI * 2;
    }
    const vaGeo = trackGeo(new THREE.BufferGeometry());
    vaGeo.setAttribute('position', new THREE.BufferAttribute(vaPos, 3));
    vaGeo.setAttribute('color', new THREE.BufferAttribute(vaCol, 3));
    vaGeo.setAttribute('aSize', new THREE.BufferAttribute(vaSize, 1));
    vaGeo.setAttribute('aPhase', new THREE.BufferAttribute(vaPhase, 1));
    const voidAbyssPoints = new THREE.Points(vaGeo, galStarMat);
    voidAbyssPoints.visible = false;
    surfaceWorld.add(voidAbyssPoints);

    // 2E. Realistic Ground Targeting Blast Ring + Sky-to-Void Vertical Orbital Laser (Inside Earth!)
    const surfTargetRingMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xff2240, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const surfTargetRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(13.2, 14.1, 72)), surfTargetRingMat);
    surfTargetRing.rotation.x = -Math.PI / 2;
    surfTargetRing.position.y = 0.22;
    surfaceWorld.add(surfTargetRing);

    const surfGuideMat = trackMat(createVolumetricBeamMaterial(0xffd0da, 0xff1838, 12.0));
    const surfGuideBeam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 130, 14, 1, true)), surfGuideMat);
    surfGuideBeam.position.y = 55;
    surfaceWorld.add(surfGuideBeam);

    const surfDeathGroup = new THREE.Group();
    surfDeathGroup.visible = false;
    surfaceWorld.add(surfDeathGroup);

    const surfBeamInnerMat = trackMat(createVolumetricBeamMaterial(0xffffff, 0xffe4e6, 20.0));
    const surfBeamMidMat = trackMat(createVolumetricBeamMaterial(0xff8095, 0xff1030, 14.0));
    const surfBeamOuterMat = trackMat(createVolumetricBeamMaterial(0xff5218, 0xd91028, 10.0));
    // Beam goes from high stratosphere (y=+100) ALL THE WAY DOWN through the hole into the Void (y=-80)!
    const surfBeamInner = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 1.8, 180, 20, 1, true)), surfBeamInnerMat);
    const surfBeamMid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.4, 4.4, 180, 20, 1, true)), surfBeamMidMat);
    const surfBeamOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.6, 8.6, 180, 20, 1, true)), surfBeamOuterMat);
    surfBeamInner.position.y = 10;
    surfBeamMid.position.y = 10;
    surfBeamOuter.position.y = 10;
    surfDeathGroup.add(surfBeamInner, surfBeamMid, surfBeamOuter);

    const surfImpactFlare = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({ map: redFlareTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false })
      )
    );
    surfImpactFlare.position.set(0, 1.5, 0);
    surfaceWorld.add(surfImpactFlare);

    // 2E-2. TRUE 3D VOLUMETRIC GLSL BLACKBODY FIREBALL DOME, MUSHROOM STEM/CAP, PYROCLASTIC GROUND FIRE-WAVE & 550 FIRESTORM EMBERS!
    const surfFireballMat = trackMat(
      createVolumetricFireMaterial({ turbulence: 0.38, speed: 2.35, heatBias: 0.22, smokeRim: 0.42 })
    );
    const surfFireballMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(11.5, 42, 32)), surfFireballMat);
    surfFireballMesh.position.set(0, 3.2, 0);
    surfFireballMesh.visible = false;
    surfaceWorld.add(surfFireballMesh);

    const surfMushroomStemMat = trackMat(
      createVolumetricFireMaterial({ turbulence: 0.35, speed: 2.6, heatBias: 0.06, smokeRim: 0.65 })
    );
    const surfMushroomStem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(6.8, 9.2, 32, 32, 20, true)),
      surfMushroomStemMat
    );
    surfMushroomStem.position.set(0, 14.5, 0);
    surfMushroomStem.visible = false;
    surfaceWorld.add(surfMushroomStem);

    const surfMushroomCapMat = trackMat(
      createVolumetricFireMaterial({ turbulence: 0.42, speed: 1.65, heatBias: -0.04, smokeRim: 0.78 })
    );
    const surfMushroomCap = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(12.2, 5.8, 22, 42)),
      surfMushroomCapMat
    );
    surfMushroomCap.rotation.x = Math.PI / 2;
    surfMushroomCap.position.set(0, 26.5, 0);
    surfMushroomCap.visible = false;
    surfaceWorld.add(surfMushroomCap);

    const surfFireWaveMat = trackMat(
      createVolumetricFireMaterial({ turbulence: 0.34, speed: 2.8, heatBias: 0.14, smokeRim: 0.52 })
    );
    const surfFireWaveMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(14.0, 2.8, 18, 48)),
      surfFireWaveMat
    );
    surfFireWaveMesh.rotation.x = Math.PI / 2;
    surfFireWaveMesh.position.set(0, 2.0, 0);
    surfFireWaveMesh.visible = false;
    surfaceWorld.add(surfFireWaveMesh);

    // 550 Spiraling Incandescent Firestorm Embers erupting skyward out of the Void Chasm & mushroom column!
    const EMBER_COUNT = isSoftwareGl ? 220 : 550;
    const embPos = new Float32Array(EMBER_COUNT * 3);
    const embCol = new Float32Array(EMBER_COUNT * 3);
    const embSize = new Float32Array(EMBER_COUNT);
    const embPhase = new Float32Array(EMBER_COUNT);
    const embMeta: Array<{ ang: number; rad: number; speed: number; hMax: number; phase: number }> = [];
    for (let i = 0; i < EMBER_COUNT; i++) {
      _tmpColor.setHex(i % 3 === 0 ? 0xfff3b0 : i % 3 === 1 ? 0xff7b1c : 0xff2a48);
      embCol[i * 3] = _tmpColor.r;
      embCol[i * 3 + 1] = _tmpColor.g;
      embCol[i * 3 + 2] = _tmpColor.b;
      embSize[i] = 1.4 + Math.random() * 3.4;
      embPhase[i] = Math.random() * Math.PI * 2;
      embMeta.push({
        ang: Math.random() * Math.PI * 2,
        rad: 4.5 + Math.random() * 16.5,
        speed: 0.25 + Math.random() * 0.45,
        hMax: 24 + Math.random() * 32,
        phase: Math.random(),
      });
    }
    const embGeo = trackGeo(new THREE.BufferGeometry());
    embGeo.setAttribute('position', new THREE.BufferAttribute(embPos, 3));
    embGeo.setAttribute('color', new THREE.BufferAttribute(embCol, 3));
    embGeo.setAttribute('aSize', new THREE.BufferAttribute(embSize, 1));
    embGeo.setAttribute('aPhase', new THREE.BufferAttribute(embPhase, 1));
    const surfEmberPoints = new THREE.Points(embGeo, galStarMat);
    surfEmberPoints.frustumCulled = false;
    surfEmberPoints.visible = false;
    surfaceWorld.add(surfEmberPoints);

    // Hyper-Dimensional Blue-Gold Tesseract Fracture right over the Ground-Zero Void Chasm!
    const tesseractGroup = new THREE.Group();
    tesseractGroup.position.set(0, 6.0, 0);
    tesseractGroup.visible = false;
    const tessCyanMat = trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
    const tessGoldMat = trackMat(new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
    const tessOuter = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(16, 16, 16))), tessCyanMat);
    const tessInner = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(9, 9, 9))), tessGoldMat);
    tesseractGroup.add(tessOuter, tessInner);
    surfaceWorld.add(tesseractGroup);

    // 2F. 280 Jagged Shattered Earth Boulders blasting skyward & tumbling into the Void Chasm!
    const SURF_DEBRIS_COUNT = 280;
    const surfDebrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, SURF_DEBRIS_COUNT);
    surfDebrisMesh.frustumCulled = false;
    surfDebrisMesh.visible = false;
    surfaceWorld.add(surfDebrisMesh);

    const surfDebrisData: Array<{ ang: number; rad: number; upV: number; fallSign: number; rot: THREE.Vector3; sc: number; phase: number }> = [];
    for (let i = 0; i < SURF_DEBRIS_COUNT; i++) {
      surfDebrisData.push({
        ang: Math.random() * Math.PI * 2,
        rad: 2.5 + Math.random() * 11.5,
        upV: 8 + Math.random() * 24,
        fallSign: i % 3 === 0 ? -1 : 1, // 1/3 tumble down into the Cosmic Void, 2/3 blast skyward!
        rot: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4),
        sc: 0.8 + Math.pow(Math.random(), 1.5) * 3.8,
        phase: Math.random(),
      });
      _tmpColor.setHex(i % 3 === 0 ? 0xff9248 : i % 3 === 1 ? 0xd94e28 : 0x5c2c24);
      surfDebrisMesh.setColorAt(i, _tmpColor);
    }
    if (surfDebrisMesh.instanceColor) surfDebrisMesh.instanceColor.needsUpdate = true;

    // Pre-warm shaders once on hardware GPUs so there is ZERO frame stutter!
    if (!isSoftwareGl) {
      surfaceWorld.visible = true;
      renderer.compile(scene, camera);
      surfaceWorld.visible = false;
    }

    // =========================================================================
    // KEYBOARD FREE-ROAM (WASD/Arrows/Q/E/Shift + [J] Skip) & CLICK INSPECT
    // =========================================================================
    const onKeyChange = (e: KeyboardEvent, down: boolean) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const code = e.code;
      if (down && code === 'KeyJ' && stateRef.current.cutsceneActive) {
        skipCutsceneToFreeRoam();
        return;
      }
      const k = stateRef.current.keys;
      let handled = false;
      if (code === 'KeyW' || code === 'ArrowUp') {
        k.forward = down;
        handled = true;
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        k.backward = down;
        handled = true;
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        k.left = down;
        handled = true;
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        k.right = down;
        handled = true;
      } else if (code === 'KeyE' || code === 'PageUp') {
        k.up = down;
        handled = true;
      } else if (code === 'KeyQ' || code === 'PageDown') {
        k.down = down;
        handled = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        k.boost = down;
      }
      if (handled && down) stateRef.current.cameraTransition = null;
    };
    const handleKeyDown = (e: KeyboardEvent) => onKeyChange(e, true);
    const handleKeyUp = (e: KeyboardEvent) => onKeyChange(e, false);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let lastHoverTime = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (stateRef.current.realm !== 'space') {
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      const now = performance.now();
      if (now - lastHoverTime < 60) return;
      lastHoverTime = now;
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredStationId(String(hits[0].object.userData.stationId || ''));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredStationId(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8 || stateRef.current.cutsceneActive || stateRef.current.realm !== 'space') return;
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const sid = String(hits[0].object.userData.stationId || '');
        const found = FLEET_STATIONS.find((st) => st.id === sid);
        if (found) selectFleetStation(found);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!mountEl) return;
      const w = Math.max(mountEl.clientWidth, 300);
      const h = Math.max(mountEl.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mountEl);

    // =========================================================================
    // LOCKED 60 FPS ANIMATION & 24-SECOND 7-ACT CINEMA CHOREOGRAPHY
    // =========================================================================
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let elapsedTotal = 0;
    let craterCurrent = 0;
    let voidHoleCurrent = 0;
    let exposureCurrent = 1.14;
    let lastRealmRendered: RealmId = 'space';

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 8);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 55);
            }
          };
          frameId = window.setTimeout(poll, 8);
          return;
        }
      } catch {
        // Fallback timeout
      }
      frameId = window.setTimeout(cb, 75);
    };

    const setPhaseIfChanged = (p: CutscenePhase) => {
      if (stateRef.current.phaseReported !== p) {
        stateRef.current.phaseReported = p;
        setCutscenePhase(p);
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsedTotal += dt;

      const s = stateRef.current;
      const selStation = s.selectedStation;

      // Apply selected station (SS-01 through SS-07) weapon beam & fire tint colors dynamically!
      _tmpColor.setHex(selStation.colorHex);
      _tmpColorB.setHex(selStation.beamOuterHex);
      beamMidMat.uniforms.uOuterColor.value.copy(_tmpColor);
      beamOuterMat.uniforms.uCoreColor.value.copy(_tmpColor);
      beamOuterMat.uniforms.uOuterColor.value.copy(_tmpColorB);
      surfBeamMidMat.uniforms.uOuterColor.value.copy(_tmpColor);
      surfBeamOuterMat.uniforms.uCoreColor.value.copy(_tmpColor);
      surfBeamOuterMat.uniforms.uOuterColor.value.copy(_tmpColorB);
      surfGuideMat.uniforms.uOuterColor.value.copy(_tmpColor);
      surfTargetRingMat.color.copy(_tmpColor);
      skyUniforms.uBeamColor.value.copy(_tmpColor);
      surfCloudUniforms.uBeamColor.value.copy(_tmpColor);
      surfCirrusUniforms.uBeamColor.value.copy(_tmpColor);
      surfTerrainUniforms.uBeamColor.value.copy(_tmpColor);
      voidShaftUniforms.uBeamColor.value.copy(_tmpColor);
      spaceFireballMat.uniforms.uTintColor.value.copy(_tmpColor);
      spaceFirePlumeMat.uniforms.uTintColor.value.copy(_tmpColor);
      surfFireballMat.uniforms.uTintColor.value.copy(_tmpColor);
      surfMushroomStemMat.uniforms.uTintColor.value.copy(_tmpColor);
      surfMushroomCapMat.uniforms.uTintColor.value.copy(_tmpColor);
      surfFireWaveMat.uniforms.uTintColor.value.copy(_tmpColor);
      blastLight.color.copy(_tmpColor);

      // Update GLSL shader timers
      starPointsUniforms.uTime.value = elapsedTotal;
      earthUniforms.uTime.value = elapsedTotal;
      earthUniforms.uEarthSpin.value = (elapsedTotal * 0.0036) % 1.0;
      const cloudSpinVal = (elapsedTotal * 0.0068) % 1.0;
      earthUniforms.uCloudSpin.value = cloudSpinVal;
      cloudUniforms.uCloudSpin.value = cloudSpinVal;
      atmoInnerUniforms.uTime.value = elapsedTotal;
      atmoUniforms.uTime.value = elapsedTotal;
      spaceShaftUniforms.uTime.value = elapsedTotal;
      spaceFireballMat.uniforms.uTime.value = elapsedTotal;
      spaceFirePlumeMat.uniforms.uTime.value = elapsedTotal;
      beamInnerMat.uniforms.uTime.value = elapsedTotal;
      beamMidMat.uniforms.uTime.value = elapsedTotal;
      beamOuterMat.uniforms.uTime.value = elapsedTotal;
      skyUniforms.uTime.value = elapsedTotal;
      surfCloudUniforms.uTime.value = elapsedTotal;
      surfCirrusUniforms.uTime.value = elapsedTotal;
      surfTerrainUniforms.uTime.value = elapsedTotal;
      voidShaftUniforms.uTime.value = elapsedTotal;
      surfGuideMat.uniforms.uTime.value = elapsedTotal;
      surfBeamInnerMat.uniforms.uTime.value = elapsedTotal;
      surfBeamMidMat.uniforms.uTime.value = elapsedTotal;
      surfBeamOuterMat.uniforms.uTime.value = elapsedTotal;
      surfFireballMat.uniforms.uTime.value = elapsedTotal;
      surfMushroomStemMat.uniforms.uTime.value = elapsedTotal;
      surfMushroomCapMat.uniforms.uTime.value = elapsedTotal;
      surfFireWaveMat.uniforms.uTime.value = elapsedTotal;

      galaxyGroup.rotation.y += dt * 0.016;
      ss01Group.position.y = SS01_POS.y + Math.sin(elapsedTotal * 1.1) * 0.055;

      let harvestLevel = 0;
      let chargePower = 0;
      let guideLaserAlpha = 0;
      let deathBeamPower = 0;
      let tesseractPower = 0;
      let surfFireProgress = 0;
      let spaceFireWave = 0;
      let stormLightning = 0;
      let targetCrater = s.earthDestroyed ? 1.0 : 0.0;
      let targetVoidHole = s.earthDestroyed ? 1.0 : 0.0;
      let targetExposure = 1.14;
      let shakeIntensity = 0;
      let desiredRealm: RealmId = s.realm;

      if (s.cutsceneActive) {
        s.cutsceneTime += dt;
        const ct = s.cutsceneTime;

        if (timerElRef.current) {
          timerElRef.current.textContent = `T+${ct.toFixed(2).padStart(5, '0')}`;
        }
        if (countdownElRef.current) {
          const remain = Math.max(0, 16.25 - ct);
          countdownElRef.current.textContent =
            remain > 0 ? `IMPACT T-${remain.toFixed(2).padStart(5, '0')}` : 'BREACHED TO VOID';
        }

        if (ct < 4.5) {
          // ACT 1 (0.0s -> 4.5s): GALACTIC STAR GENESIS — 6 STARS ERUPT FROM THE 3D SPIRAL GALAXY ARMS WITH COMET TRAILS!
          desiredRealm = 'space';
          setPhaseIfChanged('galaxy');
          const p = THREE.MathUtils.clamp(ct / 4.5, 0, 1);
          // Start deep inside the glowing Spiral Galaxy core, sweeping out alongside the 6 streaking stars toward Earth!
          _tmpVecA.set(-19.5 + p * 17.5, 17.2 - p * 6.5, -9.0 + p * 26.5);
          _tmpVecB.set(-11.8 + p * 12.6, 12.2 - p * 3.2, -31.5 + p * 20.5);
          camera.position.lerp(_tmpVecA, 1 - Math.exp(-3.4 * dt));
          controls.target.lerp(_tmpVecB, 1 - Math.exp(-3.8 * dt));
          targetExposure = 1.16 + Math.sin(p * Math.PI) * 0.1;
        } else if (ct < 9.5) {
          // ACT 2 (4.5s -> 9.5s): CONSTELLATION LOCK — SS-02..SS-07 HARVEST STELLAR PLASMA INTO FLAGSHIP SS-01!
          desiredRealm = 'space';
          setPhaseIfChanged('harvesting');
          const p = THREE.MathUtils.clamp((ct - 4.5) / 5.0, 0, 1);
          harvestLevel = p * 6.4;
          chargePower = p * 0.28;
          if (activeRelaysElRef.current) {
            const online = Math.min(6, Math.floor(harvestLevel) + 1);
            activeRelaysElRef.current.textContent = `RELAYS ONLINE: SS-02 → SS-0${online + 1} (${online}/6)`;
          }
          _tmpVecA.set(-9.5 + p * 17.5, 11.2 - p * 2.8, 16.5 - p * 5.2);
          _tmpVecB.set(-1.2 + p * 5.2, 6.8 - p * 2.8, -5.2 + p * 3.8);
          camera.position.lerp(_tmpVecA, 1 - Math.exp(-3.6 * dt));
          controls.target.lerp(_tmpVecB, 1 - Math.exp(-4.0 * dt));
        } else if (ct < 13.0) {
          // ACT 3 (9.5s -> 13.0s): ACTIVE STATION OVERCHARGE 0% -> 100% + TWIN BRAAAM HORNS!
          desiredRealm = 'space';
          setPhaseIfChanged('charging');
          harvestLevel = 6.0;
          const p = THREE.MathUtils.clamp((ct - 9.5) / 3.5, 0, 1);
          chargePower = p;
          shakeIntensity = p * 0.095;
          targetExposure = 1.14 + p * 0.18;

          if (chargePctElRef.current) chargePctElRef.current.textContent = `${Math.round(p * 100)}%`;
          if (chargeBarElRef.current) chargeBarElRef.current.style.width = `${Math.round(p * 100)}%`;

          const [sx, sy, sz] = selStation.stationPos;
          _tmpVecA.set(sx - 2.6 - p * 1.1, sy + 1.6 - p * 0.8, sz + 5.2 + p * 2.5);
          _tmpVecB.set(sx, sy, sz);
          if (selStation.isFlagship) _tmpVecB.lerp(MUZZLE_WORLD, p * 0.85);
          camera.position.lerp(_tmpVecA, 1 - Math.exp(-4.6 * dt));
          controls.target.lerp(_tmpVecB, 1 - Math.exp(-5.0 * dt));
        } else if (ct < 16.25) {
          // ACT 4 (13.0s -> 16.25s): INSIDE EARTH — STARING UP PAST DUAL CLOUDS AT THE 6 GALACTIC STARS & INBOUND BEAM!
          desiredRealm = 'surface';
          setPhaseIfChanged('inbound');
          const p = THREE.MathUtils.clamp((ct - 13.0) / 3.25, 0, 1);
          guideLaserAlpha = Math.min(1, p * 3.8);
          shakeIntensity = 0.06 + p * 0.18;
          stormLightning = Math.pow(Math.max(0, Math.sin(elapsedTotal * 19.0) * Math.sin(elapsedTotal * 7.3)), 4.0) * (0.5 + p * 0.85);

          if (lastRealmRendered !== 'surface') {
            camera.position.set(0, 3.6, 27.5);
            controls.target.set(0, 32.0, 0);
          } else {
            // Sweep dramatically from staring UP at the 6 Galactic Stars & swirling storm eye -> down onto the blast ring!
            _tmpVecA.set(Math.sin(p * 0.78) * 6.5, 3.6 + p * 4.8, 27.5 - p * 3.5);
            _tmpVecB.set(0, 32.0 - p * 28.5, 0);
            camera.position.lerp(_tmpVecA, 1 - Math.exp(-3.6 * dt));
            controls.target.lerp(_tmpVecB, 1 - Math.exp(-3.8 * dt));
          }
        } else if (ct < 21.0) {
          // ACT 5 (16.25s -> 21.0s): GROUND-ZERO 3D VOLUMETRIC FIREBALL + MUSHROOM + FIRE-WAVE + BOTTOMLESS HOLE TO VOID!
          desiredRealm = 'surface';
          setPhaseIfChanged('groundzero');
          const p = THREE.MathUtils.clamp((ct - 16.25) / 4.75, 0, 1);
          guideLaserAlpha = 0;
          deathBeamPower = Math.min(1, p * 9.0);
          surfFireProgress = p;
          tesseractPower = Math.sin(Math.min(1, p * 1.8) * Math.PI);
          targetVoidHole = THREE.MathUtils.clamp(p * 1.25, 0, 1);
          targetCrater = THREE.MathUtils.clamp(p * 0.92, 0, 0.92);
          shakeIntensity = 0.62 * (1 - p * 0.35);
          targetExposure = 1.18 + Math.exp(-p * 5.2) * 0.85;
          stormLightning = Math.pow(Math.max(0, Math.sin(elapsedTotal * 23.0)), 6.0) * (1.0 - p * 0.5);

          // Swoop right up & over the shattering molten rim to look STRAIGHT DOWN into the bottomless hole to the Cosmic Void!
          _tmpVecA.set(Math.sin(p * 1.35) * 9.2, 8.8 + p * 18.5, 24.5 - p * 13.5);
          _tmpVecB.set(0, 4.5 - p * 31.0, 0);
          camera.position.lerp(_tmpVecA, 1 - Math.exp(-3.8 * dt));
          controls.target.lerp(_tmpVecB, 1 - Math.exp(-4.0 * dt));
        } else if (ct < 27.5) {
          // ACT 6 (21.0s -> 27.5s): GRAND ORBITAL PULL-BACK — 3D SPACE FIREBALL + GLOBAL FIRE-WAVE + VOID HOLE + GALAXY!
          desiredRealm = 'space';
          setPhaseIfChanged('pullback');
          s.earthDestroyed = true;
          const p = THREE.MathUtils.clamp((ct - 21.0) / 6.5, 0, 1);
          harvestLevel = Math.max(0, 6.0 * (1 - p * 1.35));
          deathBeamPower = Math.max(0, 1 - p * 1.55);
          chargePower = Math.max(0.14, 1 - p * 1.25);
          spaceFireWave = THREE.MathUtils.clamp(p * 1.15, 0, 1);
          targetCrater = 0.92 + p * 0.08;
          targetVoidHole = 1.0;
          shakeIntensity = Math.max(0, 0.24 * (1 - p));

          if (lastRealmRendered !== 'space') {
            camera.position.set(-6.4, 1.4, 7.6);
            controls.target.copy(IMPACT_POINT);
          } else {
            _tmpVecA.set(-6.4 + p * 4.2, 1.4 + p * 5.4, 7.6 + p * 16.5);
            _tmpVecC.set(0.4, 1.2, -3.2);
            _tmpVecB.copy(IMPACT_POINT).lerp(_tmpVecC, p * 0.85);
            camera.position.lerp(_tmpVecA, 1 - Math.exp(-2.8 * dt));
            controls.target.lerp(_tmpVecB, 1 - Math.exp(-3.2 * dt));
          }
        } else {
          // ACT 7 (27.5s+): FULL 360° LOCKED 60 FPS FREE-ROAM!
          desiredRealm = 'space';
          s.cutsceneActive = false;
          s.earthDestroyed = true;
          s.realm = 'space';
          setActiveRealm('space');
          setPhaseIfChanged('aftermath');
        }
      } else {
        harvestLevel = s.earthDestroyed ? 0.5 : 1.0;
        chargePower = s.earthDestroyed ? 0.15 : 0.1 + Math.sin(elapsedTotal * 2.0) * 0.04;
        targetCrater = s.earthDestroyed ? 1.0 : 0.0;
        targetVoidHole = s.earthDestroyed ? 1.0 : 0.0;
        if (desiredRealm === 'surface' && !s.earthDestroyed) {
          guideLaserAlpha = 0.72;
        }
      }

      // Toggle visible realm cleanly
      if (desiredRealm !== lastRealmRendered) {
        lastRealmRendered = desiredRealm;
        spaceWorld.visible = desiredRealm === 'space';
        surfaceWorld.visible = desiredRealm === 'surface';
        if (s.cutsceneActive) {
          setActiveRealm(desiredRealm);
        }
      }

      if (s.snapCameraNow) {
        camera.position.copy(s.snapCameraNow.pos);
        controls.target.copy(s.snapCameraNow.target);
        s.snapCameraNow = null;
      }

      // Smoothly damp HDR exposure, planetary crater & Void Hole opening!
      exposureCurrent = THREE.MathUtils.damp(exposureCurrent, targetExposure, 6.0, dt);
      renderer.toneMappingExposure = exposureCurrent;
      craterCurrent = THREE.MathUtils.damp(craterCurrent, targetCrater, 4.2, dt);
      voidHoleCurrent = THREE.MathUtils.damp(voidHoleCurrent, targetVoidHole, 3.8, dt);

      // =========================================================================
      // UPDATE SPACE WORLD VISUALS (GALACTIC STAR LAUNCH, DUAL ATMO, 3D FIREBALL)
      // =========================================================================
      if (spaceWorld.visible) {
        earthUniforms.uCraterDepth.value = craterCurrent;
        earthUniforms.uFireWave.value = spaceFireWave;
        cloudUniforms.uCraterDepth.value = craterCurrent;
        cloudUniforms.uFireWave.value = spaceFireWave;
        atmoInnerUniforms.uCraterDepth.value = craterCurrent;
        atmoInnerUniforms.uFireWave.value = spaceFireWave;
        atmoUniforms.uCraterDepth.value = craterCurrent;

        spaceVoidShaft.visible = craterCurrent > 0.18;
        spaceShaftUniforms.uDepth.value = THREE.MathUtils.smoothstep(craterCurrent, 0.18, 0.85);

        if (craterCurrent > 0.02) {
          _tmpColor.setHex(0x38bdf8);
          _tmpColorB.setHex(0xff3d14);
          _tmpColor.lerp(_tmpColorB, Math.min(1, craterCurrent * 0.84));
          atmoUniforms.uColor.value.copy(_tmpColor);
          atmoUniforms.uIntensity.value = 1.08 + craterCurrent * 0.68;
        } else {
          atmoUniforms.uColor.value.setHex(0x38bdf8);
          atmoUniforms.uIntensity.value = 1.08;
        }

        // Orbital 3D Volumetric GLSL Fireball & Rising Plasma Plume emerging from Earth's Void Hole!
        const showOrbitalFire = craterCurrent > 0.08;
        spaceFireballMesh.visible = showOrbitalFire;
        spaceFirePlumeMesh.visible = showOrbitalFire;
        if (showOrbitalFire) {
          const burstBoost = s.cutsceneActive && s.cutsceneTime >= 21.0 ? Math.max(0.45, 1.45 - spaceFireWave * 0.85) : 0.72;
          const fbScale = (0.7 + craterCurrent * 0.95) * (0.95 + Math.sin(elapsedTotal * 3.8) * 0.06) * burstBoost;
          spaceFireballMesh.scale.setScalar(fbScale);
          spaceFireballMesh.rotation.y += dt * 0.55;
          spaceFireballMat.uniforms.uIntensity.value = craterCurrent * Math.min(1.0, burstBoost);

          const plScale = (0.65 + craterCurrent * 0.95) * (0.9 + Math.sin(elapsedTotal * 2.2) * 0.08);
          spaceFirePlumeMesh.scale.set(plScale, plScale, 0.75 + craterCurrent * 0.85);
          spaceFirePlumeMat.uniforms.uIntensity.value = craterCurrent * 0.88;
        }

        for (let i = 0; i < plumeSprites.length; i++) {
          const p = plumeSprites[i];
          const spMat = p.sprite.material as THREE.SpriteMaterial;
          if (craterCurrent > 0.05) {
            const cycle = (elapsedTotal * (p.isFire ? 0.48 : 0.24) + p.phase) % 1.0;
            const lift = p.baseH * (0.45 + cycle * 1.15) * craterCurrent;
            p.sprite.position
              .copy(IMPACT_POINT)
              .addScaledVector(impactNormal, lift)
              .addScaledVector(p.spread, 0.35 + cycle * 1.15);
            const sz = (p.isFire ? 2.4 : 4.2) * (0.65 + cycle * 0.95) * craterCurrent;
            p.sprite.scale.set(sz, sz, 1);
            spMat.opacity = Math.sin(cycle * Math.PI) * (p.isFire ? 0.56 : 0.42) * craterCurrent;
          } else {
            spMat.opacity = 0;
          }
        }

        // ACT 1 GALACTIC STAR LAUNCH ANIMATION + SS-02..SS-07 CONSTELLATION HARVEST!
        const isGalacticGenesis = s.cutsceneActive && s.cutsceneTime < 5.4;
        const starProgressArr = [1, 1, 1, 1, 1, 1];

        relayEntries.forEach((entry, idx) => {
          const hoverY = Math.sin(elapsedTotal * 1.1 + idx * 1.2) * 0.16;
          entry.group.position.set(entry.stationHome.x, entry.stationHome.y + hoverY, entry.stationHome.z);
          entry.group.lookAt(COLLECTOR_WORLD);

          // Launch each star out of the 3D Spiral Galaxy arm sequentially during Act 1 (0.35s -> 4.6s)!
          let starT = 1.0;
          let trailOpacity = 0.0;
          let lockFlash = 0.0;
          if (isGalacticGenesis) {
            const launchStart = 0.35 + idx * 0.48;
            const launchDur = 1.85;
            const rawT = THREE.MathUtils.clamp((s.cutsceneTime - launchStart) / launchDur, 0, 1);
            // Smooth cinematic cubic ease-out surge across deep space
            starT = 1 - Math.pow(1 - rawT, 3);
            starProgressArr[idx] = starT;
            trailOpacity = rawT > 0.005 ? Math.min(1, rawT * 5.0) * (1 - THREE.MathUtils.smoothstep(s.cutsceneTime, 4.3, 5.35)) : 0;
            // Blinding supernova constellation-lock flash right as each star snaps into position!
            const arrivedTime = s.cutsceneTime - (launchStart + launchDur);
            if (arrivedTime >= 0 && arrivedTime < 0.75) {
              lockFlash = Math.sin((arrivedTime / 0.75) * Math.PI);
            }
          }

          if (starT < 0.999) {
            entry.launchCurve.getPoint(starT, _tmpVecA);
            entry.starMesh.position.copy(_tmpVecA);
            entry.starFlare.position.copy(_tmpVecA);
            entry.starCorona.position.copy(_tmpVecA);
          } else {
            entry.starMesh.position.copy(entry.starHome);
            entry.starFlare.position.copy(entry.starHome);
            entry.starCorona.position.copy(entry.starHome);
          }

          entry.cometTrailMesh.visible = trailOpacity > 0.01;
          if (entry.cometTrailMesh.visible) {
            entry.cometTrailMat.uniforms.uTime.value = elapsedTotal + idx * 0.6;
            entry.cometTrailMat.uniforms.uHeadProgress.value = starT;
            entry.cometTrailMat.uniforms.uOpacity.value = trailOpacity * 0.95;
          }

          const activePower = s.cutsceneActive
            ? THREE.MathUtils.clamp(harvestLevel - idx, 0, 1)
            : selStation.id === entry.spec.id
            ? 0.95
            : 0.26 + Math.sin(elapsedTotal * 1.6 + idx) * 0.08;

          const isSel = !s.cutsceneActive && selStation.id === entry.spec.id;
          const nextScale = THREE.MathUtils.damp(entry.group.scale.x, isSel ? 1.36 : 1.0, 8, dt);
          entry.group.scale.setScalar(nextScale);

          const beamAllowed = starT > 0.96 ? 1.0 : 0.0;
          entry.siphonMat.uniforms.uTime.value = elapsedTotal + idx * 0.7;
          entry.siphonMat.uniforms.uOpacity.value = (0.1 + activePower * 0.88) * beamAllowed;
          const siphonScale = 0.65 + activePower * 2.55;
          entry.siphonBeam.scale.x = siphonScale;
          entry.siphonBeam.scale.y = siphonScale;

          entry.relayMat.uniforms.uTime.value = elapsedTotal + idx * 1.1;
          entry.relayMat.uniforms.uOpacity.value = (0.1 + activePower * 0.92) * beamAllowed;
          const relayScale = 0.55 + activePower * 2.25;
          entry.relayBeam.scale.x = relayScale;
          entry.relayBeam.scale.y = relayScale;

          const flareSz = 6.6 + activePower * 4.8 + lockFlash * 9.5 + (starT > 0.01 && starT < 0.99 ? 4.2 : 0) + Math.sin(elapsedTotal * 4 + idx) * 0.4;
          entry.starFlare.scale.setScalar(flareSz);
          entry.starCorona.scale.setScalar(flareSz * 1.48);
          (entry.starCorona.material as THREE.SpriteMaterial).opacity = 0.42 + activePower * 0.35 + lockFlash * 0.55;
        });

        // Update 900 Sparkling Galactic Star-Wake Particles streaming behind the 6 flying Anchor Stars!
        galacticWakePoints.visible = isGalacticGenesis;
        if (galacticWakePoints.visible) {
          const wPosAttr = wakeGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < WAKE_COUNT; i++) {
            const m = wakeMeta[i];
            const headT = starProgressArr[m.starIdx];
            const ptT = THREE.MathUtils.clamp(headT - m.lag * headT, 0, 1);
            relayEntries[m.starIdx].launchCurve.getPoint(ptT, _tmpVecA);
            const spreadScale = headT > 0.02 ? 0.35 + m.lag * 2.2 : 0.01;
            wPosAttr.setXYZ(
              i,
              _tmpVecA.x + m.jitter.x * spreadScale + Math.sin(elapsedTotal * 3 + i) * 0.14,
              _tmpVecA.y + m.jitter.y * spreadScale + Math.cos(elapsedTotal * 2.8 + i) * 0.14,
              _tmpVecA.z + m.jitter.z * spreadScale
            );
          }
          wPosAttr.needsUpdate = true;
        }

        collectorCoreMat.color.setHex(chargePower > 0.35 ? selStation.colorHex : 0x38bdf8);
        _tmpColor.setHex(0x280912);
        _tmpColorB.setHex(selStation.colorHex);
        conduitMat.color.copy(_tmpColor).lerp(_tmpColorB, chargePower);

        for (let i = 0; i < accRingMats.length; i++) {
          const segStart = i / accRingMats.length;
          const lit = THREE.MathUtils.clamp((chargePower - segStart) * 5.2, 0, 1);
          _tmpColor.setHex(0x280912);
          _tmpColorB.setHex(lit > 0.85 ? 0xffd6de : selStation.colorHex);
          accRingMats[i].color.copy(_tmpColor).lerp(_tmpColorB, lit);
          accArmorMeshes[i].rotation.z += dt * (0.25 + chargePower * 2.6) * (i % 2 === 0 ? 1 : -1);
        }

        muzzleOrb.scale.setScalar(0.28 + chargePower * 1.65 + deathBeamPower * 1.05);
        muzzleOrbMat.opacity = 0.16 + chargePower * 0.84;
        muzzleFlare.scale.setScalar(3.0 + chargePower * 7.6 + deathBeamPower * 7.2);
        (muzzleFlare.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.25 + chargePower * 0.75);

        blastLight.position.copy(deathBeamPower > 0.1 ? IMPACT_POINT : MUZZLE_WORLD);
        blastLight.intensity = chargePower * 18 + deathBeamPower * 42;

        deathBeamGroup.visible = deathBeamPower > 0.01;
        if (deathBeamGroup.visible) {
          const flicker = 0.92 + Math.sin(elapsedTotal * 58) * 0.11;
          const thick = deathBeamPower * flicker;
          beamInner.scale.set(thick, thick, 1);
          beamMid.scale.set(thick, thick, 1);
          beamOuter.scale.set(thick * 1.08, thick * 1.08, 1);
          beamInnerMat.uniforms.uOpacity.value = Math.min(1, deathBeamPower * 1.1);
          beamMidMat.uniforms.uOpacity.value = deathBeamPower * 0.92;
          beamOuterMat.uniforms.uOpacity.value = deathBeamPower * 0.58;
          for (let i = 0; i < pulseRings.length; i++) {
            const pr = pulseRings[i];
            const prog = (elapsedTotal * 3.3 + i / pulseRings.length) % 1;
            pr.position.z = prog * BEAM_LENGTH;
            pr.scale.setScalar((0.75 + prog * 1.15) * deathBeamPower);
          }
        }

        const impactBurst =
          s.cutsceneActive && s.cutsceneTime >= 21.0 && s.cutsceneTime <= 26.8
            ? THREE.MathUtils.clamp((s.cutsceneTime - 21.0) / 5.8, 0, 1)
            : 0;
        if (impactBurst > 0) {
          shockwaveRing.scale.setScalar(2.4 + impactBurst * 9.5);
          shockwaveMat.opacity = Math.max(0, (1 - impactBurst) * 0.9);
          impactFlare.scale.set(13, 8.5, 1);
          (impactFlare.material as THREE.SpriteMaterial).opacity = Math.max(0.48, 1 - impactBurst);
        } else {
          shockwaveMat.opacity = 0;
          (impactFlare.material as THREE.SpriteMaterial).opacity = s.earthDestroyed ? 0.48 : 0;
          impactFlare.scale.set(6.4, 4.6, 1);
        }

        const showSpaceDebris = s.earthDestroyed;
        spaceDebrisMesh.visible = showSpaceDebris;
        if (showSpaceDebris) {
          for (let i = 0; i < SPACE_DEBRIS_COUNT; i++) {
            const d = spaceDebrisData[i];
            _tmpObj.position.set(
              IMPACT_POINT.x + d.orb.x + Math.sin(elapsedTotal * 0.34 + i) * 0.42,
              IMPACT_POINT.y + d.orb.y + Math.cos(elapsedTotal * 0.38 + i) * 0.36,
              IMPACT_POINT.z + d.orb.z
            );
            _tmpObj.rotation.set(elapsedTotal * d.rot.x, elapsedTotal * d.rot.y, elapsedTotal * d.rot.z);
            _tmpObj.scale.copy(d.sc);
            _tmpObj.updateMatrix();
            spaceDebrisMesh.setMatrixAt(i, _tmpObj.matrix);
          }
          spaceDebrisMesh.instanceMatrix.needsUpdate = true;
        }
      }

      // =========================================================================
      // UPDATE INSIDE-EARTH → 3D VOLUMETRIC FIREBALL + MUSHROOM + VOID CHASM REALM!
      // =========================================================================
      if (surfaceWorld.visible) {
        const fireStrength = Math.max(deathBeamPower, voidHoleCurrent * 0.88);
        skyUniforms.uFireTint.value = fireStrength;
        skyUniforms.uLightning.value = stormLightning;
        surfCloudUniforms.uBeamPower.value = fireStrength;
        surfCloudUniforms.uFireGlow.value = Math.max(deathBeamPower * 1.15, voidHoleCurrent * 0.78);
        surfCloudUniforms.uLightning.value = stormLightning;
        surfCirrusUniforms.uBeamPower.value = fireStrength;
        surfTerrainUniforms.uVoidHole.value = voidHoleCurrent;
        voidShaftUniforms.uVoidHole.value = voidHoleCurrent;
        surfaceVoidShaft.visible = voidHoleCurrent > 0.05;
        voidAbyssPoints.visible = voidHoleCurrent > 0.1;
        voidAbyssPoints.rotation.y += dt * 0.14;

        // Pulse the 6 Galactic Constellation Stars visible overhead in Earth's sky!
        for (let i = 0; i < surfaceSkyStars.length; i++) {
          const st = surfaceSkyStars[i];
          const sc = 12.5 + Math.sin(elapsedTotal * 3.4 + i * 1.1) * 2.2 + guideLaserAlpha * 5.0;
          st.scale.set(sc, sc, 1);
        }

        surfGuideMat.uniforms.uOpacity.value = guideLaserAlpha * 0.96;
        surfTargetRingMat.opacity = guideLaserAlpha * 0.92;
        surfTargetRing.scale.setScalar(0.35 + guideLaserAlpha * 0.65);

        surfDeathGroup.visible = deathBeamPower > 0.01;
        if (surfDeathGroup.visible) {
          const flick = 0.9 + Math.sin(elapsedTotal * 60) * 0.12;
          surfBeamInner.scale.set(deathBeamPower * flick, 1, deathBeamPower * flick);
          surfBeamMid.scale.set(deathBeamPower * flick, 1, deathBeamPower * flick);
          surfBeamOuter.scale.set(deathBeamPower * 1.12, 1, deathBeamPower * 1.12);
          surfBeamInnerMat.uniforms.uOpacity.value = Math.min(1, deathBeamPower * 1.15);
          surfBeamMidMat.uniforms.uOpacity.value = deathBeamPower * 0.92;
          surfBeamOuterMat.uniforms.uOpacity.value = deathBeamPower * 0.62;
        }

        // TRUE 3D VOLUMETRIC GLSL BLACKBODY FIREBALL, MUSHROOM STEM/CAP & PYROCLASTIC FIRE-WAVE!
        const showSurfFire = deathBeamPower > 0.05 || voidHoleCurrent > 0.12;
        surfFireballMesh.visible = showSurfFire;
        surfMushroomStem.visible = showSurfFire;
        surfMushroomCap.visible = showSurfFire;
        surfFireWaveMesh.visible = surfFireProgress > 0.02 && surfFireProgress < 0.95;
        surfEmberPoints.visible = showSurfFire;

        if (showSurfFire) {
          const blastP = s.cutsceneActive ? surfFireProgress : 0.72;
          // Fireball erupts big at detonation then subsides around the molten Void Chasm rim so you can stare straight down into the Void!
          const fbVis = s.cutsceneActive ? Math.sin(THREE.MathUtils.clamp(blastP * 1.25, 0, 1) * Math.PI) : 0.42;
          const fbScale = 0.45 + THREE.MathUtils.clamp(blastP * 1.85, 0, 1.35);
          surfFireballMesh.scale.set(fbScale * 1.15, fbScale * 0.92, fbScale * 1.15);
          surfFireballMesh.rotation.y += dt * 0.42;
          surfFireballMat.uniforms.uIntensity.value = Math.max(0.28 * voidHoleCurrent, fbVis * 0.95);

          // Rising Mushroom Stem & Billowing Toroidal Cap!
          const stemGrow = THREE.MathUtils.clamp(blastP * 1.65, 0.25, 1.18);
          surfMushroomStem.scale.set(0.75 + stemGrow * 0.42, stemGrow, 0.75 + stemGrow * 0.42);
          surfMushroomStem.position.y = 6.0 + stemGrow * 11.5;
          surfMushroomStemMat.uniforms.uIntensity.value = Math.max(0.32 * voidHoleCurrent, deathBeamPower * 0.85);

          surfMushroomCap.position.y = 14.5 + stemGrow * 15.5;
          const capSc = 0.55 + stemGrow * 1.15;
          surfMushroomCap.scale.set(capSc, capSc, 0.85 + stemGrow * 0.35);
          surfMushroomCap.rotation.z += dt * 0.28;
          surfMushroomCapMat.uniforms.uIntensity.value = Math.max(0.38 * voidHoleCurrent, deathBeamPower * 0.92);

          // Expanding 3D Pyroclastic Ground Fire-Wave racing across the valley!
          if (surfFireWaveMesh.visible) {
            const wScale = 0.85 + blastP * 3.1;
            surfFireWaveMesh.scale.set(wScale, wScale, 0.75 + (1 - blastP) * 0.8);
            surfFireWaveMat.uniforms.uIntensity.value = Math.sin(blastP * Math.PI) * 0.95;
          }

          // Update 550 Spiraling Incandescent Firestorm Embers!
          const ePosAttr = embGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < EMBER_COUNT; i++) {
            const em = embMeta[i];
            const cyc = (elapsedTotal * em.speed + em.phase) % 1.0;
            const spiralAng = em.ang + cyc * 4.5 + elapsedTotal * 0.4;
            const r = em.rad * (0.72 + cyc * 0.95);
            ePosAttr.setXYZ(i, Math.cos(spiralAng) * r, -6.0 + cyc * em.hMax, Math.sin(spiralAng) * r);
          }
          ePosAttr.needsUpdate = true;
        }

        blastLight.position.set(0, 6.0, 0);
        blastLight.intensity = guideLaserAlpha * 14 + deathBeamPower * 72 + voidHoleCurrent * 22 + stormLightning * 18;

        (surfImpactFlare.material as THREE.SpriteMaterial).opacity = Math.max(guideLaserAlpha * 0.65, deathBeamPower);
        surfImpactFlare.scale.set(16 + deathBeamPower * 28, 10 + deathBeamPower * 18, 1);

        tesseractGroup.visible = tesseractPower > 0.02;
        if (tesseractGroup.visible) {
          tesseractGroup.scale.setScalar(0.6 + tesseractPower * 2.1);
          tessOuter.rotation.y += dt * 2.4;
          tessOuter.rotation.x += dt * 1.6;
          tessInner.rotation.y -= dt * 3.4;
          tessCyanMat.opacity = tesseractPower * 0.95;
          tessGoldMat.opacity = tesseractPower * 0.95;
        }

        const showSurfDebris = voidHoleCurrent > 0.08;
        surfDebrisMesh.visible = showSurfDebris;
        if (showSurfDebris) {
          for (let i = 0; i < SURF_DEBRIS_COUNT; i++) {
            const d = surfDebrisData[i];
            const cyc = (elapsedTotal * 0.36 + d.phase) % 1.0;
            const yPos =
              d.fallSign < 0
                ? -2.0 - cyc * 64.0 // Falling straight down through the hole into the Cosmic Void!
                : -1.5 + cyc * d.upV * (0.45 + deathBeamPower * 0.85);
            const rSpread = d.fallSign < 0 ? d.rad * (1 - cyc * 0.25) : d.rad + cyc * 8.5;
            _tmpObj.position.set(Math.cos(d.ang + elapsedTotal * 0.15) * rSpread, yPos, Math.sin(d.ang + elapsedTotal * 0.15) * rSpread);
            _tmpObj.rotation.set(elapsedTotal * d.rot.x, elapsedTotal * d.rot.y, elapsedTotal * d.rot.z);
            _tmpObj.scale.setScalar(d.sc * Math.sin(cyc * Math.PI) * voidHoleCurrent);
            _tmpObj.updateMatrix();
            surfDebrisMesh.setMatrixAt(i, _tmpObj.matrix);
          }
          surfDebrisMesh.instanceMatrix.needsUpdate = true;
        }
      }

      // FREE-ROAM WASD / ARROWS / Q-E FLIGHT (Works in Space AND straight down into the Void Hole!)
      if (!s.cutsceneActive) {
        const k = s.keys;
        if (k.forward || k.backward || k.left || k.right || k.up || k.down) {
          camera.getWorldDirection(_tmpForward);
          _tmpRight.crossVectors(_tmpForward, _tmpUp).normalize();
          _tmpMove.set(0, 0, 0);
          if (k.forward) _tmpMove.add(_tmpForward);
          if (k.backward) _tmpMove.sub(_tmpForward);
          if (k.right) _tmpMove.add(_tmpRight);
          if (k.left) _tmpMove.sub(_tmpRight);
          if (k.up) _tmpMove.add(_tmpUp);
          if (k.down) _tmpMove.sub(_tmpUp);
          if (_tmpMove.lengthSq() > 0) {
            const baseSpeed = desiredRealm === 'surface' ? 16 : 11;
            _tmpMove.normalize().multiplyScalar((k.boost ? baseSpeed * 2 : baseSpeed) * dt);
            camera.position.add(_tmpMove);
            controls.target.add(_tmpMove);
          }
        }

        const transition = s.cameraTransition;
        if (transition) {
          const alpha = 1 - Math.exp(-5.2 * dt);
          camera.position.lerp(transition.pos, alpha);
          controls.target.lerp(transition.target, alpha);
          if (
            camera.position.distanceTo(transition.pos) < 0.05 &&
            controls.target.distanceTo(transition.target) < 0.05
          ) {
            s.cameraTransition = null;
          }
        }
      }

      controls.update();

      if (shakeIntensity > 0.001) {
        const sx = (Math.random() - 0.5) * shakeIntensity;
        const sy = (Math.random() - 0.5) * shakeIntensity;
        camera.position.x += sx;
        camera.position.y += sy;
        renderer.render(scene, camera);
        camera.position.x -= sx;
        camera.position.y -= sy;
      } else {
        renderer.render(scene, camera);
      }

      if (!firstFramePainted) {
        firstFramePainted = true;
        setSceneReady(true);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    let firstFramePainted = false;
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      audioRef.current?.stopAll();
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, [skipCutsceneToFreeRoam, selectFleetStation]);

  if (webglFailed) {
    return (
      <div className="w-full aspect-[16/9] rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-[#040710] flex flex-col items-center justify-center p-8 text-center text-white">
        <Orbit className="w-10 h-10 text-[#6888FF]" />
        <div className="mt-3 font-display text-lg font-bold">APEXNOVA SS-01 — SS-07 Shooting Star</div>
        <p className="mt-1 text-xs text-slate-300 max-w-sm">
          Hardware 3D WebGL is unavailable on this browser. Click below to open the ApexNova AI workspace directly.
        </p>
        <button
          type="button"
          onClick={() => onLaunchFeature({ action: 'ai' })}
          className="mt-4 min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-2"
        >
          <span>Open ApexNova AI</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const isCutscenePlaying =
    cutscenePhase === 'galaxy' ||
    cutscenePhase === 'harvesting' ||
    cutscenePhase === 'charging' ||
    cutscenePhase === 'inbound' ||
    cutscenePhase === 'groundzero' ||
    cutscenePhase === 'pullback';

  return (
    <div
      className={
        fullScreen
          ? 'fixed inset-0 z-[130] bg-[#010205] flex flex-col select-none'
          : 'relative w-full h-[520px] sm:h-[640px] rounded-2xl overflow-hidden border border-slate-700/70 bg-[#010205] shadow-[0_28px_90px_rgba(2,6,18,0.85)] select-none'
      }
    >
      {/* Ultra-Fast 60FPS IMAX GLSL WebGL Canvas */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Dedicated Shooting Star 3D Loading Screen while Three.js & shaders initialize */}
      {!sceneReady && (
        <ShootingStarLoadingScreen
          fullScreen={false}
          aiWorking={aiWorking}
          aiStatusLabel={aiStatusLabel}
          onClose={onCloseFullScreen}
          onOpenArcade={onOpenArcade}
        />
      )}

      {/* Cinema 2.39:1 Anamorphic Letterbox Bars during the 7-Act Cutscene */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 bg-black z-10 transition-all duration-500 ${
          isCutscenePlaying ? 'h-5 sm:h-7' : 'h-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 right-0 bg-black z-10 transition-all duration-500 ${
          isCutscenePlaying ? 'h-5 sm:h-7' : 'h-0'
        }`}
      />

      {/* ===================================================================== */}
      {/* CINEMA RED TACTICAL UPLINK HUD DURING 24-SECOND 7-ACT CUTSCENE        */}
      {/* ===================================================================== */}
      {isCutscenePlaying && (
        <div className="pointer-events-none absolute inset-0 z-20 px-4 sm:px-7 py-7 sm:py-9 flex flex-col justify-between font-mono">
          <div className="absolute top-7 left-3.5 w-7 h-7 border-t-2 border-l-2 border-red-500/85" />
          <div className="absolute top-7 right-3.5 w-7 h-7 border-t-2 border-r-2 border-red-500/85" />
          <div className="absolute bottom-7 left-3.5 w-7 h-7 border-b-2 border-l-2 border-red-500/85" />
          <div className="absolute bottom-7 right-3.5 w-7 h-7 border-b-2 border-r-2 border-red-500/85" />

          <div className="flex items-start justify-between gap-4 text-[11px] sm:text-xs tracking-[0.18em] uppercase">
            <div className="space-y-0.5">
              <div className="text-red-500 font-bold drop-shadow-[0_0_8px_rgba(239,68,68,0.85)]">
                UPLINK // {selectedStation.code} &gt; APEXNOVA SHOOTING STAR
              </div>
              <div className="text-slate-200/90 flex items-center gap-3">
                <span ref={timerElRef}>T+00.00</span>
                {cutscenePhase === 'harvesting' && (
                  <span ref={activeRelaysElRef} className="text-sky-300 font-bold">
                    RELAYS ONLINE: SS-02 → SS-07
                  </span>
                )}
              </div>
            </div>

            <div className="text-right space-y-1 flex flex-col items-end">
              <div className="text-red-500 font-bold drop-shadow-[0_0_8px_rgba(239,68,68,0.85)]">
                <span ref={countdownElRef}>IMPACT T-16.25</span>
              </div>
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleSoundMute}
                  className="px-2 py-1 rounded border border-white/25 bg-black/80 hover:border-red-400 text-[10px] text-slate-200 inline-flex items-center gap-1"
                >
                  {soundMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3 text-rose-400" />}
                  <span>{soundMuted ? 'MUTED' : 'SFX ON'}</span>
                </button>
                <button
                  type="button"
                  onClick={skipCutsceneToFreeRoam}
                  className="px-2.5 py-1 rounded border border-red-500/60 bg-black/80 hover:bg-red-600/35 text-[10px] text-red-200 font-bold tracking-[0.14em]"
                >
                  [J] SKIP
                </button>
                {fullScreen && onCloseFullScreen && (
                  <button
                    type="button"
                    onClick={onCloseFullScreen}
                    className="px-2.5 py-1 rounded border border-white/25 bg-black/85 hover:border-rose-400 text-[10px] text-white font-bold"
                  >
                    EXIT
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="text-center my-auto">
            {cutscenePhase === 'galaxy' && (
              <div className="inline-block rounded-lg border border-sky-400/35 bg-black/65 px-4 py-2">
                <div className="text-[10px] tracking-[0.28em] text-sky-300">GALACTIC GENESIS // SPIRAL ARMS</div>
                <div className="text-sm sm:text-xl font-bold tracking-[0.24em] text-white mt-0.5">
                  6 STARS ERUPTING FROM THE GALAXY
                </div>
              </div>
            )}
            {cutscenePhase === 'inbound' && (
              <div className="inline-block text-xl sm:text-3xl font-bold tracking-[0.32em] text-red-500 drop-shadow-[0_0_18px_rgba(255,30,56,0.95)]">
                [ INSIDE EARTH · BEAM INBOUND ]
              </div>
            )}
            {cutscenePhase === 'groundzero' && (
              <div className="inline-block text-xl sm:text-3xl font-bold tracking-[0.28em] text-white drop-shadow-[0_0_24px_rgba(56,189,248,0.95)]">
                [ EARTH BREACHED TO THE VOID ]
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            {cutscenePhase === 'charging' ? (
              <div className="w-full max-w-md mx-auto sm:mx-0 space-y-1.5 bg-black/75 border border-red-500/45 rounded-lg px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] tracking-[0.2em]">
                  <span className="text-slate-100 font-bold">TARGET SOL-3 · LOCKED ({selectedStation.code})</span>
                  <span ref={chargePctElRef} className="text-red-400 font-bold">
                    0%
                  </span>
                </div>
                <div className="h-2 w-full bg-white/15 rounded-full overflow-hidden">
                  <div
                    ref={chargeBarElRef}
                    className="h-full bg-gradient-to-r from-red-600 via-rose-500 to-amber-300"
                    style={{ width: '0%' }}
                  />
                </div>
                <div className="text-[10px] tracking-[0.2em] text-red-400 uppercase">
                  SS-02..SS-07 STELLAR POWER LOCKED INTO {selectedStation.code}
                </div>
              </div>
            ) : (
              <div className="text-[11px] tracking-[0.18em] text-red-400/95 uppercase">
                {cutscenePhase === 'galaxy' && 'ACT 01 · 6 ANCHOR STARS LAUNCHING FROM THE SPIRAL GALAXY'}
                {cutscenePhase === 'harvesting' && 'ACT 02 · SS-02 — SS-07 HARVESTING STELLAR PLASMA'}
                {cutscenePhase === 'inbound' && 'ACT 04 · INSIDE EARTH · LOOKING UP AT GALACTIC STARS & SKY RAY'}
                {cutscenePhase === 'groundzero' && 'ACT 05 · VOLUMETRIC FIREBALL & CHASM BLOWN TO THE COSMIC VOID'}
                {cutscenePhase === 'pullback' && 'ACT 06 · ORBITAL PULL-BACK · GLOBAL FIRE-WAVE & VOID BREACH'}
              </div>
            )}

            <div className="text-right text-[11px] sm:text-xs tracking-[0.18em] text-slate-200/90">
              <div>LOCK 160 / -54 / -33</div>
              <div className="text-[10px] text-slate-400">PRESS [J] TO SKIP TO 360° FREE-ROAM</div>
            </div>
          </div>
        </div>
      )}

      {/* Top Free-Roam Action Bar */}
      {!isCutscenePlaying && (
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2 z-20">
          <div className="pointer-events-auto rounded-xl border border-white/15 bg-[#050914]/92 px-3 py-2 text-left max-w-[350px]">
            <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.15em] uppercase text-[#7EB0FF]">
              <Orbit className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeRealm === 'surface' ? 'INSIDE EARTH · HOLE TO VOID' : `${selectedStation.code} · SHOOTING STAR 60FPS`}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-300 leading-snug">
              Drag 360° · Pan · Zoom · <strong className="text-white">WASD / Q / E</strong> Fly{' '}
              {activeRealm === 'surface' ? '(Fly down into Void!)' : 'Anywhere'}
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={triggerDeathRayCutscene}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-orange-500 hover:brightness-115 text-white text-xs font-extrabold tracking-wide inline-flex items-center gap-2 shadow-[0_0_28px_rgba(239,68,68,0.65)] transition-all"
            >
              <Flame className="w-4 h-4" />
              <span>
                {cutscenePhase === 'aftermath'
                  ? `Replay ${selectedStation.code} Cutscene`
                  : `FIRE ${selectedStation.code} SHOOTING STAR`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => applyCameraPreset(activeRealm === 'surface' ? 'overview' : 'surface')}
              className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                activeRealm === 'surface'
                  ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                  : 'border-sky-400/50 bg-[#050914]/92 hover:bg-sky-500/20 text-sky-200'
              }`}
              title="Jump between Orbital Space and Inside Earth (Hole to Void)"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{activeRealm === 'surface' ? 'Back to Space' : 'Go Inside Earth'}</span>
            </button>

            {cutscenePhase === 'aftermath' && (
              <button
                type="button"
                onClick={resetEarthAndFleet}
                className="h-10 px-3 rounded-xl border border-emerald-400/50 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleSoundMute}
              className="h-10 w-10 rounded-xl border border-white/15 bg-[#050914]/92 hover:border-white/35 text-white inline-flex items-center justify-center transition-colors"
              title={soundMuted ? 'Unmute Cinema Audio' : 'Mute Cinema Audio'}
              aria-label={soundMuted ? 'Unmute Cinema Audio' : 'Mute Cinema Audio'}
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-rose-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowFlightPad((v) => !v)}
              className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                showFlightPad
                  ? 'border-[#2E7BFF] bg-[#2E7BFF]/25 text-white'
                  : 'border-white/15 bg-[#050914]/92 text-slate-200 hover:border-white/35'
              }`}
              title="Toggle On-Screen Free-Flight Pad"
            >
              <Move className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Fly</span>
            </button>

            {onToggleFullScreen && !fullScreen && (
              <button
                type="button"
                onClick={onToggleFullScreen}
                className="h-10 px-3 rounded-xl border border-white/15 bg-[#050914]/92 hover:border-[#6272FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                title="Expand to Full-Screen 3D Space"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#7EB0FF]" />
                <span className="hidden sm:inline">Full-Screen</span>
              </button>
            )}

            {fullScreen && onCloseFullScreen && (
              <button
                type="button"
                onClick={onCloseFullScreen}
                className="h-10 px-3 rounded-xl border border-white/15 bg-[#050914]/95 hover:border-rose-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                aria-label="Exit Full-Screen 3D Space"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Optional On-Screen Touch/Mouse Free-Flight D-Pad */}
      {showFlightPad && !isCutscenePlaying && (
        <div className="pointer-events-auto absolute right-3.5 top-16 z-20 rounded-2xl border border-white/15 bg-[#050914]/94 p-2.5 text-white shadow-2xl">
          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400 text-center mb-1.5">
            Hold to Fly
          </div>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onPointerDown={() => setFlightKey('up', true)}
              onPointerUp={() => setFlightKey('up', false)}
              onPointerLeave={() => setFlightKey('up', false)}
              className="h-8 w-8 rounded-lg bg-white/10 hover:bg-[#2E7BFF]/40 text-[10px] font-bold flex items-center justify-center"
            >
              UP
            </button>
            <button
              type="button"
              onPointerDown={() => setFlightKey('forward', true)}
              onPointerUp={() => setFlightKey('forward', false)}
              onPointerLeave={() => setFlightKey('forward', false)}
              className="h-8 w-8 rounded-lg bg-[#2E7BFF]/30 hover:bg-[#2E7BFF]/60 flex items-center justify-center"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setFlightKey('down', true)}
              onPointerUp={() => setFlightKey('down', false)}
              onPointerLeave={() => setFlightKey('down', false)}
              className="h-8 w-8 rounded-lg bg-white/10 hover:bg-[#2E7BFF]/40 text-[10px] font-bold flex items-center justify-center"
            >
              DN
            </button>
            <button
              type="button"
              onPointerDown={() => setFlightKey('left', true)}
              onPointerUp={() => setFlightKey('left', false)}
              onPointerLeave={() => setFlightKey('left', false)}
              className="h-8 w-8 rounded-lg bg-[#2E7BFF]/30 hover:bg-[#2E7BFF]/60 flex items-center justify-center"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setFlightKey('backward', true)}
              onPointerUp={() => setFlightKey('backward', false)}
              onPointerLeave={() => setFlightKey('backward', false)}
              className="h-8 w-8 rounded-lg bg-[#2E7BFF]/30 hover:bg-[#2E7BFF]/60 flex items-center justify-center"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setFlightKey('right', true)}
              onPointerUp={() => setFlightKey('right', false)}
              onPointerLeave={() => setFlightKey('right', false)}
              className="h-8 w-8 rounded-lg bg-[#2E7BFF]/30 hover:bg-[#2E7BFF]/60 flex items-center justify-center"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Command Dock with FULL SS-01 → SS-07 STATION SWITCHER! */}
      {!isCutscenePlaying && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(940px,96%)] z-20 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setControlsCollapsed((v) => !v)}
            className="pointer-events-auto mb-1.5 h-8 px-3.5 rounded-t-xl rounded-b-lg border border-white/15 bg-[#050914]/95 hover:border-[#6272FF] text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            {controlsCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{controlsCollapsed ? 'Show SS-01 — SS-07 & Controls' : 'Hide Controls'}</span>
          </button>

          {!controlsCollapsed && (
            <div className="pointer-events-auto w-full rounded-2xl border border-white/15 bg-[#050914]/95 p-3 sm:p-3.5 text-white shadow-2xl space-y-2.5">
              {/* DEDICATED SS-01 THROUGH SS-07 STATION SWITCHER BAR! */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400 mr-1">
                    Station:
                  </span>
                  {FLEET_STATIONS.map((st) => {
                    const active = selectedStation.code === st.code;
                    return (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => selectFleetStation(st)}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-mono font-bold transition-all inline-flex items-center gap-1.5 ${
                          active
                            ? 'text-white shadow-md'
                            : 'border-white/15 bg-white/5 text-slate-300 hover:border-white/35 hover:text-white'
                        }`}
                        style={
                          active
                            ? {
                                borderColor: st.accentCss,
                                backgroundColor: `${st.accentCss}33`,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: st.accentCss }}
                        />
                        <span>{st.code}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={triggerDeathRayCutscene}
                  className="h-7 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Fire {selectedStation.code} → Void Cutscene</span>
                </button>
              </div>

              {/* Active Station Info + Launch AI Action */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-white/10">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                    style={{ backgroundColor: selectedStation.accentCss }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                      <span>{selectedStation.title}</span>
                      {hoveredStationId && hoveredStationId !== selectedStation.id && (
                        <span className="text-[11px] font-medium text-[#7EB0FF]">
                          · Click station to switch
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-300 truncate sm:whitespace-normal">
                      {selectedStation.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onLaunchFeature({
                      action: selectedStation.action,
                      mode: selectedStation.mode,
                      prompt: selectedStation.prompt,
                    })
                  }
                  className="min-h-[36px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{selectedStation.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Camera & Realm Presets (Space, Galaxy, Fleet, Inside Earth -> Void!) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((camId) => (
                    <button
                      key={camId}
                      type="button"
                      onClick={() => applyCameraPreset(camId)}
                      className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                        cameraPreset === camId
                          ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:border-white/35'
                      }`}
                    >
                      {CAMERA_PRESETS[camId].label}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] text-slate-400">
                  Switch <strong className="text-slate-200">SS-01..SS-07</strong> above or click{' '}
                  <strong className="text-sky-300">Inside Earth → Void</strong>
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
