import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ArrowRight, Eye, EyeOff, Layers, RotateCcw, Sparkles } from 'lucide-react';

export interface RobotEditionOption {
  id: 'neon' | 'obsidian' | 'crimson' | 'gold';
  label: string;
  swatchGradient: string;
  bgGradient: string;
  headlineColor: string;
  leftColor: string;
  midColor: string;
  rightColor: string;
  leftEyeHex: number;
  rightEyeHex: number;
  rimLeftHex: number;
  rimRightHex: number;
  metalness: number;
  roughness: number;
}

const EDITION_OPTIONS: RobotEditionOption[] = [
  {
    id: 'neon',
    label: 'Signature Neon',
    swatchGradient: 'linear-gradient(135deg, #00d2ff 0%, #7c3aed 52%, #ff2ae0 100%)',
    bgGradient:
      'radial-gradient(circle at 28% 42%, rgba(0, 148, 255, 0.34) 0%, rgba(16, 12, 42, 0.96) 44%, #04050c 100%), radial-gradient(circle at 74% 48%, rgba(236, 72, 153, 0.32) 0%, transparent 56%)',
    headlineColor: 'rgba(232, 240, 255, 0.94)',
    leftColor: '#00d4ff',
    midColor: '#6d3aff',
    rightColor: '#ff2ad4',
    leftEyeHex: 0x52f7ff,
    rightEyeHex: 0xffa8ff,
    rimLeftHex: 0x00d4ff,
    rimRightHex: 0xff2ad4,
    metalness: 0.38,
    roughness: 0.16,
  },
  {
    id: 'obsidian',
    label: 'Obsidian Stealth',
    swatchGradient: 'linear-gradient(135deg, #0f172a 0%, #334155 55%, #38bdf8 100%)',
    bgGradient: 'radial-gradient(circle at 50% 42%, #19243d 0%, #080c17 55%, #03050a 100%)',
    headlineColor: 'rgba(226, 232, 240, 0.92)',
    leftColor: '#1e293b',
    midColor: '#111827',
    rightColor: '#334155',
    leftEyeHex: 0x38bdf8,
    rightEyeHex: 0x818cf8,
    rimLeftHex: 0x38bdf8,
    rimRightHex: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.22,
  },
  {
    id: 'crimson',
    label: 'Crimson Overdrive',
    swatchGradient: 'linear-gradient(135deg, #f43f5e 0%, #be123c 55%, #fb923c 100%)',
    bgGradient: 'radial-gradient(circle at 50% 42%, #680d24 0%, #22050d 55%, #080205 100%)',
    headlineColor: 'rgba(255, 228, 235, 0.94)',
    leftColor: '#fb7185',
    midColor: '#be123c',
    rightColor: '#f97316',
    leftEyeHex: 0xfef08a,
    rightEyeHex: 0xfda4af,
    rimLeftHex: 0xfb7185,
    rimRightHex: 0xfb923c,
    metalness: 0.45,
    roughness: 0.18,
  },
  {
    id: 'gold',
    label: 'Solar Gold',
    swatchGradient: 'linear-gradient(135deg, #fde047 0%, #d97706 55%, #78350f 100%)',
    bgGradient: 'radial-gradient(circle at 50% 42%, #4a3312 0%, #191106 55%, #070502 100%)',
    headlineColor: 'rgba(254, 243, 199, 0.94)',
    leftColor: '#fde68a',
    midColor: '#d97706',
    rightColor: '#f59e0b',
    leftEyeHex: 0xfffbeb,
    rightEyeHex: 0xfde047,
    rimLeftHex: 0xfef08a,
    rimRightHex: 0xf59e0b,
    metalness: 0.88,
    roughness: 0.18,
  },
];

