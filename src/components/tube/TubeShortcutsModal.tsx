import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Compass, Keyboard, Play, Search, Sliders, X } from 'lucide-react';

interface TubeShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (path: string) => void;
  onBackToAI?: () => void;
  onFocusSearch?: () => void;
}

interface ShortcutEntry {
  keys: string[];
  label: string;
  note?: string;
  actionPath?: string;
  actionType?: 'ai' | 'search';
}

interface ShortcutGroup {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: ShortcutEntry[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    id: 'playback',
    title: 'Video Playback & Chapters',
    icon: Play,
    items: [
      { keys: ['Space', 'K'], label: 'Play or pause video' },
      { keys: ['←', '→'], label: 'Seek backward / forward 5s' },
      { keys: ['J', 'L'], label: 'Seek backward / forward 10s' },
      { keys: ['[', ']'], label: 'Jump to previous / next chapter' },
      { keys: ['M'], label: 'Mute or unmute audio' },
      { keys: ['T'], label: 'Toggle theater mode' },
      { keys: ['F'], label: 'Toggle fullscreen player' },
      { keys: ['<', '>'], label: 'Decrease / increase speed' },
      { keys: ['0–9'], label: 'Jump to 0%–90% of timeline' },
      { keys: ['N'], label: 'Pin timestamped note', note: 'In Watch' },
      { keys: ['Shift', 'N'], label: 'Play next video in queue' },
    ],
  },
  {
    id: 'navigation',
    title: 'Navigation & Discovery',
    icon: Compass,
    items: [
      { keys: ['/'], label: 'Focus Tube search bar', actionType: 'search' },
      { keys: ['G', 'H'], label: 'Go to Home feed', actionPath: '/tube' },
      { keys: ['G', 'S'], label: 'Go to Shorts feed', actionPath: '/tube/shorts' },
      { keys: ['G', 'T'], label: 'Go to Trending', actionPath: '/tube/trending' },
      { keys: ['G', 'W'], label: 'Go to Watch Later', actionPath: '/tube/saved' },
      { keys: ['G', 'L'], label: 'Go to Liked Videos', actionPath: '/tube/liked' },
      { keys: ['↑', '↓'], label: 'Prev / next Short', note: 'In Shorts' },
    ],
  },
  {
    id: 'studio',
    title: 'Creator Studio & App',
    icon: Sliders,
    items: [
      { keys: ['G', 'D'], label: 'Open Studio dashboard', actionPath: '/tube/studio' },
      { keys: ['G', 'U'], label: 'Open Upload Video studio', actionPath: '/tube/upload' },
      { keys: ['G', 'C'], label: 'Open My Content manager', actionPath: '/tube/content' },
      { keys: ['G', 'P'], label: 'Open Published Links manager', actionPath: '/tube/links' },
      { keys: ['G', 'R'], label: 'Open Gifts & Rewards hub', actionPath: '/tube/trophies' },
      { keys: ['G', 'B'], label: 'Return to ApexNova AI', actionType: 'ai' },
      { keys: ['?'], label: 'Open or close this shortcuts guide' },
      { keys: ['Esc'], label: 'Close active overlay or menu' },
    ],
  },
];

