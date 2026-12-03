import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Gamepad2, Loader2, Sparkles } from 'lucide-react';
import type { StudioBuildProgressUpdate } from '../types/apex';

interface StudioBuildProgressCardProps {
  buildStatus: StudioBuildProgressUpdate;
  onPlayMiniGame: () => void;
  onClearNotice: () => void;
}

export const StudioBuildProgressCard: React.FC<StudioBuildProgressCardProps> = ({
  buildStatus,
  onPlayMiniGame,
  onClearNotice,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const clampedProgress = Math.max(
    buildStatus.busy ? 6 : 0,
    Math.min(100, Math.round(buildStatus.progress || 0))
  );
  const recentLogs = buildStatus.logs.slice(-5);
  const activeStep =
    [...buildStatus.logs].reverse().find((entry) => entry.status === 'active') ||
    recentLogs[recentLogs.length - 1];

  const isActive = buildStatus.busy;

  return (
    <motion.div
      layout={!prefersReducedMotion}
      initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className={`mb-2 rounded-xl border px-3 py-3 overflow-hidden ${
        isActive
          ? 'border-blue-500/35 bg-blue-50/80 dark:bg-[#101C36]/95'
          : 'border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-950/25'
      }`}
    >
      {/* Header row with animated stage label */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isActive ? (
            <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={buildStatus.label || buildStatus.completedNotice || 'status'}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className={`text-[11px] font-semibold truncate ${
                  isActive
                    ? 'text-blue-800 dark:text-blue-200'
                    : 'text-emerald-800 dark:text-emerald-200'
                }`}
              >
                {isActive
                  ? buildStatus.label || 'Processing Studio project files...'
                  : buildStatus.completedNotice || 'Studio build complete'}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
        <span
          className={`text-[11px] font-bold tabular-nums shrink-0 ${
            isActive
              ? 'text-blue-700 dark:text-blue-300'
              : 'text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {clampedProgress}%
        </span>
      </div>

      {/* Animated GPU-composited progress bar */}
      <div className="mt-2 h-2 w-full rounded-full bg-slate-200/90 dark:bg-slate-800/90 overflow-hidden relative">
        <motion.div
          className={`h-full w-full origin-left rounded-full ${
            isActive
              ? 'bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-400'
              : 'bg-emerald-500'
          }`}
          initial={prefersReducedMotion ? false : { scaleX: 0.05 }}
          animate={{ scaleX: Math.max(0.04, clampedProgress / 100) }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 120, damping: 22, mass: 0.7 }
          }
        />
        {isActive && !prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/40 to-transparent"
            initial={{ x: '-100%' }}
            animate={{ x: '420%' }}
            transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }}
          />
        )}
      </div>

      {/* Live step transition spotlight when busy */}
      {isActive && activeStep && (
        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-blue-700/90 dark:text-blue-300/90">
          <Sparkles className="w-3 h-3 shrink-0 text-blue-500 dark:text-blue-400" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={activeStep.id}
              initial={prefersReducedMotion ? false : { opacity: 0, x: 6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, x: -6 }}
              transition={{ duration: 0.18 }}
              className="truncate font-medium"
            >
              Active step: {activeStep.message}
            </motion.span>
          </AnimatePresence>
        </div>
      )}

      {/* Animated step-by-step pipeline log */}
      {recentLogs.length > 0 && (
        <div className="mt-2.5 max-h-28 overflow-y-auto space-y-1.5 border-t border-slate-200/70 dark:border-[#1E2B4A]/80 pt-2 pr-0.5">
          <AnimatePresence initial={false}>
            {recentLogs.map((entry) => (
              <motion.div
                key={entry.id}
                layout={!prefersReducedMotion}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="flex items-start gap-1.5 text-[10px] leading-snug"
              >
                <span className="mt-0.5 shrink-0">
                  {entry.status === 'done' ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                  ) : entry.status === 'error' ? (
                    <AlertTriangle className="w-3 h-3 text-rose-500" />
                  ) : (
                    <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />
                  )}
                </span>
                <span className="text-[9.5px] font-mono text-slate-400 tabular-nums shrink-0 mt-[0.5px]">
                  {entry.time}
                </span>
                <span
                  className={
                    entry.status === 'error'
                      ? 'text-rose-600 dark:text-rose-300 font-medium'
                      : entry.status === 'active'
                      ? 'text-slate-900 dark:text-slate-100 font-semibold'
                      : 'text-slate-600 dark:text-slate-300'
                  }
                >
                  {entry.message}
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Action footer */}
      {isActive ? (
        <button
          type="button"
          onClick={onPlayMiniGame}
          className="mt-2.5 w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
        >
          <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
          Play Mini-Game While Building
        </button>
      ) : (
        <button
          type="button"
          onClick={onClearNotice}
          className="mt-2 w-full text-center text-[10px] font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
        >
          Dismiss build summary
        </button>
      )}
    </motion.div>
  );
};