type CameraPresetId = 'hero' | 'angle' | 'closeup';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { label: 'Front Icon', pos: [0, 0.12, 6.4], target: [0, -0.05, 0] },
  angle: { label: 'Studio 3/4', pos: [2.4, 0.95, 5.5], target: [0, -0.05, 0] },
  closeup: { label: 'Visor Macro', pos: [-0.8, 0.55, 3.9], target: [0, 0.35, 0] },
};

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createGradientShellTexture(
  leftColor: string,
  midColor: string,
  rightColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Wrap gradient horizontally so left side of mascot is cyan-blue and right side is magenta-pink
    const grad = ctx.createLinearGradient(0, 64, 512, 448);
    grad.addColorStop(0.0, leftColor);
    grad.addColorStop(0.24, leftColor);
    grad.addColorStop(0.5, midColor);
    grad.addColorStop(0.76, rightColor);
    grad.addColorStop(1.0, rightColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle specular sheen band across top crown
    const sheen = ctx.createRadialGradient(200, 95, 20, 256, 120, 260);
    sheen.addColorStop(0, 'rgba(255,255,255,0.38)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Smooth rounded-rectangle THREE.Shape centered at (0, 0) */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

/** Exact Speech Bubble silhouette with bottom-left pointer tail matching the official ApexNova logo */
function createSpeechBubbleShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.45, hh * 0.48);

  // Start right of tail on bottom edge
  s.moveTo(-hw + 0.52, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh + 0.04, -hw + 0.16, -hh);
  // Iconic bottom-left angled pointer tail
  s.lineTo(-hw + 0.02, -hh - 0.34);
  s.quadraticCurveTo(-hw + 0.01, -hh - 0.4, 0.06 - hw + 0.06, -hh - 0.35);
  s.lineTo(-hw + 0.52, -hh);
  return s;
}

/** Crisp 4-pointed sparkle star silhouette (matches the logo's 4-point neon stars) */
function createFourPointStarShape(outerR: number, innerR: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Closed rounded-squircle 3D curve for the iconic neon app-icon frame */
function createSquircleCurve(halfSize: number, cornerRadius: number): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const s = halfSize;
  const r = cornerRadius;
  const pts: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3?]> = [
    [new THREE.Vector3(-s + r, s, 0), new THREE.Vector3(s - r, s, 0)],
    [new THREE.Vector3(s - r, s, 0), new THREE.Vector3(s, s - r, 0), new THREE.Vector3(s, s, 0)],
    [new THREE.Vector3(s, s - r, 0), new THREE.Vector3(s, -s + r, 0)],
    [new THREE.Vector3(s, -s + r, 0), new THREE.Vector3(s - r, -s, 0), new THREE.Vector3(s, -s, 0)],
    [new THREE.Vector3(s - r, -s, 0), new THREE.Vector3(-s + r, -s, 0)],
    [new THREE.Vector3(-s + r, -s, 0), new THREE.Vector3(-s, -s + r, 0), new THREE.Vector3(-s, -s, 0)],
    [new THREE.Vector3(-s, -s + r, 0), new THREE.Vector3(-s, s - r, 0)],
    [new THREE.Vector3(-s, s - r, 0), new THREE.Vector3(-s + r, s, 0), new THREE.Vector3(-s, s, 0)],
  ];
  for (const [p0, p1, ctrl] of pts) {
    if (ctrl) path.add(new THREE.QuadraticBezierCurve3(p0, ctrl, p1));
    else path.add(new THREE.LineCurve3(p0, p1));
  }
  return path;
}

export interface Apex3DProductStageProps {
  onOpen3DStudio?: () => void;
  onLaunchApp?: () => void;
  posterSrc?: string;
  fullBleed?: boolean;
  tagline?: string;
}

