import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Sparkles, Target, X } from 'lucide-react';

interface DailyGoalRingProps {
  completed: number;
  target: number;
  onChangeTarget: (nextTarget: number) => void;
  variant?: 'card' | 'compact';
}

const PRESET_GOALS = [5, 10, 20, 30, 50];

export const DailyGoalRing: React.FC<DailyGoalRingProps> = ({
  completed,
  target,
  onChangeTarget,
  variant = 'card',
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(target));
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(String(target));
  }, [target]);

  useEffect(() => {
    if (!editing) return;
    const onOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setEditing(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [editing]);

  const safeTarget = Math.max(1, target);
  const pct = Math.min(100, Math.round((completed / safeTarget) * 100));
  const isComplete = completed >= safeTarget;
  const remaining = Math.max(0, safeTarget - completed);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsed = Math.max(1, Math.min(200, Math.round(Number(draft) || target)));
    onChangeTarget(parsed);
    setDraft(String(parsed));
    setEditing(false);
  };

  if (variant === 'compact') {
    const size = 28;
    const stroke = 3;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - pct / 100);

    return (
      <div className="relative" ref={popoverRef}>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className={`min-h-[36px] px-2.5 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            isComplete
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-[#1E2B4A] bg-white/90 dark:bg-[#0D1426] hover:border-[#2E7BFF] text-slate-700 dark:text-[#D5E0F5]'
          }`}
          title="Daily Prompt Goal — Click to change your daily target"
          aria-label={`Daily prompt goal: ${completed} of ${safeTarget}`}
        >
          <svg width={size} height={size} className="-rotate-90 shrink-0" aria-hidden="true">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={stroke}
              className="text-slate-200 dark:text-[#1C2A4B]"
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={isComplete ? '#10B981' : '#2E7BFF'}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <span className="tabular-nums">
            {completed}/{safeTarget}
          </span>
          <span className="hidden md:inline text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
            {isComplete ? 'Goal Hit!' : 'Today'}
          </span>
        </button>

        {editing && (
          <div className="absolute right-0 top-full mt-1.5 w-[250px] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-3.5 shadow-2xl z-50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Target className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Set Daily Prompt Goal</span>
              </div>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white"
                aria-label="Close goal editor"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_GOALS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    onChangeTarget(g);
                    setEditing(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    safeTarget === g
                      ? 'bg-[#2E7BFF] text-white'
                      : 'bg-slate-100 dark:bg-[#131E38] text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-200 dark:hover:bg-[#1B2A4D]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
            <form onSubmit={handleSave} className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={200}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#090F1E] text-xs font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#2E7BFF]"
                placeholder="Custom (1–200)"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
              >
                Save
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Full Card Variant (sits directly beside the XP & Daily Quests Bar)
  const size = 68;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div
      ref={popoverRef}
      className={`relative rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
        isComplete
          ? 'border-emerald-500/35 bg-emerald-500/8 dark:bg-emerald-500/10'
          : 'border-slate-200/90 dark:border-[#1B2744] bg-white/90 dark:bg-[#0B1224]/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold font-display text-slate-900 dark:text-white">
          <Target className={`w-4 h-4 shrink-0 ${isComplete ? 'text-emerald-500' : 'text-[#2E7BFF]'}`} />
          <span>Daily Goal</span>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-[11px] font-semibold text-slate-600 dark:text-[#A5B4CF] inline-flex items-center gap-1 transition-colors"
          aria-label="Edit daily prompt goal"
        >
          <Pencil className="w-3 h-3" />
          <span>Set</span>
        </button>
      </div>

      {editing ? (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
            Prompts target for today:
          </div>
          <div className="flex flex-wrap gap-1">
            {PRESET_GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  onChangeTarget(g);
                  setEditing(false);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold tabular-nums ${
                  safeTarget === g
                    ? 'bg-[#2E7BFF] text-white'
                    : 'bg-slate-100 dark:bg-[#131E38] text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-200 dark:hover:bg-[#1B2A4D]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <form onSubmit={handleSave} className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={200}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#090F1E] text-xs font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-[#2E7BFF]"
            />
            <button
              type="submit"
              className="h-8 px-2.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="relative w-[68px] h-[68px] shrink-0 flex items-center justify-center">
            <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={stroke}
                className="text-slate-200 dark:text-[#17233F]"
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={isComplete ? '#10B981' : '#2E7BFF'}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-sm font-bold font-display text-slate-950 dark:text-white tabular-nums leading-none">
                {completed}/{safeTarget}
              </span>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-[#8E9FBE] tabular-nums mt-0.5">
                {pct}%
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-0.5 text-left">
            {isComplete ? (
              <>
                <div className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Goal Crushed!</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#A5B4CF] leading-snug">
                  +100 XP bonus unlocked today. Raise your target anytime!
                </p>
              </>
            ) : (
              <>
                <div className="text-xs font-semibold text-slate-800 dark:text-[#E8EEF9] tabular-nums">
                  {remaining} prompt{remaining === 1 ? '' : 's'} left
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] leading-snug">
                  Hit {safeTarget} prompts today for +100 bonus XP.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
