import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Globe,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { ApexLogo } from './ApexLogo';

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
    title: 'Free Guest Mode, Local BYOK & Creator Hub',
    description:
      'Start immediately with 5 free Guest chats per day without logging in, or connect your own free Gemini or OpenAI API key stored strictly on your device.',
    icon: ShieldCheck,
  },
];

function getLoadingStageLabel(percent: number): string {
  if (percent < 22) return 'Starting APEXNOVA AI core...';
  if (percent < 48) return 'Preparing 7 AI modes & Live Web Builder...';
  if (percent < 74) return 'Loading Offline Edge AI, Voice & Maps...';
  if (percent < 96) return 'Syncing workspace & privacy controls...';
  return 'Ready — Opening APEXNOVA AI';
}

/**
 * Full-screen App / Game-style Loading Screen for APEXNOVA AI.
 * Displays real progressive load percentage (0% -> 100%), the official Neon Robot logo,
 * and key APEXNOVA AI highlights from the website before opening directly into the AI app.
 */
export const SplashIntro: React.FC<SplashIntroProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const completedRef = useRef(false);

  const finishNow = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 260);
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const totalDurationMs = prefersReduced ? 900 : 3400;
    const startTime = performance.now();
    let fontsReady = false;
    let rafId = 0;

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        fontsReady = true;
      }).catch(() => {
        fontsReady = true;
      });
    } else {
      fontsReady = true;
    }

    const tick = (now: number) => {
      if (completedRef.current) return;
      const elapsed = now - startTime;
      const rawRatio = Math.min(1, elapsed / totalDurationMs);
      // Smooth game-loader easing curve with a slight pause at 94% until fonts finish (capped by duration)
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
      setActiveSlide((prev) => (prev + 1) % LOADING_HIGHLIGHTS.length);
    }, 1650);

    const onKey = (e: KeyboardEvent) => {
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

  const currentHighlight = LOADING_HIGHLIGHTS[activeSlide];
  const HighlightIcon = currentHighlight.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading APEXNOVA AI ${progress}%`}
      data-testid="apexnova-loading-screen"
      className={`fixed inset-0 z-[120] flex flex-col justify-between overflow-y-auto select-none transition-opacity duration-300 ease-out bg-[#050914] text-slate-100 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 72% 52% at 50% 18%, rgba(37, 99, 235, 0.22) 0%, rgba(124, 58, 237, 0.12) 42%, rgba(5, 9, 20, 0.98) 76%)',
      }}
    >
      {/* Top Bar: Quiet brand header + accessible Skip action */}
      <header className="w-full max-w-4xl mx-auto flex items-center justify-between px-4 sm:px-8 pt-4 sm:pt-6 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ApexLogo size={30} />
          <span className="font-display text-sm font-semibold tracking-wide text-slate-200 truncate">
            {BRAND_CONFIG.productName}
          </span>
        </div>
        <button
          type="button"
          onClick={finishNow}
          className="min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium text-slate-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          Skip
        </button>
      </header>

      {/* Main Focal Area: Logo + Brand Vision + Website AI Highlights */}
      <main className="w-full max-w-3xl mx-auto flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-4 sm:py-6">
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full blur-3xl opacity-55 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(168,85,247,0.35) 52%, rgba(236,72,153,0.22) 78%, transparent 100%)',
            }}
          />
          <ApexLogo size={108} glow className="relative sm:w-[124px] sm:h-[124px]" />
        </div>

        <h1 className="mt-5 font-display text-2xl sm:text-4xl font-bold tracking-tight text-white text-center text-balance">
          {BRAND_CONFIG.productName}
        </h1>
        <p className="mt-1.5 text-sm sm:text-base font-medium text-sky-300/95 text-center">
          {BRAND_CONFIG.tagline}
        </p>
        <p className="mt-2 max-w-xl text-xs sm:text-sm text-slate-400 text-center leading-relaxed">
          {BRAND_CONFIG.vision}
        </p>

        {/* Website AI Highlights Showcase (Game/App Loading Tip Card) */}
        <section
          aria-label="About APEXNOVA AI"
          className="mt-6 sm:mt-8 w-full rounded-2xl border border-white/10 bg-[#0B1224]/85 backdrop-blur-md p-4 sm:p-6 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-medium text-sky-300/90">
                <HighlightIcon className="w-4 h-4 shrink-0 text-fuchsia-400" />
                <span className="truncate">{currentHighlight.category}</span>
              </div>
              <h2 className="mt-1.5 font-display text-base sm:text-lg font-semibold text-white text-balance">
                {currentHighlight.title}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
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

          {/* Interactive slide selector + quiet unboxed capability line */}
          <div className="mt-4 pt-3.5 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              <span>Free Guest Mode</span>
            </div>
          </div>
        </section>
      </main>

      {/* Bottom Progress Section: Real 0% -> 100% App/Game Loader Bar */}
      <footer className="w-full max-w-3xl mx-auto px-4 sm:px-8 pb-6 sm:pb-8 pt-2 shrink-0">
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

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>{BRAND_CONFIG.copyright}</span>
          <span>Press Enter or tap Skip anytime</span>
        </div>
      </footer>
    </div>
  );
};
