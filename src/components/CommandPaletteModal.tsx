import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Bell,
  BookOpen,
  Calendar,
  Code2,
  Command,
  CornerDownLeft,
  Download,
  FileText,
  Film,
  FolderKanban,
  Gamepad2,
  Gauge,
  Globe,
  HelpCircle,
  Keyboard,
  LayoutDashboard,
  Link2,
  MessageSquare,
  Mic,
  Moon,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  Upload,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { dispatchGlobalMicToggle, togglePauseGlobalAudio } from '../lib/audioPlaybackBus';
import type { AIModeId, Conversation, ModelDefinition } from '../types/apex';

export interface CommandPaletteAction {
  id: string;
  label: string;
  subtitle: string;
  category: 'Quick Actions' | 'Tools & Studios' | 'AI Modes' | 'Navigation & Settings' | 'Recent Chats';
  keywords: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  activeMode: AIModeId;
  activeModelId: string;
  models: ModelDefinition[];
  conversations: Conversation[];
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onSelectMode: (mode: AIModeId) => void;
  onSelectModel: (modelId: string) => void;
  onToggleTheme: () => void;
  onOpenStudio: () => void;
  onOpenCreateStudio: () => void;
  onOpenLiveVoice: () => void;
  onOpenArcade: () => void;
  onOpenPermissions: () => void;
  onOpenPlanner: () => void;
  onOpenLearning: () => void;
  onOpenProjects: () => void;
  onOpenPrompts: () => void;
  onOpenResearch: () => void;
  onOpenShop: () => void;
  onOpenSettings: (tab?: 'general' | 'memory' | 'models' | 'voice') => void;
  onOpenTrustCentre: () => void;
  onOpenWebsite: () => void;
  onOpenDiagnostics?: () => void;
  onOpenCouncil?: () => void;
  onOpenConversationalVoice?: () => void;
  onOpenPlayCompliance?: () => void;
  onOpenKeyboardShortcuts?: () => void;
  onOpenHelpCenter?: () => void;
  onOpenCommandCenter?: () => void;
  onCopyConversationSummary?: () => void;
  onExportConversationPdf?: () => void;
  onNavigateTube?: (path: string) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  isDark,
  activeMode,
  conversations,
  onNewChat,
  onSelectConversation,
  onSelectMode,
  onToggleTheme,
  onOpenStudio,
  onOpenCreateStudio,
  onOpenLiveVoice,
  onOpenArcade,
  onOpenPermissions,
  onOpenPlanner,
  onOpenLearning,
  onOpenProjects,
  onOpenPrompts,
  onOpenResearch,
  onOpenShop,
  onOpenSettings,
  onOpenTrustCentre,
  onOpenWebsite,
  onOpenDiagnostics,
  onOpenCouncil,
  onOpenConversationalVoice,
  onOpenPlayCompliance,
  onOpenKeyboardShortcuts,
  onOpenHelpCenter,
  onOpenCommandCenter,
  onCopyConversationSummary,
  onExportConversationPdf,
  onNavigateTube,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo<CommandPaletteAction[]>(() => {
    const items: CommandPaletteAction[] = [
      // Quick Actions
      ...(onOpenCommandCenter
        ? [
            {
              id: 'act-command-center',
              label: 'Open APEXNOVA Command Center',
              subtitle: 'Autonomous multi-agent planner, unified projects, tasks & universal search',
              category: 'Quick Actions' as const,
              keywords: 'command center home autonomous agent multi agent projects search dashboard hub',
              shortcut: 'Ctrl+Shift+C',
              icon: LayoutDashboard,
              onSelect: onOpenCommandCenter,
            },
          ]
        : []),
        ...(onOpenKeyboardShortcuts
        ? [
            {
              id: 'act-keyboard-shortcuts',
              label: 'Keyboard Shortcuts Cheat Sheet',
              subtitle: 'View all available power-user hotkeys across chat, voice, and Studio',
              category: 'Quick Actions' as const,
              keywords: 'keyboard shortcuts hotkeys cheat sheet keybindings help ctrl alt',
              shortcut: 'Ctrl+/',
              icon: Keyboard,
              onSelect: onOpenKeyboardShortcuts,
            },
          ]
        : []),
      ...(onOpenHelpCenter
        ? [
            {
              id: 'act-help-center',
              label: 'Open Help Center & Docs',
              subtitle: 'Search guides, storage & CDN status, billing & direct support',
              category: 'Quick Actions' as const,
              keywords: 'help center documentation faq support billing storage cdn',
              icon: HelpCircle,
              onSelect: onOpenHelpCenter,
            },
          ]
        : []),
      {
        id: 'act-new-chat',
        label: 'Start New Chat',
        subtitle: 'Open a fresh conversation workspace',
        category: 'Quick Actions',
        keywords: 'new chat conversation fresh clear reset start',
        shortcut: 'Ctrl+Shift+N',
        icon: Plus,
        onSelect: onNewChat,
      },
      {
        id: 'act-toggle-mic',
        label: 'Toggle Microphone Dictation',
        subtitle: 'Start or stop live voice dictation directly in chat',
        category: 'Quick Actions',
        keywords: 'microphone mic dictate voice speak record toggle shortcut',
        shortcut: 'Alt+M',
        icon: Mic,
        onSelect: () => {
          dispatchGlobalMicToggle();
        },
      },
      {
        id: 'act-pause-audio',
        label: 'Pause / Resume AI Audio Output',
        subtitle: 'Pause or resume active AI-synthesized voice playback',
        category: 'Quick Actions',
        keywords: 'pause resume audio speech tts sound mute voice output shortcut',
        shortcut: 'Alt+P',
        icon: Volume2,
        onSelect: () => {
          togglePauseGlobalAudio();
        },
      },
      ...(onOpenConversationalVoice
        ? [
            {
              id: 'act-conv-voice',
              label: 'Start Conversational Voice Mode',
              subtitle: 'Full-screen hands-free spoken conversation with ApexNova AI',
              category: 'Quick Actions' as const,
              keywords: 'voice talk speak conversation hands free orb audio',
              icon: AudioLines,
              onSelect: onOpenConversationalVoice,
            },
          ]
        : []),
      ...(onOpenCouncil
        ? [
            {
              id: 'act-apex-council',
              label: 'Summon APEX COUNCIL (3-Mind Live Debate)',
              subtitle: 'Architect, Skeptic & Visionary debate live and synthesize a verdict',
              category: 'Quick Actions' as const,
              keywords: 'council debate multi mind consensus architect skeptic visionary verdict',
              icon: Users,
              onSelect: onOpenCouncil,
            },
          ]
        : []),
      ...(onCopyConversationSummary
        ? [
            {
              id: 'act-copy-summary',
              label: 'Copy Conversation Summary (Notion & Slack)',
              subtitle: 'Generate a concise Markdown summary of this chat and copy it',
              category: 'Quick Actions' as const,
              keywords: 'copy summary markdown notion slack tldr recap',
              icon: FileText,
              onSelect: onCopyConversationSummary,
            },
          ]
        : []),
      ...(onExportConversationPdf
        ? [
            {
              id: 'act-export-pdf',
              label: 'Export Conversation as Structured PDF',
              subtitle: 'Download full chat archive with formatted code blocks & image placeholders',
              category: 'Quick Actions' as const,
              keywords: 'pdf export download conversation archive print code blocks images',
              icon: Download,
              onSelect: onExportConversationPdf,
            },
          ]
        : []),
      {
        id: 'act-arcade',
        label: 'Play Arcade Waiting Lounge',
        subtitle: 'Play Nova Runner, Neon Snake, or 2048 while builds run',
        category: 'Quick Actions',
        keywords: 'game play arcade snake 2048 runner wait waiting lounge fun',
        icon: Gamepad2,
        onSelect: onOpenArcade,
      },
      {
        id: 'act-permissions',
        label: 'Notifications & Device Access',
        subtitle: 'Allow Notifications, Microphone, Camera, Location & Wake Lock',
        category: 'Quick Actions',
        keywords: 'permissions allow access notifications mic camera location clipboard wake lock',
        icon: Bell,
        onSelect: onOpenPermissions,
      },
      {
        id: 'act-theme',
        label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle between midnight dark and crisp editorial light theme',
        category: 'Quick Actions',
        keywords: 'theme dark light appearance color mode',
        icon: isDark ? Sun : Moon,
        onSelect: onToggleTheme,
      },

      // Tools & Studios
      {
        id: 'tool-studio',
        label: 'ApexNova Studio (Code IDE & Preview)',
        subtitle: 'Build websites, apps & games with live preview and ZIP export',
        category: 'Tools & Studios',
        keywords: 'code studio ide website preview html react build github',
        icon: Code2,
        onSelect: onOpenStudio,
      },
      {
        id: 'tool-create',
        label: 'Create Studio (Images, Video, Music, Decks, Reports, 3D)',
        subtitle: 'Generate visuals, videos, WAV music, presentations, reports & Google Maps',
        category: 'Tools & Studios',
        keywords: 'create image edit video music presentation slide deck report maps 3d',
        icon: Palette,
        onSelect: onOpenCreateStudio,
      },
      {
        id: 'tool-voice',
        label: 'ApexNova Live Voice & Transcription',
        subtitle: 'Real-time spoken AI conversation, Neural TTS & audio file transcription',
        category: 'Tools & Studios',
        keywords: 'voice live speak talk audio tts transcribe microphone',
        icon: AudioLines,
        onSelect: onOpenLiveVoice,
      },
      {
        id: 'tool-research',
        label: 'Deep Research Studio',
        subtitle: 'Multi-source web research with citations and downloadable reports',
        category: 'Tools & Studios',
        keywords: 'research citations web search report sources',
        icon: Globe,
        onSelect: onOpenResearch,
      },
      {
        id: 'tool-planner',
        label: 'Calm Planner',
        subtitle: 'Energy-aware daily scheduling with breathing buffers',
        category: 'Tools & Studios',
        keywords: 'planner calendar schedule tasks productivity calm',
        icon: Calendar,
        onSelect: onOpenPlanner,
      },
      {
        id: 'tool-learning',
        label: 'Interactive Learning Studio',
        subtitle: 'Adaptive lessons, quizzes, and guided step-by-step mastery',
        category: 'Tools & Studios',
        keywords: 'learn study tutor lesson quiz flashcards education',
        icon: BookOpen,
        onSelect: onOpenLearning,
      },
      {
        id: 'tool-projects',
        label: 'Projects & Workspaces',
        subtitle: 'Organize conversations, instructions, and uploaded files',
        category: 'Tools & Studios',
        keywords: 'projects folders workspace files',
        icon: FolderKanban,
        onSelect: onOpenProjects,
      },
      {
        id: 'tool-prompts',
        label: 'Prompt Library',
        subtitle: 'Save and reuse your favorite prompts',
        category: 'Tools & Studios',
        keywords: 'prompts templates library saved',
        icon: Sparkles,
        onSelect: onOpenPrompts,
      },

      // AI Modes
      ...(
        [
          { id: 'instant', label: 'Mode: Instant', desc: 'Fast everyday answers & vision' },
          { id: 'reasoning', label: 'Mode: Deep Reasoning', desc: 'Step-by-step math, logic & strategy' },
          { id: 'coding', label: 'Mode: Coding & Websites', desc: 'Production apps, debugging & live preview' },
          { id: 'research', label: 'Mode: Web Research', desc: 'Live Google Search citations & fact-checking' },
          { id: 'data', label: 'Mode: Data & Charts', desc: 'Spreadsheets, CSVs & analytics' },
          { id: 'study', label: 'Mode: Study & Tutor', desc: 'Guided explanations and practice checks' },
          { id: 'creative', label: 'Mode: Creative Studio', desc: 'Stories, copywriting & brainstorming' },
        ] as Array<{ id: AIModeId; label: string; desc: string }>
      ).map((m) => ({
        id: `mode-${m.id}`,
        label: m.label + (activeMode === m.id ? ' (Active)' : ''),
        subtitle: m.desc,
        category: 'AI Modes' as const,
        keywords: `mode ${m.id} ${m.label} ${m.desc}`,
        icon: Sparkles,
        onSelect: () => onSelectMode(m.id),
      })),

      // Navigation & Settings
      {
        id: 'nav-settings',
        label: 'Settings & Preferences',
        subtitle: 'General settings, language, accessibility & model catalog',
        category: 'Navigation & Settings',
        keywords: 'settings preferences config options general',
        shortcut: 'Ctrl+,',
        icon: Settings,
        onSelect: () => onOpenSettings('general'),
      },
      {
        id: 'nav-personalization',
        label: 'Voice, Tone & Personalization',
        subtitle: 'Customize AI voice, response style, font scale & companion persona',
        category: 'Navigation & Settings',
        keywords: 'personalization style theme font companion persona voice speech',
        icon: Settings,
        onSelect: () => onOpenSettings('voice'),
      },
      {
        id: 'nav-models',
        label: 'AI Models & Providers',
        subtitle: 'Browse active engines, reasoning tiers & early access catalog',
        category: 'Navigation & Settings',
        keywords: 'models engines providers catalog llm turbo reasoning',
        icon: Sparkles,
        onSelect: () => onOpenSettings('models'),
      },
      {
        id: 'nav-memory',
        label: 'Memory Vault',
        subtitle: 'Review, edit, pause, or clear remembered preferences',
        category: 'Navigation & Settings',
        keywords: 'memory vault remember privacy',
        icon: Settings,
        onSelect: () => onOpenSettings('memory'),
      },
      {
        id: 'nav-shop',
        label: 'APEXNOVA Shop & Plans',
        subtitle: 'Compare 6 plans, regional pricing, 30-day free trial & add-on packs',
        category: 'Navigation & Settings',
        keywords: 'shop upgrade plans pricing subscription trial pro plus sovereign',
        icon: ShoppingBag,
        onSelect: onOpenShop,
      },
      {
        id: 'nav-trust',
        label: 'Trust Centre & Data Export',
        subtitle: 'Privacy controls, AI disclosures & full data export',
        category: 'Navigation & Settings',
        keywords: 'trust centre privacy security export delete',
        icon: ShieldCheck,
        onSelect: onOpenTrustCentre,
      },
      {
        id: 'nav-website',
        label: 'APEXNOVA Official Website',
        subtitle: 'Explore features, pricing overview & platform insights',
        category: 'Navigation & Settings',
        keywords: 'website home landing marketing overview',
        icon: Globe,
        onSelect: onOpenWebsite,
      },
      ...(onOpenDiagnostics
        ? [
            {
              id: 'nav-diagnostics',
              label: 'Performance & Latency Diagnostics',
              subtitle: 'View live TTFT, API TTFB, FPS, memory & warm-lane stats',
              category: 'Navigation & Settings' as const,
              keywords: 'performance speed latency ttft fps diagnostics benchmark metrics',
              icon: Gauge,
              onSelect: onOpenDiagnostics,
            },
          ]
        : []),
      ...(onOpenPlayCompliance
        ? [
            {
              id: 'nav-play-store',
              label: 'Google Play & Privacy Compliance Center',
              subtitle: 'PWA install, Play Store .aab guide, Privacy Policy & Account Deletion',
              category: 'Navigation & Settings' as const,
              keywords: 'google play store android pwa twa privacy delete account safety',
              icon: Smartphone,
              onSelect: onOpenPlayCompliance,
            },
          ]
        : []),
      ...(onNavigateTube
        ? [
            {
              id: 'tube-home',
              label: 'Open ApexNova Tube',
              subtitle: 'Watch videos, shorts, music & interactive creations with chapter markers and notes',
              category: 'Tools & Studios' as const,
              keywords: 'tube video youtube watch feed shorts creators channels apexnova tube',
              icon: Film,
              onSelect: () => onNavigateTube('/tube'),
            },
            {
              id: 'tube-studio',
              label: 'ApexNova Tube — Creator Studio',
              subtitle: 'Manage channel analytics, videos, drafts, customization & milestones',
              category: 'Tools & Studios' as const,
              keywords: 'tube studio creator analytics dashboard channel manage',
              icon: Video,
              onSelect: () => onNavigateTube('/tube/studio'),
            },
            {
              id: 'tube-upload',
              label: 'ApexNova Tube — Upload Video',
              subtitle: 'Publish videos, shorts, audio, images or games to your channel',
              category: 'Tools & Studios' as const,
              keywords: 'tube upload publish video media creator',
              icon: Upload,
              onSelect: () => onNavigateTube('/tube/upload'),
            },
            {
              id: 'tube-links',
              label: 'ApexNova Tube — Published Links',
              subtitle: 'Copy and manage live app, channel & published creation URLs',
              category: 'Tools & Studios' as const,
              keywords: 'tube links published url share link copy',
              icon: Link2,
              onSelect: () => onNavigateTube('/tube/links'),
            },
            {
              id: 'tube-rewards',
              label: 'ApexNova Tube — Gifts & Rewards',
              subtitle: 'View subscriber & view milestones and claim unlocked creator badges',
              category: 'Tools & Studios' as const,
              keywords: 'tube rewards gifts trophies badges milestones unlock creator',
              icon: Trophy,
              onSelect: () => onNavigateTube('/tube/trophies'),
            },
          ]
        : []),
    ];

    // Add up to 6 most recent conversations for quick jump
    for (const conv of conversations.slice(0, 6)) {
      const count = conv.messageCount || 0;
      items.push({
        id: `chat-${conv.id}`,
        label: conv.title || 'Untitled conversation',
        subtitle: `${count} message${count === 1 ? '' : 's'} · ${new Date(
          conv.updatedAt
        ).toLocaleDateString()}`,
        category: 'Recent Chats',
        keywords: `chat conversation history ${conv.title}`,
        icon: MessageSquare,
        onSelect: () => onSelectConversation(conv.id),
      });
    }

    return items;
  }, [
    isDark,
    activeMode,
    conversations,
    onNewChat,
    onSelectConversation,
    onSelectMode,
    onToggleTheme,
    onOpenStudio,
    onOpenCreateStudio,
    onOpenLiveVoice,
    onOpenArcade,
    onOpenPermissions,
    onOpenPlanner,
    onOpenLearning,
    onOpenProjects,
    onOpenPrompts,
    onOpenResearch,
    onOpenShop,
    onOpenSettings,
    onOpenTrustCentre,
    onOpenWebsite,
    onOpenDiagnostics,
    onOpenCouncil,
    onOpenConversationalVoice,
    onOpenPlayCompliance,
    onCopyConversationSummary,
    onExportConversationPdf,
    onNavigateTube,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    const tokens = q.split(/\s+/).filter(Boolean);
    return actions.filter((item) => {
      const hay = `${item.label} ${item.subtitle} ${item.category} ${item.keywords}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeItem = (item: CommandPaletteAction) => {
    onClose();
    item.onSelect();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter') {
        const chosen = filtered[selectedIndex];
        if (chosen) {
          e.preventDefault();
          executeItem(chosen);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  if (!open) return null;

  // Group filtered items preserving order while tracking flat index
  const groups: Array<{
    category: CommandPaletteAction['category'];
    entries: Array<{ item: CommandPaletteAction; flatIndex: number }>;
  }> = [];
  const groupMap = new Map<string, number>();

  filtered.forEach((item, flatIndex) => {
    const existingIdx = groupMap.get(item.category);
    if (existingIdx === undefined) {
      groupMap.set(item.category, groups.length);
      groups.push({ category: item.category, entries: [{ item, flatIndex }] });
    } else {
      groups[existingIdx].entries.push({ item, flatIndex });
    }
  });

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/65 backdrop-blur-xs p-3 sm:pt-16 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div className="w-full max-w-2xl max-h-[82dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Search Header */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-[#1B2744] shrink-0">
          <Search className="w-4.5 h-4.5 text-[#2E7BFF] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, settings, modes, games, or start a new chat..."
            className="flex-1 bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16203A]"
            aria-label="Close Command Palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-3">
          {groups.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-[#7E90B0]">
              No commands match &ldquo;{query}&rdquo;. Try searching for &ldquo;Studio&rdquo;, &ldquo;Arcade&rdquo;, &ldquo;Settings&rdquo;, or &ldquo;Notifications&rdquo;.
            </div>
          ) : (
            groups.map((grp) => (
              <div key={grp.category} className="space-y-0.5">
                <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-[#6E82A6]">
                  {grp.category}
                </div>
                {grp.entries.map(({ item, flatIndex }) => {
                  const Icon = item.icon;
                  const active = flatIndex === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(flatIndex)}
                      onClick={() => executeItem(item)}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
                        active
                          ? 'bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-white'
                          : 'text-slate-800 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#141F3A]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#2E7BFF] text-white'
                              : 'bg-slate-100 dark:bg-[#131D35] text-slate-500 dark:text-[#8E9FBE]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{item.label}</div>
                          <div className="text-xs text-slate-500 dark:text-[#7E90B0] truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-slate-400 dark:text-[#6E82A6]">
                        {item.shortcut && <span className="hidden sm:inline">{item.shortcut}</span>}
                        {active && <CornerDownLeft className="w-3.5 h-3.5 text-[#2E7BFF]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#080E1D] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#7E90B0] shrink-0">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Command className="w-3 h-3" />
              <span>Ctrl/Cmd+K to toggle</span>
            </span>
            <span className="hidden sm:inline">↑↓ Navigate · Enter Run · Esc Close</span>
          </div>
          <span className="tabular-nums">{filtered.length} commands</span>
        </div>
      </div>
    </div>
  );
};
