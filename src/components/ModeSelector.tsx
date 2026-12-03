import React from 'react';
import {
  BarChart3,
  BookOpen,
  Brain,
  Code2,
  Globe,
  Palette,
  Zap,
} from 'lucide-react';
import { AI_MODES, type AIModeId } from '../types/apex';

interface ModeSelectorProps {
  activeMode: AIModeId;
  onSelect: (mode: AIModeId) => void;
  compact?: boolean;
}

const MODE_ICONS: Record<AIModeId, React.ComponentType<{ className?: string }>> = {
  instant: Zap,
  thinking: Brain,
  research: Globe,
  coding: Code2,
  study: BookOpen,
  creative: Palette,
  data: BarChart3,
};

export const ModeSelector: React.FC<ModeSelectorProps> = ({
  activeMode,
  onSelect,
  compact = false,
}) => {
  return (
    <div
      role="tablist"
      aria-label="AI Mode"
      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-full"
    >
      {AI_MODES.map((m) => {
        const Icon = MODE_ICONS[m.id];
        const isActive = activeMode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(m.id)}
            title={m.description}
            className={`inline-flex items-center gap-1.5 rounded-xl font-medium transition-all whitespace-nowrap shrink-0 ${
              compact
                ? 'px-2.5 py-1.5 min-h-[36px] text-xs'
                : 'px-3 py-2 min-h-[40px] text-xs sm:text-[13px]'
            } ${
              isActive
                ? 'bg-[#2E7BFF] text-white shadow-sm'
                : 'border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0C1324] text-slate-600 dark:text-[#A5B4CF] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-[#2C3D66]'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-[#2E7BFF]'}`} />
            <span>{m.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
};
