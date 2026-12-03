import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brain,
  Gamepad2,
  Grid2x2,
  Pause,
  Play,
  RotateCcw,
  Rocket,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { APEX_EASE } from './MotionPrimitives';

type MiniGameId = 'orbit' | 'memory' | 'quantum2048';

function playSynthTone(freq: number, durationMs = 110, type: OscillatorType = 'sine', enabled = true) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
    window.setTimeout(() => void ctx.close(), durationMs + 60);
  } catch {
    // ignore browser autoplay restriction
  }
}

function readBestScore(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(key: string, score: number) {
  try {
    localStorage.setItem(key, String(score));
  } catch {
    // ignore storage errors
  }
}

// ============================================================================
// GAME 1: ORBIT BLASTER (60FPS HTML5 Canvas Arcade Space Defender)
// ============================================================================
interface Bullet {
  x: number;
  y: number;
  vy: number;
}
interface Enemy {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hp: number;
  kind: 'drone' | 'heavy' | 'orb';
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const OrbitBlasterGame: React.FC<{ soundEnabled: boolean }> = ({ soundEnabled }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'gameover'>('ready');
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [shields, setShields] = useState(3);
  const [best, setBest] = useState(() => readBestScore('apex_web_orbit_best'));

  const stateRef = useRef({
    shipX: 320,
    targetX: 320,
    keys: { left: false, right: false },
    bullets: [] as Bullet[],
    enemies: [] as Enemy[],
    particles: [] as Particle[],
    stars: Array.from({ length: 54 }, () => ({
      x: Math.random() * 640,
      y: Math.random() * 380,
      s: 0.6 + Math.random() * 1.8,
      v: 0.4 + Math.random() * 1.3,
    })),
    score: 0,
    shields: 3,
    frame: 0,
    invulnFrames: 0,
    overdriveFrames: 0,
  });

  const resetAndStart = useCallback(() => {
    stateRef.current.shipX = 320;
    stateRef.current.targetX = 320;
    stateRef.current.bullets = [];
    stateRef.current.enemies = [];
    stateRef.current.particles = [];
    stateRef.current.score = 0;
    stateRef.current.shields = 3;
    stateRef.current.frame = 0;
    stateRef.current.invulnFrames = 0;
    stateRef.current.overdriveFrames = 0;
    setScore(0);
    setWave(1);
    setShields(3);
    setPhase('playing');
    playSynthTone(520, 120, 'triangle', soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let rafId = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 12) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 1.2 + Math.random() * 3.4;
        stateRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 24 + Math.random() * 14,
          color,
        });
      }
    };

    const draw = () => {
      const s = stateRef.current;
      const W = 640;
      const H = 380;

      // Background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#050A18');
      bg.addColorStop(1, '#0A1633');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Stars
      for (const star of s.stars) {
        if (phase === 'playing') {
          star.y += star.v;
          if (star.y > H) {
            star.y = -4;
            star.x = Math.random() * W;
          }
        }
        ctx.fillStyle = `rgba(186, 214, 255, ${0.25 + star.s * 0.25})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.s, 0, Math.PI * 2);
        ctx.fill();
      }

      if (phase === 'playing') {
        s.frame++;
        if (s.invulnFrames > 0) s.invulnFrames--;
        if (s.overdriveFrames > 0) s.overdriveFrames--;

        const currentWave = 1 + Math.floor(s.score / 220);
        if (s.frame % 30 === 0) setWave(currentWave);

        // Ship movement (keyboard + smooth pointer follow)
        if (s.keys.left) s.targetX = Math.max(28, s.shipX - 8);
        if (s.keys.right) s.targetX = Math.min(W - 28, s.shipX + 8);
        s.shipX += (s.targetX - s.shipX) * 0.24;
        s.shipX = Math.max(24, Math.min(W - 24, s.shipX));

        // Auto-fire bolts
        const fireRate = s.overdriveFrames > 0 ? 7 : 12;
        if (s.frame % fireRate === 0) {
          if (s.overdriveFrames > 0) {
            s.bullets.push({ x: s.shipX - 11, y: H - 54, vy: -9.5 });
            s.bullets.push({ x: s.shipX + 11, y: H - 54, vy: -9.5 });
          } else {
            s.bullets.push({ x: s.shipX, y: H - 56, vy: -9 });
          }
        }

        // Spawn enemies / shield orbs
        const spawnInterval = Math.max(18, 46 - currentWave * 3);
        if (s.frame % spawnInterval === 0) {
          const roll = Math.random();
          if (roll < 0.09) {
            s.enemies.push({
              x: 34 + Math.random() * (W - 68),
              y: -16,
              r: 12,
              vx: 0,
              vy: 2.1,
              hp: 1,
              kind: 'orb',
            });
          } else if (roll < 0.28) {
            s.enemies.push({
              x: 40 + Math.random() * (W - 80),
              y: -24,
              r: 20,
              vx: (Math.random() - 0.5) * 1.1,
              vy: 1.4 + currentWave * 0.14,
              hp: 3,
              kind: 'heavy',
            });
          } else {
            s.enemies.push({
              x: 30 + Math.random() * (W - 60),
              y: -18,
              r: 14,
              vx: (Math.random() - 0.5) * 1.8,
              vy: 2.1 + currentWave * 0.22,
              hp: 1,
              kind: 'drone',
            });
          }
        }

        // Move bullets
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          s.bullets[i].y += s.bullets[i].vy;
          if (s.bullets[i].y < -12) s.bullets.splice(i, 1);
        }

        // Move enemies & collisions
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const en = s.enemies[i];
          en.x += en.vx;
          en.y += en.vy;
          if (en.x < en.r || en.x > W - en.r) en.vx *= -1;

          // Ship collision
          const dxShip = en.x - s.shipX;
          const dyShip = en.y - (H - 36);
          if (Math.hypot(dxShip, dyShip) < en.r + 17) {
            if (en.kind === 'orb') {
              s.overdriveFrames = 260;
              s.shields = Math.min(4, s.shields + 1);
              setShields(s.shields);
              spawnBurst(en.x, en.y, '#34D399', 14);
              playSynthTone(740, 140, 'sine', soundEnabled);
              s.enemies.splice(i, 1);
              continue;
            } else if (s.invulnFrames === 0) {
              s.shields -= 1;
              s.invulnFrames = 55;
              setShields(s.shields);
              spawnBurst(s.shipX, H - 36, '#F43F5E', 18);
              playSynthTone(160, 180, 'sawtooth', soundEnabled);
              s.enemies.splice(i, 1);
              if (s.shields <= 0) {
                setBest((prev) => {
                  const nextBest = Math.max(prev, s.score);
                  writeBestScore('apex_web_orbit_best', nextBest);
                  return nextBest;
                });
                setPhase('gameover');
              }
              continue;
            }
          }

          // Bullet hits (only shoot hostile units)
          if (en.kind !== 'orb') {
            let destroyed = false;
            for (let j = s.bullets.length - 1; j >= 0; j--) {
              const b = s.bullets[j];
              if (Math.hypot(en.x - b.x, en.y - b.y) < en.r + 5) {
                s.bullets.splice(j, 1);
                en.hp -= 1;
                if (en.hp <= 0) {
                  const pts = en.kind === 'heavy' ? 35 : 15;
                  s.score += pts;
                  setScore(s.score);
                  spawnBurst(en.x, en.y, en.kind === 'heavy' ? '#A78BFA' : '#38BDF8', 12);
                  playSynthTone(en.kind === 'heavy' ? 340 : 540, 75, 'triangle', soundEnabled);
                  s.enemies.splice(i, 1);
                  destroyed = true;
                  break;
                }
              }
            }
            if (destroyed) continue;
          }

          if (en.y > H + 30) s.enemies.splice(i, 1);
        }

        // Particles
        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.life -= 1;
          if (p.life <= 0) s.particles.splice(i, 1);
        }
      }

      // Draw bullets
      ctx.fillStyle = s.overdriveFrames > 0 ? '#34D399' : '#60A5FA';
      for (const b of s.bullets) {
        ctx.fillRect(b.x - 2, b.y - 8, 4, 14);
      }

      // Draw enemies & orbs
      for (const en of s.enemies) {
        ctx.save();
        ctx.translate(en.x, en.y);
        if (en.kind === 'orb') {
          ctx.fillStyle = '#34D399';
          ctx.beginPath();
          ctx.arc(0, 0, en.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#A7F3D0';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (en.kind === 'heavy') {
          ctx.fillStyle = '#7C5CFF';
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k;
            const px = Math.cos(a) * en.r;
            const py = Math.sin(a) * en.r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#DDD6FE';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#F43F5E';
          ctx.beginPath();
          ctx.moveTo(0, en.r);
          ctx.lineTo(-en.r, -en.r * 0.7);
          ctx.lineTo(0, -en.r * 0.3);
          ctx.lineTo(en.r, -en.r * 0.7);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life / 36);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw player delta craft
      if (s.invulnFrames % 6 < 4) {
        ctx.save();
        ctx.translate(s.shipX, H - 36);
        ctx.fillStyle = s.overdriveFrames > 0 ? '#34D399' : '#2E7BFF';
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(-17, 14);
        ctx.lineTo(0, 7);
        ctx.lineTo(17, 14);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, soundEnabled]);

  const handlePointerMove = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 640 / rect.width;
    stateRef.current.targetX = Math.max(24, Math.min(616, (clientX - rect.left) * scaleX));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            Score <strong className="text-slate-950 dark:text-white text-sm ml-1">{score}</strong>
          </span>
          <span>
            Wave <strong className="text-[#2E7BFF] text-sm ml-1">{wave}</strong>
          </span>
          <span>
            Shields <strong className="text-emerald-500 text-sm ml-1">{'●'.repeat(Math.max(0, shields))}</strong>
          </span>
          <span className="text-slate-500 dark:text-[#8E9FBE]">
            Best <strong className="ml-1">{Math.max(best, score)}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {phase === 'playing' && (
            <button
              type="button"
              onClick={() => setPhase('paused')}
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          )}
          {phase === 'paused' && (
            <button
              type="button"
              onClick={() => setPhase('playing')}
              className="h-8 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Resume</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetAndStart}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-[#050A18] select-none touch-none">
        <canvas
          ref={canvasRef}
          width={640}
          height={380}
          onMouseMove={(e) => phase === 'playing' && handlePointerMove(e.clientX)}
          onTouchMove={(e) => {
            if (phase === 'playing' && e.touches[0]) {
              handlePointerMove(e.touches[0].clientX);
            }
          }}
          className="w-full h-auto block cursor-crosshair"
        />

        <AnimatePresence>
          {phase !== 'playing' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: APEX_EASE }}
              className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white"
            >
              <Rocket className="w-9 h-9 text-[#2E7BFF] mb-2" />
              <div className="font-display text-xl font-bold">
                {phase === 'gameover'
                  ? `Mission Complete · Score ${score}`
                  : phase === 'paused'
                  ? 'Orbit Blaster Paused'
                  : 'Orbit Blaster'}
              </div>
              <p className="mt-1.5 text-xs text-slate-300 max-w-sm">
                Move with your mouse, touch drag, or Arrow / A-D keys. Catch emerald orbs for twin plasma overdrive and extra shields.
              </p>
              <button
                type="button"
                onClick={phase === 'paused' ? () => setPhase('playing') : resetAndStart}
                className="mt-4 h-10 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4" />
                <span>{phase === 'paused' ? 'Resume Flight' : phase === 'gameover' ? 'Play Again' : 'Launch Mission'}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

// ============================================================================
// GAME 2: NEURAL MEMORY MATRIX (4x4 Illuminated Pattern Challenge)
// ============================================================================
const MEMORY_FREQS = [
  261.6, 293.7, 329.6, 349.2,
  392.0, 440.0, 493.9, 523.3,
  587.3, 659.3, 698.5, 784.0,
  880.0, 987.8, 1046.5, 1174.7,
];

const NeuralMemoryGame: React.FC<{ soundEnabled: boolean }> = ({ soundEnabled }) => {
  const [sequence, setSequence] = useState<number[]>([]);
  const [userStep, setUserStep] = useState(0);
  const [litTile, setLitTile] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'watching' | 'input' | 'failed'>('idle');
  const [level, setLevel] = useState(0);
  const [best, setBest] = useState(() => readBestScore('apex_web_memory_best'));
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const playSequence = useCallback(
    (seq: number[]) => {
      clearTimers();
      setStatus('watching');
      setUserStep(0);
      const stepDelay = Math.max(290, 560 - seq.length * 18);
      seq.forEach((tile, idx) => {
        const t1 = window.setTimeout(() => {
          setLitTile(tile);
          playSynthTone(MEMORY_FREQS[tile], 170, 'sine', soundEnabled);
        }, 350 + idx * stepDelay);
        const t2 = window.setTimeout(() => {
          setLitTile(null);
        }, 350 + idx * stepDelay + Math.round(stepDelay * 0.6));
        timersRef.current.push(t1, t2);
      });
      const tEnd = window.setTimeout(() => {
        setLitTile(null);
        setStatus('input');
      }, 420 + seq.length * stepDelay);
      timersRef.current.push(tEnd);
    },
    [clearTimers, soundEnabled]
  );

  const startGame = () => {
    const first = [Math.floor(Math.random() * 16)];
    setSequence(first);
    setLevel(1);
    playSequence(first);
  };

  const handleTileTap = (idx: number) => {
    if (status !== 'input') return;
    setLitTile(idx);
    playSynthTone(MEMORY_FREQS[idx], 130, 'triangle', soundEnabled);
    window.setTimeout(() => setLitTile((prev) => (prev === idx ? null : prev)), 160);

    if (sequence[userStep] !== idx) {
      playSynthTone(145, 260, 'sawtooth', soundEnabled);
      setStatus('failed');
      setBest((prev) => {
        const achieved = Math.max(prev, level - 1);
        writeBestScore('apex_web_memory_best', achieved);
        return achieved;
      });
      return;
    }

    const nextStep = userStep + 1;
    if (nextStep === sequence.length) {
      const nextLevel = level + 1;
      setLevel(nextLevel);
      setBest((prev) => {
        const achieved = Math.max(prev, level);
        writeBestScore('apex_web_memory_best', achieved);
        return achieved;
      });
      const nextSeq = [...sequence, Math.floor(Math.random() * 16)];
      setSequence(nextSeq);
      setStatus('watching');
      const t = window.setTimeout(() => playSequence(nextSeq), 460);
      timersRef.current.push(t);
    } else {
      setUserStep(nextStep);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            Level <strong className="text-[#2E7BFF] text-sm ml-1">{level}</strong>
          </span>
          <span className="text-slate-500 dark:text-[#8E9FBE]">
            Best Cleared <strong className="ml-1">{best}</strong>
          </span>
          <span className="font-medium text-slate-600 dark:text-[#A5B4CF]">
            {status === 'watching'
              ? 'Watch the neural pulse…'
              : status === 'input'
              ? `Repeat pattern (${userStep}/${sequence.length})`
              : status === 'failed'
              ? 'Sequence broken — try again!'
              : 'Press Start to test recall'}
          </span>
        </div>
        <button
          type="button"
          onClick={startGame}
          className="h-8 px-3.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          {status === 'idle' || status === 'failed' ? <Play className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
          <span>{status === 'idle' ? 'Start Challenge' : 'Restart'}</span>
        </button>
      </div>

      <div className="max-w-sm mx-auto grid grid-cols-4 gap-2.5">
        {Array.from({ length: 16 }, (_, idx) => {
          const isLit = litTile === idx;
          return (
            <motion.button
              key={idx}
              type="button"
              whileTap={{ scale: 0.94 }}
              disabled={status !== 'input'}
              onClick={() => handleTileTap(idx)}
              className={`aspect-square rounded-xl border transition-colors ${
                isLit
                  ? 'bg-[#2E7BFF] border-[#7EB0FF] shadow-[0_0_24px_rgba(46,123,255,0.65)]'
                  : status === 'failed'
                  ? 'bg-red-500/10 border-red-500/30'
                  : 'bg-slate-100 dark:bg-[#0D162C] border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60'
              }`}
              aria-label={`Memory node ${idx + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// GAME 3: QUANTUM 2048 (Framer Motion Sliding Number Fusion Puzzle)
// ============================================================================
type Grid4x4 = number[][];

function createEmptyGrid(): Grid4x4 {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(grid: Grid4x4): Grid4x4 {
  const next = grid.map((r) => [...r]);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; moved: boolean } {
  const nonZero = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  const moved = merged.some((v, idx) => v !== row[idx]);
  return { row: merged, gained, moved };
}

function rotateGridClockwise(grid: Grid4x4): Grid4x4 {
  const res = createEmptyGrid();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      res[c][3 - r] = grid[r][c];
    }
  }
  return res;
}

function moveGrid(grid: Grid4x4, dir: 'left' | 'right' | 'up' | 'down') {
  const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
  let working = grid.map((r) => [...r]);
  for (let i = 0; i < rotations; i++) working = rotateGridClockwise(working);

  let gained = 0;
  let moved = false;
  working = working.map((row) => {
    const out = slideRowLeft(row);
    gained += out.gained;
    if (out.moved) moved = true;
    return out.row;
  });

  for (let i = 0; i < (4 - rotations) % 4; i++) working = rotateGridClockwise(working);
  return { grid: moved ? addRandomTile(working) : grid, gained, moved };
}

function hasValidMove(grid: Grid4x4): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_STYLES: Record<number, string> = {
  0: 'bg-slate-200/70 dark:bg-[#0D162C] text-transparent',
  2: 'bg-slate-100 dark:bg-[#172544] text-slate-900 dark:text-white',
  4: 'bg-blue-100 dark:bg-[#1D325E] text-slate-900 dark:text-blue-100',
  8: 'bg-blue-500 text-white',
  16: 'bg-[#2E7BFF] text-white',
  32: 'bg-indigo-600 text-white',
  64: 'bg-violet-600 text-white',
  128: 'bg-purple-600 text-white',
  256: 'bg-fuchsia-600 text-white',
  512: 'bg-emerald-600 text-white',
  1024: 'bg-teal-600 text-white',
  2048: 'bg-amber-500 text-slate-950',
};

const Quantum2048Game: React.FC<{ soundEnabled: boolean }> = ({ soundEnabled }) => {
  const [grid, setGrid] = useState<Grid4x4>(() => addRandomTile(addRandomTile(createEmptyGrid())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBestScore('apex_web_2048_best'));
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const performMove = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      setGrid((prev) => {
        const res = moveGrid(prev, dir);
        if (!res.moved) return prev;
        if (res.gained > 0) {
          playSynthTone(420 + Math.min(480, res.gained), 85, 'sine', soundEnabled);
          setScore((s) => {
            const nextScore = s + res.gained;
            setBest((b) => {
              const nextBest = Math.max(b, nextScore);
              writeBestScore('apex_web_2048_best', nextBest);
              return nextBest;
            });
            return nextScore;
          });
        }
        return res.grid;
      });
    },
    [soundEnabled]
  );

  const reset = () => {
    setGrid(addRandomTile(addRandomTile(createEmptyGrid())));
    setScore(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') performMove('left');
        if (e.key === 'ArrowRight') performMove('right');
        if (e.key === 'ArrowUp') performMove('up');
        if (e.key === 'ArrowDown') performMove('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [performMove]);

  const stuck = !hasValidMove(grid);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            Score <strong className="text-slate-950 dark:text-white text-sm ml-1">{score}</strong>
          </span>
          <span className="text-slate-500 dark:text-[#8E9FBE]">
            Best <strong className="ml-1">{Math.max(best, score)}</strong>
          </span>
          {stuck && <span className="font-semibold text-amber-500">No moves left — reset to play again</span>}
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Board</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
        <div
          onTouchStart={(e) => {
            if (e.touches[0]) {
              touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current || !e.changedTouches[0]) return;
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
            touchStartRef.current = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) performMove(dx > 0 ? 'right' : 'left');
            else performMove(dy > 0 ? 'down' : 'up');
          }}
          className="w-full max-w-[300px] aspect-square p-2.5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-100/80 dark:bg-[#080E1E] grid grid-cols-4 gap-2 select-none touch-none"
        >
          {grid.flat().map((val, idx) => (
            <motion.div
              key={`${idx}-${val}`}
              initial={val > 0 ? { scale: 0.88, opacity: 0.8 } : false}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.16, ease: APEX_EASE }}
              className={`rounded-xl flex items-center justify-center font-display font-bold tabular-nums text-base sm:text-lg ${
                TILE_STYLES[val] || 'bg-amber-400 text-slate-950'
              }`}
            >
              {val > 0 ? val : ''}
            </motion.div>
          ))}
        </div>

        {/* Touch / Click Directional Pad */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mb-1">
            Arrow keys, swipe, or tap
          </div>
          <button
            type="button"
            onClick={() => performMove('up')}
            className="w-11 h-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0D162C] hover:border-[#2E7BFF] flex items-center justify-center"
            aria-label="Slide tiles up"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => performMove('left')}
              className="w-11 h-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0D162C] hover:border-[#2E7BFF] flex items-center justify-center"
              aria-label="Slide tiles left"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => performMove('down')}
              className="w-11 h-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0D162C] hover:border-[#2E7BFF] flex items-center justify-center"
              aria-label="Slide tiles down"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => performMove('right')}
              className="w-11 h-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0D162C] hover:border-[#2E7BFF] flex items-center justify-center"
              aria-label="Slide tiles right"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MAIN WEBSITE ARCADE CONTAINER
// ============================================================================
export const WebsiteMiniGames: React.FC = () => {
  const [activeGame, setActiveGame] = useState<MiniGameId>('orbit');
  const [soundEnabled, setSoundEnabled] = useState(true);

  const tabs: Array<{ id: MiniGameId; label: string; desc: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'orbit', label: 'Orbit Blaster', desc: '60fps Canvas Arcade', icon: Rocket },
    { id: 'memory', label: 'Neural Memory', desc: '4×4 Synaptic Recall', icon: Brain },
    { id: 'quantum2048', label: 'Quantum 2048', desc: 'Animated Tile Fusion', icon: Grid2x2 },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-5 sm:p-7 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-[#17223E] pb-4">
        <div className="flex items-center gap-2.5">
          <Gamepad2 className="w-5 h-5 text-[#2E7BFF]" />
          <div>
            <div className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white">
              APEXNOVA Interactive Arcade
            </div>
            <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
              Playable right here in your browser · Scores saved locally
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 text-xs text-slate-500 dark:text-[#8E9FBE]">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            <span>3 Built-In Games</span>
          </div>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-semibold inline-flex items-center gap-1.5"
            aria-label={soundEnabled ? 'Mute game audio' : 'Unmute game audio'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#2E7BFF]" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
            <span>{soundEnabled ? 'SFX On' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {/* Game Switcher Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeGame === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveGame(tab.id)}
              className={`px-4 py-3 rounded-xl border text-left transition-colors flex items-center gap-3 ${
                active
                  ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 text-slate-950 dark:text-white'
                  : 'border-slate-200 dark:border-[#1B2745] hover:border-[#2E7BFF]/50 text-slate-600 dark:text-[#9AA9C6]'
              }`}
            >
              <Icon className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-[#2E7BFF]' : 'text-slate-400'}`} />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{tab.label}</div>
                <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">{tab.desc}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Animated Game Viewport */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeGame}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: APEX_EASE }}
        >
          {activeGame === 'orbit' && <OrbitBlasterGame soundEnabled={soundEnabled} />}
          {activeGame === 'memory' && <NeuralMemoryGame soundEnabled={soundEnabled} />}
          {activeGame === 'quantum2048' && <Quantum2048Game soundEnabled={soundEnabled} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
