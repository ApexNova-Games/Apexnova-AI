import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  Maximize2,
  Minimize2,
  Orbit,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { AIModeId } from '../types/apex';

export interface Website3DShowcaseProps {
  isDark: boolean;
  fullScreen?: boolean;
  onToggleFullScreen?: () => void;
  onCloseFullScreen?: () => void;
  onLaunchFeature: (opts: {
    action: 'ai' | 'creator' | 'multiplayer' | 'contact';
    mode?: AIModeId;
    prompt?: string;
  }) => void;
}

type FinishPresetId = 'nebula' | 'obsidianGold' | 'emerald' | 'solarNova';
type CameraPresetId = 'hero' | 'closeup' | 'top' | 'dramatic';

interface SatelliteSpec {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  colorHex: number;
  accentCss: string;
  orbitRadius: number;
  orbitSpeed: number;
  orbitHeight: number;
  phase: number;
  action: 'ai' | 'creator' | 'multiplayer' | 'contact';
  mode?: AIModeId;
  prompt?: string;
}

const SATELLITES: SatelliteSpec[] = [
  {
    id: 'max2',
    title: 'ApexNova Max 2 Engine',
    subtitle: 'Flagship multi-step reasoning, code architecture & sub-second streaming.',
    ctaLabel: 'Launch Max 2 AI',
    colorHex: 0x2e7bff,
    accentCss: '#2E7BFF',
    orbitRadius: 3.1,
    orbitSpeed: 0.34,
    orbitHeight: 0.55,
    phase: 0,
    action: 'ai',
    mode: 'thinking',
    prompt: 'Design a futuristic full-stack architecture for a real-time multiplayer AI platform.',
  },
  {
    id: 'gameforge',
    title: 'GameForge 3D & HTML5',
    subtitle: 'Generate playable 60fps games & interactive web apps from a single prompt.',
    ctaLabel: 'Open GameForge',
    colorHex: 0x7c5cff,
    accentCss: '#7C5CFF',
    orbitRadius: 3.35,
    orbitSpeed: 0.28,
    orbitHeight: -0.35,
    phase: (Math.PI * 2) / 6,
    action: 'ai',
    mode: 'coding',
    prompt:
      'Build a smooth 60fps single-file HTML5 neon 3D-perspective starfighter arcade game with particle explosions and high-score tracking.',
  },
  {
    id: 'studio',
    title: 'ApexNova Creator Studio',
    subtitle: 'Launch infinite channels, publish videos, games & earn follower trophies.',
    ctaLabel: 'Enter Creator Studio',
    colorHex: 0xec4899,
    accentCss: '#EC4899',
    orbitRadius: 3.2,
    orbitSpeed: 0.31,
    orbitHeight: 0.72,
    phase: ((Math.PI * 2) / 6) * 2,
    action: 'creator',
  },
  {
    id: 'research',
    title: 'Live Grounded Research',
    subtitle: 'Real-time web search, verified citations, and structured dossiers.',
    ctaLabel: 'Run Live Research',
    colorHex: 0x06b6d4,
    accentCss: '#06B6D4',
    orbitRadius: 3.45,
    orbitSpeed: 0.25,
    orbitHeight: -0.5,
    phase: ((Math.PI * 2) / 6) * 3,
    action: 'ai',
    mode: 'research',
    prompt: 'Summarize the latest breakthroughs in quantum computing and fusion energy with verified sources.',
  },
  {
    id: 'multiplayer',
    title: 'Multiplayer & Live Calls',
    subtitle: 'Unique @usernames, WebRTC voice/video rooms, stories & @apex co-host.',
    ctaLabel: 'Open Multiplayer Hub',
    colorHex: 0x10b981,
    accentCss: '#10B981',
    orbitRadius: 3.15,
    orbitSpeed: 0.33,
    orbitHeight: 0.3,
    phase: ((Math.PI * 2) / 6) * 4,
    action: 'multiplayer',
  },
  {
    id: 'offline',
    title: 'Offline Edge Intelligence',
    subtitle: 'Works with zero Wi-Fi: math solver, unit converter, coding blueprints & arcade.',
    ctaLabel: 'Try Offline Workspace',
    colorHex: 0xf59e0b,
    accentCss: '#F59E0B',
    orbitRadius: 3.3,
    orbitSpeed: 0.29,
    orbitHeight: -0.15,
    phase: ((Math.PI * 2) / 6) * 5,
    action: 'ai',
    mode: 'instant',
    prompt: 'Calculate (25 * 4) + sqrt(144) and convert 100 km to miles',
  },
];

