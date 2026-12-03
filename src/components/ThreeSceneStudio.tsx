import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Grid3X3,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

type ScenePresetId = 'orbital' | 'drone' | 'prism' | 'game';
type LightMoodId = 'studio' | 'cyber' | 'solar';

interface ThreeSceneStudioProps {
  onLaunchGameInStudio?: (prompt: string) => void;
}

const PRESETS: Array<{ id: ScenePresetId; label: string }> = [
  { id: 'orbital', label: 'Orbital Station' },
  { id: 'drone', label: 'Cyber Drone' },
  { id: 'prism', label: 'Quantum Prism' },
  { id: 'game', label: 'Play 3D Star Dash' },
];

export const ThreeSceneStudio: React.FC<ThreeSceneStudioProps> = ({ onLaunchGameInStudio }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const [preset, setPreset] = useState<ScenePresetId>('orbital');
  const [lightMood, setLightMood] = useState<LightMoodId>('studio');
  const [autoRotate, setAutoRotate] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);

  // Playable 3D Game state
  const [gameActive, setGameActive] = useState(false);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('apexnova_3d_game_best') || '0');
    } catch {
      return 0;
    }
  });
  const [gameOver, setGameOver] = useState(false);

  const keysRef = useRef<Set<string>>(new Set());
  const gameActiveRef = useRef(false);
  const scoreRef = useRef(0);
  const resetGameFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    gameActiveRef.current = gameActive;
  }, [gameActive]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
        keysRef.current.add(e.code);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const width = Math.max(320, mount.clientWidth || 720);
    const height = Math.max(320, mount.clientHeight || 440);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    rendererRef.current = renderer;

    const gl = renderer.getContext();
    const glRenderer = String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(glRenderer);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex =
      lightMood === 'solar' ? 0x0b1020 : lightMood === 'cyber' ? 0x050816 : 0x070d1c;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, preset === 'game' ? 0.032 : 0.04);

    // Studio IBL reflections via RoomEnvironment so metallic PBR surfaces never render black
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    if (preset === 'game') {
      camera.position.set(0, 5.2, 9.5);
    } else {
      camera.position.set(4.6, 3.1, 6.2);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 18;
    controls.minDistance = 2.4;
    controls.enabled = preset !== 'game';
    controls.autoRotate = preset !== 'game' && autoRotate;
    controls.autoRotateSpeed = 1.25;
    controls.target.set(0, 0.5, 0);

    // Lighting rig
    const keyColor = lightMood === 'solar' ? 0xffd28a : lightMood === 'cyber' ? 0x62a8ff : 0xffffff;
    const rimColor = lightMood === 'solar' ? 0x3b82f6 : lightMood === 'cyber' ? 0xa855f7 : 0x2e7bff;

    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x0d1529, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(keyColor, 2.1);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(rimColor, 1.35);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Ground / stage platform
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0x0c1428,
      metalness: 0.35,
      roughness: 0.55,
      wireframe,
    });
    const grid = new THREE.GridHelper(
      preset === 'game' ? 28 : 16,
      preset === 'game' ? 28 : 20,
      0x2e7bff,
      0x182544
    );
    grid.position.y = -1.2;
    scene.add(grid);

    if (preset !== 'game') {
      const stageDisk = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.16, 48), stageMat);
      stageDisk.position.y = -1.28;
      stageDisk.receiveShadow = !isSoftwareGl;
      scene.add(stageDisk);
    }

    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    // Shared PBR materials
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xd9e4f5,
      metalness: 0.78,
      roughness: 0.24,
      wireframe,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x16233f,
      metalness: 0.65,
      roughness: 0.34,
      wireframe,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x2e7bff,
      emissive: 0x1e60e0,
      emissiveIntensity: 0.9,
      metalness: 0.4,
      roughness: 0.2,
      wireframe,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      metalness: 0.88,
      roughness: 0.2,
      wireframe,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      metalness: 0.1,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.75,
      transparent: true,
      opacity: isSoftwareGl ? 0.65 : 0.92,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      wireframe,
    });

    const animatedParts: Array<(t: number) => void> = [];

    if (preset === 'orbital') {
      // Composite 10-part Orbital Research Station
      const coreHub = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.2, 24), alloyMat);
      coreHub.rotation.z = Math.PI / 2;
      coreHub.position.y = 0.6;
      coreHub.castShadow = !isSoftwareGl;
      heroGroup.add(coreHub);

      const habRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.17, 16, 48), darkArmorMat);
      habRing.position.y = 0.6;
      habRing.castShadow = !isSoftwareGl;
      heroGroup.add(habRing);

      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.045, 10, 48), accentMat);
      glowRing.position.y = 0.6;
      heroGroup.add(glowRing);

      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), alloyMat);
        spoke.position.y = 0.6;
        spoke.rotation.z = (i * Math.PI) / 2;
        heroGroup.add(spoke);
      }

      const solarWingGeo = new THREE.BoxGeometry(2.1, 0.05, 0.78);
      const wingL = new THREE.Mesh(solarWingGeo, accentMat);
      wingL.position.set(-2.25, 0.6, 0);
      const wingR = new THREE.Mesh(solarWingGeo, accentMat);
      wingR.position.set(2.25, 0.6, 0);
      heroGroup.add(wingL, wingR);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 16), glassMat);
      dome.position.set(0, 1.05, 0);
      heroGroup.add(dome);

      const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.9, 12), goldMat);
      antennaMast.position.set(0, 1.65, 0);
      heroGroup.add(antennaMast);

      animatedParts.push((t) => {
        habRing.rotation.z = t * 0.45;
        glowRing.rotation.z = t * 0.45;
        heroGroup.position.y = Math.sin(t * 1.4) * 0.14;
      });
    } else if (preset === 'drone') {
      // Composite 9-part ApexNova Cyber Drone
      const chassis = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), darkArmorMat);
      chassis.scale.set(1.15, 0.78, 1.25);
      chassis.position.y = 0.65;
      chassis.castShadow = !isSoftwareGl;
      heroGroup.add(chassis);

      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.24, 24, 1, false, -0.7, 1.4), accentMat);
      visor.rotation.x = Math.PI / 2;
      visor.position.set(0, 0.72, 0.62);
      heroGroup.add(visor);

      const podGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.9, 18);
      const podL = new THREE.Mesh(podGeo, alloyMat);
      podL.rotation.x = Math.PI / 2;
      podL.position.set(-1.35, 0.6, -0.1);
      const podR = new THREE.Mesh(podGeo, alloyMat);
      podR.rotation.x = Math.PI / 2;
      podR.position.set(1.35, 0.6, -0.1);
      heroGroup.add(podL, podR);

      const armGeo = new THREE.BoxGeometry(0.65, 0.16, 0.22);
      const armL = new THREE.Mesh(armGeo, darkArmorMat);
      armL.position.set(-0.92, 0.6, -0.05);
      const armR = new THREE.Mesh(armGeo, darkArmorMat);
      armR.position.set(0.92, 0.6, -0.05);
      heroGroup.add(armL, armR);

      const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.06, 12, 36), accentMat);
      hoverRing.rotation.x = Math.PI / 2;
      hoverRing.position.y = -0.15;
      heroGroup.add(hoverRing);

      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4), goldMat);
      fin.position.set(0, 1.38, -0.2);
      heroGroup.add(fin);

      animatedParts.push((t) => {
        heroGroup.position.y = Math.sin(t * 2.2) * 0.18;
        podL.rotation.z = Math.sin(t * 3) * 0.12;
        podR.rotation.z = -Math.sin(t * 3) * 0.12;
        hoverRing.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
      });
    } else if (preset === 'prism') {
      // Composite 8-part Quantum Prism Observatory
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.88, 0), glassMat);
      crystal.position.y = 0.75;
      crystal.scale.set(0.9, 1.45, 0.9);
      heroGroup.add(crystal);

      const innerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), accentMat);
      innerCore.position.y = 0.75;
      heroGroup.add(innerCore);

      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.055, 14, 48), goldMat);
      ring1.position.y = 0.75;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.045, 14, 48), alloyMat);
      ring2.position.y = 0.75;
      const ring3 = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.035, 12, 48), accentMat);
      ring3.position.y = 0.75;
      heroGroup.add(ring1, ring2, ring3);

      const satGroup = new THREE.Group();
      satGroup.position.y = 0.75;
      for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI * 2) / 3;
        const sat = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), goldMat);
        sat.position.set(Math.cos(angle) * 2.22, 0, Math.sin(angle) * 2.22);
        satGroup.add(sat);
      }
      heroGroup.add(satGroup);

      animatedParts.push((t) => {
        crystal.rotation.y = t * 0.65;
        innerCore.rotation.x = -t * 1.1;
        ring1.rotation.set(t * 0.6, t * 0.4, 0);
        ring2.rotation.set(-t * 0.35, t * 0.55, Math.PI / 3);
        ring3.rotation.set(Math.PI / 4, -t * 0.45, t * 0.25);
        satGroup.rotation.y = t * 0.8;
      });
    } else {
      // PLAYABLE 3D STAR DASH GAME
      const shipGroup = new THREE.Group();
      const shipBody = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 6), alloyMat);
      shipBody.rotation.x = -Math.PI / 2;
      const shipWing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.42), accentMat);
      shipWing.position.z = 0.22;
      const shipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), glassMat);
      shipGlow.position.set(0, 0.14, -0.05);
      shipGroup.add(shipBody, shipWing, shipGlow);
      shipGroup.position.set(0, -0.45, 3.6);
      heroGroup.add(shipGroup);

      // Collectible stars & moving hazard blocks
      const orbs: THREE.Mesh[] = [];
      const hazards: THREE.Mesh[] = [];

      const orbGeo = new THREE.OctahedronGeometry(0.32, 0);
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x2e7bff,
        emissiveIntensity: 1.2,
        metalness: 0.4,
        roughness: 0.15,
      });
      const hazardGeo = new THREE.BoxGeometry(0.76, 0.76, 0.76);
      const hazardMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xbe123c,
        emissiveIntensity: 0.7,
        metalness: 0.5,
        roughness: 0.3,
      });

      const resetField = () => {
        shipGroup.position.x = 0;
        scoreRef.current = 0;
        setScore(0);
        setGameOver(false);
        orbs.forEach((o, i) => {
          o.position.set((Math.random() - 0.5) * 7.2, -0.4, -5 - i * 4.5);
        });
        hazards.forEach((h, i) => {
          h.position.set((Math.random() - 0.5) * 7.2, -0.4, -8 - i * 5.2);
        });
      };

      for (let i = 0; i < 4; i++) {
        const orb = new THREE.Mesh(orbGeo, orbMat);
        heroGroup.add(orb);
        orbs.push(orb);
      }
      for (let i = 0; i < 4; i++) {
        const haz = new THREE.Mesh(hazardGeo, hazardMat);
        heroGroup.add(haz);
        hazards.push(haz);
      }
      resetField();
      resetGameFnRef.current = resetField;

      let prevTime = performance.now();
      animatedParts.push((t) => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;

        shipGroup.position.y = -0.45 + Math.sin(t * 5) * 0.06;
        if (!gameActiveRef.current) {
          orbs.forEach((o) => {
            o.rotation.y = t * 2;
          });
          hazards.forEach((h) => {
            h.rotation.y = -t * 1.4;
          });
          return;
        }

        const speed = 7.2 + Math.min(7, scoreRef.current * 0.14);
        let moveX = 0;
        if (keysRef.current.has('ArrowLeft') || keysRef.current.has('KeyA')) moveX -= 1;
        if (keysRef.current.has('ArrowRight') || keysRef.current.has('KeyD')) moveX += 1;
        shipGroup.position.x = THREE.MathUtils.clamp(shipGroup.position.x + moveX * dt * 6.8, -3.9, 3.9);
        shipGroup.rotation.z = THREE.MathUtils.lerp(shipGroup.rotation.z, -moveX * 0.35, 0.18);

        for (const orb of orbs) {
          orb.position.z += dt * speed;
          orb.rotation.y += dt * 3;
          if (orb.position.distanceTo(shipGroup.position) < 0.92) {
            scoreRef.current += 10;
            setScore(scoreRef.current);
            setBestScore((prev) => {
              const nextBest = Math.max(prev, scoreRef.current);
              try {
                localStorage.setItem('apexnova_3d_game_best', String(nextBest));
              } catch {
                // ignore
              }
              return nextBest;
            });
            orb.position.set((Math.random() - 0.5) * 7.2, -0.4, -18 - Math.random() * 8);
          } else if (orb.position.z > 6.5) {
            orb.position.set((Math.random() - 0.5) * 7.2, -0.4, -18 - Math.random() * 6);
          }
        }

        for (const haz of hazards) {
          haz.position.z += dt * (speed * 1.08);
          haz.rotation.x += dt * 1.6;
          haz.rotation.y += dt * 1.2;
          if (haz.position.distanceTo(shipGroup.position) < 0.84) {
            gameActiveRef.current = false;
            setGameActive(false);
            setGameOver(true);
            break;
          }
          if (haz.position.z > 6.5) {
            haz.position.set((Math.random() - 0.5) * 7.2, -0.4, -20 - Math.random() * 8);
          }
        }
      });
    }

    // Frame pacing helper (per Three.js skill: setTimeout on software GL, rAF on hardware GL)
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const startTs = performance.now();

    const afterDraw = (fn: () => void) => {
      if (disposed) return;
      if (isSoftwareGl) {
        timerId = window.setTimeout(fn, 16);
      } else {
        rafId = requestAnimationFrame(fn);
      }
    };

    const tick = () => {
      if (disposed) return;
      const elapsed = (performance.now() - startTs) / 1000;
      for (const fn of animatedParts) fn(elapsed);
      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };
    tick();

    const resizeObserver = new ResizeObserver(() => {
      if (!mount || disposed) return;
      const w = Math.max(300, mount.clientWidth);
      const h = Math.max(300, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mount);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [preset, lightMood, autoRotate, wireframe]);

  const handleSnapshot = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const url = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `apexnova-3d-${preset}.png`;
    a.click();
  };

  return (
    <div className="space-y-3">
      {/* Main 3D Viewport (Zero-Occlusion HUD + Collapsible Bottom Dock) */}
      <div className="relative w-full h-[410px] sm:h-[460px] rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-[#060B18] overflow-hidden">
        <div ref={containerRef} className="w-full h-full" />

        {/* Slim Top-Left Title / Score HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-xl bg-slate-950/70 backdrop-blur-sm border border-white/10 px-3 py-1.5 text-xs text-white">
          <span className="font-display font-bold">
            {PRESETS.find((p) => p.id === preset)?.label}
          </span>
          {preset === 'game' && (
            <span className="font-mono text-[#68A2FF] tabular-nums">
              · Score {score} · Best {bestScore}
            </span>
          )}
        </div>

        {/* Game Start / Game Over Overlay */}
        {preset === 'game' && !gameActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4">
            <div className="rounded-2xl border border-[#2E7BFF]/45 bg-[#0A1124]/95 p-5 text-center max-w-xs space-y-3 shadow-2xl">
              <div className="text-base font-bold font-display text-white">
                {gameOver ? `Run Complete · Score ${score}` : '3D Star Dash'}
              </div>
              <p className="text-xs text-[#9EB0CE]">
                Steer with <kbd className="px-1 py-0.5 rounded bg-white/10 font-mono">A</kbd>/
                <kbd className="px-1 py-0.5 rounded bg-white/10 font-mono">D</kbd> or Arrow keys (or buttons below) to collect glowing blue prisms and dodge red blocks.
              </p>
              <button
                type="button"
                onClick={() => {
                  resetGameFnRef.current?.();
                  setGameActive(true);
                }}
                className="w-full min-h-[40px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4" />
                <span>{gameOver ? 'Play Again' : 'Start 3D Game'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Touch Steer Controls when playing 3D game */}
        {preset === 'game' && gameActive && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex items-center gap-3">
            <button
              type="button"
              onPointerDown={() => keysRef.current.add('ArrowLeft')}
              onPointerUp={() => keysRef.current.delete('ArrowLeft')}
              onPointerLeave={() => keysRef.current.delete('ArrowLeft')}
              className="px-5 py-2.5 rounded-xl bg-slate-900/80 border border-white/15 text-white text-xs font-bold select-none"
            >
              ← Left
            </button>
            <button
              type="button"
              onPointerDown={() => keysRef.current.add('ArrowRight')}
              onPointerUp={() => keysRef.current.delete('ArrowRight')}
              onPointerLeave={() => keysRef.current.delete('ArrowRight')}
              className="px-5 py-2.5 rounded-xl bg-slate-900/80 border border-white/15 text-white text-xs font-bold select-none"
            >
              Right →
            </button>
          </div>
        )}

        {/* Compact Collapsible Bottom Dock */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-col items-end pointer-events-none">
          <div className="pointer-events-auto w-full rounded-xl bg-slate-950/78 backdrop-blur-md border border-white/10 px-2.5 py-2 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPreset(p.id);
                      setGameActive(false);
                      setGameOver(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      preset === p.id
                        ? 'bg-[#2E7BFF] text-white'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDockOpen((v) => !v)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 shrink-0"
                aria-label="Toggle 3D controls"
              >
                {dockOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>

            {dockOpen && (
              <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['studio', 'cyber', 'solar'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLightMood(m)}
                      className={`px-2 py-1 rounded-md capitalize ${
                        lightMood === m ? 'bg-white/20 text-white font-semibold' : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {m} light
                    </button>
                  ))}
                  {preset !== 'game' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAutoRotate((v) => !v)}
                        className={`px-2 py-1 rounded-md inline-flex items-center gap-1 ${
                          autoRotate ? 'bg-[#2E7BFF]/30 text-[#93C5FD]' : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Orbit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWireframe((v) => !v)}
                        className={`px-2 py-1 rounded-md inline-flex items-center gap-1 ${
                          wireframe ? 'bg-[#2E7BFF]/30 text-[#93C5FD]' : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <Grid3X3 className="w-3 h-3" />
                        <span>Wireframe</span>
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleSnapshot}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium inline-flex items-center gap-1"
                >
                  <Camera className="w-3 h-3" />
                  <span>Save PNG</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Launch Custom 2D / 3D Game in ApexNova Studio */}
      {onLaunchGameInStudio && (
        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Build Your Own Playable 2D or 3D Game
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                Launch ApexNova Studio to generate, preview, and download custom games with physics, sound &amp; high scores.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onLaunchGameInStudio(
                  'Build a smooth, addictive playable 2D HTML5 Canvas Neon Space Arcade game with start screen, waves, power-ups, Web Audio sound effects, and saved high score.'
                )
              }
              className="px-3 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Build 2D Game</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onLaunchGameInStudio(
                  'Build a playable 3D browser game using Three.js CDN with orbit lighting, responsive keyboard & touch controls, collectibles, hazards, start/restart screens, and high score tracking.'
                )
              }
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold whitespace-nowrap"
            >
              Build 3D Game
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
