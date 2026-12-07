import React, { useEffect, useState } from 'react';
import { Flame, Gamepad2, Loader2, Sparkles, X } from 'lucide-react';

export interface ShootingStarLoadingScreenProps {
  fullScreen?: boolean;
  aiWorking?: boolean;
  aiStatusLabel?: string;
  onClose?: () => void;
  onOpenArcade?: () => void;
}

const LOAD_STAGES = [
  { at: 0, label: 'Initializing 3D WebGL engine…' },
  { at: 28, label: 'Building galactic starfield & nebula…' },
  { at: 58, label: 'Calibrating SS-01 through SS-07 orbital fleet…' },
  { at: 84, label: 'Compiling planetary atmosphere & orbital camera…' },
  { at: 96, label: 'Almost ready — launching Shooting Star 3D…' },
];

export const ShootingStarLoadingScreen: React.FC<ShootingStarLoadingScreenProps> = ({
  fullScreen = true,
  aiWorking = false,
  aiStatusLabel,
  onClose,
  onOpenArcade,
}) => {
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      // Smooth asymptotic ramp up to 96% until the first real WebGL frame unmounts this overlay
      const next = Math.min(96, Math.round(12 + (1 - Math.exp(-elapsed / 950)) * 85));
      setProgress((prev) => Math.max(prev, next));
    }, 80);
    return () => window.clearInterval(timer);
  }, []);

  const currentStage =
    [...LOAD_STAGES].reverse().find((s) => progress >= s.at)?.label || LOAD_STAGES[0].label;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Shooting Star 3D Experience"
      className={
        fullScreen
          ? 'fixed inset-0 z-[140] bg-[#030714] text-white flex flex-col items-center justify-center p-4 sm:p-6 select-none'
          : 'absolute inset-0 z-40 bg-[#030714] text-white flex flex-col items-center justify-center p-4 sm:p-6 select-none'
      }
    >
      {/* Top close control so testers can always return to AI Chat immediately */}
      {onClose && (
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-700/80 bg-[#0B1226] hover:border-[#2E7BFF] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF]"
          >
            <X className="w-4 h-4" />
            <span>Back to AI Chat</span>
          </button>
        </div>
      )}

      <div className="w-full max-w-md rounded-2xl border border-[#1B294B] bg-[#091124] p-6 sm:p-7 shadow-2xl space-y-5 text-center">
        {/* Clean Waiting Lounge context label */}
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
          <Gamepad2 className="w-4 h-4 text-[#2E7BFF] shrink-0" />
          <span>ApexNova Waiting Lounge · 3D Experience</span>
        </div>

        {/* Crisp orbital emblem */}
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-600 via-orange-500 to-amber-500 flex items-center justify-center shadow-[0_0_32px_rgba(249,115,22,0.35)]">
          <Flame className="w-8 h-8 text-white animate-pulse" />
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
            Loading Shooting Star 3D
          </h2>
          <p className="text-xs text-[#9BB0D4] leading-relaxed">
            Interactive 3D orbital scene you can explore alongside Waiting Lounge mini-games while ApexNova AI prepares your answer.
          </p>
        </div>

        {/* Live AI background progress banner when AI is actively responding/building */}
        {aiWorking && (
          <div className="rounded-xl border border-[#2E7BFF]/35 bg-[#0E1A38] px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs text-sky-200">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2E7BFF] shrink-0" />
            <span className="truncate font-medium">
              {aiStatusLabel || 'ApexNova AI is generating your answer in the background…'}
            </span>
          </div>
        )}

        {/* Deterministic 0–100% progress bar */}
        <div className="space-y-2 text-left">
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span className="text-[#C7D6F0] truncate pr-2">{currentStage}</span>
            <span className="font-mono font-bold text-sky-300 tabular-nums shrink-0">{progress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#13203E] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2E7BFF] via-rose-500 to-amber-400 transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] text-[#7E94BA]">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>First 3D launch takes a few seconds to compile shaders</span>
        </div>

        {onOpenArcade && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenArcade}
              className="w-full min-h-[42px] px-4 rounded-xl border border-[#23345D] bg-[#0D1730] hover:border-[#2E7BFF] text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Gamepad2 className="w-4 h-4 text-[#2E7BFF]" />
              <span>Play Instant 2D Mini-Games Instead</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
