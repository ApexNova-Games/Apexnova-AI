import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrowDown, ArrowUp, ArrowUpRight, Compass, Sparkles } from 'lucide-react';
import type { AIModeId } from '../types/apex';

export interface TunnelShowcaseCard {
  id: string;
  title: string;
  category: string;
  subtitle: string;
  accent: string;
  bgA: string;
  bgB: string;
  templateId?: string;
  mode?: AIModeId;
  prompt?: string;
}

const TUNNEL_CARDS: TunnelShowcaseCard[] = [
  {
    id: 'soda-3d',
    title: 'CRIMSON BERRY 3D',
    category: '3D Beverage Brand',
    subtitle: 'Sculpted 3D can, floating berries & live flavor switcher',
    accent: '#fb7185',
    bgA: '#881337',
    bgB: '#1c040c',
    templateId: 'soda-brand-3d',
  },
  {
    id: 'aria-max-3d',
    title: 'ARIA MAX STUDIO',
    category: '3D Audio Hardware',
    subtitle: 'Studio headphones behind display typography & metallic finishes',
    accent: '#60a5fa',
    bgA: '#1e293b',
    bgB: '#05070e',
    templateId: 'headphones-3d',
  },
  {
    id: 'orbital-tunnel-3d',
    title: 'ORBITAL GALLERY',
    category: '3D Portfolio Tunnel',
    subtitle: 'Curved cylindrical rings you scroll & dive right through',
    accent: '#a78bfa',
    bgA: '#2e1065',
    bgB: '#070414',
    templateId: 'orbital-tunnel-3d',
  },
  {
    id: 'artisan-coffee-3d',
    title: 'ROAST & CO. 3D',
    category: '3D Artisan Brand',
    subtitle: 'Warm editorial brand with floating 3D espresso sculpture',
    accent: '#fbbf24',
    bgA: '#57361a',
    bgB: '#1a1008',
    templateId: 'artisan-coffee-3d',
  },
  {
    id: 'vm-sandbox',
    title: 'VM CODE SANDBOX',
    category: 'Coding Agent IDE',
    subtitle: 'Real Node VM execution, test runner & 1-click error repair',
    accent: '#34d399',
    bgA: '#064e3b',
    bgB: '#031511',
    mode: 'coding',
    prompt: 'Build a clean TypeScript sliding-window rate limiter with full unit tests I can run in the VM Sandbox.',
  },
  {
    id: 'flow-video',
    title: 'FLOW VIDEO STUDIO',
    category: 'Scene-to-Video AI',
    subtitle: 'AI director storyboards, reference frames & video rendering',
    accent: '#38bdf8',
    bgA: '#0c4a6e',
    bgB: '#031320',
    mode: 'creative',
    prompt: 'Create a 4-scene cinematic trailer production plan for an electric hypercar at twilight.',
  },
  {
    id: 'deep-research',
    title: 'LIVE WEB RESEARCH',
    category: 'Verified Citations',
    subtitle: 'Multi-source synthesis with live web grounding and checks',
    accent: '#818cf8',
    bgA: '#1e1b4b',
    bgB: '#060718',
    mode: 'research',
    prompt: 'Compare the latest breakthroughs in solid-state batteries and quantum error correction with verified sources.',
  },
  {
    id: 'image-studio',
    title: 'INSTANT IMAGE LAB',
    category: '11 Visual Styles',
    subtitle: 'Photoreal, product design, logos, architecture & art styles',
    accent: '#f472b6',
    bgA: '#500724',
    bgB: '#14030c',
    mode: 'creative',
    prompt: 'Design an industrial product concept and studio lighting guide for a transparent mechanical synthesizer.',
  },
];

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