export const TubeShortcutsModal: React.FC<TubeShortcutsModalProps> = ({
  open,
  onClose,
  onNavigate,
  onBackToAI,
  onFocusSearch,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SHORTCUT_GROUPS;
    return SHORTCUT_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.keys.some((k) => k.toLowerCase().includes(q)) ||
          (item.note || '').toLowerCase().includes(q) ||
          g.title.toLowerCase().includes(q)
      ),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  const canTrigger = (item: ShortcutEntry) =>
    (Boolean(item.actionPath) && Boolean(onNavigate)) ||
    (item.actionType === 'ai' && Boolean(onBackToAI)) ||
    (item.actionType === 'search' && Boolean(onFocusSearch));

  const runAction = (item: ShortcutEntry) => {
    if (item.actionPath && onNavigate) {
      onClose();
      onNavigate(item.actionPath);
    } else if (item.actionType === 'ai' && onBackToAI) {
      onClose();
      onBackToAI();
    } else if (item.actionType === 'search' && onFocusSearch) {
      onClose();
      window.setTimeout(() => onFocusSearch(), 40);
    }
  };

  const firstActionable = useMemo(() => {
    for (const group of filteredGroups) {
      for (const item of group.items) {
        if (canTrigger(item)) return item;
      }
    }
    return null;
  }, [filteredGroups, onNavigate, onBackToAI, onFocusSearch]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="tube-shortcuts-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tube-shortcuts-title"
        >
          <motion.div
            key="tube-shortcuts-panel"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-[#0F172A] dark:text-[#F1F5F3] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E2B4A] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#68A2FF] flex items-center justify-center shrink-0">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 id="tube-shortcuts-title" className="text-base font-bold leading-tight truncate">
                    ApexNova Tube Keyboard Shortcuts
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#9BB0D4]">
                    Fast playback, timestamp notes, and click-to-jump Creator Studio navigation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4] shrink-0"
                aria-label="Close keyboard shortcuts"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Filter */}
            <div className="px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F8FAFD] dark:bg-[#050914]/60 shrink-0">
              <div className="flex items-center gap-2 h-9 px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#0D152B] focus-within:border-[#2E7BFF]">
                <Search className="w-4 h-4 text-[#64748B] dark:text-[#9BB0D4] shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && firstActionable) {
                      e.preventDefault();
                      runAction(firstActionable);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      onClose();
                    }
                  }}
                  placeholder="Filter shortcuts or type & press Enter to jump (e.g., upload, links, rewards)..."
                  className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none placeholder:text-[#64748B] dark:placeholder:text-[#9BB0D4]"
                />
                {query && firstActionable && (
                  <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[#2E7BFF]/12 text-[#2E7BFF] dark:text-[#68A2FF] text-[10px] font-bold shrink-0">
                    Enter ↵
                  </span>
                )}
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                    aria-label="Clear filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Shortcut Groups */}
            <div className="flex-1 overflow-y-auto p-5">
              {filteredGroups.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#9BB0D4]">
                  No shortcuts match &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {filteredGroups.map((group) => {
                    const Icon = group.icon;
                    return (
                      <section
                        key={group.id}
                        className={`rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F8FAFD] dark:bg-[#0D152B]/70 p-4 space-y-2.5 ${
                          group.id === 'playback' ? 'md:row-span-2' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2E7BFF] dark:text-[#68A2FF]">
                          <Icon className="w-3.5 h-3.5" />
                          <span>{group.title}</span>
                        </div>
                        <div className="divide-y divide-[#E2E8F0]/70 dark:divide-[#1E2B4A]/70">
                          {group.items.map((item) => {
                            const clickable = canTrigger(item);
                            const isTopEnterMatch =
                              Boolean(query.trim()) &&
                              firstActionable !== null &&
                              firstActionable.label === item.label &&
                              clickable;
                            const inner = (
                              <>
                                <div className="min-w-0 flex items-center gap-1.5">
                                  <span className="text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0] truncate">
                                    {item.label}
                                  </span>
                                  {item.note && (
                                    <span className="text-[10px] text-[#64748B] dark:text-[#9BB0D4] shrink-0">
                                      · {item.note}
                                    </span>
                                  )}
                                  {clickable && (
                                    <ArrowUpRight
                                      className={`w-3 h-3 text-[#2E7BFF] transition-opacity shrink-0 ${
                                        isTopEnterMatch
                                          ? 'opacity-100'
                                          : 'opacity-0 group-hover/row:opacity-100'
                                      }`}
                                    />
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {item.keys.map((k, idx) => (
                                    <React.Fragment key={`${item.label}-${k}-${idx}`}>
                                      {idx > 0 &&
                                        !(item.keys[0] === 'G' || item.keys[0] === 'Shift') && (
                                          <span className="text-[10px] text-[#64748B] dark:text-[#9BB0D4]">
                                            /
                                          </span>
                                        )}
                                      {idx > 0 && item.keys[0] === 'Shift' && (
                                        <span className="text-[10px] text-[#64748B] dark:text-[#9BB0D4]">
                                          +
                                        </span>
                                      )}
                                      {idx > 0 && item.keys[0] === 'G' && (
                                        <span className="text-[10px] text-[#64748B] dark:text-[#9BB0D4]">
                                          then
                                        </span>
                                      )}
                                      <kbd className="min-w-[24px] h-6 px-1.5 rounded-md border border-[#CBD5E1] dark:border-[#2B3E69] bg-white dark:bg-[#050914] text-[#0F172A] dark:text-[#E2E8F0] text-[11px] font-bold inline-flex items-center justify-center shadow-[0_1px_0_0_rgba(15,23,42,0.12)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.08)]">
                                        {k}
                                      </kbd>
                                    </React.Fragment>
                                  ))}
                                </div>
                              </>
                            );

                            return clickable ? (
                              <button
                                key={`${group.id}-${item.label}`}
                                type="button"
                                onClick={() => runAction(item)}
                                className={`group/row w-full py-2 first:pt-1 last:pb-0 -mx-1.5 px-1.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                                  isTopEnterMatch
                                    ? 'bg-[#2E7BFF]/12 ring-1 ring-[#2E7BFF]/35'
                                    : 'hover:bg-[#2E7BFF]/10'
                                }`}
                              >
                                {inner}
                              </button>
                            ) : (
                              <div
                                key={`${group.id}-${item.label}`}
                                className="py-2 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                              >
                                {inner}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Tip */}
            <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F8FAFD] dark:bg-[#050914]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#9BB0D4] shrink-0">
              <span>
                Click any navigation row to jump instantly, or press{' '}
                <strong className="text-[#0F172A] dark:text-white">G</strong> then a letter.
              </span>
              <span className="whitespace-nowrap shrink-0">
                Press <strong className="text-[#0F172A] dark:text-white">Esc</strong> to close
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
