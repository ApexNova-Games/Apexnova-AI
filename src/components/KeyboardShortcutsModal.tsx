import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Search, X } from 'lucide-react';

interface ShortcutEntry {
  id: string;
  action: string;
  detail: string;
  keys: string[];
  altKeys?: string[];
  category: 'Navigation & Panels' | 'Chat & Search' | 'Voice & Audio' | 'Studio & Creation';
}

const SHORTCUTS: ShortcutEntry[] = [
  {
    id: 'command-palette',
    action: 'Open Command Palette',
    detail: 'Jump to chats, models, tools, and quick actions',
    keys: ['Ctrl', 'K'],
    category: 'Navigation & Panels',
  },
  {
    id: 'command-center',
    action: 'Open APEXNOVA Command Center',
    detail: 'Launch the unified AI workspace, agent planner & search hub',
    keys: ['Ctrl', 'Shift', 'C'],
    category: 'Navigation & Panels',
  },
  {
    id: 'keyboard-shortcuts',
    action: 'Keyboard Shortcuts Cheat Sheet',
    detail: 'Open or close this hotkey reference from anywhere',
    keys: ['Ctrl', '/'],
    altKeys: ['?'],
    category: 'Navigation & Panels',
  },
  {
    id: 'new-chat',
    action: 'Start New Conversation',
    detail: 'Create a fresh chat thread in the active project',
    keys: ['Ctrl', 'Shift', 'N'],
    category: 'Navigation & Panels',
  },
  {
    id: 'open-settings',
    action: 'Open Settings',
    detail: 'Adjust model defaults, voice speed, mood, and memory',
    keys: ['Ctrl', ','],
    category: 'Navigation & Panels',
  },
  {
    id: 'close-overlay',
    action: 'Close Active Modal or Search Bar',
    detail: 'Dismiss open dialogs, menus, or inline thread search',
    keys: ['Esc'],
    category: 'Navigation & Panels',
  },
  {
    id: 'thread-search',
    action: 'Find in Current Conversation',
    detail: 'Search and highlight matching text across the active thread',
    keys: ['Ctrl', 'F'],
    category: 'Chat & Search',
  },
  {
    id: 'send-message',
    action: 'Send Prompt',
    detail: 'Submit the composer prompt immediately',
    keys: ['Enter'],
    category: 'Chat & Search',
  },
  {
    id: 'newline-prompt',
    action: 'Insert New Line in Composer',
    detail: 'Write multi-line prompts, code blocks, or checklists',
    keys: ['Shift', 'Enter'],
    category: 'Chat & Search',
  },
  {
    id: 'toggle-mic',
    action: 'Toggle Microphone Dictation',
    detail: 'Start or stop voice-to-text input directly from chat',
    keys: ['Alt', 'M'],
    altKeys: ['Ctrl', 'Shift', 'M'],
    category: 'Voice & Audio',
  },
  {
    id: 'pause-audio',
    action: 'Pause / Stop Voice Output',
    detail: 'Immediately pause or mute synthesized AI speech playback',
    keys: ['Alt', 'P'],
    altKeys: ['Ctrl', 'Shift', '.'],
    category: 'Voice & Audio',
  },
  {
    id: 'studio-run',
    action: 'Build or Run in Studio',
    detail: 'Submit prompt inside Coding Studio / GameForge',
    keys: ['Ctrl', 'Enter'],
    category: 'Studio & Creation',
  },
];

const CATEGORIES: ShortcutEntry['category'][] = [
  'Navigation & Panels',
  'Chat & Search',
  'Voice & Audio',
  'Studio & Creation',
];

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isMac = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const formatKey = (key: string): string => {
    if (!isMac) return key;
    if (key === 'Ctrl') return '⌘';
    if (key === 'Alt') return '⌥';
    if (key === 'Shift') return '⇧';
    return key;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SHORTCUTS;
    return SHORTCUTS.filter(
      (s) =>
        s.action.toLowerCase().includes(q) ||
        s.detail.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.keys.join(' ').toLowerCase().includes(q) ||
        (s.altKeys && s.altKeys.join(' ').toLowerCase().includes(q))
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-shortcuts-title"
    >
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1322] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#1E2B4A]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-[#24355B] bg-slate-50 dark:bg-[#131C31] text-blue-600 dark:text-blue-400">
              <Keyboard className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="keyboard-shortcuts-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Power-user hotkeys across chat, voice, search, and Studio ·{' '}
                <span className="tabular-nums">{SHORTCUTS.length} shortcuts</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#162038] transition-colors"
            aria-label="Close keyboard shortcuts"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-[#1E2B4A]/80 bg-slate-50/70 dark:bg-[#0A0F1D]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter shortcuts (e.g. mic, search, Studio, command)..."
              className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#11192D] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
        </div>

        {/* Shortcut groups */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {CATEGORIES.map((category) => {
            const items = filtered.filter((s) => s.category === category);
            if (items.length === 0) return null;
            return (
              <section key={category}>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {category}
                  </h3>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {items.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-200/80 dark:divide-[#1E2B4A]/70 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B]">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.action}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.detail}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1">
                          {item.keys.map((key, idx) => (
                            <React.Fragment key={`${item.id}-${key}-${idx}`}>
                              <kbd className="inline-flex min-w-[26px] items-center justify-center rounded-md border border-slate-300 dark:border-[#2B3D66] bg-slate-100 dark:bg-[#17223B] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100 shadow-[0_1px_0_rgba(15,23,42,0.12)]">
                                {formatKey(key)}
                              </kbd>
                              {idx < item.keys.length - 1 && (
                                <span className="text-[10px] text-slate-400">+</span>
                              )}
                            </React.Fragment>
                          ))}
                        </span>
                        {item.altKeys && (
                          <>
                            <span className="text-[11px] text-slate-400 px-0.5">or</span>
                            <span className="inline-flex items-center gap-1">
                              {item.altKeys.map((key, idx) => (
                                <React.Fragment key={`${item.id}-alt-${key}-${idx}`}>
                                  <kbd className="inline-flex min-w-[24px] items-center justify-center rounded-md border border-slate-300 dark:border-[#2B3D66] bg-slate-100 dark:bg-[#17223B] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                                    {formatKey(key)}
                                  </kbd>
                                  {idx < item.altKeys!.length - 1 && (
                                    <span className="text-[10px] text-slate-400">+</span>
                                  )}
                                </React.Fragment>
                              ))}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {filtered.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#24355B] py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No shortcuts match &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0A0F1D] text-xs text-slate-500 dark:text-slate-400">
          <span>
            Tip: Press <kbd className="rounded border border-slate-300 dark:border-[#2B3D66] bg-white dark:bg-[#141F36] px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-200">?</kbd> anytime outside text fields to open this sheet.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#131C31] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A2742] transition-colors whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
