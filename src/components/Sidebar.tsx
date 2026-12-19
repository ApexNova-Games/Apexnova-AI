import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Bookmark,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Code2,
  Compass,
  Crown,
  Download,
  FileText,
  Film,
  Flame,
  FolderKanban,
  Gamepad2,
  Gauge,
  Gift,
  Globe,
  Globe2,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  IndianRupee,
  Kanban,
  Layers,
  LayoutGrid,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquarePlus,
  Music,
  Newspaper,
  Palette,
  Pencil,
  Pin,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Tv,
  UserCheck,
  Users,
  Wand2,
  WifiOff,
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
import { REGION_PROFILES } from '../lib/regionalPricing';
import { ApexLogo } from './ApexLogo';

type DrawerCategoryId =
  | 'ai_tools'
  | 'create'
  | 'research'
  | 'productivity'
  | 'projects_files'
  | 'communication'
  | 'account_settings'
  | 'privacy_safety';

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
  onOpenMultiplayerHub?: (tab?: 'servers' | 'announcements' | 'showcase' | 'rewards' | 'friends') => void;
  onOpenCreatorHub?: () => void;
  onOpenMapsExplorer?: () => void;
  onOpenFinancials?: () => void;
  installedPluginsCount?: number;
  onNotify?: (msg: string) => void;
  // Mobile-first expanded suite callbacks
  onOpenMediaStudio?: (tab: 'image' | 'video') => void;
  onOpenGoalWorkflow?: (tab: 'goal' | 'multi') => void;
  onOpenDeleteData?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onToggleOfflineMode?: () => void;
  onRestartApp?: () => void;
  onOpenShootingStar3D?: () => void;
  onOpenGoogleWorkspace?: () => void;
  onOpenSongStudio?: () => void;
  onOpenTutorial?: () => void;
  onOpenLibrary?: () => void;
  onOpenNotebook?: () => void;
  onOpenNewsFeed?: () => void;
  onOpenGeminiLab?: () => void;
  onOpenPlusBenefits?: () => void;
  onOpenOfflineHub?: () => void;
  onOpenGamePilot?: () => void;
  onOpenHelpCenter?: () => void;
  offlinePendingCount?: number;
  effectiveOffline?: boolean;
}

