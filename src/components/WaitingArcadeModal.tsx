import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Crosshair,
  Flame,
  Gamepad2,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import shootingStarImaxImg from '../assets/images/shooting_star_imax_1796394569197.jpg';

export type ArcadeGameId = 'blaster' | 'runner' | 'snake' | '2048' | 'shooting3d';

interface WaitingArcadeModalProps {
  open: boolean;
  onClose: () => void;
  buildBusy: boolean;
  buildLabel: string;
  buildCompletedMessage?: string | null;
  onReturnToBuild?: () => void;
  onEarnXp?: (xp: number, reason: string) => void;
  onOpenShootingStar3D?: () => void;
  initialGame?: ArcadeGameId;
}

const BEST_SCORE_PREFIX = 'apexnova_arcade_best_v2_';

function loadBestScore(game: ArcadeGameId): number {
  try {
    return Number(localStorage.getItem(`${BEST_SCORE_PREFIX}${game}`) || '0') || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(game: ArcadeGameId, score: number): number {
  const best = Math.max(score, loadBestScore(game));
  try {
    localStorage.setItem(`${BEST_SCORE_PREFIX}${game}`, String(best));
  } catch {
    // ignore storage errors
  }
  return best;
}

// =============================================================================
// GAME 1: NOVA RUNNER (Fixed for both Phone Touch & Desktop Keyboard!)
// =============================================================================
const NovaRunnerGame: React.FC<{
  onBestChange: (best: number) => void;
  onEarnXp?: (xp: number, reason: string) => void;
}> = ({ onBestChange, onEarnXp }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<'TITLE_MENU' | 'PLAYING' | 'GAME_OVER'>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBestScore('runner'));

  const stateRef = useRef({
    status: 'TITLE_MENU' as 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER',
    playerY: 168,
    vy: 0,
    jumpsLeft: 2,
    speed: 315,
    score: 0,
    spawnTimer: 0.75,
    obstacles: [] as Array<{ x: number; w: number; h: number; type: 'spike' | 'drone' }>,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>,
    bgOffset: 0,
  });

  const emitParticles = useCallback((x: number, y: number, color: string, count = 8) => {
    for (let i = 0; i < count; i++) {
      stateRef.current.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 190,
        vy: (Math.random() - 0.85) * 170,
        life: 0.35 + Math.random() * 0.25,
        color,
      });
    }
  }, []);

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.status = 'PLAYING';
    s.playerY = 168;
    s.vy = 0;
    s.jumpsLeft = 2;
    s.speed = 315;
    s.score = 0;
    s.spawnTimer = 0.7;
    s.obstacles = [];
    s.particles = [];
    setScore(0);
    setGameState('PLAYING');
    // Immediately give a crisp opening hop feel only if user taps while playing
  }, []);

  const triggerJump = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'PLAYING') {
      startGame();
      return;
    }
    if (s.jumpsLeft > 0) {
      s.vy = s.jumpsLeft === 2 ? -510 : -455;
      s.jumpsLeft -= 1;
      emitParticles(74, s.playerY + 26, s.jumpsLeft === 1 ? '#2E7BFF' : '#38BDF8', 7);
    }
  }, [emitParticles, startGame]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = typeof e.key === 'string' ? e.key.toLowerCase() : '';
      if (e.code === 'Space' || e.code === 'ArrowUp' || k === 'w') {
        e.preventDefault();
        triggerJump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerJump]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const GROUND_Y = 196;
    const PLAYER_X = 64;
    const PLAYER_SIZE = 28;

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const s = stateRef.current;

      if (canvas && ctx) {
        const W = canvas.width;
        const H = canvas.height;

        if (s.status === 'PLAYING') {
          s.speed = Math.min(620, s.speed + dt * 15);
          s.score += dt * 16;
          setScore(Math.floor(s.score));
          s.bgOffset = (s.bgOffset + s.speed * dt * 0.45) % 40;

          // Physics
          s.vy += 1420 * dt;
          s.playerY += s.vy * dt;
          if (s.playerY >= GROUND_Y - PLAYER_SIZE) {
            s.playerY = GROUND_Y - PLAYER_SIZE;
            s.vy = 0;
            s.jumpsLeft = 2;
          }

          // Spawn obstacles
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0) {
            const isDrone = s.score > 45 && Math.random() < 0.34;
            s.obstacles.push({
              x: W + 24,
              w: isDrone ? 30 : 20 + Math.random() * 14,
              h: isDrone ? 20 : 26 + Math.random() * 22,
              type: isDrone ? 'drone' : 'spike',
            });
            s.spawnTimer = Math.max(0.58, 1.3 - (s.speed - 315) / 620) + Math.random() * 0.35;
          }

          // Update & collide
          for (let i = s.obstacles.length - 1; i >= 0; i--) {
            const ob = s.obstacles[i];
            ob.x -= s.speed * dt;
            if (ob.x + ob.w < -20) {
              s.obstacles.splice(i, 1);
              continue;
            }
            const obY = ob.type === 'drone' ? GROUND_Y - 56 : GROUND_Y - ob.h;
            const pad = 5;
            if (
              PLAYER_X + PLAYER_SIZE - pad > ob.x + 3 &&
              PLAYER_X + pad < ob.x + ob.w - 3 &&
              s.playerY + PLAYER_SIZE - pad > obY + 3 &&
              s.playerY + pad < obY + ob.h - 3
            ) {
              s.status = 'GAME_OVER';
              emitParticles(PLAYER_X + 14, s.playerY + 14, '#EF4444', 18);
              const finalScore = Math.floor(s.score);
              const nextBest = saveBestScore('runner', finalScore);
              setBest(nextBest);
              onBestChange(nextBest);
              setGameState('GAME_OVER');
              if (finalScore >= 10) {
                onEarnXp?.(Math.min(60, 15 + Math.floor(finalScore / 15)), 'Nova Runner run');
              }
            }
          }
        }

        // Particles
        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) s.particles.splice(i, 1);
        }

        // Render
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#070C1B');
        grad.addColorStop(1, '#0E1935');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Moving cyber grid
        ctx.strokeStyle = 'rgba(46, 123, 255, 0.13)';
        ctx.lineWidth = 1;
        for (let gx = -s.bgOffset; gx < W; gx += 40) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, GROUND_Y);
          ctx.stroke();
        }
        ctx.strokeStyle = '#2E7BFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, GROUND_Y);
        ctx.lineTo(W, GROUND_Y);
        ctx.stroke();

        // Player
        ctx.save();
        ctx.shadowColor = '#2E7BFF';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(PLAYER_X, s.playerY, PLAYER_SIZE, PLAYER_SIZE);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(PLAYER_X + 16, s.playerY + 6, 7, 7);
        ctx.restore();

        // Obstacles
        for (const ob of s.obstacles) {
          const obY = ob.type === 'drone' ? GROUND_Y - 56 : GROUND_Y - ob.h;
          ctx.save();
          ctx.shadowColor = ob.type === 'drone' ? '#A855F7' : '#F43F5E';
          ctx.shadowBlur = 10;
          ctx.fillStyle = ob.type === 'drone' ? '#A855F7' : '#F43F5E';
          ctx.fillRect(ob.x, obY, ob.w, ob.h);
          ctx.restore();
        }

        // Particles
        for (const p of s.particles) {
          ctx.globalAlpha = Math.max(0, p.life * 2);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, 4, 4);
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [emitParticles, onBestChange, onEarnXp]);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500 dark:text-[#8E9FBE]">
          Double-jump over neon barriers &amp; drones
        </span>
        <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
          <span className="text-[#2E7BFF]">SCORE {score}</span>
          <span className="text-amber-500 inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" /> {best}
          </span>
        </div>
      </div>

      {/* Canvas wrapper: overlay buttons are siblings OUTSIDE canvas pointerdown so clicks NEVER get swallowed */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-[#070C1B]">
        <canvas
          ref={canvasRef}
          width={580}
          height={240}
          onPointerDown={(e) => {
            if (stateRef.current.status === 'PLAYING') {
              e.preventDefault();
              triggerJump();
            }
          }}
          className="w-full h-auto block touch-none cursor-pointer"
        />

        {gameState !== 'PLAYING' && (
          <div className="absolute inset-0 bg-[#060913]/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-lg font-display font-bold text-white">
              {gameState === 'GAME_OVER' ? `Run Complete — Score ${score}` : 'NOVA RUNNER'}
            </div>
            <p className="text-xs text-[#9EB0D0] max-w-xs">
              Press Space / Up Arrow or tap the big Jump button below. Tap twice mid-air to double-jump!
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                startGame();
              }}
              className="min-h-[46px] px-6 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] active:scale-95 text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform"
            >
              {gameState === 'GAME_OVER' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{gameState === 'GAME_OVER' ? 'Play Again' : 'Start Run'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Dedicated zero-lag Mobile & Desktop Jump Pad */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          triggerJump();
        }}
        className="w-full min-h-[52px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] active:scale-[0.98] text-white font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 touch-none transition-transform shadow-sm"
      >
        <Zap className="w-4 h-4" />
        <span>{gameState === 'PLAYING' ? 'TAP TO JUMP / DOUBLE JUMP' : 'TAP TO START RUNNER'}</span>
      </button>
    </div>
  );
};

// =============================================================================
// GAME 2: NEON SNAKE (Ref-driven stable loop — auto-starts on D-Pad/Arrow/Swipe!)
// =============================================================================
const NeonSnakeGame: React.FC<{
  onBestChange: (best: number) => void;
  onEarnXp?: (xp: number, reason: string) => void;
}> = ({ onBestChange, onEarnXp }) => {
  const GRID = 16;
  const [status, setStatus] = useState<'TITLE_MENU' | 'PLAYING' | 'GAME_OVER'>('TITLE_MENU');
  const [snake, setSnake] = useState<Array<{ x: number; y: number }>>([
    { x: 8, y: 8 },
    { x: 7, y: 8 },
    { x: 6, y: 8 },
  ]);
  const [food, setFood] = useState<{ x: number; y: number }>({ x: 12, y: 8 });
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBestScore('snake'));

  const statusRef = useRef<'TITLE_MENU' | 'PLAYING' | 'GAME_OVER'>('TITLE_MENU');
  const snakeRef = useRef<Array<{ x: number; y: number }>>([
    { x: 8, y: 8 },
    { x: 7, y: 8 },
    { x: 6, y: 8 },
  ]);
  const foodRef = useRef<{ x: number; y: number }>({ x: 12, y: 8 });
  const scoreRef = useRef(0);
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const queuedDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const spawnFood = (occupied: Array<{ x: number; y: number }>) => {
    for (let tries = 0; tries < 100; tries++) {
      const fx = Math.floor(Math.random() * GRID);
      const fy = Math.floor(Math.random() * GRID);
      if (!occupied.some((p) => p.x === fx && p.y === fy)) {
        return { x: fx, y: fy };
      }
    }
    return { x: 2, y: 2 };
  };

  const startGame = useCallback((initialDir?: { x: number; y: number }) => {
    const initSnake = [
      { x: 8, y: 8 },
      { x: 7, y: 8 },
      { x: 6, y: 8 },
    ];
    const startDir = initialDir && initialDir.x !== -1 ? initialDir : { x: 1, y: 0 };
    const initFood = spawnFood(initSnake);
    snakeRef.current = initSnake;
    foodRef.current = initFood;
    scoreRef.current = 0;
    dirRef.current = startDir;
    queuedDirRef.current = startDir;
    statusRef.current = 'PLAYING';
    setSnake(initSnake);
    setFood(initFood);
    setScore(0);
    setStatus('PLAYING');
  }, []);

  const changeDir = useCallback(
    (nx: number, ny: number) => {
      if (statusRef.current !== 'PLAYING') {
        startGame({ x: nx, y: ny });
        return;
      }
      const cur = dirRef.current;
      if (cur.x === -nx && cur.y === -ny) return;
      queuedDirRef.current = { x: nx, y: ny };
    },
    [startGame]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowUp' || k === 'w') {
        e.preventDefault();
        changeDir(0, -1);
      } else if (e.key === 'ArrowDown' || k === 's') {
        e.preventDefault();
        changeDir(0, 1);
      } else if (e.key === 'ArrowLeft' || k === 'a') {
        e.preventDefault();
        changeDir(-1, 0);
      } else if (e.key === 'ArrowRight' || k === 'd') {
        e.preventDefault();
        changeDir(1, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [changeDir]);

  // Single stable timer loop driven completely by refs (zero reset lag on food eat!)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let alive = true;

    const step = () => {
      if (!alive) return;
      if (statusRef.current === 'PLAYING') {
        const nextDir = queuedDirRef.current;
        dirRef.current = nextDir;
        const prev = snakeRef.current;
        const head = { x: prev[0].x + nextDir.x, y: prev[0].y + nextDir.y };

        const hitWall = head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID;
        const hitSelf = prev.slice(0, -1).some((seg) => seg.x === head.x && seg.y === head.y);

        if (hitWall || hitSelf) {
          statusRef.current = 'GAME_OVER';
          const finalScore = scoreRef.current;
          const nextBest = saveBestScore('snake', finalScore);
          setBest(nextBest);
          onBestChange(nextBest);
          setStatus('GAME_OVER');
          if (finalScore >= 10) {
            onEarnXp?.(Math.min(60, 15 + Math.floor(finalScore / 4)), 'Neon Snake run');
          }
        } else {
          const ate = head.x === foodRef.current.x && head.y === foodRef.current.y;
          const nextSnake = ate ? [head, ...prev] : [head, ...prev.slice(0, -1)];
          snakeRef.current = nextSnake;
          setSnake(nextSnake);

          if (ate) {
            scoreRef.current += 10;
            setScore(scoreRef.current);
            const nextFood = spawnFood(nextSnake);
            foodRef.current = nextFood;
            setFood(nextFood);
          }
        }
      }

      const speedMs = Math.max(78, 150 - Math.floor(scoreRef.current / 20) * 6);
      timer = setTimeout(step, speedMs);
    };

    timer = setTimeout(step, 145);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [onBestChange, onEarnXp]);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500 dark:text-[#8E9FBE]">
          Swipe, tap D-pad, or press Arrow / WASD keys
        </span>
        <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
          <span className="text-emerald-500">SCORE {score}</span>
          <span className="text-amber-500 inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" /> {best}
          </span>
        </div>
      </div>

      <div
        className="relative mx-auto w-full max-w-[300px] aspect-square rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-[#070C1B] p-2 touch-none"
        onTouchStart={(e) => {
          touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
          const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) changeDir(dx > 0 ? 1 : -1, 0);
          else changeDir(0, dy > 0 ? 1 : -1);
        }}
      >
        <div
          className="w-full h-full grid gap-[2px]"
          style={{ gridTemplateColumns: `repeat(${GRID}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: GRID * GRID }).map((_, idx) => {
            const x = idx % GRID;
            const y = Math.floor(idx / GRID);
            const isHead = snake[0]?.x === x && snake[0]?.y === y;
            const isBody = !isHead && snake.some((s) => s.x === x && s.y === y);
            const isFood = food.x === x && food.y === y;
            return (
              <div
                key={idx}
                className={`rounded-[3px] ${
                  isHead
                    ? 'bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]'
                    : isBody
                    ? 'bg-[#2E7BFF]'
                    : isFood
                    ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]'
                    : 'bg-[#0F1830]'
                }`}
              />
            );
          })}
        </div>

        {status !== 'PLAYING' && (
          <div className="absolute inset-0 rounded-2xl bg-[#060913]/82 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-lg font-display font-bold text-white">
              {status === 'GAME_OVER' ? `Game Over — ${score} pts` : 'NEON SNAKE'}
            </div>
            <p className="text-xs text-[#9EB0D0]">
              Collect emerald orbs. Tap Start or press any direction!
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                startGame();
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {status === 'GAME_OVER' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'GAME_OVER' ? 'Play Again' : 'Start Snake'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Zero-lag Touch D-Pad (Works on Phones & Tablets & Mouse) */}
      <div className="flex flex-col items-center gap-1.5 pt-1">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            changeDir(0, -1);
          }}
          className="w-16 h-12 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
          aria-label="Move Up"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              changeDir(-1, 0);
            }}
            className="w-16 h-12 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
            aria-label="Move Left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              changeDir(0, 1);
            }}
            className="w-16 h-12 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
            aria-label="Move Down"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              changeDir(1, 0);
            }}
            className="w-16 h-12 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
            aria-label="Move Right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// GAME 3: 2048 NOVA (Swipe + Mobile Buttons + Upper/Lowercase Keyboard!)
// =============================================================================
function createEmpty2048(): number[][] {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(board: number[][]): number[][] {
  const next = board.map((r) => [...r]);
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

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const nonZero = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function rotateCW(board: number[][]): number[][] {
  const out = createEmpty2048();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[c][3 - r] = board[r][c];
    }
  }
  return out;
}

function hasMovesLeft(board: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) return true;
      if (r < 3 && board[r][c] === board[r + 1][c]) return true;
      if (c < 3 && board[r][c] === board[r][c + 1]) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, string> = {
  0: 'bg-[#0F1830] text-transparent',
  2: 'bg-[#172546] text-[#DCE6FA]',
  4: 'bg-[#1D3260] text-white',
  8: 'bg-[#2E7BFF] text-white',
  16: 'bg-[#1D64E8] text-white',
  32: 'bg-[#6366F1] text-white',
  64: 'bg-[#7C5CFF] text-white',
  128: 'bg-[#0EA5E9] text-white',
  256: 'bg-[#10B981] text-white',
  512: 'bg-[#F59E0B] text-slate-950',
  1024: 'bg-[#F97316] text-white',
  2048: 'bg-[#EC4899] text-white shadow-[0_0_16px_#EC4899]',
};

const Nova2048Game: React.FC<{
  onBestChange: (best: number) => void;
  onEarnXp?: (xp: number, reason: string) => void;
}> = ({ onBestChange, onEarnXp }) => {
  const initBoard = () => addRandomTile(addRandomTile(createEmpty2048()));
  const [board, setBoard] = useState<number[][]>(initBoard);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBestScore('2048'));
  const [gameOver, setGameOver] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const xpAwardedRef = useRef(false);

  const resetGame = useCallback(() => {
    setBoard(initBoard());
    setScore(0);
    setGameOver(false);
    xpAwardedRef.current = false;
  }, []);

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      setBoard((prev) => {
        if (!hasMovesLeft(prev)) return prev;
        let working = prev.map((r) => [...r]);
        const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
        for (let i = 0; i < rotations; i++) working = rotateCW(working);

        let gained = 0;
        working = working.map((row) => {
          const res = slideRowLeft(row);
          gained += res.gained;
          return res.row;
        });

        for (let i = 0; i < (4 - rotations) % 4; i++) working = rotateCW(working);

        const changed = JSON.stringify(prev) !== JSON.stringify(working);
        if (!changed) return prev;

        const withNew = addRandomTile(working);
        setScore((s) => {
          const ns = s + gained;
          const nb = saveBestScore('2048', ns);
          setBest(nb);
          onBestChange(nb);
          if (ns >= 128 && !xpAwardedRef.current) {
            xpAwardedRef.current = true;
            onEarnXp?.(30, '2048 Nova puzzle milestone');
          }
          return ns;
        });
        if (!hasMovesLeft(withNew)) {
          setGameOver(true);
        }
        return withNew;
      });
    },
    [onBestChange, onEarnXp]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || k === 'a') {
        e.preventDefault();
        move('left');
      } else if (e.key === 'ArrowRight' || k === 'd') {
        e.preventDefault();
        move('right');
      } else if (e.key === 'ArrowUp' || k === 'w') {
        e.preventDefault();
        move('up');
      } else if (e.key === 'ArrowDown' || k === 's') {
        e.preventDefault();
        move('down');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [move]);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between text-xs gap-2">
        <span className="text-slate-500 dark:text-[#8E9FBE]">
          Swipe, tap arrows, or use keyboard
        </span>
        <div className="flex items-center gap-2.5 font-mono font-bold tabular-nums shrink-0">
          <span className="text-[#2E7BFF]">SCORE {score}</span>
          <span className="text-amber-500 inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" /> {best}
          </span>
          <button
            type="button"
            onClick={resetGame}
            className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF]"
            title="Restart 2048"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className="relative mx-auto w-full max-w-[300px] aspect-square rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-[#070C1B] p-2.5 touch-none"
        onTouchStart={(e) => {
          touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
          const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
          else move(dy > 0 ? 'down' : 'up');
        }}
      >
        <div className="grid grid-cols-4 gap-2 w-full h-full">
          {board.flat().map((val, idx) => (
            <div
              key={idx}
              className={`rounded-xl flex items-center justify-center font-display font-extrabold text-lg sm:text-xl transition-colors ${
                TILE_COLORS[val] || 'bg-[#EC4899] text-white'
              }`}
            >
              {val > 0 ? val : ''}
            </div>
          ))}
        </div>

        {gameOver && (
          <div className="absolute inset-0 rounded-2xl bg-[#060913]/82 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-lg font-display font-bold text-white">
              No Moves Left — {score} pts
            </div>
            <button
              type="button"
              onClick={resetGame}
              className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        )}
      </div>

      {/* On-Screen Slide Pad (Makes 2048 effortless on phones & tablets) */}
      <div className="flex flex-col items-center gap-1.5 pt-1">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            move('up');
          }}
          className="w-16 h-11 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
          aria-label="Slide Up"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              move('left');
            }}
            className="w-16 h-11 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
            aria-label="Slide Left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              move('down');
            }}
            className="w-16 h-11 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
            aria-label="Slide Down"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              move('right');
            }}
            className="w-16 h-11 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-100 dark:bg-[#111B33] active:bg-[#2E7BFF] active:text-white inline-flex items-center justify-center touch-none"
            aria-label="Slide Right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// GAME 4: NOVA BLASTER (Instant-Dopamine Tap/Click Target Arcade for Phone & PC!)
// =============================================================================
interface BlasterOrb {
  id: number;
  x: number;
  y: number;
  r: number;
  vy: number;
  kind: 'normal' | 'gold' | 'hazard';
  color: string;
}

const NovaBlasterGame: React.FC<{
  onBestChange: (best: number) => void;
  onEarnXp?: (xp: number, reason: string) => void;
}> = ({ onBestChange, onEarnXp }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'TITLE_MENU' | 'PLAYING' | 'GAME_OVER'>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [lives, setLives] = useState(3);
  const [best, setBest] = useState(() => loadBestScore('blaster'));

  const ref = useRef({
    status: 'TITLE_MENU' as 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER',
    orbs: [] as BlasterOrb[],
    sparks: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>,
    nextId: 1,
    spawnTimer: 0.4,
    score: 0,
    combo: 1,
    lives: 3,
    elapsed: 0,
  });

  const startGame = useCallback(() => {
    const s = ref.current;
    s.status = 'PLAYING';
    s.orbs = [];
    s.sparks = [];
    s.spawnTimer = 0.25;
    s.score = 0;
    s.combo = 1;
    s.lives = 3;
    s.elapsed = 0;
    setScore(0);
    setCombo(1);
    setLives(3);
    setStatus('PLAYING');
  }, []);

  const handleCanvasPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const s = ref.current;
      if (s.status !== 'PLAYING') return;
      e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * canvas.height;

      // Check hit with generous touch hitbox (+12px)
      let hitIdx = -1;
      for (let i = s.orbs.length - 1; i >= 0; i--) {
        const o = s.orbs[i];
        const dist = Math.hypot(px - o.x, py - o.y);
        if (dist <= o.r + 14) {
          hitIdx = i;
          break;
        }
      }

      if (hitIdx >= 0) {
        const orb = s.orbs[hitIdx];
        s.orbs.splice(hitIdx, 1);
        for (let k = 0; k < 12; k++) {
          s.sparks.push({
            x: orb.x,
            y: orb.y,
            vx: (Math.random() - 0.5) * 260,
            vy: (Math.random() - 0.5) * 260,
            life: 0.4,
            color: orb.color,
          });
        }
        if (orb.kind === 'hazard') {
          s.lives -= 1;
          s.combo = 1;
          setLives(s.lives);
          setCombo(1);
          if (s.lives <= 0) {
            s.status = 'GAME_OVER';
            const nb = saveBestScore('blaster', s.score);
            setBest(nb);
            onBestChange(nb);
            setStatus('GAME_OVER');
            if (s.score >= 20) {
              onEarnXp?.(Math.min(70, 20 + Math.floor(s.score / 25)), 'Nova Blaster run');
            }
          }
        } else {
          const pts = (orb.kind === 'gold' ? 30 : 10) * s.combo;
          s.score += pts;
          s.combo = Math.min(8, s.combo + 1);
          setScore(s.score);
          setCombo(s.combo);
        }
      } else {
        s.combo = 1;
        setCombo(1);
      }
    },
    [onBestChange, onEarnXp]
  );

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const s = ref.current;

      if (canvas && ctx) {
        const W = canvas.width;
        const H = canvas.height;

        if (s.status === 'PLAYING') {
          s.elapsed += dt;
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0) {
            const roll = Math.random();
            const kind: BlasterOrb['kind'] =
              roll < 0.16 ? 'gold' : roll < 0.3 ? 'hazard' : 'normal';
            const r = kind === 'gold' ? 19 : kind === 'hazard' ? 22 : 24;
            s.orbs.push({
              id: s.nextId++,
              x: r + 16 + Math.random() * (W - (r + 16) * 2),
              y: -r,
              r,
              vy: (95 + Math.min(170, s.elapsed * 4.5)) * (kind === 'gold' ? 1.25 : 1),
              kind,
              color: kind === 'gold' ? '#F59E0B' : kind === 'hazard' ? '#EF4444' : '#38BDF8',
            });
            s.spawnTimer = Math.max(0.32, 0.82 - s.elapsed * 0.012);
          }

          for (let i = s.orbs.length - 1; i >= 0; i--) {
            const o = s.orbs[i];
            o.y += o.vy * dt;
            if (o.y - o.r > H) {
              s.orbs.splice(i, 1);
              if (o.kind !== 'hazard') {
                s.lives -= 1;
                s.combo = 1;
                setLives(s.lives);
                setCombo(1);
                if (s.lives <= 0) {
                  s.status = 'GAME_OVER';
                  const nb = saveBestScore('blaster', s.score);
                  setBest(nb);
                  onBestChange(nb);
                  setStatus('GAME_OVER');
                  if (s.score >= 20) {
                    onEarnXp?.(Math.min(70, 20 + Math.floor(s.score / 25)), 'Nova Blaster run');
                  }
                }
              }
            }
          }
        }

        for (let i = s.sparks.length - 1; i >= 0; i--) {
          const sp = s.sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.life -= dt;
          if (sp.life <= 0) s.sparks.splice(i, 1);
        }

        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#070C1B');
        bg.addColorStop(1, '#101B38');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Shield line at bottom
        ctx.strokeStyle = 'rgba(46, 123, 255, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, H - 6);
        ctx.lineTo(W, H - 6);
        ctx.stroke();

        for (const o of s.orbs) {
          ctx.save();
          ctx.shadowColor = o.color;
          ctx.shadowBlur = 14;
          ctx.fillStyle = o.color;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#060913';
          ctx.font = 'bold 14px system-ui';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(o.kind === 'gold' ? '★' : o.kind === 'hazard' ? '✕' : '⚡', o.x, o.y);
          ctx.restore();
        }

        for (const sp of s.sparks) {
          ctx.globalAlpha = Math.max(0, sp.life * 2.4);
          ctx.fillStyle = sp.color;
          ctx.fillRect(sp.x, sp.y, 4, 4);
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onBestChange, onEarnXp]);

  return (
    <div className="space-y-3 select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500 dark:text-[#8E9FBE]">
          Tap blue/gold orbs for combos · Avoid red ✕ mines
        </span>
        <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
          <span className="text-rose-500">{'♥'.repeat(Math.max(0, lives))}</span>
          <span className="text-sky-400">x{combo}</span>
          <span className="text-[#2E7BFF]">SCORE {score}</span>
          <span className="text-amber-500 inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" /> {best}
          </span>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-[#070C1B]">
        <canvas
          ref={canvasRef}
          width={560}
          height={290}
          onPointerDown={handleCanvasPointer}
          className="w-full h-auto block touch-none cursor-crosshair"
        />

        {status !== 'PLAYING' && (
          <div className="absolute inset-0 bg-[#060913]/82 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-lg font-display font-bold text-white">
              {status === 'GAME_OVER' ? `Shield Down — Score ${score}` : 'NOVA BLASTER'}
            </div>
            <p className="text-xs text-[#9EB0D0] max-w-xs">
              Tap or click falling blue &amp; gold energy cores before they breach your shield. Chain hits up to 8x combo!
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                startGame();
              }}
              className="min-h-[46px] px-6 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {status === 'GAME_OVER' ? <RotateCcw className="w-4 h-4" /> : <Crosshair className="w-4 h-4" />}
              <span>{status === 'GAME_OVER' ? 'Play Again' : 'Launch Blaster'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// =============================================================================
// WAITING ARCADE MODAL SHELL
// =============================================================================
export const WaitingArcadeModal: React.FC<WaitingArcadeModalProps> = ({
  open,
  onClose,
  buildBusy,
  buildLabel,
  buildCompletedMessage,
  onReturnToBuild,
  onEarnXp,
  onOpenShootingStar3D,
  initialGame,
}) => {
  const [activeGame, setActiveGame] = useState<ArcadeGameId>(initialGame || 'blaster');
  const [, setBestTick] = useState(0);

  useEffect(() => {
    if (open && initialGame) {
      setActiveGame(initialGame);
    }
  }, [open, initialGame]);

  if (!open) return null;

  const tabs: Array<{ id: ArcadeGameId; label: string }> = [
    { id: 'blaster', label: 'Nova Blaster' },
    { id: 'runner', label: 'Nova Runner' },
    { id: 'snake', label: 'Neon Snake' },
    { id: '2048', label: '2048 Nova' },
    ...(onOpenShootingStar3D ? [{ id: 'shooting3d' as const, label: 'Shooting Star 3D' }] : []),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Waiting Lounge Arcade"
    >
      <div className="w-full max-w-2xl max-h-[94dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1122] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#182340]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/14 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                APEXNOVA Waiting Lounge
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Play mini-games or explore 3D while ApexNova AI makes your answer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A] shrink-0"
            aria-label="Close Arcade"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Background Build Status Banner */}
        {(buildBusy || buildCompletedMessage) && (
          <div
            className={`shrink-0 px-4 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
              buildBusy
                ? 'bg-[#2E7BFF]/10 border-[#2E7BFF]/25 text-[#1D64E8] dark:text-[#84B4FF]'
                : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {buildBusy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="font-semibold truncate">
                {buildBusy ? buildLabel || 'ApexNova AI is generating in the background…' : buildCompletedMessage}
              </span>
            </div>
            {!buildBusy && onReturnToBuild && (
              <button
                type="button"
                onClick={() => {
                  onReturnToBuild();
                  onClose();
                }}
                className="min-h-[32px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>View Result</span>
              </button>
            )}
          </div>
        )}

        {/* Game Selector Tabs — cleanly wrapped / scrollable so buttons NEVER overlap on phones */}
        <div className="shrink-0 grid grid-cols-2 sm:grid-cols-5 gap-1.5 px-4 sm:px-5 pt-3 pb-2 border-b border-slate-200/80 dark:border-[#16213D]">
          {tabs.map((t) => {
            const active = activeGame === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveGame(t.id)}
                className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate inline-flex items-center justify-center gap-1.5 ${
                  active
                    ? t.id === 'shooting3d'
                      ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white'
                      : 'bg-[#2E7BFF] text-white'
                    : 'bg-slate-100 dark:bg-[#111B33] text-slate-700 dark:text-[#B4C3DF] hover:bg-slate-200 dark:hover:bg-[#182647]'
                }`}
              >
                {t.id === 'shooting3d' && <Flame className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Game Stage */}
        <div className="flex-1 overflow-y-auto apex-scroll px-4 sm:px-5 py-4">
          {activeGame === 'blaster' && (
            <NovaBlasterGame onBestChange={() => setBestTick((v) => v + 1)} onEarnXp={onEarnXp} />
          )}
          {activeGame === 'runner' && (
            <NovaRunnerGame onBestChange={() => setBestTick((v) => v + 1)} onEarnXp={onEarnXp} />
          )}
          {activeGame === 'snake' && (
            <NeonSnakeGame onBestChange={() => setBestTick((v) => v + 1)} onEarnXp={onEarnXp} />
          )}
          {activeGame === '2048' && (
            <Nova2048Game onBestChange={() => setBestTick((v) => v + 1)} onEarnXp={onEarnXp} />
          )}
          {activeGame === 'shooting3d' && onOpenShootingStar3D && (
            <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#070E20] overflow-hidden text-center">
              <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-black">
                <img
                  src={shootingStarImaxImg}
                  alt="SS-01 to SS-07 Shooting Star interactive 3D game cutscene"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070E20] via-[#070E20]/30 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-left">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-orange-300">
                      Interactive Game Cutscene · 7 Acts
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-white">
                      Shooting Star 3D (SS-01 – SS-07)
                    </h3>
                  </div>
                </div>
              </div>
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-600 dark:text-[#9BB0D4] leading-relaxed max-w-md mx-auto">
                  Play the interactive 7-act galactic cutscene right inside the Games Lounge — switch stations SS-01 through SS-07, enter inside Earth, and free-roam space while ApexNova AI works in the background.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShootingStar3D();
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 hover:brightness-110 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-md transition-all"
                  >
                    <Flame className="w-4 h-4 shrink-0" />
                    <span>Play SS-01 – SS-07 Game Cutscene</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