const FINISH_PRESETS: Record<
  FinishPresetId,
  {
    label: string;
    swatch: string;
    bgHex: number;
    coreColor: number;
    coreEmissive: number;
    metalColor: number;
    ringPrimary: number;
    ringSecondary: number;
    rimLight: number;
  }
> = {
  nebula: {
    label: 'Nebula Cobalt',
    swatch: '#4F7BFF',
    bgHex: 0x050916,
    coreColor: 0x3b82f6,
    coreEmissive: 0x2e7bff,
    metalColor: 0x9ab2d9,
    ringPrimary: 0x7c5cff,
    ringSecondary: 0xec4899,
    rimLight: 0x9333ea,
  },
  obsidianGold: {
    label: 'Obsidian Gold',
    swatch: '#E5B24C',
    bgHex: 0x07080d,
    coreColor: 0xf59e0b,
    coreEmissive: 0xd97706,
    metalColor: 0xd9b36c,
    ringPrimary: 0xfbbf24,
    ringSecondary: 0x38bdf8,
    rimLight: 0xf59e0b,
  },
  emerald: {
    label: 'Cyber Emerald',
    swatch: '#10B981',
    bgHex: 0x041012,
    coreColor: 0x10b981,
    coreEmissive: 0x059669,
    metalColor: 0x89d6c2,
    ringPrimary: 0x06b6d4,
    ringSecondary: 0x34d399,
    rimLight: 0x06b6d4,
  },
  solarNova: {
    label: 'Solar Nova',
    swatch: '#EC4899',
    bgHex: 0x0e0617,
    coreColor: 0xec4899,
    coreEmissive: 0xdb2777,
    metalColor: 0xd4a6e8,
    ringPrimary: 0xf97316,
    ringSecondary: 0x8b5cf6,
    rimLight: 0xf43f5e,
  },
};

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { label: 'Hero Orbit', pos: [0, 2.3, 8.2], target: [0, 0.1, 0] },
  closeup: { label: 'Core Zoom', pos: [2.2, 1.15, 3.8], target: [0, 0.25, 0] },
  top: { label: 'Orbital Map', pos: [0.1, 8.6, 2.4], target: [0, 0, 0] },
  dramatic: { label: 'Low Angle', pos: [-5.8, -0.7, 5.2], target: [0, 0.5, 0] },
};

// Reusable module-scoped math helpers (Zero GC inside animation loop)
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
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

function createStageGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, size / 2);
    grad.addColorStop(0, 'rgba(46, 123, 255, 0.42)');
    grad.addColorStop(0.42, 'rgba(124, 92, 255, 0.18)');
    grad.addColorStop(0.85, 'rgba(15, 23, 42, 0.08)');
    grad.addColorStop(1, 'rgba(5, 9, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Concentric precision telemetry rings
    ctx.strokeStyle = 'rgba(130, 178, 255, 0.35)';
    ctx.lineWidth = 1.5;
    for (const r of [64, 120, 178, 232]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radial tick marks
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const inner = i % 3 === 0 ? 112 : 168;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * 234, cy + Math.sin(a) * 234);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const Website3DShowcase: React.FC<Website3DShowcaseProps> = ({
  fullScreen = false,
  onToggleFullScreen,
  onCloseFullScreen,
  onLaunchFeature,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [explodeTarget, setExplodeTarget] = useState(0);
  const [finishPreset, setFinishPreset] = useState<FinishPresetId>('nebula');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [autoSpin, setAutoSpin] = useState(true);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [selectedSatellite, setSelectedSatellite] = useState<SatelliteSpec>(SATELLITES[0]);
  const [hoveredSatelliteId, setHoveredSatelliteId] = useState<string | null>(null);

  // Refs synced into the WebGL loop without tearing down the renderer
  const stateRef = useRef({
    explodeTarget: 0,
    finishPreset: 'nebula' as FinishPresetId,
    autoSpin: true,
    cameraTransition: null as { pos: THREE.Vector3; target: THREE.Vector3 } | null,
    selectedSatId: SATELLITES[0].id,
  });

  useEffect(() => {
    stateRef.current.explodeTarget = explodeTarget;
  }, [explodeTarget]);

  useEffect(() => {
    stateRef.current.finishPreset = finishPreset;
  }, [finishPreset]);

  useEffect(() => {
    stateRef.current.autoSpin = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    stateRef.current.selectedSatId = selectedSatellite.id;
  }, [selectedSatellite]);

  const applyCameraPreset = (presetId: CameraPresetId) => {
    setCameraPreset(presetId);
    const p = CAMERA_PRESETS[presetId];
    stateRef.current.cameraTransition = {
      pos: new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]),
      target: new THREE.Vector3(p.target[0], p.target[1], p.target[2]),
    };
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
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initWidth = Math.max(mountEl.clientWidth, 320);
    const initHeight = Math.max(mountEl.clientHeight, 320);
    renderer.setSize(initWidth, initHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialTheme = FINISH_PRESETS[stateRef.current.finishPreset];
    scene.background = new THREE.Color(initialTheme.bgHex);
    scene.fog = new THREE.FogExp2(initialTheme.bgHex, 0.042);

    // Studio RoomEnvironment reflection map (always generated)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, initWidth / initHeight, 0.1, 100);
    camera.position.set(0, 2.3, 8.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 13.5;
    controls.maxPolarAngle = Math.PI * 0.78;
    controls.target.set(0, 0.1, 0);
    controls.addEventListener('start', () => {
      stateRef.current.cameraTransition = null;
    });

    // Balanced 3-point warm/cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x0b1024, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1de, 2.4);
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 25;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(initialTheme.rimLight, 14, 18, 1.5);
    rimLight.position.set(-4.5, 2.5, -4.5);
    scene.add(rimLight);

    const accentLight = new THREE.PointLight(0x2e7bff, 10, 16, 1.6);
    accentLight.position.set(4.2, -1.2, 3.8);
    scene.add(accentLight);

    // Track disposable resources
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

    // =========================================================================
    // 1. GROUNDED ARCHITECTURAL STAGE PEDESTAL (Bottom-Center Pivoted)
    // =========================================================================
    const stageGroup = new THREE.Group();
    stageGroup.position.set(0, -2.35, 0);
    scene.add(stageGroup);

    const pedestalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0c1428,
        metalness: 0.72,
        roughness: 0.34,
      })
    );
    const pedestalBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.65, 0.24, 48)), pedestalMat);
    pedestalBase.position.y = 0.12;
    pedestalBase.receiveShadow = !isSoftwareGl;
    stageGroup.add(pedestalBase);

    const collarMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialTheme.metalColor,
        metalness: 0.92,
        roughness: 0.18,
        anisotropy: 0.8,
        clearcoat: 0.5,
      })
    );
    const pedestalCollar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.22, 0.045, 16, 72)), collarMat);
    pedestalCollar.rotation.x = Math.PI / 2;
    pedestalCollar.position.y = 0.25;
    stageGroup.add(pedestalCollar);

    const stageGridTex = createStageGridTexture(renderer.capabilities.getMaxAnisotropy());
    textures.push(stageGridTex);
    const stageGridMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: stageGridTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const stageGrid = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.8, 6.8)), stageGridMat);
    stageGrid.rotation.x = -Math.PI / 2;
    stageGrid.position.y = 0.27;
    stageGroup.add(stageGrid);

    const shadowTex = createContactShadowTexture();
    textures.push(shadowTex);
    const contactShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    const contactShadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.6, 4.6)), contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.29;
    stageGroup.add(contactShadow);

    // =========================================================================
    // 2. COMPOSITE 12-PART APEXNOVA QUANTUM CORE (Hero Group)
    // =========================================================================
    const heroGroup = new THREE.Group();
    heroGroup.position.set(0, 0.15, 0);
    scene.add(heroGroup);

    // Part 1: Inner Glowing Optical Crystal Nucleus
    const coreMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialTheme.coreColor,
        emissive: initialTheme.coreEmissive,
        emissiveIntensity: 0.95,
        metalness: 0.15,
        roughness: 0.08,
        clearcoat: 1.0,
        iridescence: 0.9,
        iridescenceIOR: 1.4,
      })
    );
    const innerCore = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.86, 1)), coreMat);
    innerCore.castShadow = !isSoftwareGl;
    heroGroup.add(innerCore);

    // Part 2: Outer Optical Glass Containment Shell (No extra transmission pass on software GL)
    const glassShellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        metalness: 0.05,
        roughness: 0.06,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.28 : 0.82,
        ior: 1.55,
        thickness: 0.9,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const glassShell = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.18, 0)), glassShellMat);
    glassShell.renderOrder = 4;
    heroGroup.add(glassShell);

    // Part 3 & 4: North & South Machined Titanium Polar Caps (Explodable vertically)
    const polarCapGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.68, 0.26, 8));
    const northCap = new THREE.Mesh(polarCapGeo, collarMat);
    northCap.position.y = 1.18;
    northCap.castShadow = !isSoftwareGl;
    heroGroup.add(northCap);

    const southCap = new THREE.Mesh(polarCapGeo, collarMat);
    southCap.rotation.z = Math.PI;
    southCap.position.y = -1.18;
    southCap.castShadow = !isSoftwareGl;
    heroGroup.add(southCap);

    // Part 5: Brushed Dark Carbon Equatorial Armour Segments (4 beveled struts around core)
    const armorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16213d,
        metalness: 0.55,
        roughness: 0.48,
      })
    );
    const armorGroup = new THREE.Group();
    heroGroup.add(armorGroup);
    const armorFinGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.92, 0.34));
    const armorFins: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(armorFinGeo, armorMat);
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      fin.position.set(Math.cos(angle) * 1.24, 0, Math.sin(angle) * 1.24);
      fin.rotation.y = -angle;
      fin.userData.baseAngle = angle;
      armorGroup.add(fin);
      armorFins.push(fin);
    }

    // Parts 6, 7, 8: Three Counter-Rotating Precision Gyroscope Rings
    const ringPrimaryMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialTheme.ringPrimary,
        emissive: initialTheme.ringPrimary,
        emissiveIntensity: 0.45,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 0.8,
      })
    );
    const ringSecondaryMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: initialTheme.ringSecondary,
        emissive: initialTheme.ringSecondary,
        emissiveIntensity: 0.4,
        metalness: 0.85,
        roughness: 0.2,
        clearcoat: 0.8,
      })
    );

    const gyroOuter = new THREE.Group();
    const ring1Mesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.95, 0.055, 18, 96)), ringPrimaryMat);
    const ring1Trim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.04, 0.018, 12, 96)), collarMat);
    gyroOuter.add(ring1Mesh, ring1Trim);
    heroGroup.add(gyroOuter);

    const gyroMid = new THREE.Group();
    const ring2Mesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.62, 0.045, 16, 84)), ringSecondaryMat);
    gyroMid.rotation.x = Math.PI / 3;
    gyroMid.add(ring2Mesh);
    heroGroup.add(gyroMid);

    const gyroInner = new THREE.Group();
    const ring3Mesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.36, 0.032, 14, 72)), collarMat);
    gyroInner.rotation.y = Math.PI / 4;
    gyroInner.rotation.x = -Math.PI / 4;
    gyroInner.add(ring3Mesh);
    heroGroup.add(gyroInner);

    // Part 9: Instanced Energy Nodes mounted on outer gyroscope ring (16 nodes)
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
    const nodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x60a5fa,
        emissiveIntensity: 0.85,
        metalness: 0.3,
        roughness: 0.2,
      })
    );
    const ringNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, 16);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      _tmpObj.position.set(Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0);
      _tmpObj.rotation.set(0, 0, a);
      _tmpObj.scale.setScalar(i % 2 === 0 ? 1.15 : 0.82);
      _tmpObj.updateMatrix();
      ringNodes.setMatrixAt(i, _tmpObj.matrix);
    }
    ringNodes.instanceMatrix.needsUpdate = true;
    ringNodes.computeBoundingSphere();
    gyroOuter.add(ringNodes);

    // =========================================================================
    // 3. SIX CLICKABLE MULTI-PART ORBITING CAPABILITY SATELLITES
    // =========================================================================
    const satGroups: Array<{
      spec: SatelliteSpec;
      group: THREE.Group;
      core: THREE.Mesh;
      ring: THREE.Mesh;
      hitProxy: THREE.Mesh;
    }> = [];
    const hitProxies: THREE.Object3D[] = [];

    const satCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
    const satRingGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.028, 12, 42));
    const satCapGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.14, 0.14, 6));
    const hitProxyGeo = trackGeo(new THREE.SphereGeometry(0.56, 12, 12));
    const hitProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

    for (const spec of SATELLITES) {
      const group = new THREE.Group();
      const satMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: spec.colorHex,
          emissive: spec.colorHex,
          emissiveIntensity: 0.65,
          metalness: 0.3,
          roughness: 0.15,
          clearcoat: 1.0,
        })
      );
      const core = new THREE.Mesh(satCoreGeo, satMat);
      core.castShadow = !isSoftwareGl;

      const ring = new THREE.Mesh(satRingGeo, collarMat);
      ring.rotation.x = Math.PI / 2.2;

      const topPin = new THREE.Mesh(satCapGeo, collarMat);
      topPin.position.y = 0.32;

      const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
      hitProxy.userData.satId = spec.id;
      hitProxy.layers.set(1);

      group.add(core, ring, topPin, hitProxy);
      scene.add(group);
      satGroups.push({ spec, group, core, ring, hitProxy });
      hitProxies.push(hitProxy);
    }

    // =========================================================================
    // 4. INSTANCED 180-STAR NEURAL PARTICLE CLOUD (Zero GC + Color Variety)
    // =========================================================================
    const STAR_COUNT = 180;
    const starGeo = trackGeo(new THREE.OctahedronGeometry(0.048, 0));
    const starMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    const starsMesh = new THREE.InstancedMesh(starGeo, starMat, STAR_COUNT);
    const starData: Array<{ r: number; theta: number; y: number; speed: number; scale: number }> = [];
    const palette = [0x60a5fa, 0x818cf8, 0xc084fc, 0xf472b6, 0x38bdf8];

    for (let i = 0; i < STAR_COUNT; i++) {
      const r = 4.2 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 6.5;
      const speed = 0.04 + Math.random() * 0.09;
      const scale = 0.65 + Math.random() * 1.15;
      starData.push({ r, theta, y, speed, scale });

      _tmpObj.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
      _tmpObj.scale.setScalar(scale);
      _tmpObj.updateMatrix();
      starsMesh.setMatrixAt(i, _tmpObj.matrix);
      _tmpColor.setHex(palette[i % palette.length]);
      starsMesh.setColorAt(i, _tmpColor);
    }
    starsMesh.instanceMatrix.needsUpdate = true;
    if (starsMesh.instanceColor) starsMesh.instanceColor.needsUpdate = true;
    starsMesh.frustumCulled = false;
    scene.add(starsMesh);

    // Pre-warm shaders once on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // 5. THROTTLED RAYCASTING FOR HOVER & CLICK ON 3D SATELLITES
    // =========================================================================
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
      const now = performance.now();
      if (now - lastHoverTime < 45) return;
      lastHoverTime = now;
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const satId = String(hits[0].object.userData.satId || '');
        renderer.domElement.style.cursor = 'pointer';
        setHoveredSatelliteId(satId);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredSatelliteId(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return; // user was orbiting, not clicking
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const satId = String(hits[0].object.userData.satId || '');
        const found = satGroups.find((s) => s.spec.id === satId);
        if (found) {
          setSelectedSatellite(found.spec);
          // Smoothly focus camera slightly toward clicked satellite
          const p = found.group.position;
          stateRef.current.cameraTransition = {
            pos: new THREE.Vector3(p.x * 1.85, Math.max(0.8, p.y + 1.5), p.z * 1.85 + 2.4),
            target: new THREE.Vector3(p.x * 0.45, p.y * 0.45, p.z * 0.45),
          };
        }
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Responsive ResizeObserver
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
    // 6. SILKY ANIMATION LOOP (Software-WebGL Safe FenceSync + GPU 60fps)
    // =========================================================================
    let frameId = 0;
    let disposed = false;
    let currentExplode = 0;
    let appliedFinish: FinishPresetId = stateRef.current.finishPreset;
    const clock = new THREE.Clock();
    let elapsedTotal = 0;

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
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 8);
          return;
        }
      } catch {
        // Fallback timeout
      }
      frameId = window.setTimeout(cb, 100);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      elapsedTotal += dt;

      // Apply Finish Preset dynamically when toggled
      if (appliedFinish !== stateRef.current.finishPreset) {
        appliedFinish = stateRef.current.finishPreset;
        const theme = FINISH_PRESETS[appliedFinish];
        (scene.background as THREE.Color).setHex(theme.bgHex);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(theme.bgHex);
        }
        coreMat.color.setHex(theme.coreColor);
        coreMat.emissive.setHex(theme.coreEmissive);
        collarMat.color.setHex(theme.metalColor);
        ringPrimaryMat.color.setHex(theme.ringPrimary);
        ringPrimaryMat.emissive.setHex(theme.ringPrimary);
        ringSecondaryMat.color.setHex(theme.ringSecondary);
        ringSecondaryMat.emissive.setHex(theme.ringSecondary);
        rimLight.color.setHex(theme.rimLight);
      }

      // Smoothly damp Exploded View separation
      currentExplode = THREE.MathUtils.damp(currentExplode, stateRef.current.explodeTarget, 5.5, dt);

      // Core floating & breathing
      heroGroup.position.y = 0.18 + Math.sin(elapsedTotal * 1.4) * 0.14;
      const spinMult = stateRef.current.autoSpin ? 1 : 0.12;

      innerCore.rotation.y += dt * 0.55 * spinMult;
      innerCore.rotation.x += dt * 0.25 * spinMult;
      coreMat.emissiveIntensity = 0.8 + Math.sin(elapsedTotal * 2.2) * 0.28;

      glassShell.rotation.y -= dt * 0.24 * spinMult;
      glassShell.scale.setScalar(1 + currentExplode * 0.35);

      northCap.position.y = 1.18 + currentExplode * 1.25;
      southCap.position.y = -1.18 - currentExplode * 1.25;
      northCap.rotation.y += dt * 0.3 * spinMult;
      southCap.rotation.y -= dt * 0.3 * spinMult;

      for (const fin of armorFins) {
        const a = fin.userData.baseAngle as number;
        const radius = 1.24 + currentExplode * 0.95;
        fin.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      }
      armorGroup.rotation.y += dt * 0.22 * spinMult;

      gyroOuter.rotation.x = Math.sin(elapsedTotal * 0.45) * 0.42;
      gyroOuter.rotation.y += dt * 0.42 * spinMult;
      gyroOuter.scale.setScalar(1 + currentExplode * 0.32);

      gyroMid.rotation.z += dt * 0.62 * spinMult;
      gyroMid.rotation.y -= dt * 0.35 * spinMult;
      gyroMid.scale.setScalar(1 + currentExplode * 0.22);

      gyroInner.rotation.x += dt * 0.78 * spinMult;
      gyroInner.scale.setScalar(1 + currentExplode * 0.14);

      stageGroup.position.y = -2.35 - currentExplode * 0.55;

      // Update orbiting clickable capability satellites
      for (const sat of satGroups) {
        const angle = sat.spec.phase + elapsedTotal * sat.spec.orbitSpeed * spinMult;
        const r = sat.spec.orbitRadius + currentExplode * 1.35;
        const y = sat.spec.orbitHeight + Math.sin(elapsedTotal * 1.6 + sat.spec.phase) * 0.22;
        sat.group.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        sat.core.rotation.y += dt * 1.1;
        sat.core.rotation.x += dt * 0.45;
        sat.ring.rotation.z += dt * 0.9;

        const isSelected = stateRef.current.selectedSatId === sat.spec.id;
        const targetScale = isSelected ? 1.34 : 1.0;
        const nextScale = THREE.MathUtils.damp(sat.group.scale.x, targetScale, 8, dt);
        sat.group.scale.setScalar(nextScale);
      }

      // Gently swirl starfield
      for (let i = 0; i < STAR_COUNT; i++) {
        const s = starData[i];
        const a = s.theta + elapsedTotal * s.speed * spinMult;
        _tmpObj.position.set(Math.cos(a) * s.r, s.y + Math.sin(elapsedTotal * 0.5 + i) * 0.18, Math.sin(a) * s.r);
        _tmpObj.rotation.set(a * 0.4, a * 0.7, 0);
        _tmpObj.scale.setScalar(s.scale);
        _tmpObj.updateMatrix();
        starsMesh.setMatrixAt(i, _tmpObj.matrix);
      }
      starsMesh.instanceMatrix.needsUpdate = true;

      // Smooth damped camera preset transitions
      const transition = stateRef.current.cameraTransition;
      if (transition) {
        _tmpVecA.copy(transition.pos);
        _tmpVecB.copy(transition.target);
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_tmpVecA, alpha);
        controls.target.lerp(_tmpVecB, alpha);
        if (camera.position.distanceTo(_tmpVecA) < 0.04 && controls.target.distanceTo(_tmpVecB) < 0.04) {
          stateRef.current.cameraTransition = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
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
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full aspect-[16/9] rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-gradient-to-br from-[#071024] via-[#101C3D] to-[#1A1038] flex flex-col items-center justify-center p-8 text-center text-white">
        <Orbit className="w-10 h-10 text-[#60A5FA]" />
        <div className="mt-3 font-display text-lg font-bold">APEXNOVA 3D Universe</div>
        <p className="mt-1 text-xs text-slate-300 max-w-sm">
          Hardware 3D WebGL is unavailable on this browser. Click below to launch the APEXNOVA AI workspace directly.
        </p>
        <button
          type="button"
          onClick={() => onLaunchFeature({ action: 'ai' })}
          className="mt-4 min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-2"
        >
          <span>Open APEXNOVA AI</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={
        fullScreen
          ? 'fixed inset-0 z-50 bg-[#050916] flex flex-col select-none'
          : 'relative w-full h-[460px] sm:h-[560px] rounded-2xl overflow-hidden border border-indigo-500/35 bg-[#050916] shadow-[0_24px_80px_rgba(46,123,255,0.22)] select-none'
      }
    >
      {/* Dedicated Isolated WebGL Canvas Mount */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Minimal Top-Left Spec Badge (Zero viewport occlusion) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 flex items-start justify-between gap-2 z-10">
        <div className="pointer-events-auto rounded-xl border border-white/15 bg-[#070D1F]/90 px-3.5 py-2 text-left max-w-[300px]">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] uppercase text-[#7EB0FF]">
            <Orbit className="w-3.5 h-3.5 shrink-0" />
            <span>Interactive 3D Core</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300 leading-snug">
            Drag to orbit · Scroll to zoom · Click any orbiting sphere to inspect &amp; launch
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {onToggleFullScreen && !fullScreen && (
            <button
              type="button"
              onClick={onToggleFullScreen}
              className="h-10 px-3.5 rounded-xl border border-white/20 bg-[#070D1F]/90 hover:border-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              title="Expand to Full-Screen 3D World"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#68A2FF]" />
              <span className="hidden sm:inline">Full-Screen 3D</span>
            </button>
          )}
          {fullScreen && onCloseFullScreen && (
            <button
              type="button"
              onClick={onCloseFullScreen}
              className="h-10 px-3.5 rounded-xl border border-white/20 bg-[#070D1F]/95 hover:border-rose-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              aria-label="Exit Full-Screen 3D World"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit 3D</span>
              <X className="w-3.5 h-3.5 ml-0.5" />
            </button>
          )}
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Left/Right Side Occlusion, No backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(920px,95%)] z-10 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setControlsCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 h-8 px-3.5 rounded-t-xl rounded-b-lg border border-white/15 bg-[#080F24]/95 hover:border-[#2E7BFF] text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
        >
          {controlsCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{controlsCollapsed ? 'Show 3D Controls' : 'Hide Controls'}</span>
        </button>

        {!controlsCollapsed && (
          <div className="pointer-events-auto w-full rounded-2xl border border-white/15 bg-[#070E22]/95 p-3 sm:p-3.5 text-white shadow-2xl space-y-2.5">
            {/* Row 1: Active Selected 3D Satellite Inspector + Instant Launch CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-white/10">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                  style={{ backgroundColor: selectedSatellite.accentCss }}
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>{selectedSatellite.title}</span>
                    {hoveredSatelliteId && hoveredSatelliteId !== selectedSatellite.id && (
                      <span className="text-[11px] font-medium text-[#7EB0FF]">
                        · Click sphere to focus
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 truncate sm:whitespace-normal">
                    {selectedSatellite.subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onLaunchFeature({
                    action: selectedSatellite.action,
                    mode: selectedSatellite.mode,
                    prompt: selectedSatellite.prompt,
                  })
                }
                className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{selectedSatellite.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Row 2: Exploded Slider | Material Finishes | Camera Views | Spin Reset */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[11px]">
              {/* Exploded View Slider */}
              <label className="inline-flex items-center gap-2 min-w-[165px]">
                <Layers className="w-3.5 h-3.5 text-[#7EB0FF] shrink-0" />
                <span className="text-slate-300 font-medium whitespace-nowrap">
                  Explode {Math.round(explodeTarget * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={explodeTarget}
                  onChange={(e) => setExplodeTarget(Number(e.target.value))}
                  aria-label="Exploded 3D Core View"
                  className="w-24 accent-[#2E7BFF] cursor-pointer"
                />
              </label>

              {/* Material Finish Swatches */}
              <div className="flex items-center gap-1.5">
                {(Object.keys(FINISH_PRESETS) as FinishPresetId[]).map((key) => {
                  const preset = FINISH_PRESETS[key];
                  const active = finishPreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFinishPreset(key)}
                      className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                        active
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/25 text-white'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:border-white/35'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: preset.swatch }}
                      />
                      <span className="hidden md:inline">{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Camera Presets + Spin Toggle */}
              <div className="flex items-center gap-1 flex-wrap">
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((camId) => (
                  <button
                    key={camId}
                    type="button"
                    onClick={() => applyCameraPreset(camId)}
                    className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                      cameraPreset === camId
                        ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                        : 'border-white/15 bg-white/5 text-slate-300 hover:border-white/35'
                    }`}
                  >
                    {CAMERA_PRESETS[camId].label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAutoSpin((v) => !v)}
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                    autoSpin
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-300'
                  }`}
                  title="Toggle auto-rotation"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{autoSpin ? 'Spin On' : 'Paused'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