interface DrawerActionItem {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  badge?: string;
  onClick: () => void;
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
  onOpenGoogleWorkspace,
  onOpenSongStudio,
  onOpenTutorial,
  onOpenLibrary,
  onOpenNotebook,
  onOpenNewsFeed,
  onOpenGeminiLab,
  onOpenPlusBenefits,
  onOpenOfflineHub,
  onOpenGamePilot,
  onOpenHelpCenter,
  offlinePendingCount = 0,
  onOpenMediaStudio,
  onOpenGoalWorkflow,
  onOpenDeleteData,
  onOpenPrivacyPolicy,
  onToggleOfflineMode,
  onRestartApp,
  onOpenShootingStar3D,
  effectiveOffline = false,
}) => {
  const regionProfile = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;
  const displayAccountName =
    userProfile?.preferredName || user?.displayName || 'Synced Account';

  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [chatsExpanded, setChatsExpanded] = useState(true);
  const [expandedCategory, setExpandedCategory] = useState<DrawerCategoryId | null>(null);
  const [showThemePicker, setShowThemePicker] = useState(false);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeProjectName = useMemo(() => {
    if (!activeProjectId) return 'All Chats';
    return projects.find((p) => p.id === activeProjectId)?.name || 'Project Chats';
  }, [activeProjectId, projects]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const results: Array<{ conv: Conversation; matchSnippet: string | null }> = [];

    const extractSnippet = (text: string, needle: string): string => {
      const clean = text.replace(/```[\s\S]*?```/g, ' [code] ').replace(/\s+/g, ' ').trim();
      const idx = clean.toLowerCase().indexOf(needle);
      if (idx === -1) return clean.slice(0, 64);
      const start = Math.max(0, idx - 18);
      const end = Math.min(clean.length, idx + needle.length + 38);
      return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
    };

    for (const c of conversations) {
      if (activeProjectId && c.projectId !== activeProjectId) continue;
      if (!q) {
        results.push({ conv: c, matchSnippet: null });
        continue;
      }
      if (c.title.toLowerCase().includes(q)) {
        results.push({ conv: c, matchSnippet: null });
        continue;
      }
      if (c.lastMessagePreview.toLowerCase().includes(q)) {
        results.push({ conv: c, matchSnippet: extractSnippet(c.lastMessagePreview, q) });
        continue;
      }
      const msgs =
        c.id === activeConversationId && activeMessages.length > 0
          ? activeMessages
          : loadLocalMessages(c.id);
      const hitMsg = msgs.find((m) => m.content && m.content.toLowerCase().includes(q));
      if (hitMsg) {
        results.push({ conv: c, matchSnippet: extractSnippet(hitMsg.content, q) });
      }
    }
    return results;
  }, [conversations, activeProjectId, searchQuery, activeConversationId, activeMessages]);

  const runAndClose = (fn: () => void) => {
    fn();
    onClose();
  };

  const toggleCategory = (id: DrawerCategoryId) => {
    setExpandedCategory((curr) => (curr === id ? null : id));
  };

  const categories = useMemo<
    Array<{
      id: DrawerCategoryId;
      label: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      iconColor: string;
      items: DrawerActionItem[];
    }>
  >(() => {
    const aiToolsItems: DrawerActionItem[] = [
      {
        id: 'new_chat',
        label: 'AI Chat',
        description: 'Start a clean conversation',
        icon: MessageSquare,
        iconColor: 'text-[#2E7BFF]',
        onClick: () => runAndClose(onNewChat),
      },
      {
        id: 'voice_talk',
        label: 'Voice Talk',
        description: 'Hands-free spoken conversation',
        icon: AudioLines,
        iconColor: 'text-emerald-500',
        onClick: () => runAndClose(onOpenConversationalVoice || onOpenLiveVoice),
      },
      ...(onOpenCouncil
        ? [
            {
              id: 'council',
              label: 'APEX Council',
              description: '3-mind structured debate & synthesis',
              icon: Users,
              iconColor: 'text-violet-500',
              onClick: () => runAndClose(onOpenCouncil),
            },
          ]
        : []),
      ...(onOpenCommunityHub
        ? [
            {
              id: 'plugins',
              label: 'Plugins & Assistants',
              description: 'Install tools and custom assistants',
              icon: Puzzle,
              iconColor: 'text-[#2E7BFF]',
              badge: installedPluginsCount > 0 ? String(installedPluginsCount) : undefined,
              onClick: () => runAndClose(onOpenCommunityHub),
            },
          ]
        : []),
      ...(onOpenTutorial
        ? [
            {
              id: 'tutorial',
              label: 'Platform Tutorial',
              description: '7-chapter interactive tour for new users',
              icon: GraduationCap,
              iconColor: 'text-sky-500',
              badge: 'Guide',
              onClick: () => runAndClose(onOpenTutorial),
            },
          ]
        : []),
      ...(onOpenGamePilot
        ? [
            {
              id: 'gamepilot',
              label: 'ApexNova GamePilot',
              description: 'AI gaming strategy coach, telemetry & vision',
              icon: Gamepad2,
              iconColor: 'text-amber-500',
              badge: 'PRO',
              onClick: () => runAndClose(onOpenGamePilot),
            },
          ]
        : []),
      ...(onOpenGeminiLab
        ? [
            {
              id: 'gemini_lab',
              label: 'Next-Gen AI Lab',
              description: 'Nano Banana 3, Genie 4 Worlds & Decisions',
              icon: Wand2,
              iconColor: 'text-fuchsia-500',
              badge: 'Lab',
              onClick: () => runAndClose(onOpenGeminiLab),
            },
          ]
        : []),
      {
        id: 'prompts',
        label: 'Saved Prompts',
        description: 'Reusable prompt templates',
        icon: Bookmark,
        iconColor: 'text-amber-500',
        onClick: () => runAndClose(onOpenPrompts),
      },
    ];

    const createItems: DrawerActionItem[] = [
      {
        id: 'image_gen',
        label: 'Generate Image',
        description: 'Real Gemini & OpenAI image creation',
        icon: ImageIcon,
        iconColor: 'text-sky-500',
        onClick: () =>
          runAndClose(() =>
            onOpenMediaStudio ? onOpenMediaStudio('image') : onOpenVisualStudio()
          ),
      },
      {
        id: 'video_gen',
        label: 'Generate Video',
        description: 'Real Gemini Omni Flash video rendering',
        icon: Film,
        iconColor: 'text-rose-500',
        onClick: () =>
          runAndClose(() =>
            onOpenMediaStudio ? onOpenMediaStudio('video') : onOpenVisualStudio()
          ),
      },
      {
        id: 'visual_studio',
        label: 'Docs, Slides, Sheets & 3D Studio',
        description: 'Spreadsheets, docs, decks, 3D worlds & SVG editor',
        icon: Palette,
        iconColor: 'text-violet-500',
        onClick: () => runAndClose(onOpenVisualStudio),
      },
      ...(onOpenSongStudio
        ? [
            {
              id: 'song_studio',
              label: 'AI Song Studio (Lyria 3)',
              description: 'Full songs with vocals & lyrics (Suno/Flow grade)',
              icon: Music,
              iconColor: 'text-pink-500',
              badge: 'Lyria 3',
              onClick: () => runAndClose(onOpenSongStudio),
            },
          ]
        : []),
      ...(onOpenGoogleWorkspace
        ? [
            {
              id: 'google_workspace_hub',
              label: 'Google Workspace (14 Apps)',
              description: 'Drive, Gmail, Docs, Sheets, Calendar, Meet & more',
              icon: LayoutGrid,
              iconColor: 'text-emerald-500',
              badge: '14 Apps',
              onClick: () => runAndClose(onOpenGoogleWorkspace),
            },
          ]
        : []),
      {
        id: 'studio_ide',
        label: 'Studio IDE',
        description: 'Build web apps, code & HTML5 games',
        icon: Code2,
        iconColor: 'text-[#2E7BFF]',
        onClick: () => runAndClose(onOpenStudio),
      },
      ...(onOpenCreatorHub
        ? [
            {
              id: 'creator_hub',
              label: 'ApexNova Tube',
              description: 'Watch, upload & promote videos & channels',
              icon: Tv,
              iconColor: 'text-pink-500',
              badge: 'Videos',
              onClick: () => runAndClose(onOpenCreatorHub),
            },
          ]
        : []),
    ];

    const researchItems: DrawerActionItem[] = [
      {
        id: 'deep_research',
        label: 'Deep Research',
        description: 'Source-backed live web investigation',
        icon: Globe,
        iconColor: 'text-sky-500',
        onClick: () => runAndClose(onOpenResearch),
      },
      {
        id: 'learning_studio',
        label: 'Learning Studio',
        description: 'Interactive lessons & practice checks',
        icon: GraduationCap,
        iconColor: 'text-violet-500',
        onClick: () => runAndClose(onOpenLearningStudio),
      },
      ...(onOpenGoalWorkflow
        ? [
            {
              id: 'multi_output',
              label: 'Multi-Output Pack',
              description: 'One topic into research, slides & study guide',
              icon: Layers,
              iconColor: 'text-[#2E7BFF]',
              onClick: () => runAndClose(() => onOpenGoalWorkflow('multi')),
            },
          ]
        : []),
      ...(onOpenNotebook
        ? [
            {
              id: 'notebook_studio',
              label: 'Notebook Studio',
              description: 'Mind maps, audio overviews, flashcards & slides',
              icon: BookOpen,
              iconColor: 'text-emerald-500',
              badge: 'Sources',
              onClick: () => runAndClose(onOpenNotebook),
            },
          ]
        : []),
      ...(onOpenNewsFeed
        ? [
            {
              id: 'latest_news',
              label: 'Latest Live News',
              description: 'Global headlines, AI news & Deep Research',
              icon: Newspaper,
              iconColor: 'text-sky-500',
              badge: 'Live',
              onClick: () => runAndClose(onOpenNewsFeed),
            },
          ]
        : []),
      ...(onOpenMapsExplorer
        ? [
            {
              id: 'maps_explorer',
              label: 'Maps Explorer',
              description: 'Discover places & routes visually',
              icon: Compass,
              iconColor: 'text-emerald-500',
              onClick: () => runAndClose(onOpenMapsExplorer),
            },
          ]
        : []),
    ];

    const productivityItems: DrawerActionItem[] = [
      ...(onOpenGoalWorkflow
        ? [
            {
              id: 'goal_workflow',
              label: 'Goal-to-Result',
              description: 'Break goals into trackable AI steps',
              icon: Target,
              iconColor: 'text-[#2E7BFF]',
              onClick: () => runAndClose(() => onOpenGoalWorkflow('goal')),
            },
          ]
        : []),
      {
        id: 'planner',
        label: 'Planner & Tasks',
        description: 'Daily schedules, focus & priorities',
        icon: Kanban,
        iconColor: 'text-emerald-500',
        badge: plannerTodayCount > 0 ? String(plannerTodayCount) : undefined,
        onClick: () => runAndClose(onOpenProductivity),
      },
      {
        id: 'workspace_saved',
        label: 'Saved Answers',
        description: 'Bookmarked outputs & notes',
        icon: LayoutGrid,
        iconColor: 'text-sky-500',
        badge: savedAnswersCount > 0 ? String(savedAnswersCount) : undefined,
        onClick: () => runAndClose(onOpenWorkspace),
      },
      ...(isOwnerAdmin && onOpenFinancials
        ? [
            {
              id: 'financials',
              label: 'Financials & Billing',
              description: 'Owner revenue ledger & payouts',
              icon: IndianRupee,
              iconColor: 'text-emerald-500',
              onClick: () => runAndClose(onOpenFinancials),
            },
          ]
        : []),
    ];

    const projectsFilesItems: DrawerActionItem[] = [
      {
        id: 'manage_projects',
        label: 'Manage Projects',
        description: `${projects.length} workspace folder${projects.length === 1 ? '' : 's'}`,
        icon: FolderKanban,
        iconColor: 'text-[#2E7BFF]',
        onClick: () => runAndClose(onOpenProjects),
      },
      ...(onOpenLibrary
        ? [
            {
              id: 'library_workspace',
              label: 'Library Workspace',
              description: 'Saved answers, images, folders & pins',
              icon: LayoutGrid,
              iconColor: 'text-sky-500',
              onClick: () => runAndClose(onOpenLibrary),
            },
          ]
        : []),
      {
        id: 'uploaded_files',
        label: 'Documents & Files',
        description: 'PDF, DOCX, images & spreadsheet uploads',
        icon: FileText,
        iconColor: 'text-amber-500',
        badge: uploadedDocsCount > 0 ? String(uploadedDocsCount) : undefined,
        onClick: () => runAndClose(onOpenFiles),
      },
      ...(activeConversationId
        ? [
            {
              id: 'export_active_chat',
              label: 'Export Current Chat',
              description: 'Download conversation as Markdown',
              icon: Download,
              iconColor: 'text-slate-500',
              onClick: () => runAndClose(() => onExportConversation(activeConversationId)),
            },
          ]
        : []),
    ];

    const communicationItems: DrawerActionItem[] = [
      ...(onOpenMultiplayerHub
        ? [
            {
              id: 'live_servers',
              label: 'Live Servers & Friends',
              description: 'Real-time rooms, DMs & stories',
              icon: Users,
              iconColor: 'text-emerald-500',
              onClick: () => runAndClose(() => onOpenMultiplayerHub('servers')),
            },
            {
              id: 'announcements',
              label: 'Announcements',
              description: 'Release news & updates',
              icon: Megaphone,
              iconColor: 'text-[#2E7BFF]',
              onClick: () => runAndClose(() => onOpenMultiplayerHub('announcements')),
            },
            {
              id: 'shared_hub',
              label: 'Shared Showcase',
              description: 'Browse shared prompts & creations',
              icon: Globe2,
              iconColor: 'text-cyan-500',
              onClick: () => runAndClose(() => onOpenMultiplayerHub('showcase')),
            },
            {
              id: 'rewards',
              label: 'Community Rewards',
              description: 'Activity streaks & bonuses',
              icon: Gift,
              iconColor: 'text-amber-500',
              onClick: () => runAndClose(() => onOpenMultiplayerHub('rewards')),
            },
          ]
        : []),
      {
        id: 'feedback',
        label: isOwnerAdmin ? 'Feedback Inbox' : 'Send Feedback',
        description: 'Report bugs or suggest features',
        icon: MessageSquarePlus,
        iconColor: 'text-[#2E7BFF]',
        badge: isOwnerAdmin && unreadFeedbackCount > 0 ? `${unreadFeedbackCount} new` : undefined,
        onClick: () => runAndClose(onOpenFeedback),
      },
    ];

    const accountSettingsItems: DrawerActionItem[] = [
      {
        id: 'settings',
        label: 'Settings & API Keys',
        description: 'Gemini/OpenAI BYOK, models & preferences',
        icon: Settings,
        iconColor: 'text-slate-500',
        onClick: () => runAndClose(onOpenSettings),
      },
      {
        id: 'profile',
        label: 'Profile & Region',
        description: `${regionProfile.code} · ${regionProfile.symbol} currency`,
        icon: UserCheck,
        iconColor: 'text-[#2E7BFF]',
        onClick: () => runAndClose(onOpenProfile),
      },
      ...(onOpenPlusBenefits
        ? [
            {
              id: 'plus_benefits',
              label: 'Plus Benefits & Wallpapers',
              description: 'Custom wallpapers, accent colors, reactions & icons',
              icon: Crown,
              iconColor: 'text-amber-500',
              badge: 'Customize',
              onClick: () => runAndClose(onOpenPlusBenefits),
            },
          ]
        : []),
      {
        id: 'shop',
        label: isOwnerAdmin ? 'Shop & Revenue' : 'Shop & Passes',
        description: 'Plans, trials & entitlements',
        icon: ShoppingBag,
        iconColor: 'text-[#2E7BFF]',
        badge:
          isOwnerAdmin && pendingOrdersCount > 0
            ? `${pendingOrdersCount} pending`
            : userTier !== 'free'
              ? userTier.toUpperCase()
              : undefined,
        onClick: () => runAndClose(() => onOpenShop('store')),
      },
      ...(onToggleOfflineMode
        ? [
            {
              id: 'offline_ai',
              label: effectiveOffline ? 'Offline Edge AI (Active)' : 'Offline Edge AI',
              description: 'Local fallback when internet is unavailable',
              icon: WifiOff,
              iconColor: effectiveOffline ? 'text-amber-500' : 'text-slate-500',
              onClick: () => runAndClose(onToggleOfflineMode),
            },
          ]
        : []),
      ...(onOpenOfflineHub
        ? [
            {
              id: 'offline_hub',
              label: 'Offline Vault & Notes',
              description: 'Cached chats, offline notes, drafts & local AI',
              icon: Layers,
              iconColor: 'text-emerald-500',
              badge: offlinePendingCount > 0 ? `${offlinePendingCount} sync` : 'Local',
              onClick: () => runAndClose(onOpenOfflineHub),
            },
          ]
        : []),
      ...(onOpenDiagnostics
        ? [
            {
              id: 'diagnostics',
              label: 'Speed & Diagnostics',
              description: 'Check connection & response latency',
              icon: Gauge,
              iconColor: 'text-emerald-500',
              onClick: () => runAndClose(onOpenDiagnostics),
            },
          ]
        : []),
      ...(onOpenHelpCenter
        ? [
            {
              id: 'help_center',
              label: 'Help Center & Docs',
              description: 'Guides, shortcuts, billing & storage status',
              icon: HelpCircle,
              iconColor: 'text-[#2E7BFF]',
              badge: 'Help',
              onClick: () => runAndClose(onOpenHelpCenter),
            },
          ]
        : []),
      {
        id: 'website',
        label: 'Official 3D Website',
        description: 'Open interactive 3D ApexNova AI home page',
        icon: Globe,
        iconColor: 'text-[#2E7BFF]',
        onClick: () => runAndClose(onOpenWebsite),
      },
      ...(onRestartApp
        ? [
            {
              id: 'restart_app',
              label: 'Restart ApexNova AI',
              description: 'Cleanly reload workspace',
              icon: RotateCcw,
              iconColor: 'text-[#2E7BFF]',
              onClick: () => runAndClose(onRestartApp),
            },
          ]
        : []),
    ];

    const privacySafetyItems: DrawerActionItem[] = [
      {
        id: 'trust_centre',
        label: 'Trust Centre & Safety',
        description: 'Privacy controls & security practices',
        icon: ShieldCheck,
        iconColor: 'text-emerald-500',
        onClick: () => runAndClose(onOpenTrustCentre),
      },
      {
        id: 'memory',
        label: 'Memory Controls',
        description: memoryPaused ? 'Memory currently paused' : `${memoryCount} saved items`,
        icon: Brain,
        iconColor: 'text-sky-500',
        onClick: () => runAndClose(onOpenMemory),
      },
      ...(onOpenPrivacyPolicy
        ? [
            {
              id: 'privacy_policy',
              label: 'Privacy Policy',
              description: 'How data is collected & protected',
              icon: FileText,
              iconColor: 'text-emerald-500',
              onClick: () => runAndClose(onOpenPrivacyPolicy),
            },
          ]
        : []),
      {
        id: 'terms',
        label: 'Terms & Conditions',
        description: 'Service terms & copyright notice',
        icon: FileText,
        iconColor: 'text-purple-500',
        onClick: () => runAndClose(onOpenTermsPage || onOpenTerms),
      },
      ...(onOpenDeleteData
        ? [
            {
              id: 'delete_data',
              label: 'Delete Account & Data',
              description: 'Export or erase stored data',
              icon: Trash2,
              iconColor: 'text-red-500',
              onClick: () => runAndClose(onOpenDeleteData),
            },
          ]
        : []),
      ...(onOpenPlayCompliance
        ? [
            {
              id: 'play_hub',
              label: 'Google Play & Privacy Hub',
              description: 'Mobile compliance & data disclosure',
              icon: Smartphone,
              iconColor: 'text-emerald-500',
              onClick: () => runAndClose(onOpenPlayCompliance),
            },
          ]
        : []),
    ];

    return [
      {
        id: 'ai_tools',
        label: 'AI Tools',
        subtitle: 'Chat, voice, council & plugins',
        icon: Sparkles,
        iconColor: 'text-[#2E7BFF]',
        items: aiToolsItems,
      },
      {
        id: 'create',
        label: 'Create',
        subtitle: 'Images, video, code IDE & 3D',
        icon: ImageIcon,
        iconColor: 'text-sky-500',
        items: createItems,
      },
      {
        id: 'research',
        label: 'Research',
        subtitle: 'Web search, study & multi-output',
        icon: Globe,
        iconColor: 'text-emerald-500',
        items: researchItems,
      },
      {
        id: 'productivity',
        label: 'Productivity',
        subtitle: 'Goals, tasks & saved answers',
        icon: Target,
        iconColor: 'text-violet-500',
        items: productivityItems,
      },
      {
        id: 'projects_files',
        label: 'Projects and Files',
        subtitle: 'Folders, uploads & exports',
        icon: FolderKanban,
        iconColor: 'text-amber-500',
        items: projectsFilesItems,
      },
      {
        id: 'communication',
        label: 'Communication',
        subtitle: 'Friends, servers & feedback',
        icon: Users,
        iconColor: 'text-cyan-500',
        items: communicationItems,
      },
      {
        id: 'account_settings',
        label: 'Account and Settings',
        subtitle: 'Keys, theme, region & offline AI',
        icon: Settings,
        iconColor: 'text-slate-500',
        items: accountSettingsItems,
      },
      {
        id: 'privacy_safety',
        label: 'Privacy and Safety',
        subtitle: 'Trust centre, memory & deletion',
        icon: ShieldCheck,
        iconColor: 'text-emerald-500',
        items: privacySafetyItems,
      },
    ];
  }, [
    activeConversationId,
    effectiveOffline,
    installedPluginsCount,
    isOwnerAdmin,
    memoryCount,
    memoryPaused,
    onExportConversation,
    onNewChat,
    onOpenCommunityHub,
    onOpenConversationalVoice,
    onOpenCouncil,
    onOpenCreatorHub,
    onOpenDeleteData,
    onOpenDiagnostics,
    onOpenFeedback,
    onOpenFiles,
    onOpenFinancials,
    onOpenGoalWorkflow,
    onOpenLearningStudio,
    onOpenLiveVoice,
    onOpenMapsExplorer,
    onOpenMediaStudio,
    onOpenMemory,
    onOpenMultiplayerHub,
    onOpenPlayCompliance,
    onOpenPrivacyPolicy,
    onOpenProductivity,
    onOpenProfile,
    onOpenProjects,
    onOpenPrompts,
    onOpenResearch,
    onOpenSettings,
    onOpenShootingStar3D,
    onOpenShop,
    onOpenStudio,
    onOpenTerms,
    onOpenTermsPage,
    onOpenTrustCentre,
    onOpenVisualStudio,
    onOpenSongStudio,
    onOpenGoogleWorkspace,
    onOpenTutorial,
    onOpenLibrary,
    onOpenNotebook,
    onOpenNewsFeed,
    onOpenGeminiLab,
    onOpenPlusBenefits,
    onOpenOfflineHub,
    onOpenGamePilot,
    offlinePendingCount,
    onOpenWebsite,
    onOpenWorkspace,
    onRestartApp,
    onToggleOfflineMode,
    pendingOrdersCount,
    plannerTodayCount,
    projects.length,
    regionProfile.code,
    regionProfile.symbol,
    savedAnswersCount,
    unreadFeedbackCount,
    uploadedDocsCount,
    userTier,
  ]);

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
    <nav
      aria-label="Main navigation menu"
      className="flex flex-col h-full overflow-hidden bg-white dark:bg-[#090F1E] border-r border-slate-200 dark:border-[#18223C] text-slate-800 dark:text-[#E8EEF9]"
    >
      {/* Top Brand + Close */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200/80 dark:border-[#18223C] shrink-0">
        <button
          type="button"
          onClick={() => runAndClose(onNewChat)}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <ApexLogo size={26} />
          <span className="font-display font-bold text-sm tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
            ApexNova AI
          </span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="lg:hidden min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary New Chat + Quick Tutorial + Search */}
      <div className="p-3 space-y-2 border-b border-slate-200/70 dark:border-[#162038] shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => runAndClose(onNewChat)}
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Chat</span>
          </button>
          {onOpenTutorial && (
            <button
              type="button"
              onClick={() => runAndClose(onOpenTutorial)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1426] hover:border-[#2E7BFF] text-slate-700 dark:text-[#D5E1F8] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
              title="Interactive Platform Tutorial"
              aria-label="Open platform tutorial"
            >
              <GraduationCap className="w-4 h-4 text-[#2E7BFF]" />
              <span>Tour</span>
            </button>
          )}
        </div>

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
            placeholder="Search conversations…"
            aria-label="Search past conversations"
            className="w-full h-10 pl-9 pr-12 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0D1426] text-xs sm:text-sm text-slate-900 dark:text-[#F4F7FC] placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none focus:border-[#2E7BFF]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Single Independent Scrollable Region: Expandable 8 Categories + Recent Conversations */}
      <div className="flex-1 min-h-0 overflow-y-auto apex-scroll px-2.5 py-2.5 space-y-3">
        {/* 8 Expandable Categories (collapsed by default — expands only when tapped) */}
        <div className="space-y-1" role="list" aria-label="Feature categories">
          {categories.map((cat) => {
            const CatIcon = cat.icon;
            const isOpen = expandedCategory === cat.id;
            return (
              <div
                key={cat.id}
                role="listitem"
                className={`rounded-xl border transition-colors ${
                  isOpen
                    ? 'border-[#2E7BFF]/40 bg-slate-50/90 dark:bg-[#0D162C]'
                    : 'border-transparent hover:bg-slate-100/70 dark:hover:bg-[#0F1830]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  aria-expanded={isOpen}
                  className="w-full min-h-[44px] px-2.5 py-2 flex items-center justify-between gap-2 text-left"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <CatIcon className={`w-4 h-4 shrink-0 ${cat.iconColor}`} />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                        {cat.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
                        {cat.subtitle}
                      </span>
                    </span>
                  </span>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-2 pb-2 pt-0.5 space-y-1">
                    {cat.items.map((item) => {
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={item.onClick}
                          className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-[#14203E] flex items-center justify-between gap-2 text-left transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <ItemIcon className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                            <span className="min-w-0">
                              <span className="block text-xs font-medium text-slate-800 dark:text-[#E8EEF9] truncate">
                                {item.label}
                              </span>
                              <span className="block text-[10px] text-slate-500 dark:text-[#7E90B0] truncate">
                                {item.description}
                              </span>
                            </span>
                          </span>
                          {item.badge && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF] shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {/* Compact Theme Swatch Switcher inside Account and Settings */}
                    {cat.id === 'account_settings' && onApplyThemePreset && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowThemePicker((v) => !v)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-[#14203E] flex items-center justify-between text-xs font-medium text-slate-700 dark:text-[#D3DEF0]"
                        >
                          <span className="flex items-center gap-2.5">
                            <Palette className="w-4 h-4 text-[#2E7BFF]" />
                            <span>Appearance Theme</span>
                          </span>
                          <span className="text-[10px] text-slate-400 capitalize">
                            {THEME_PRESETS.find((t) => t.id === themePreset)?.label.split(' ')[0] ||
                              'Midnight'}
                          </span>
                        </button>
                        {showThemePicker && (
                          <div className="grid grid-cols-4 gap-1.5 px-2 pt-1.5 pb-1">
                            {THEME_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => onApplyThemePreset(preset.id)}
                                className={`flex flex-col items-center gap-1 py-1.5 rounded-lg border text-[10px] font-medium ${
                                  themePreset === preset.id
                                    ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-white'
                                    : 'border-slate-200 dark:border-[#1E2C4D] text-slate-500 dark:text-[#8E9FBE]'
                                }`}
                              >
                                <span
                                  className="w-4 h-4 rounded-full border border-slate-400/50"
                                  style={{ backgroundColor: preset.swatch }}
                                />
                                <span className="truncate max-w-full">
                                  {preset.label.split(' ')[0]}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Project Filter Strip + Collapsible Recent Chats */}
        <div className="pt-2 border-t border-slate-200/80 dark:border-[#18223C] space-y-2">
          <button
            type="button"
            onClick={() => setChatsExpanded((v) => !v)}
            aria-expanded={chatsExpanded}
            className="w-full min-h-[38px] px-2 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white"
          >
            <span className="truncate">
              Recent Chats · {activeProjectName} ({filteredConversations.length})
            </span>
            {chatsExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          {chatsExpanded && (
            <>
              {projects.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-1 pb-1">
                  <button
                    type="button"
                    onClick={() => onSelectProject('')}
                    className={`px-2.5 min-h-[32px] rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      activeProjectId === ''
                        ? 'bg-slate-900 dark:bg-[#1A2746] text-white'
                        : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131C33]'
                    }`}
                  >
                    All
                  </button>
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectProject(p.id)}
                      className={`inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        activeProjectId === p.id
                          ? 'bg-slate-900 dark:bg-[#1A2746] text-white'
                          : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131C33]'
                      }`}
                    >
                      <FolderKanban className="w-3 h-3 shrink-0" style={{ color: p.color }} />
                      <span className="max-w-[96px] truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {filteredConversations.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-[#7E90B0]">
                  {searchQuery ? 'No matching chats.' : 'Your conversations appear here.'}
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredConversations.slice(0, 30).map(({ conv, matchSnippet }) => {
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
                              className="p-1.5 rounded-lg text-emerald-500"
                              aria-label="Save title"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              className="p-1.5 rounded-lg text-slate-400"
                              aria-label="Cancel rename"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 pr-1">
                            <button
                              type="button"
                              onClick={() => runAndClose(() => onSelectConversation(conv.id))}
                              className="flex-1 min-w-0 text-left px-2.5 py-2 min-h-[44px] flex flex-col justify-center"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {conv.pinned && <Pin className="w-3 h-3 text-[#2E7BFF] shrink-0" />}
                                <span className="text-xs font-medium truncate">
                                  {conv.title || 'New Conversation'}
                                </span>
                              </div>
                              {matchSnippet ? (
                                <span className="text-[10px] text-[#1D64E8] dark:text-[#7EB0FF] truncate mt-0.5">
                                  {matchSnippet}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 dark:text-[#6B7D9E] truncate mt-0.5 tabular-nums">
                                  {conv.messageCount} msg{conv.messageCount === 1 ? '' : 's'}
                                </span>
                              )}
                            </button>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startRename(conv)}
                                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF]"
                                aria-label="Rename conversation"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onPinConversation(conv.id)}
                                className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF]"
                                aria-label={conv.pinned ? 'Unpin conversation' : 'Pin conversation'}
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                              {onShareConversation && (
                                <button
                                  type="button"
                                  onClick={() => runAndClose(() => onShareConversation(conv.id))}
                                  className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg text-slate-400 hover:text-purple-500"
                                  aria-label="Share conversation"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteConversation(conv.id)}
                                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500"
                                aria-label="Delete conversation"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Compact Account Footer */}
      <div className="p-3 border-t border-slate-200/80 dark:border-[#18223C] pb-safe shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0E162B] border border-slate-200/80 dark:border-[#1C2742]">
            <button
              type="button"
              onClick={() => runAndClose(onOpenProfile)}
              className="flex items-center gap-2 min-w-0 text-left flex-1"
            >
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
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {displayAccountName}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#7E90B0] flex items-center gap-1 truncate">
                  <Cloud className="w-3 h-3 text-[#2E7BFF] shrink-0" />
                  <span className="truncate">
                    {activeTrialEndsAt && activeTrialEndsAt > Date.now()
                      ? `Trial · ${userTier.toUpperCase()}`
                      : userTier !== 'free'
                        ? userTier.toUpperCase()
                        : 'Synced · Free'}
                  </span>
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#C5D2E8] hover:text-red-600 dark:hover:text-red-300 inline-flex items-center gap-1 text-[11px] font-semibold shrink-0"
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
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>{authLoading ? 'Connecting...' : 'Sign In / Sync Account'}</span>
          </button>
        )}
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[280px] shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile slide-over three-line navigation drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative w-[min(312px,88vw)] h-full z-10 shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