function createTunnelCardTexture(
  card: TunnelShowcaseCard,
  index: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 340);
    grad.addColorStop(0, card.bgA);
    grad.addColorStop(1, card.bgB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 340);

    // Subtle geometric showcase graphic inside each card
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = card.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(385, 115, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(385, 115, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = card.accent;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(385, 115, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp editorial border
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 324);

    // Index + Category
    ctx.fillStyle = card.accent;
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`0${(index % 8) + 1}  ·  ${card.category.toUpperCase()}`, 32, 56);

    // Main Card Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(card.title, 32, 165);

    // Subtitle wrap (2 lines max)
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    const words = card.subtitle.split(' ');
    let line = '';
    let y = 212;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 430 && line) {
        ctx.fillText(line, 32, y);
        line = w;
        y += 28;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 32, y);

    // Bottom action cue
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      card.templateId ? 'OPEN 3D TEMPLATE IN STUDIO ->' : 'LAUNCH LIVE WORKSPACE ->',
      32,
      302
    );
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export interface Apex3DShowcaseTunnelProps {
  onSelectTemplate?: (templateId: string) => void;
  onLaunchCapability?: (opts: { mode: AIModeId; prompt: string }) => void;
}

export const Apex3DShowcaseTunnel: React.FC<Apex3DShowcaseTunnelProps> = ({
  onSelectTemplate,
  onLaunchCapability,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [activeCard, setActiveCard] = useState<TunnelShowcaseCard>(TUNNEL_CARDS[0]);
  const [depthPercent, setDepthPercent] = useState<number>(0);
  const [webglReady, setWebglReady] = useState<boolean>(false);

  const tunnelStateRef = useRef({
    targetZ: 0,
    targetRot: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
  });

  const handleCardAction = (card: TunnelShowcaseCard) => {
    if (card.templateId && onSelectTemplate) {
      onSelectTemplate(card.templateId);
      return;
    }
    if (card.mode && card.prompt && onLaunchCapability) {
      onLaunchCapability({ mode: card.mode, prompt: card.prompt });
    }
  };

  const nudgeDepth = (deltaZ: number) => {
    const next = THREE.MathUtils.clamp(tunnelStateRef.current.targetZ + deltaZ, -14, 0);
    tunnelStateRef.current.targetZ = next;
    setDepthPercent(Math.round((Math.abs(next) / 14) * 100));
  };

  useEffect(() => {
    const container = containerRef.current;
    const host = canvasHostRef.current;
    if (!container || !host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) return;
      const isSoftwareGl = detectSoftwareWebGL(probeGl);
      const loseExt = probeGl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(host.clientWidth || 960, host.clientHeight || 520, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.cursor = 'grab';
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x05070e);
      scene.fog = new THREE.FogExp2(0x05070e, 0.088);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        56,
        (host.clientWidth || 960) / Math.max(1, host.clientHeight || 520),
        0.1,
        60
      );
      camera.position.set(0, 0, 2.2);

      scene.add(new THREE.HemisphereLight(0xdbeafe, 0x05070e, 0.9));
      const tunnelLight = new THREE.PointLight(0x60a5fa, 3.2, 24, 1.5);
      tunnelLight.position.set(0, 0, 1.5);
      scene.add(tunnelLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const textures = TUNNEL_CARDS.map((card, i) => createTunnelCardTexture(card, i, maxAniso));

      // Build 5 concentric cylindrical rings of curved 3D showcase tiles
      const tunnelGroup = new THREE.Group();
      scene.add(tunnelGroup);

      const rings = 5;
      const slotsPerRing = 8;
      const radius = 3.85;
      const arcAngle = (Math.PI * 2) / slotsPerRing;
      const cardArc = arcAngle * 0.82;
      const cardGeo = new THREE.CylinderGeometry(
        radius,
        radius,
        1.52,
        14,
        1,
        true,
        -cardArc / 2,
        cardArc
      );
      // Invert UVs on inside face so artwork reads left-to-right from inside the tunnel
      const uvAttr = cardGeo.attributes.uv;
      for (let i = 0; i < uvAttr.count; i += 1) {
        uvAttr.setX(i, 1 - uvAttr.getX(i));
      }
      uvAttr.needsUpdate = true;

      const interactiveMeshes: THREE.Mesh[] = [];
      const cardMaterials: THREE.MeshStandardMaterial[] = [];

      for (let r = 0; r < rings; r += 1) {
        const ringGroup = new THREE.Group();
        ringGroup.position.z = -r * 3.15 - 1.6;
        ringGroup.rotation.z = r * 0.22;

        // Subtle architectural guide hoop between rings
        const hoopGeo = new THREE.TorusGeometry(radius + 0.08, 0.012, 10, 72);
        const hoopMat = new THREE.MeshBasicMaterial({
          color: 0x3b82f6,
          transparent: true,
          opacity: 0.24,
        });
        const hoop = new THREE.Mesh(hoopGeo, hoopMat);
        hoop.position.z = 0.85;
        ringGroup.add(hoop);

        for (let s = 0; s < slotsPerRing; s += 1) {
          const cardIndex = (s + r * 3) % TUNNEL_CARDS.length;
          const mat = new THREE.MeshStandardMaterial({
            map: textures[cardIndex],
            side: THREE.BackSide,
            roughness: 0.36,
            metalness: 0.18,
            emissive: new THREE.Color(0x111827),
            emissiveIntensity: 0.25,
          });
          cardMaterials.push(mat);

          const tile = new THREE.Mesh(cardGeo, mat);
          const slotGroup = new THREE.Group();
          slotGroup.rotation.z = s * arcAngle;
          // Orient cylinder vertically around tunnel Z axis
          tile.rotation.x = Math.PI / 2;
          tile.userData = { card: TUNNEL_CARDS[cardIndex] };
          slotGroup.add(tile);
          ringGroup.add(slotGroup);
          interactiveMeshes.push(tile);
        }

        tunnelGroup.add(ringGroup);
      }

      // Pointer drag + raycast picking (throttled)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let hoveredMesh: THREE.Mesh | null = null;
      let lastRaycastAt = 0;
      let pointerMovedDist = 0;

      const onPointerDown = (e: PointerEvent) => {
        tunnelStateRef.current.dragging = true;
        tunnelStateRef.current.dragStartX = e.clientX;
        tunnelStateRef.current.dragStartY = e.clientY;
        pointerMovedDist = 0;
        if (renderer) renderer.domElement.style.cursor = 'grabbing';
      };

      const onPointerMove = (e: PointerEvent) => {
        const rect = host.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        if (tunnelStateRef.current.dragging) {
          const dx = e.clientX - tunnelStateRef.current.dragStartX;
          const dy = e.clientY - tunnelStateRef.current.dragStartY;
          pointerMovedDist += Math.hypot(dx, dy);
          tunnelStateRef.current.dragStartX = e.clientX;
          tunnelStateRef.current.dragStartY = e.clientY;
          tunnelStateRef.current.targetRot += dx * 0.0055;
          const nextZ = THREE.MathUtils.clamp(tunnelStateRef.current.targetZ + dy * 0.025, -14, 0);
          tunnelStateRef.current.targetZ = nextZ;
          setDepthPercent(Math.round((Math.abs(nextZ) / 14) * 100));
          return;
        }

        const now = performance.now();
        if (now - lastRaycastAt < 65) return;
        lastRaycastAt = now;

        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        const hitMesh = (hits[0]?.object as THREE.Mesh) || null;
        if (hitMesh !== hoveredMesh) {
          if (hoveredMesh) {
            (hoveredMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
          }
          hoveredMesh = hitMesh;
          if (hoveredMesh) {
            (hoveredMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.85;
            const c = hoveredMesh.userData.card as TunnelShowcaseCard | undefined;
            if (c) setActiveCard(c);
            if (renderer) renderer.domElement.style.cursor = 'pointer';
          } else if (renderer) {
            renderer.domElement.style.cursor = 'grab';
          }
        }
      };

      const onPointerUp = () => {
        const wasClick = tunnelStateRef.current.dragging && pointerMovedDist < 7;
        tunnelStateRef.current.dragging = false;
        if (renderer) renderer.domElement.style.cursor = hoveredMesh ? 'pointer' : 'grab';
        if (wasClick && hoveredMesh?.userData?.card) {
          handleCardAction(hoveredMesh.userData.card as TunnelShowcaseCard);
        }
      };

      host.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp);

      let visibleInViewport = true;
      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          visibleInViewport = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(container);

      const resizeObserver = new ResizeObserver(() => {
        if (!renderer || !host) return;
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
      resizeObserver.observe(host);

      let rafId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let currentZ = 0;
      let currentRot = 0;

      const gl = renderer.getContext();
      const afterDraw = (fn: () => void) => {
        if (isSoftwareGl && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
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

      const tick = () => {
        if (disposed || !renderer) return;
        const now = performance.now();
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (!visibleInViewport) {
          rafId = requestAnimationFrame(tick);
          return;
        }

        tunnelStateRef.current.targetRot += delta * 0.095;
        currentZ = THREE.MathUtils.damp(currentZ, tunnelStateRef.current.targetZ, 5, delta);
        currentRot = THREE.MathUtils.damp(currentRot, tunnelStateRef.current.targetRot, 5.5, delta);

        camera.position.z = 2.2 + currentZ;
        tunnelLight.position.z = camera.position.z - 1.5;
        tunnelGroup.rotation.z = currentRot;

        renderer.render(scene, camera);
        afterDraw(tick);
      };

      setWebglReady(true);
      rafId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        host.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        cardGeo.dispose();
        cardMaterials.forEach((m) => m.dispose());
        textures.forEach((t) => t.dispose());
        envTex.dispose();
        scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && mesh.geometry !== cardGeo) mesh.geometry.dispose();
          if (mesh.material && !Array.isArray(mesh.material) && !cardMaterials.includes(mesh.material as THREE.MeshStandardMaterial)) {
            mesh.material.dispose();
          }
        });
        renderer?.dispose();
        if (host) host.innerHTML = '';
      };
    } catch {
      // Fallback handled by card dock below
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[460px] sm:h-[540px] rounded-[28px] overflow-hidden border border-white/10 bg-[#05070e] shadow-[0_24px_80px_rgba(2,6,20,0.6)] select-none"
      aria-label="Interactive 3D Cylindrical Showcase Tunnel"
    >
      {/* Live 3D Tunnel Canvas */}
      <div
        ref={canvasHostRef}
        className="absolute inset-0"
        style={{ opacity: webglReady ? 1 : 0, transition: 'opacity 320ms ease' }}
      />

      {/* Center Reticle — inspired by Webild's orbital dive viewport */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <div className="w-16 h-16 rounded-full border border-white/25 flex items-center justify-center mb-3">
          <Compass className="w-5 h-5 text-white/70" />
        </div>
        <div className="text-[11px] font-bold uppercase tracking-[0.32em] text-white/65">
          Drag or Dive · Click Any 3D Tile
        </div>
        <div className="mt-1 text-lg sm:text-2xl font-display font-bold text-white tracking-tight">
          {activeCard.title}
        </div>
        <div className="mt-1 text-xs text-white/65 max-w-sm">
          {activeCard.subtitle}
        </div>
      </div>

      {/* Bottom Compact Interactive Dock (opaque dark panel over WebGL) */}
      <div className="absolute bottom-4 inset-x-3 sm:inset-x-6 z-20 flex flex-wrap items-center justify-between gap-2.5">
        <div className="rounded-xl bg-[#090e1c]/95 border border-white/15 px-3 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => nudgeDepth(-3.2)}
            className="h-8 px-2.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Dive Deeper</span>
          </button>
          <button
            type="button"
            onClick={() => nudgeDepth(3.2)}
            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Pull Back</span>
          </button>
          <span className="text-[11px] font-mono text-white/60 px-1.5">
            {depthPercent}% depth
          </span>
        </div>

        <button
          type="button"
          onClick={() => handleCardAction(activeCard)}
          className="h-10 px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
          <span>
            {activeCard.templateId ? `Clone "${activeCard.title}" in Studio` : `Open ${activeCard.title}`}
          </span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
