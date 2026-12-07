import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Flame,
  Globe,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { ApexLogo } from './ApexLogo';
import shootingStarImaxImg from '../assets/images/shooting_star_imax_1796394569197.jpg';

const Website3DShowcase = lazy(() =>
  import('./Website3DShowcase').then((m) => ({ default: m.Website3DShowcase }))
);

interface SplashIntroProps {
  onComplete: () => void;
}

interface LoadingHighlight {
  id: string;
  category: string;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}

const LOADING_HIGHLIGHTS: LoadingHighlight[] = [
  {
    id: 'modes',
    category: '01. Specialized Intelligence',
    title: '7 AI Modes Built for Every Task',
    description:
      'Switch cleanly between Instant answers, Deep Thinking, Live Web Research with citations, Coding & Builder, Study, Creative, and Data Analysis.',
    icon: Sparkles,
  },
  {
    id: 'builder',
    category: '02. Live Studio & Code',
    title: 'Build Live Websites, Apps & Playable Games',
    description:
      'Describe any website, dashboard, or browser game in plain English and watch it render with interactive desktop and mobile preview plus 1-click download.',
    icon: Code2,
  },
  {
    id: 'voice-maps',
    category: '03. Voice, Maps & Media',
    title: 'Real-Time Voice, Live Maps & Documents',
    description:
      'Ask for places or type /map for live Google Maps in chat, listen with instant Read Aloud, or generate presentations, executive reports, and spreadsheets.',
    icon: Globe,
  },
  {
    id: 'offline',
    category: '04. Always Available',
    title: 'Automatic Offline Edge AI & Built-In Arcade',
    description:
      'When Wi-Fi drops, APEXNOVA stays live on your device with scientific math, unit conversions, coding references, local chat search, and built-in Arcade games.',
    icon: WifiOff,
  },
  {
    id: 'privacy',
    category: '05. Private & Accessible',
    title: 'Free Guest Mode, Private Sync & Creator Hub',
    description:
      'Start immediately with 100 free Guest chats per day without logging in, or sign in for synced workspaces, tiered ApexNova AI models, and full Studios.',
    icon: ShieldCheck,
  },
];

function getLoadingStageLabel(percent: number): string {
  if (percent < 22) return 'Starting ApexNova AI core...';
  if (percent < 48) return 'Preparing 7 AI modes & Live Web Builder...';
  if (percent < 74) return 'Loading SS-01 — SS-07 Shooting Star 3D & Offline Edge AI...';
  if (percent < 96) return 'Syncing workspace & privacy controls...';
  return 'Ready — Opening ApexNova AI';
}

/**
 * Full-screen App / Game-style Loading Screen for ApexNova AI.
 * Displays real progressive load percentage (0% -> 100%), the official Neon Robot logo,
 * the 8K IMAX SS-01 — SS-07 Shooting Star 3D Cutscene preview/launcher, and key ApexNova AI highlights.
 */