export const Apex3DProductStage: React.FC<Apex3DProductStageProps> = ({
  onOpen3DStudio,
  onLaunchApp,
  posterSrc,
  fullBleed = true,
  tagline,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const [editionId, setEditionId] = useState<RobotEditionOption['id']>('neon');
  const [explodeTarget, setExplodeTarget] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [hudExpanded, setHudExpanded] = useState<boolean>(true);
  const [webglReady, setWebglReady] = useState<boolean>(false);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);

  const activeEdition = EDITION_OPTIONS.find((e) => e.id === editionId) || EDITION_OPTIONS[0];

  const stateRef = useRef({
    edition: EDITION_OPTIONS[0],
    editionDirty: false,
    explode: 0,
    preset: 'hero' as CameraPresetId,
    presetDirty: false,
  });

  useEffect(() => {
    stateRef.current.edition = activeEdition;
    stateRef.current.editionDirty = true;
  }, [activeEdition]);

  useEffect(() => {
    stateRef.current.explode = explodeTarget;
  }, [explodeTarget]);

  const handleSelectPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    stateRef.current.preset = preset;
    stateRef.current.presetDirty = true;
  };

  const handleResetView = () => {
    setExplodeTarget(0);
    setCameraPreset('hero');
    stateRef.current.explode = 0;
    stateRef.current.preset = 'hero';
    stateRef.current.presetDirty = true;
  };

  useEffect(() => {
    const host = canvasHostRef.current;
    const container = stageRef.current;
    if (!host || !container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) {
        setWebglFailed(true);
        return;
      }
      const isSoftwareGl = detectSoftwareWebGL(probeGl);
      const loseExt = probeGl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(host.clientWidth || 1100, host.clientHeight || 680, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      if (!isSoftwareGl) {
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.cursor = 'grab';
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(
        36,
        (host.clientWidth || 1100) / Math.max(1, host.clientHeight || 680),
        0.1,
        80
      );
      camera.position.set(0, 0.12, 6.4);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.enableZoom = false; // Keep smooth vertical website scrolling
      controls.minPolarAngle = Math.PI * 0.2;
      controls.maxPolarAngle = Math.PI * 0.78;
      controls.rotateSpeed = 0.72;
      controls.target.set(0, -0.05, 0);

      let userInteracting = false;
      const onControlStart = () => {
        userInteracting = true;
        stateRef.current.presetDirty = false;
        if (renderer) renderer.domElement.style.cursor = 'grabbing';
      };
      const onControlEnd = () => {
        userInteracting = false;
        if (renderer) renderer.domElement.style.cursor = 'grab';
      };
      controls.addEventListener('start', onControlStart);
      controls.addEventListener('end', onControlEnd);

      // Studio Bi-Color Neon Rim + Softbox Key Lighting (exact ApexNova cyan-left / pink-right signature)
      const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0b0820, 0.78);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
      keyLight.position.set(0.5, 5.2, 5.8);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
      }
      scene.add(keyLight);

      const leftNeonLight = new THREE.PointLight(EDITION_OPTIONS[0].rimLeftHex, 6.5, 16, 1.6);
      leftNeonLight.position.set(-3.4, 0.8, 2.2);
      scene.add(leftNeonLight);

      const rightNeonLight = new THREE.PointLight(EDITION_OPTIONS[0].rimRightHex, 6.5, 16, 1.6);
      rightNeonLight.position.set(3.4, 0.6, 2.2);
      scene.add(rightNeonLight);

      const backRim = new THREE.DirectionalLight(0xc084fc, 1.8);
      backRim.position.set(0, 2.5, -5.2);
      scene.add(backRim);

      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softLeft = new THREE.RectAreaLight(0x38bdf8, 3.0, 3.2, 2.4);
        softLeft.position.set(-4.0, 1.5, 2.4);
        softLeft.lookAt(0, 0, 0);
        scene.add(softLeft);

        const softRight = new THREE.RectAreaLight(0xf472b6, 3.0, 3.2, 2.4);
        softRight.position.set(4.0, 1.2, 2.4);
        softRight.lookAt(0, 0, 0);
        scene.add(softRight);
      }

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      let gradientTex = createGradientShellTexture(
        EDITION_OPTIONS[0].leftColor,
        EDITION_OPTIONS[0].midColor,
        EDITION_OPTIONS[0].rightColor,
        maxAniso
      );
      const shadowTex = createContactShadowTexture();

      // PBR Materials calibrated for glossy neon mascot sculpture
      const mascotShellMat = new THREE.MeshPhysicalMaterial({
        map: gradientTex,
        emissiveMap: gradientTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.28,
        metalness: EDITION_OPTIONS[0].metalness,
        roughness: EDITION_OPTIONS[0].roughness,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });

      const earCollarMat = new THREE.MeshStandardMaterial({
        color: 0x16143a,
        metalness: 0.68,
        roughness: 0.36,
      });

      const leftEarDomeMat = new THREE.MeshPhysicalMaterial({
        color: 0x00c8ff,
        emissive: 0x0099ff,
        emissiveIntensity: 0.55,
        metalness: 0.35,
        roughness: 0.14,
        clearcoat: 1.0,
      });

      const rightEarDomeMat = new THREE.MeshPhysicalMaterial({
        color: 0xff2ad4,
        emissive: 0xd926a9,
        emissiveIntensity: 0.55,
        metalness: 0.35,
        roughness: 0.14,
        clearcoat: 1.0,
      });

      const visorGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0x050712,
        metalness: 0.18,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
      });

      const leftEyeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: EDITION_OPTIONS[0].leftEyeHex,
        emissiveIntensity: 2.4,
        roughness: 0.1,
        metalness: 0.05,
      });

      const rightEyeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: EDITION_OPTIONS[0].rightEyeHex,
        emissiveIntensity: 2.4,
        roughness: 0.1,
        metalness: 0.05,
      });

      const dotMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xf8fafc,
        emissiveIntensity: 1.65,
        roughness: 0.15,
      });

      const swooshMat = new THREE.MeshPhysicalMaterial({
        map: gradientTex,
        emissiveMap: gradientTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.62,
        metalness: 0.25,
        roughness: 0.14,
        clearcoat: 0.9,
      });

      const frameTubeMat = new THREE.MeshStandardMaterial({
        map: gradientTex,
        emissiveMap: gradientTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.85,
        metalness: 0.3,
        roughness: 0.15,
      });

      const frameBackGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0x090b1c,
        metalness: 0.2,
        roughness: 0.18,
        transparent: true,
        opacity: 0.34,
        clearcoat: 0.8,
      });

      const starCyanMat = new THREE.MeshStandardMaterial({
        color: 0xe0faff,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.9,
        roughness: 0.12,
      });

      const starPinkMat = new THREE.MeshStandardMaterial({
        color: 0xffe4fa,
        emissive: 0xf43fcb,
        emissiveIntensity: 1.9,
        roughness: 0.12,
      });

      // =========================================================================
      // EXACT 3D APEXNOVA NEON ROBOT LOGO SCULPTURE (Composite Multi-Part Group)
      // =========================================================================
      const mascotRoot = new THREE.Group();
      scene.add(mascotRoot);

      // --- SUB-GROUP A: ROBOT HEAD ASSEMBLY ---
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.38, 0);
      mascotRoot.add(headGroup);

      // 1. Sculpted Rounded Helmet Dome (rotated so horizontal gradient maps cleanly Left->Right!)
      const headGeo = new THREE.SphereGeometry(0.92, 56, 42);
      headGeo.scale(1.12, 0.92, 0.92);
      // Remap planar front-facing UVs so left=-X maps to U=0 (cyan) and right=+X maps to U=1 (pink)
      const headPos = headGeo.attributes.position;
      const headUv = headGeo.attributes.uv;
      for (let i = 0; i < headPos.count; i += 1) {
        const u = THREE.MathUtils.clamp((headPos.getX(i) + 1.05) / 2.1, 0, 1);
        const v = THREE.MathUtils.clamp((headPos.getY(i) + 0.9) / 1.8, 0, 1);
        headUv.setXY(i, u, v);
      }
      headUv.needsUpdate = true;
      const headMesh = new THREE.Mesh(headGeo, mascotShellMat);
      headMesh.castShadow = !isSoftwareGl;
      headGroup.add(headMesh);

      // 2. Piano-Black Rounded Visor Faceplate (beveled curved inset)
      const visorGroup = new THREE.Group();
      visorGroup.position.set(0, -0.02, 0.56);
      headGroup.add(visorGroup);

      const visorRimShape = createRoundedRectShape(1.56, 1.02, 0.42);
      const visorRimGeo = new THREE.ExtrudeGeometry(visorRimShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 5,
      });
      visorRimGeo.center();
      // Planar UV mapping for smooth cyan->pink gradient across the visor rim
      const vrPos = visorRimGeo.attributes.position;
      const vrUv = visorRimGeo.attributes.uv;
      for (let i = 0; i < vrPos.count; i += 1) {
        vrUv.setXY(
          i,
          THREE.MathUtils.clamp((vrPos.getX(i) + 0.9) / 1.8, 0, 1),
          THREE.MathUtils.clamp((vrPos.getY(i) + 0.65) / 1.3, 0, 1)
        );
      }
      vrUv.needsUpdate = true;
      const visorRimMesh = new THREE.Mesh(visorRimGeo, mascotShellMat);
      visorGroup.add(visorRimMesh);

      const visorScreenShape = createRoundedRectShape(1.42, 0.88, 0.36);
      const visorScreenGeo = new THREE.ExtrudeGeometry(visorScreenShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.055,
        bevelSize: 0.04,
        bevelSegments: 4,
      });
      visorScreenGeo.center();
      const visorScreenMesh = new THREE.Mesh(visorScreenGeo, visorGlassMat);
      visorScreenMesh.position.z = 0.095;
      visorGroup.add(visorScreenMesh);

      // 3. Iconic Happy Curved Glowing Arch Eyes (^ ^) inside Visor
      const eyesGroup = new THREE.Group();
      eyesGroup.position.set(0, 0.03, 0.225);
      visorGroup.add(eyesGroup);

      const eyeArchCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.21, -0.075, 0),
        new THREE.Vector3(0, 0.175, 0.03),
        new THREE.Vector3(0.21, -0.075, 0)
      );
      const eyeArchGeo = new THREE.TubeGeometry(eyeArchCurve, 28, 0.052, 16, false);

      const leftEyeMesh = new THREE.Mesh(eyeArchGeo, leftEyeMat);
      leftEyeMesh.position.set(-0.34, 0, 0);
      eyesGroup.add(leftEyeMesh);

      const rightEyeMesh = new THREE.Mesh(eyeArchGeo, rightEyeMat);
      rightEyeMesh.position.set(0.34, 0, 0);
      eyesGroup.add(rightEyeMesh);

      // Rounded end caps on both eyes for silky smooth pill tips
      const eyeCapGeo = new THREE.SphereGeometry(0.052, 14, 14);
      [
        { x: -0.34 - 0.21, mat: leftEyeMat },
        { x: -0.34 + 0.21, mat: leftEyeMat },
        { x: 0.34 - 0.21, mat: rightEyeMat },
        { x: 0.34 + 0.21, mat: rightEyeMat },
      ].forEach(({ x, mat }) => {
        const cap = new THREE.Mesh(eyeCapGeo, mat);
        cap.position.set(x, -0.075, 0);
        eyesGroup.add(cap);
      });

      // 4. Twin Rounded Side Ear-Pods (Headphone Pods with dark collar + glowing hemisphere)
      const leftEarGroup = new THREE.Group();
      leftEarGroup.position.set(-1.05, 0.0, 0.02);
      headGroup.add(leftEarGroup);

      const earCollarGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.16, 32);
      earCollarGeo.rotateZ(Math.PI / 2);
      const leftCollar = new THREE.Mesh(earCollarGeo, earCollarMat);
      leftEarGroup.add(leftCollar);

      const earDomeGeo = new THREE.SphereGeometry(0.33, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
      earDomeGeo.rotateZ(Math.PI / 2);
      const leftDome = new THREE.Mesh(earDomeGeo, leftEarDomeMat);
      leftDome.position.x = -0.04;
      leftEarGroup.add(leftDome);

      const rightEarGroup = new THREE.Group();
      rightEarGroup.position.set(1.05, 0.0, 0.02);
      headGroup.add(rightEarGroup);

      const rightCollar = new THREE.Mesh(earCollarGeo, earCollarMat);
      rightEarGroup.add(rightCollar);

      const rightDomeGeo = new THREE.SphereGeometry(0.33, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
      rightDomeGeo.rotateZ(-Math.PI / 2);
      const rightDome = new THREE.Mesh(rightDomeGeo, rightEarDomeMat);
      rightDome.position.x = 0.04;
      rightEarGroup.add(rightDome);

      // 5. Iconic Top Tapered Antenna + Glowing Orb Tip
      const antennaGroup = new THREE.Group();
      antennaGroup.position.set(0, 0.84, 0);
      headGroup.add(antennaGroup);

      const stemPts = [
        new THREE.Vector2(0.14, 0),
        new THREE.Vector2(0.085, 0.12),
        new THREE.Vector2(0.068, 0.3),
        new THREE.Vector2(0.09, 0.36),
      ];
      const stemGeo = new THREE.LatheGeometry(stemPts, 32);
      const stemPos = stemGeo.attributes.position;
      const stemUv = stemGeo.attributes.uv;
      for (let i = 0; i < stemPos.count; i += 1) {
        stemUv.setXY(i, THREE.MathUtils.clamp((stemPos.getX(i) + 0.16) / 0.32, 0, 1), 0.5);
      }
      stemUv.needsUpdate = true;
      const stemMesh = new THREE.Mesh(stemGeo, mascotShellMat);
      antennaGroup.add(stemMesh);

      const orbGeo = new THREE.SphereGeometry(0.225, 32, 24);
      const orbPos = orbGeo.attributes.position;
      const orbUv = orbGeo.attributes.uv;
      for (let i = 0; i < orbPos.count; i += 1) {
        orbUv.setXY(
          i,
          THREE.MathUtils.clamp((orbPos.getX(i) + 0.24) / 0.48, 0, 1),
          THREE.MathUtils.clamp((orbPos.getY(i) + 0.24) / 0.48, 0, 1)
        );
      }
      orbUv.needsUpdate = true;
      const orbMesh = new THREE.Mesh(orbGeo, mascotShellMat);
      orbMesh.position.y = 0.48;
      antennaGroup.add(orbMesh);

      // --- SUB-GROUP B: FLOATING 3D SPEECH BUBBLE BODY WITH TAIL & 3 TYPING DOTS ---
      const bubbleGroup = new THREE.Group();
      bubbleGroup.position.set(0, -0.94, 0.18);
      mascotRoot.add(bubbleGroup);

      const bubbleShape = createSpeechBubbleShape(2.14, 0.94, 0.42);
      const bubbleGeo = new THREE.ExtrudeGeometry(bubbleShape, {
        depth: 0.46,
        bevelEnabled: true,
        bevelThickness: 0.14,
        bevelSize: 0.1,
        bevelSegments: 6,
      });
      bubbleGeo.center();
      const bPos = bubbleGeo.attributes.position;
      const bUv = bubbleGeo.attributes.uv;
      for (let i = 0; i < bPos.count; i += 1) {
        bUv.setXY(
          i,
          THREE.MathUtils.clamp((bPos.getX(i) + 1.18) / 2.36, 0, 1),
          THREE.MathUtils.clamp((bPos.getY(i) + 0.65) / 1.3, 0, 1)
        );
      }
      bUv.needsUpdate = true;
      const bubbleMesh = new THREE.Mesh(bubbleGeo, mascotShellMat);
      bubbleMesh.castShadow = !isSoftwareGl;
      bubbleGroup.add(bubbleMesh);

      // 3 Crisp Glowing White Typing Dots (• • •) on the front of the speech bubble
      const dotGeo = new THREE.SphereGeometry(0.115, 24, 24);
      dotGeo.scale(1, 1, 0.55);
      const typingDots: THREE.Mesh[] = [-0.42, 0, 0.42].map((x) => {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(x, 0.11, 0.37);
        bubbleGroup.add(dot);
        return dot;
      });

      // --- SUB-GROUP C: SWEEPING 3D ORBITAL NEON SWOOSH RIBBON ---
      const swooshCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.35, -0.82, 0.35),
        new THREE.Vector3(-1.82, -0.34, -0.1),
        new THREE.Vector3(-1.42, 0.45, -0.55),
        new THREE.Vector3(0.0, 0.88, -0.78),
        new THREE.Vector3(1.52, 0.62, -0.35),
        new THREE.Vector3(1.88, 0.08, 0.12),
        new THREE.Vector3(1.22, -0.52, 0.25),
      ]);
      const swooshGeo = new THREE.TubeGeometry(swooshCurve, 64, 0.055, 14, false);
      const swPos = swooshGeo.attributes.position;
      const swUv = swooshGeo.attributes.uv;
      for (let i = 0; i < swPos.count; i += 1) {
        swUv.setXY(i, THREE.MathUtils.clamp((swPos.getX(i) + 1.95) / 3.9, 0, 1), 0.5);
      }
      swUv.needsUpdate = true;
      const swooshMesh = new THREE.Mesh(swooshGeo, swooshMat);
      mascotRoot.add(swooshMesh);

      // --- SUB-GROUP D: ICONIC ROUNDED SQUIRCLE NEON FRAME ---
      const frameGroup = new THREE.Group();
      frameGroup.position.set(0, -0.02, -0.72);
      mascotRoot.add(frameGroup);

      const squircleCurve = createSquircleCurve(2.08, 0.62);
      const frameGeo = new THREE.TubeGeometry(squircleCurve, 96, 0.042, 14, true);
      const fPos = frameGeo.attributes.position;
      const fUv = frameGeo.attributes.uv;
      for (let i = 0; i < fPos.count; i += 1) {
        fUv.setXY(i, THREE.MathUtils.clamp((fPos.getX(i) + 2.15) / 4.3, 0, 1), 0.5);
      }
      fUv.needsUpdate = true;
      const frameTubeMesh = new THREE.Mesh(frameGeo, frameTubeMat);
      frameGroup.add(frameTubeMesh);

      const backPlateShape = createRoundedRectShape(4.06, 4.06, 0.62);
      const backPlateGeo = new THREE.ShapeGeometry(backPlateShape);
      const backPlateMesh = new THREE.Mesh(backPlateGeo, frameBackGlassMat);
      backPlateMesh.position.z = -0.04;
      frameGroup.add(backPlateMesh);

      // --- SUB-GROUP E: 4-POINTED GLOWING SPARKLE STARS (✦) MATCHING OFFICIAL LOGO ---
      const starGeo = new THREE.ExtrudeGeometry(createFourPointStarShape(0.22, 0.055), {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      starGeo.center();

      const starSpecs: Array<{ pos: [number, number, number]; scale: number; mat: THREE.Material }> = [
        { pos: [-1.42, 1.32, 0.12], scale: 1.0, mat: starCyanMat },
        { pos: [1.46, 1.18, 0.08], scale: 0.78, mat: starPinkMat },
        { pos: [1.56, -0.86, 0.16], scale: 0.92, mat: starPinkMat },
        { pos: [-1.52, -0.42, 0.18], scale: 0.56, mat: starCyanMat },
      ];
      const starMeshes = starSpecs.map((spec) => {
        const m = new THREE.Mesh(starGeo, spec.mat);
        m.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
        m.scale.setScalar(spec.scale);
        mascotRoot.add(m);
        return { mesh: m, basePos: spec.pos, baseScale: spec.scale };
      });

      // Ambient micro light motes via InstancedMesh
      const moteCount = 24;
      const moteGeo = new THREE.OctahedronGeometry(0.032, 0);
      const moteMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x93c5fd,
        emissiveIntensity: 1.2,
        roughness: 0.1,
      });
      const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
      const moteSeeds = Array.from({ length: moteCount }, (_, idx) => ({
        angle: (idx / moteCount) * Math.PI * 2,
        radius: 2.35 + (idx % 4) * 0.42,
        yOffset: ((idx % 7) - 3) * 0.48,
        speed: 0.18 + (idx % 4) * 0.07,
        scale: 0.5 + (idx % 3) * 0.35,
      }));
      scene.add(moteInstanced);

      // Grounded Contact Shadow Disc
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(4.8, 4.8),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.65,
        })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -2.25;
      scene.add(shadowPlane);

      // Pre-allocated scratch math (zero GC per frame)
      const _dummy = new THREE.Object3D();
      const _targetCamPos = new THREE.Vector3();
      const _targetLook = new THREE.Vector3();
      const _targetLeftEye = new THREE.Color();
      const _targetRightEye = new THREE.Color();
      const _targetRimLeft = new THREE.Color();
      const _targetRimRight = new THREE.Color();

      let explodeCurrent = 0;
      let pointerX = 0;
      let pointerY = 0;
      let scrollProgress = 0;
      let visibleInViewport = true;
      let rafId = 0;
      let disposed = false;
      let lastTime = performance.now();

      const onPointerMove = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      };
      container.addEventListener('pointermove', onPointerMove, { passive: true });

      const onScroll = () => {
        const rect = container.getBoundingClientRect();
        const vh = Math.max(1, window.innerHeight);
        scrollProgress = THREE.MathUtils.clamp(-rect.top / vh, 0, 1);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();

      const resizeObserver = new ResizeObserver(() => {
        if (!renderer || !host) return;
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
      resizeObserver.observe(host);

      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          visibleInViewport = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.04 }
      );
      intersectionObserver.observe(container);

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setWebglFailed(true);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      const gl = renderer.getContext();
      const afterDraw = (fn: () => void) => {
        if (
          isSoftwareGl &&
          typeof WebGL2RenderingContext !== 'undefined' &&
          gl instanceof WebGL2RenderingContext
        ) {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            if (!sync || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
              if (sync) gl.deleteSync(sync);
              fn();
            } else {
              rafId = requestAnimationFrame(poll);
            }
          };
          rafId = requestAnimationFrame(poll);
        } else {
          rafId = requestAnimationFrame(fn);
        }
      };

      const renderFrame = () => {
        if (disposed || !renderer) return;
        const now = performance.now();
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        const elapsed = now * 0.001;

        if (!visibleInViewport) {
          rafId = requestAnimationFrame(renderFrame);
          return;
        }

        const st = stateRef.current;

        // Live Edition Swatch Switching (rebuilds gradient texture cleanly on demand)
        if (st.editionDirty) {
          st.editionDirty = false;
          const nextTex = createGradientShellTexture(
            st.edition.leftColor,
            st.edition.midColor,
            st.edition.rightColor,
            maxAniso
          );
          const oldTex = gradientTex;
          gradientTex = nextTex;
          mascotShellMat.map = nextTex;
          mascotShellMat.emissiveMap = nextTex;
          mascotShellMat.needsUpdate = true;
          swooshMat.map = nextTex;
          swooshMat.emissiveMap = nextTex;
          swooshMat.needsUpdate = true;
          frameTubeMat.map = nextTex;
          frameTubeMat.emissiveMap = nextTex;
          frameTubeMat.needsUpdate = true;
          oldTex.dispose();
        }

        mascotShellMat.metalness = THREE.MathUtils.damp(
          mascotShellMat.metalness,
          st.edition.metalness,
          5,
          delta
        );
        mascotShellMat.roughness = THREE.MathUtils.damp(
          mascotShellMat.roughness,
          st.edition.roughness,
          5,
          delta
        );

        _targetLeftEye.setHex(st.edition.leftEyeHex);
        _targetRightEye.setHex(st.edition.rightEyeHex);
        _targetRimLeft.setHex(st.edition.rimLeftHex);
        _targetRimRight.setHex(st.edition.rimRightHex);

        leftEyeMat.emissive.lerp(_targetLeftEye, Math.min(1, delta * 6));
        rightEyeMat.emissive.lerp(_targetRightEye, Math.min(1, delta * 6));
        leftNeonLight.color.lerp(_targetRimLeft, Math.min(1, delta * 6));
        rightNeonLight.color.lerp(_targetRimRight, Math.min(1, delta * 6));
        leftEarDomeMat.color.lerp(_targetRimLeft, Math.min(1, delta * 6));
        leftEarDomeMat.emissive.lerp(_targetRimLeft, Math.min(1, delta * 6));
        rightEarDomeMat.color.lerp(_targetRimRight, Math.min(1, delta * 6));
        rightEarDomeMat.emissive.lerp(_targetRimRight, Math.min(1, delta * 6));

        // Smooth Exploded Architecture View (mascot parts glide apart cleanly!)
        explodeCurrent = THREE.MathUtils.damp(explodeCurrent, st.explode, 5.5, delta);
        headGroup.position.y = 0.38 + explodeCurrent * 0.36;
        visorGroup.position.z = 0.56 + explodeCurrent * 0.56;
        leftEarGroup.position.x = -1.05 - explodeCurrent * 0.52;
        rightEarGroup.position.x = 1.05 + explodeCurrent * 0.52;
        antennaGroup.position.y = 0.84 + explodeCurrent * 0.44;
        bubbleGroup.position.y = -0.94 - explodeCurrent * 0.44;
        bubbleGroup.position.z = 0.18 + explodeCurrent * 0.42;
        frameGroup.position.z = -0.72 - explodeCurrent * 0.72;
        swooshMesh.scale.setScalar(1 + explodeCurrent * 0.18);

        // Lifelike Mascot Animation: calm float, pointer gaze tracking, friendly periodic eye blink, typing-dot wave
        mascotRoot.position.y = Math.sin(elapsed * 1.25) * 0.08 - scrollProgress * 0.25;
        if (!userInteracting) {
          mascotRoot.rotation.y = THREE.MathUtils.damp(
            mascotRoot.rotation.y,
            Math.sin(elapsed * 0.45) * 0.18 + pointerX * 0.32 + scrollProgress * 0.48,
            4.0,
            delta
          );
          mascotRoot.rotation.x = THREE.MathUtils.damp(
            mascotRoot.rotation.x,
            pointerY * 0.16 - scrollProgress * 0.18,
            4.0,
            delta
          );
        }

        // Subtle friendly eye blink every ~4.6 seconds + gentle gaze shift
        const blinkPhase = elapsed % 4.6;
        const blinkScaleY =
          blinkPhase > 4.44 ? Math.max(0.14, Math.abs(Math.cos(((blinkPhase - 4.44) / 0.16) * Math.PI))) : 1;
        eyesGroup.scale.y = blinkScaleY;
        eyesGroup.position.x = THREE.MathUtils.damp(eyesGroup.position.x, pointerX * 0.065, 6, delta);
        eyesGroup.position.y = THREE.MathUtils.damp(eyesGroup.position.y, 0.03 - pointerY * 0.045, 6, delta);

        // Gentle antenna spring bob
        antennaGroup.rotation.z = Math.sin(elapsed * 2.1) * 0.055;

        // Calm typing-dot wave on speech bubble
        for (let i = 0; i < typingDots.length; i += 1) {
          const wave = Math.sin(elapsed * 3.1 - i * 0.65);
          typingDots[i].position.y = 0.11 + Math.max(0, wave) * 0.055;
        }

        // Gentle sparkle star twinkle & hover
        for (let i = 0; i < starMeshes.length; i += 1) {
          const s = starMeshes[i];
          const pulse = 0.88 + Math.sin(elapsed * 2.4 + i * 1.6) * 0.14;
          s.mesh.scale.setScalar(s.baseScale * pulse);
          s.mesh.rotation.y = elapsed * 0.55 + i;
          s.mesh.position.y = s.basePos[1] + Math.sin(elapsed * 1.5 + i) * 0.05;
        }

        // Ambient light motes orbit
        for (let i = 0; i < moteCount; i += 1) {
          const seed = moteSeeds[i];
          const a = seed.angle + elapsed * seed.speed;
          _dummy.position.set(
            Math.cos(a) * seed.radius,
            seed.yOffset + Math.sin(elapsed * 1.1 + i) * 0.14,
            Math.sin(a) * seed.radius * 0.55 - 0.5
          );
          _dummy.rotation.set(elapsed * 0.6 + i, elapsed * 0.4 + i, 0);
          _dummy.scale.setScalar(seed.scale);
          _dummy.updateMatrix();
          moteInstanced.setMatrixAt(i, _dummy.matrix);
        }
        moteInstanced.instanceMatrix.needsUpdate = true;

        // Smooth camera preset transitions
        if (st.presetDirty) {
          const cfg = CAMERA_PRESETS[st.preset];
          _targetCamPos.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
          _targetLook.set(cfg.target[0], cfg.target[1], cfg.target[2]);
          camera.position.lerp(_targetCamPos, Math.min(1, delta * 5.5));
          controls.target.lerp(_targetLook, Math.min(1, delta * 5.5));
          if (camera.position.distanceTo(_targetCamPos) < 0.04) {
            st.presetDirty = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);
        afterDraw(renderFrame);
      };

      setWebglReady(true);
      rafId = requestAnimationFrame(renderFrame);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        container.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('scroll', onScroll);
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('end', onControlEnd);
        controls.dispose();
        renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);

        scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => m.dispose());
          }
        });
        gradientTex.dispose();
        shadowTex.dispose();
        envTexture.dispose();
        renderer?.dispose();
        if (host) host.innerHTML = '';
      };
    } catch {
      setWebglFailed(true);
    }
  }, []);

  return (
    <div
      ref={stageRef}
      className={
        fullBleed
          ? 'relative w-full h-[calc(100dvh-56px)] sm:h-[calc(100dvh-64px)] min-h-[420px] sm:min-h-[540px] max-h-[920px] overflow-hidden select-none'
          : 'relative w-full h-[400px] sm:h-[540px] lg:h-[600px] rounded-2xl sm:rounded-[28px] overflow-hidden border border-white/10 shadow-[0_28px_90px_rgba(2,6,20,0.65)] select-none'
      }
      style={{ background: activeEdition.bgGradient, transition: 'background 420ms ease' }}
      aria-label="Interactive 3D ApexNova AI Neon Robot Logo Stage"
    >
      {/* Subtle studio horizon sheen */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-52"
        style={{
          background:
            'linear-gradient(to top, rgba(4,6,14,0.92) 0%, rgba(4,6,14,0.28) 55%, rgba(4,6,14,0) 100%)',
        }}
      />

      {/* Webild-Style Monumental Display Typography Layered Cleanly Behind the 3D Neon Robot Logo */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center overflow-hidden">
        <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.42em] text-cyan-200/75 mb-2">
          APEXNOVA AI · INTERACTIVE 3D UNIVERSE
        </span>
        <div
          className="font-display font-black tracking-[-0.045em] leading-[0.86] uppercase transition-colors duration-300"
          style={{
            fontSize: 'clamp(3.6rem, 13.8vw, 12.2rem)',
            color: activeEdition.headlineColor,
          }}
        >
          APEXNOVA
        </div>
        <div className="mt-4 text-xs sm:text-sm font-semibold tracking-[0.26em] uppercase text-white/55">
          {activeEdition.label} · Drag 360° to Inspect
        </div>
      </div>

      {/* Live Full-Bleed WebGL 3D Mascot Canvas */}
      <div
        ref={canvasHostRef}
        className="absolute inset-0 z-10"
        style={{ opacity: webglReady && !webglFailed ? 1 : 0, transition: 'opacity 320ms ease' }}
      />

      {/* Graceful Static Poster Fallback when WebGL is initializing or unavailable */}
      {(!webglReady || webglFailed) && posterSrc && (
        <img
          src={posterSrc}
          alt="ApexNova AI Neon Robot Logo"
          className="absolute inset-0 z-10 w-64 h-64 m-auto object-contain rounded-3xl shadow-2xl"
        />
      )}

      {/* Clean Minimal Left Editorial Overlay (Webild style — zero obstruction of center 3D logo) */}
      {fullBleed && (
        <div className="hidden lg:flex flex-col gap-3 absolute left-8 bottom-24 z-20 max-w-xs">
          <p className="text-sm text-white/85 leading-relaxed font-medium">
            {tagline ||
              'Frontier AI intelligence, 3D WebGL website builder, isolated code sandbox, video studio, and true Offline Edge AI.'}
          </p>
          <div className="flex items-center gap-2.5">
            {onLaunchApp && (
              <button
                type="button"
                onClick={onLaunchApp}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#ec4899] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition-all"
              >
                <span>Open ApexNova AI</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Minimal Top-Right Actions */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
        {onOpen3DStudio && (
          <button
            type="button"
            onClick={onOpen3DStudio}
            className="h-9 px-3.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
            <span>Build Your Own 3D Site</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setHudExpanded((v) => !v)}
          className="h-9 w-9 rounded-xl bg-[#090e1c]/95 border border-white/15 text-white/85 hover:text-white hover:border-white/30 inline-flex items-center justify-center transition-colors"
          title={hudExpanded ? 'Hide 3D controls' : 'Show 3D controls'}
          aria-label={hudExpanded ? 'Hide 3D controls' : 'Show 3D controls'}
        >
          {hudExpanded ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {/* Single Collapsible Bottom Control Dock (opaque dark panel over WebGL) */}
      {hudExpanded && (
        <div className="absolute bottom-5 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20">
          <div className="rounded-2xl bg-[#080c1a]/95 border border-white/15 px-3.5 py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            {/* Webild-style Edition Swatch Switcher */}
            <div className="flex items-center gap-1.5" role="group" aria-label="3D Robot Logo Edition">
              {EDITION_OPTIONS.map((opt) => {
                const selected = opt.id === editionId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEditionId(opt.id)}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={selected}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      selected ? 'border-white scale-110' : 'border-white/25 hover:border-white/60'
                    }`}
                    style={{ background: opt.swatchGradient }}
                  />
                );
              })}
            </div>

            <div className="hidden sm:block h-5 w-px bg-white/15" />

            {/* Exploded Mascot Layers Slider */}
            <label className="flex items-center gap-2 text-[11px] font-semibold text-white/85 cursor-pointer">
              <Layers className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
              <span>Explode</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explodeTarget * 100)}
                onChange={(e) => setExplodeTarget(Number(e.target.value) / 100)}
                className="w-20 sm:w-24 accent-[#6366f1] cursor-pointer"
                aria-label="Exploded view amount"
              />
            </label>

            <div className="hidden sm:block h-5 w-px bg-white/15" />

            {/* Camera Presets */}
            <div className="flex items-center gap-1">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetKey) => {
                const active = cameraPreset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => handleSelectPreset(presetKey)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#2E7BFF] text-white'
                        : 'bg-white/5 text-white/75 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {CAMERA_PRESETS[presetKey].label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleResetView}
                className="h-7 w-7 rounded-lg bg-white/5 hover:bg-white/15 text-white/75 hover:text-white inline-flex items-center justify-center transition-colors"
                title="Reset 3D view"
                aria-label="Reset 3D view"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
