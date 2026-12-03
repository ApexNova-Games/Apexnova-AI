import React, { useMemo, useState } from 'react';
import {
  AudioLines,
  Bookmark,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Code2,
  Compass,
  Crown,
  Download,
  FileText,
  FolderKanban,
  Gauge,
  Gift,
  Globe,
  Globe2,
  GraduationCap,
  Image as ImageIcon,
  IndianRupee,
  Kanban,
  LayoutGrid,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquarePlus,
  Palette,
  Pencil,
  Pin,
  Plus,
  Puzzle,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  Tv,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  THEME_PRESETS,
  type ChatMessage,
  type Conversation,
  type EntitlementTier,
  type Project,
  type RegionalCode,
  type ThemePresetId,
  type UserProfile,
} from '../types/apex';
import { loadLocalMessages } from '../lib/storage';
import {
  FREE_TRIAL_DAYS,
  REGION_PROFILES,
  YEARLY_DISCOUNT_PERCENT,
  convertUsdCentsToRegion,
  formatRegionalMoney,
} from '../lib/regionalPricing';
import { ApexLogo } from './ApexLogo';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  activeMessages?: ChatMessage[];
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onPinConversation: (id: string) => void;
  onRenameConversation: (id: string, newTitle: string) => void;
  onDeleteConversation: (id: string) => void;
  onExportConversation: (id: string) => void;
  onShareConversation?: (id: string) => void;
  onOpenProjects: () => void;
  onOpenPrompts: () => void;
  onOpenWorkspace: () => void;
  onOpenFiles: () => void;
  uploadedDocsCount: number;
  savedAnswersCount: number;
  onOpenStudio: () => void;
  onOpenLiveVoice: () => void;
  onOpenResearch: () => void;
  onOpenLearningStudio: () => void;
  onOpenVisualStudio: () => void;
  onOpenProductivity: () => void;
  plannerTodayCount: number;
  onOpenMemory: () => void;
  memoryPaused?: boolean;
  onOpenTrustCentre: () => void;
  onOpenShop: (initialTab?: 'store' | 'compare' | 'plan') => void;
  onOpenFeedback: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenWebsite: () => void;
  onOpenTerms: () => void;
  onOpenTermsPage?: () => void;
  user: User | null;
  userProfile: UserProfile | null;
  regionCode: RegionalCode;
  activeTrialEndsAt?: number | null;
  isOwnerAdmin: boolean;
  unreadFeedbackCount: number;
  pendingOrdersCount: number;
  userTier: EntitlementTier;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  memoryCount: number;
  themePreset?: ThemePresetId;
  onApplyThemePreset?: (preset: ThemePresetId) => void;
  onOpenDiagnostics?: () => void;
  onOpenCouncil?: () => void;
  onOpenConversationalVoice?: () => void;
  onOpenPlayCompliance?: () => void;
  onOpenCommunityHub?: () => void;
  onOpenMultiplayerHub?: (tab?: 'servers' | 'announcements' | 'showcase' | 'rewards') => void;
  onOpenCreatorHub?: () => void;
  onOpenMapsExplorer?: () => void;
  onOpenFinancials?: () => void;
  installedPluginsCount?: number;
  onNotify?: (msg: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onClose,
  conversations,
  activeConversationId,
  activeMessages = [],
  projects,
  activeProjectId,
  onSelectProject,
  onSelectConversation,
  onNewChat,
  onPinConversation,
  onRenameConversation,
  onDeleteConversation,
  onExportConversation,
  onShareConversation,
  onOpenProjects,
  onOpenPrompts,
  onOpenWorkspace,
  onOpenFiles,
  uploadedDocsCount,
  savedAnswersCount,
  onOpenStudio,
  onOpenLiveVoice,
  onOpenResearch,
  onOpenLearningStudio,
  onOpenVisualStudio,
  onOpenProductivity,
  plannerTodayCount,
  onOpenMemory,
  memoryPaused = false,
  onOpenTrustCentre,
  onOpenShop,
  onOpenFeedback,
  onOpenSettings,
  onOpenProfile,
  onOpenWebsite,
  onOpenTerms,
  onOpenTermsPage,
  user,
  userProfile,
  regionCode,
  activeTrialEndsAt = null,
  isOwnerAdmin,
  unreadFeedbackCount,
  pendingOrdersCount,
  userTier,
  authLoading,
  onSignIn,
  onSignOut,
  memoryCount,
  themePreset = 'midnight',
  onApplyThemePreset,
  onOpenDiagnostics,
  onOpenCouncil,
  onOpenConversationalVoice,
  onOpenPlayCompliance,
  onOpenCommunityHub,
  onOpenMultiplayerHub,
  onOpenCreatorHub,
  onOpenMapsExplorer,
  onOpenFinancials,
  installedPluginsCount = 0,
  onNotify,
}) => {
  const regionProfile = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;
  const starterRegionalPrice = formatRegionalMoney(
    convertUsdCentsToRegion(700, regionCode),
    regionCode
  );
  const displayAccountName =
    userProfile?.preferredName || user?.displayName || 'Synced Account';
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [previewThemeId, setPreviewThemeId] = useState<ThemePresetId | null>(null);
  const [suiteExpanded, setSuiteExpanded] = useState(false);

  const activeProjectName = useMemo(() => {
    if (!activeProjectId) return 'All Chats';
    return projects.find((p) => p.id === activeProjectId)?.name || 'Project Chats';
  }, [activeProjectId, projects]);

  const previewThemeMeta = previewThemeId
    ? THEME_PRESETS.find((t) => t.id === previewThemeId) ?? null
    : null;

  // Full-content search across conversation titles, previews, AND stored message content
  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const results: Array<{ conv: Conversation; matchSnippet: string | null; matchedInMessages: boolean }> = [];

    const extractSnippet = (text: string, needle: string): string => {
      const clean = text.replace(/```[\s\S]*?```/g, ' [code] ').replace(/\s+/g, ' ').trim();
      const idx = clean.toLowerCase().indexOf(needle);
      if (idx === -1) return clean.slice(0, 72);
      const start = Math.max(0, idx - 22);
      const end = Math.min(clean.length, idx + needle.length + 42);
      return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
    };

    for (const c of conversations) {
      if (activeProjectId && c.projectId !== activeProjectId) continue;
      if (!q) {
        results.push({ conv: c, matchSnippet: null, matchedInMessages: false });
        continue;
      }

      if (c.title.toLowerCase().includes(q)) {
        results.push({ conv: c, matchSnippet: null, matchedInMessages: false });
        continue;
      }

      if (c.lastMessagePreview.toLowerCase().includes(q)) {
        results.push({
          conv: c,
          matchSnippet: extractSnippet(c.lastMessagePreview, q),
          matchedInMessages: true,
        });
        continue;
      }

      // Search full message history (in-memory active chat + persisted local messages)
      const msgs = c.id === activeConversationId && activeMessages.length > 0
        ? activeMessages
        : loadLocalMessages(c.id);
      const hitMsg = msgs.find((m) => m.content && m.content.toLowerCase().includes(q));
      if (hitMsg) {
        results.push({
          conv: c,
          matchSnippet: extractSnippet(hitMsg.content, q),
          matchedInMessages: true,
        });
      }
    }

    return results;
  }, [conversations, activeProjectId, searchQuery, activeConversationId, activeMessages]);

  const startRename = (c: Conversation) => {
    setRenamingId(c.id);
    setRenameDraft(c.title);
  };

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      onRenameConversation(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-[#090F1E] border-r border-slate-200 dark:border-[#18223C] text-slate-800 dark:text-[#E8EEF9]">
      {/* Brand Row */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200/80 dark:border-[#18223C] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onClose();
          }}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <ApexLogo size={26} />
          <span className="font-display font-bold text-sm tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
            APEXNOVA AI
          </span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary New Chat + Search */}
      <div className="p-3 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onClose();
          }}
          className="w-full min-h-[44px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 dark:text-[#66789A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery) {
                e.stopPropagation();
                setSearchQuery('');
              }
            }}
            placeholder="Search titles & message content…"
            aria-label="Search past conversations by title or message content"
            className="w-full h-10 pl-9 pr-14 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0D1426] text-xs sm:text-sm text-slate-900 dark:text-[#F4F7FC] placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none focus:border-[#2E7BFF]"
          />
          {searchQuery && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <span className="text-[10px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] tabular-nums">
                {filteredConversations.length}
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Projects Filter Strip */}
      <div className="px-3 pb-2 shrink-0">
        <div className="flex items-center justify-between px-1 mb-1.5">
          <span className="text-xs font-medium text-slate-500 dark:text-[#7E90B0]">Projects</span>
          <button
            type="button"
            onClick={onOpenProjects}
            className="text-xs font-medium text-[#1D64E8] dark:text-[#5B9BFF] hover:underline whitespace-nowrap"
          >
            Manage
          </button>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => onSelectProject('')}
            className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeProjectId === ''
                ? 'bg-slate-900 dark:bg-[#1A2746] text-white'
                : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131C33]'
            }`}
          >
            All Chats
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectProject(p.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeProjectId === p.id
                  ? 'bg-slate-900 dark:bg-[#1A2746] text-white'
                  : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131C33]'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5 shrink-0" style={{ color: p.color }} />
              <span className="max-w-[110px] truncate">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Conversations List — flex-1 with balanced min-h so footer never clips on compact screens */}
      <div className="flex-1 min-h-[120px] overflow-y-auto px-2.5 py-1.5 space-y-1">
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] truncate">
            {activeProjectName} · <span className="tabular-nums">{filteredConversations.length}</span>
          </span>
          {filteredConversations.length > 0 && (
            <span className="text-[10px] text-slate-400 dark:text-[#6B7D9E]">
              Tap pencil to rename
            </span>
          )}
        </div>
        {filteredConversations.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <MessageSquare className="w-6 h-6 mx-auto text-slate-300 dark:text-[#334366] mb-2" />
            <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
              {searchQuery
                ? 'No matching conversations.'
                : activeProjectId
                  ? 'No chats in this project yet. Start a New Chat to add one.'
                  : 'Your saved conversations appear here.'}
            </p>
          </div>
        ) : (
          filteredConversations.map(({ conv, matchSnippet }) => {
            const active = conv.id === activeConversationId;
            const isRenaming = renamingId === conv.id;
            return (
              <div
                key={conv.id}
                className={`group rounded-xl transition-colors ${
                  active
                    ? 'bg-slate-100 dark:bg-[#141F3A] text-slate-950 dark:text-white border border-slate-200/80 dark:border-[#243763]'
                    : 'text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-100/70 dark:hover:bg-[#101930]'
                }`}
              >
                {isRenaming ? (
                  <div className="flex items-center gap-1 p-1.5">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-white dark:bg-[#090F1E] border border-[#2E7BFF] text-xs focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      className="p-1.5 rounded-lg text-emerald-500 hover:bg-slate-200 dark:hover:bg-[#1B2A4A]"
                      aria-label="Save title"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-[#1B2A4A]"
                      aria-label="Cancel rename"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onClose();
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        startRename(conv);
                      }}
                      className="flex-1 min-w-0 text-left px-3 py-2 min-h-[44px] flex flex-col justify-center"
                      title={`${conv.title} — Double-click to rename`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {conv.pinned && <Pin className="w-3 h-3 text-[#2E7BFF] shrink-0" />}
                        <span className="text-[13px] font-medium truncate">
                          {conv.title || 'New Conversation'}
                        </span>
                      </div>
                      {matchSnippet ? (
                        <span className="text-[11px] text-[#1D64E8] dark:text-[#7EB0FF] truncate mt-0.5">
                          {matchSnippet}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-[#6B7D9E] truncate mt-0.5 tabular-nums">
                          {conv.messageCount} msg{conv.messageCount === 1 ? '' : 's'} ·{' '}
                          {new Date(conv.updatedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      )}
                    </button>

                    <div
                      className={`flex items-center gap-0.5 transition-opacity shrink-0 ${
                        active ? 'opacity-100' : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => startRename(conv)}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#1C2A4D]"
                        title="Rename chat"
                        aria-label="Rename conversation"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onPinConversation(conv.id)}
                        className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#1C2A4D]"
                        title={conv.pinned ? 'Unpin' : 'Pin'}
                        aria-label={conv.pinned ? 'Unpin conversation' : 'Pin conversation'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      {onShareConversation && (
                        <button
                          type="button"
                          onClick={() => {
                            onShareConversation(conv.id);
                            onClose();
                          }}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-purple-500 hover:bg-purple-500/12 transition-colors"
                          title="Share to Instagram, Facebook, X / Twitter"
                          aria-label="Share conversation to social media"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onExportConversation(conv.id)}
                        className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1C2A4D]"
                        title="Export Markdown"
                        aria-label="Export conversation"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id)}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-[#1C2A4D]"
                        title="Delete"
                        aria-label="Delete conversation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Flagship ApexNova Suite + Community Hub (Collapsible so Conversations stay prominent) */}
      <div
        className={`px-3 py-2 border-t border-slate-200/80 dark:border-[#18223C] space-y-1.5 shrink-0 ${
          suiteExpanded ? 'max-h-[36vh] overflow-y-auto pb-3' : ''
        }`}
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-medium text-slate-500 dark:text-[#7E90B0]">
            ApexNova Suite
          </span>
          <button
            type="button"
            onClick={() => setSuiteExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2E7BFF] hover:underline"
          >
            <span>{suiteExpanded ? 'Less' : 'More Tools'}</span>
            {suiteExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>
        </div>

        {onOpenCommunityHub && (
          <button
            type="button"
            onClick={() => {
              onOpenCommunityHub();
              onClose();
            }}
            className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/16 text-xs font-semibold text-[#1D64E8] dark:text-[#8BB8FF] flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Puzzle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Plugins &amp; Assistants</span>
            </span>
            {installedPluginsCount > 0 && (
              <span className="text-[11px] tabular-nums opacity-85">{installedPluginsCount}</span>
            )}
          </button>
        )}

        {onOpenMultiplayerHub && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onOpenMultiplayerHub('servers');
                onClose();
              }}
              className="min-h-[38px] px-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/16 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Live Servers</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenMultiplayerHub('rewards');
                onClose();
              }}
              className="min-h-[38px] px-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/16 text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Free Reward</span>
            </button>
          </div>
        )}

        {onOpenCreatorHub && (
          <button
            type="button"
            onClick={() => {
              onOpenCreatorHub();
              onClose();
            }}
            className="w-full min-h-[40px] px-2.5 rounded-xl border border-pink-500/40 bg-gradient-to-r from-blue-600/15 via-purple-600/15 to-pink-600/15 hover:from-blue-600/25 hover:via-purple-600/25 hover:to-pink-600/25 text-xs font-bold text-purple-700 dark:text-pink-300 flex items-center justify-between gap-2 transition-all whitespace-nowrap shadow-xs"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Tv className="w-3.5 h-3.5 shrink-0 text-pink-500" />
              <span className="truncate">ApexNova Studio</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 text-white">
              STUDIO
            </span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onOpenStudio();
              onClose();
            }}
            className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
            <span className="truncate">Studio IDE</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenConversationalVoice) {
                onOpenConversationalVoice();
              } else {
                onOpenLiveVoice();
              }
              onClose();
            }}
            className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <AudioLines className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="truncate">Voice Talk</span>
          </button>

          {suiteExpanded && onOpenCouncil && (
            <button
              type="button"
              onClick={() => {
                onOpenCouncil();
                onClose();
              }}
              className="col-span-2 min-h-[38px] px-2.5 rounded-xl border border-violet-500/35 bg-violet-500/10 hover:bg-violet-500/18 text-xs font-semibold text-violet-700 dark:text-violet-200 flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Users className="w-3.5 h-3.5 text-violet-500 dark:text-violet-300 shrink-0" />
                <span className="truncate">APEX COUNCIL · 3-Mind Debate</span>
              </span>
              <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                Exclusive
              </span>
            </button>
          )}

          {suiteExpanded && onOpenCreatorHub && (
            <button
              type="button"
              onClick={() => {
                onOpenCreatorHub();
                onClose();
              }}
              className="col-span-2 min-h-[38px] px-2.5 rounded-xl border border-pink-500/40 bg-gradient-to-r from-blue-600/12 via-purple-600/15 to-pink-600/15 hover:brightness-110 text-xs font-semibold text-purple-700 dark:text-pink-200 flex items-center justify-between gap-2 transition-all whitespace-nowrap"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Tv className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                <span className="truncate">ApexNova Studio · Upload &amp; Watch</span>
              </span>
              <span className="rounded bg-pink-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                Safe
              </span>
            </button>
          )}

          {suiteExpanded && (
            <>
              <button
                type="button"
                onClick={() => {
                  onOpenResearch();
                  onClose();
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span className="truncate">Research</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenFiles();
                  onClose();
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center justify-between gap-1 transition-colors whitespace-nowrap"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="truncate">Files</span>
                </span>
                {uploadedDocsCount > 0 && (
                  <span className="text-[10px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                    {uploadedDocsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenVisualStudio();
                  onClose();
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#7C5CFF] shrink-0" />
                <span className="truncate">Create</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenProductivity();
                  onClose();
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center justify-between gap-1 transition-colors whitespace-nowrap"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Kanban className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Productivity</span>
                </span>
                {plannerTodayCount > 0 && (
                  <span className="text-[10px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                    {plannerTodayCount}
                  </span>
                )}
              </button>
              {onOpenMultiplayerHub && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenMultiplayerHub('announcements');
                      onClose();
                    }}
                    className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Megaphone className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                    <span className="truncate">Announcements</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenMultiplayerHub('showcase');
                      onClose();
                    }}
                    className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Globe2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <span className="truncate">Shared Hub</span>
                  </button>
                </>
              )}

              {onOpenMapsExplorer && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenMapsExplorer();
                    onClose();
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Maps Explorer</span>
                </button>
              )}

              {onOpenFinancials && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenFinancials();
                    onClose();
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-xs font-medium text-slate-800 dark:text-[#E8EEF9] flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">Financials</span>
                </button>
              )}
            </>
          )}
        </div>

        {suiteExpanded && (
        <div className="pt-1 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onOpenWorkspace();
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="w-4 h-4 text-[#2E7BFF]" />
              <span>Workspace & Saved</span>
            </span>
            {savedAnswersCount > 0 && (
              <span className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                {savedAnswersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenLearningStudio();
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <GraduationCap className="w-4 h-4 text-violet-500" />
            <span>Learning Studio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenPrompts();
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <Bookmark className="w-4 h-4 text-[#2E7BFF]" />
            <span>Saved Prompts</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenMemory();
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <Brain className="w-4 h-4 text-sky-500" />
              <span>Memory</span>
            </span>
            <span className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
              {memoryPaused ? 'Paused' : memoryCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenTrustCentre();
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Trust Centre & Privacy</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenShop('store');
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4 text-[#2E7BFF]" />
              <span>{isOwnerAdmin ? 'Shop & Revenue' : 'Shop & Passes'}</span>
            </span>
            {isOwnerAdmin && pendingOrdersCount > 0 ? (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                {pendingOrdersCount} pending
              </span>
            ) : userTier !== 'free' ? (
              <span className="text-[11px] font-medium text-[#2E7BFF]">
                {userTier === 'sovereign'
                  ? 'Sovereign Max'
                  : userTier === 'founder'
                  ? 'Founder'
                  : userTier.charAt(0).toUpperCase() + userTier.slice(1)}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenFeedback();
              onClose();
            }}
            className="w-full min-h-[36px] px-2.5 rounded-xl flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <MessageSquarePlus className="w-4 h-4 text-[#2E7BFF]" />
              <span>{isOwnerAdmin ? 'Feedback Inbox' : 'Send Feedback'}</span>
            </span>
            {isOwnerAdmin && unreadFeedbackCount > 0 && (
              <span className="text-[11px] font-semibold text-[#2E7BFF] tabular-nums">
                {unreadFeedbackCount} new
              </span>
            )}
          </button>

          <div className="grid grid-cols-2 gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => {
                onOpenWebsite();
                onClose();
              }}
              className="min-h-[34px] px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
              <span>Website</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenTermsPage) {
                  onOpenTermsPage();
                } else {
                  onOpenTerms();
                }
                onClose();
              }}
              className="min-h-[34px] px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              <span>Terms</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            className="w-full min-h-[34px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-slate-500 dark:text-[#8E9FBE]" />
            <span>Settings</span>
          </button>

          {onOpenDiagnostics && (
            <button
              type="button"
              onClick={() => {
                onOpenDiagnostics();
                onClose();
              }}
              className="w-full min-h-[34px] px-2.5 rounded-xl flex items-center gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
            >
              <Gauge className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Speed &amp; Latency Diagnostics</span>
            </button>
          )}

          {onOpenPlayCompliance && (
            <button
              type="button"
              onClick={() => {
                onOpenPlayCompliance();
                onClose();
              }}
              className="w-full min-h-[34px] px-2.5 rounded-xl flex items-center gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131C33] transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Google Play &amp; Privacy Hub</span>
            </button>
          )}
        </div>
        )}

        {/* Prominent Theme Toggle with Live Preview Before Applying */}
        {suiteExpanded && onApplyThemePreset && (
          <div className="mt-2 rounded-xl border border-slate-200/90 dark:border-[#1C2847] bg-slate-50/90 dark:bg-[#0D1529] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-[#DCE5F5]">
                <Palette className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Appearance Theme</span>
              </span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-[#7E90B0] capitalize">
                {THEME_PRESETS.find((t) => t.id === themePreset)?.label ?? 'Midnight'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {THEME_PRESETS.map((preset) => {
                const isActive = themePreset === preset.id;
                const isPreviewing = previewThemeId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setPreviewThemeId((curr) => (curr === preset.id ? null : preset.id))
                    }
                    className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-lg border text-[10px] font-medium transition-all ${
                      isPreviewing
                        ? 'border-[#2E7BFF] bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-white ring-1 ring-[#2E7BFF]/50'
                        : isActive
                        ? 'border-[#2E7BFF]/60 bg-white dark:bg-[#13203E] text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-[#1D2A4A] text-slate-600 dark:text-[#8E9FBE] hover:border-[#2E7BFF]/50'
                    }`}
                    title={`Preview ${preset.label} theme`}
                  >
                    <span className="relative flex items-center justify-center">
                      <span
                        className="w-4 h-4 rounded-full border border-slate-400/50 block"
                        style={{ backgroundColor: preset.swatch }}
                      />
                      <span
                        className="w-2 h-2 rounded-full absolute -bottom-0.5 -right-0.5 border border-white dark:border-[#0D1529]"
                        style={{ backgroundColor: preset.accent }}
                      />
                    </span>
                    <span className="truncate max-w-full">{preset.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            {/* Live Interactive Mini Preview Card before applying */}
            {previewThemeMeta && (
              <div className="pt-1 space-y-2 border-t border-slate-200/80 dark:border-[#1B2744]">
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#8E9FBE]">
                  <span className="font-semibold text-slate-800 dark:text-[#E8EEF9]">
                    Preview: {previewThemeMeta.label}
                  </span>
                  <span>{previewThemeMeta.baseTheme === 'light' ? 'Light' : 'Dark'}</span>
                </div>

                {/* Live Mini Workspace Mockup using the preview theme's exact palette */}
                <div
                  className="rounded-lg border p-2 flex gap-2 transition-colors"
                  style={{
                    backgroundColor: previewThemeMeta.swatch,
                    borderColor:
                      previewThemeMeta.baseTheme === 'light' ? '#CBD5E1' : '#1E2B4A',
                  }}
                >
                  {/* Mini Sidebar */}
                  <div
                    className="w-8 rounded-md p-1 space-y-1 shrink-0"
                    style={{
                      backgroundColor:
                        previewThemeMeta.baseTheme === 'light' ? '#FFFFFF' : 'rgba(255,255,255,0.04)',
                    }}
                  >
                    <div
                      className="h-1.5 rounded-full"
                      style={{ backgroundColor: previewThemeMeta.accent }}
                    />
                    <div
                      className="h-1 rounded-full opacity-40"
                      style={{
                        backgroundColor:
                          previewThemeMeta.baseTheme === 'light' ? '#64748B' : '#94A3B8',
                      }}
                    />
                    <div
                      className="h-1 rounded-full opacity-25"
                      style={{
                        backgroundColor:
                          previewThemeMeta.baseTheme === 'light' ? '#64748B' : '#94A3B8',
                      }}
                    />
                  </div>
                  {/* Mini Chat Area */}
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <div className="flex justify-end">
                      <div
                        className="h-2.5 w-14 rounded-full opacity-90"
                        style={{ backgroundColor: previewThemeMeta.accent }}
                      />
                    </div>
                    <div className="space-y-1">
                      <div
                        className="h-1.5 w-full rounded-full opacity-70"
                        style={{
                          backgroundColor:
                            previewThemeMeta.baseTheme === 'light' ? '#334155' : '#DCE6FA',
                        }}
                      />
                      <div
                        className="h-1.5 w-4/5 rounded-full opacity-45"
                        style={{
                          backgroundColor:
                            previewThemeMeta.baseTheme === 'light' ? '#64748B' : '#94A3B8',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={previewThemeMeta.id === themePreset}
                    onClick={() => {
                      onApplyThemePreset(previewThemeMeta.id);
                      setPreviewThemeId(null);
                    }}
                    className="flex-1 min-h-[30px] px-2.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-[11px] font-semibold transition-colors"
                  >
                    {previewThemeMeta.id === themePreset ? 'Active Theme' : 'Apply Theme'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewThemeId(null)}
                    className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] text-[11px] font-medium text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tasteful Free-Plan Upgrade Card (non-blocking, localized regional price) */}
      {userTier === 'free' && (
        <div className="px-3 pt-2.5 pb-1 shrink-0">
          <div className="rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 dark:bg-[#0E1933] p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-white">
                  <Crown className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                  <span className="truncate">Try Pro Free · {FREE_TRIAL_DAYS} Days</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#96A6C4] mt-0.5 tabular-nums leading-snug">
                  From {starterRegionalPrice}/mo · Save {YEARLY_DISCOUNT_PERCENT}% yearly
                </p>
              </div>
              <span className="text-[10px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] whitespace-nowrap shrink-0">
                {regionProfile.currency}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onOpenShop('store');
                  onClose();
                }}
                className="flex-1 min-h-[32px] px-2.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
              >
                Start Free Trial
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenShop('compare');
                  onClose();
                }}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243459] bg-white/80 dark:bg-[#0A1122] hover:border-[#2E7BFF] text-[11px] font-medium text-slate-700 dark:text-[#C5D2E8] whitespace-nowrap shrink-0 transition-colors"
              >
                Compare
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cloud Sync / Account Footer */}
      <div className="p-3 border-t border-slate-200/80 dark:border-[#18223C] pb-safe shrink-0 space-y-2">
        <button
          type="button"
          onClick={() => {
            onOpenProfile();
            onClose();
          }}
          className="w-full min-h-[34px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-[11px] font-medium text-slate-700 dark:text-[#C5D2E8] flex items-center justify-between gap-2 transition-colors"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <UserCheck className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
            <span className="truncate">
              {userProfile?.preferredName
                ? `Hi, ${userProfile.preferredName}`
                : 'Profile & Region'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] whitespace-nowrap shrink-0">
            <Globe2 className="w-3 h-3" />
            <span>
              {regionProfile.code} · {regionProfile.symbol}
            </span>
          </span>
        </button>

        {user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0E162B] border border-slate-200/80 dark:border-[#1C2742]">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayAccountName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#2E7BFF]/20 text-[#2E7BFF] flex items-center justify-center text-xs font-bold shrink-0">
                  {(displayAccountName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                  {displayAccountName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] flex items-center gap-1 truncate">
                  <Cloud className="w-3 h-3 text-[#2E7BFF] shrink-0" />
                  <span className="truncate">
                    {activeTrialEndsAt && activeTrialEndsAt > Date.now()
                      ? `30-Day Trial · ${userTier.toUpperCase()}`
                      : userTier !== 'free'
                      ? `Cloud · ${
                          userTier === 'sovereign'
                            ? 'SOVEREIGN MAX'
                            : userTier === 'founder'
                            ? 'FOUNDER MAX'
                            : userTier.toUpperCase()
                        }`
                      : 'Cloud synced · Free'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#C5D2E8] hover:text-red-600 dark:hover:text-red-300 hover:border-red-500/40 hover:bg-red-500/5 inline-flex items-center gap-1.5 text-[11px] font-semibold shrink-0 transition-colors"
              title="Log Out"
              aria-label="Log Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authLoading}
            className="w-full min-h-[42px] px-3 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-xs font-semibold text-white flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <LogIn className="w-4 h-4" />
            <span>{authLoading ? 'Connecting...' : 'Log In'}</span>
          </button>
        )}

        <div className="pt-0.5 flex items-center justify-between gap-2 px-1 text-[11px] text-slate-400 dark:text-[#66789A]">
          <span>© 2026 APEXNOVA</span>
          <button
            type="button"
            onClick={() => {
              onOpenTerms();
              onClose();
            }}
            className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] transition-colors"
          >
            Terms & Copyright
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[276px] shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative w-[84vw] max-w-[310px] h-full z-10 shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