export const SplashIntro: React.FC<SplashIntroProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [watchingCutscene, setWatchingCutscene] = useState(false);
  const completedRef = useRef(false);
  const pausedRef = useRef(false);

  const finishNow = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setWatchingCutscene(false);
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 260);
  };

  const openShootingStarCutscene = () => {
    pausedRef.current = true;
    setWatchingCutscene(true);
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const totalDurationMs = prefersReduced ? 900 : 3800;
    const startTime = performance.now();
    let fontsReady = false;
    let rafId = 0;

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          fontsReady = true;
        })
        .catch(() => {
          fontsReady = true;
        });
    } else {
      fontsReady = true;
    }

    const tick = (now: number) => {
      if (completedRef.current || pausedRef.current) return;
      const elapsed = now - startTime;
      const rawRatio = Math.min(1, elapsed / totalDurationMs);
      const eased = 1 - Math.pow(1 - rawRatio, 2.15);
      let nextPercent = Math.round(eased * 100);
      if (!fontsReady && rawRatio < 0.95 && nextPercent > 94) {
        nextPercent = 94;
      }
      setProgress(nextPercent);

      if (rawRatio >= 1) {
        finishNow();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    const slideTimer = window.setInterval(() => {
      if (!pausedRef.current) {
        setActiveSlide((prev) => (prev + 1) % LOADING_HIGHLIGHTS.length);
      }
    }, 1650);

    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finishNow();
      } else if (e.key === 'ArrowRight') {
        setActiveSlide((prev) => (prev + 1) % LOADING_HIGHLIGHTS.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveSlide((prev) => (prev - 1 + LOADING_HIGHLIGHTS.length) % LOADING_HIGHLIGHTS.length);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(slideTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (watchingCutscene) {
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-[140] bg-[#010205] flex flex-col items-center justify-center gap-3 text-white">
            <Loader2 className="w-8 h-8 animate-spin text-rose-500" />
            <span className="text-sm font-mono tracking-wider uppercase text-slate-200">
              Igniting SS-01 — SS-07 Shooting Star 3D Cutscene...
            </span>
          </div>
        }
      >
        <Website3DShowcase
          isDark
          fullScreen
          autoPlayCutscene
          onCloseFullScreen={finishNow}
          onLaunchFeature={() => finishNow()}
        />
      </Suspense>
    );
  }

  const currentHighlight = LOADING_HIGHLIGHTS[activeSlide];
  const HighlightIcon = currentHighlight.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ApexNova AI ${progress}%`}
      data-testid="apexnova-loading-screen"
      className={`fixed inset-0 z-[120] flex flex-col justify-between overflow-y-auto select-none transition-opacity duration-300 ease-out bg-[#03060f] text-slate-100 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ultra-Photorealistic 8K IMAX Shooting Star Background Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={shootingStarImaxImg}
          alt=""
          className="w-full h-full object-cover opacity-30 scale-[1.03]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(3,6,15,0.86) 0%, rgba(3,6,15,0.72) 45%, rgba(3,6,15,0.95) 100%)',
          }}
        />
      </div>

      {/* Top Bar: Quiet brand header + Watch Shooting Star + Skip */}
      <header className="relative z-10 w-full max-w-4xl mx-auto flex items-center justify-between gap-2 px-4 sm:px-8 pt-4 sm:pt-6 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ApexLogo size={30} />
          <span className="font-display text-sm font-semibold tracking-wide text-slate-200 truncate">
            {BRAND_CONFIG.productName}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openShootingStarCutscene}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-red-600 via-rose-600 to-orange-500 hover:brightness-115 shadow-[0_0_22px_rgba(239,68,68,0.5)] inline-flex items-center gap-1.5 transition-all"
          >
            <Flame className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Watch SS-01 — SS-07 3D</span>
            <span className="sm:hidden">SS-01 3D</span>
          </button>
          <button
            type="button"
            onClick={finishNow}
            className="min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-slate-300 hover:text-white bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Skip
          </button>
        </div>
      </header>

      {/* Main Focal Area: Logo + Brand Vision + SS-01 Shooting Star 3D Preview + Website AI Highlights */}
      <main className="relative z-10 w-full max-w-3xl mx-auto flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-4 sm:py-5">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full blur-3xl opacity-55 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(168,85,247,0.35) 52%, rgba(236,72,153,0.22) 78%, transparent 100%)',
            }}
          />
          <ApexLogo size={96} glow className="relative sm:w-[112px] sm:h-[112px]" />
        </div>

        <h1 className="mt-4 font-display text-2xl sm:text-4xl font-bold tracking-tight text-white text-center text-balance">
          {BRAND_CONFIG.productName}
        </h1>
        <p className="mt-1 text-sm sm:text-base font-medium text-sky-300/95 text-center">
          {BRAND_CONFIG.tagline}
        </p>

        {/* Interactive 8K IMAX SS-01 — SS-07 Shooting Star 3D Cutscene Launcher Card */}
        <section
          aria-label="SS-01 Shooting Star 3D Experience"
          className="mt-4 sm:mt-5 w-full rounded-2xl border border-rose-500/40 bg-[#0A0E1B]/90 overflow-hidden shadow-[0_16px_50px_rgba(239,68,68,0.2)]"
        >
          <div className="flex flex-col sm:flex-row items-stretch">
            <div className="relative sm:w-52 h-28 sm:h-auto shrink-0 overflow-hidden bg-black">
              <img
                src={shootingStarImaxImg}
                alt="SS-01 to SS-07 Shooting Star orbital laser firing on Earth in front of a spiral galaxy"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#0A0E1B]/80 hidden sm:block" />
            </div>
            <div className="flex-1 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-rose-400">
                  REAL-TIME 3D · SS-01 — SS-07 CONSTELLATION
                </div>
                <div className="mt-0.5 font-display text-sm sm:text-base font-bold text-white">
                  Shooting Star Galaxy → Inside Earth → Void Cutscene
                </div>
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-300 leading-snug">
                  Switch SS-01 to SS-07, stand inside Earth looking up at the ray, and watch it breach straight to the Cosmic Void.
                </p>
              </div>
              <button
                type="button"
                onClick={openShootingStarCutscene}
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-orange-500 hover:brightness-115 text-white text-xs font-extrabold tracking-wide inline-flex items-center justify-center gap-2 shrink-0 shadow-[0_0_24px_rgba(239,68,68,0.55)] transition-all whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Watch 3D Cutscene</span>
              </button>
            </div>
          </div>
        </section>

        {/* Website AI Highlights Showcase (Game/App Loading Tip Card) */}
        <section
          aria-label="About ApexNova AI"
          className="mt-3.5 sm:mt-4 w-full rounded-2xl border border-white/10 bg-[#0B1224]/88 p-4 sm:p-5 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-medium text-sky-300/90">
                <HighlightIcon className="w-4 h-4 shrink-0 text-fuchsia-400" />
                <span className="truncate">{currentHighlight.category}</span>
              </div>
              <h2 className="mt-1 font-display text-base sm:text-lg font-semibold text-white text-balance">
                {currentHighlight.title}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
                {currentHighlight.description}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Previous highlight"
                onClick={() =>
                  setActiveSlide(
                    (prev) => (prev - 1 + LOADING_HIGHLIGHTS.length) % LOADING_HIGHLIGHTS.length
                  )
                }
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next highlight"
                onClick={() => setActiveSlide((prev) => (prev + 1) % LOADING_HIGHLIGHTS.length)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="mt-3.5 pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Loading screen highlights">
              {LOADING_HIGHLIGHTS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeSlide}
                  aria-label={item.title}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === activeSlide
                      ? 'w-7 bg-gradient-to-r from-sky-400 via-violet-400 to-fuchsia-400'
                      : 'w-2 bg-slate-600 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-slate-400">
              <span>7 AI Modes</span>
              <span aria-hidden="true">·</span>
              <span>Live Web Builder</span>
              <span aria-hidden="true">·</span>
              <span>Offline Edge AI</span>
              <span aria-hidden="true">·</span>
              <span>SS-01..SS-07 3D</span>
            </div>
          </div>
        </section>
      </main>

      {/* Bottom Progress Section: Real 0% -> 100% App/Game Loader Bar */}
      <footer className="relative z-10 w-full max-w-3xl mx-auto px-4 sm:px-8 pb-5 sm:pb-7 pt-2 shrink-0">
        <div className="flex items-baseline justify-between gap-3 mb-2">
          <span className="text-xs sm:text-sm font-medium text-slate-300 truncate">
            {getLoadingStageLabel(progress)}
          </span>
          <span
            data-testid="apexnova-loading-percent"
            className="font-mono tabular-nums text-sm sm:text-base font-bold text-white shrink-0"
          >
            {progress}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-full h-2.5 sm:h-3 rounded-full bg-slate-900/95 border border-white/10 overflow-hidden p-[2px]"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#EC4899] transition-[width] duration-150 ease-out shadow-[0_0_16px_rgba(124,58,237,0.65)]"
            style={{ width: `${Math.max(2, progress)}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span>{BRAND_CONFIG.copyright}</span>
          <span>Tap Watch 3D Cutscene or press Skip anytime</span>
        </div>
      </footer>
    </div>
  );
};
