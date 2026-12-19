import React, { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  AudioLines,
  Bell,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Command,
  Compass,
  Crosshair,
  Crown,
  Download,
  FileText,
  Film,
  Flame,
  FolderKanban,
  Gamepad2,
  Globe,
  GraduationCap,
  Grid2x2,
  HelpCircle,
  Image as ImageIcon,
  Keyboard,
  LayoutDashboard,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Moon,
  MoreHorizontal,
  Music,
  Newspaper,
  Palette,
  Presentation,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Trophy,
  Tv,
  Users,
  Wand2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { StudioBuildProgressCard } from './StudioBuildProgressCard';
import type { StudioBuildProgressUpdate } from '../types/apex';
import type { ArcadeGameId } from './WaitingArcadeModal';

export type HeaderMenuSectionId = 'chat' | 'games' | 'create' | 'tools' | 'controls' | 'account';

interface HeaderOverflowMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  hasMessages: boolean;
  activeBuildStatus: StudioBuildProgressUpdate;
  onClearBuildNotice: () => void;
  effectiveOffline: boolean;
  manualOfflineMode: boolean;
  isDark: boolean;
  isOwnerAdmin: boolean;
  ownerTwoFactorVerified: boolean;
  notificationsGranted: boolean;
  effectiveUserTier: string;
  socialUsername?: string | null;
  installedPluginsCount: number;
  copiedSummary: boolean;
  copyingSummary: boolean;
  isSignedIn: boolean;
  userEmail?: string | null;
  authLoading: boolean;
  // Chat actions
  onShareSocial: () => void;
  onCopyShareLink: () => void;
  onToggleChatSearch: () => void;
  onCopySummary: () => void;
  onExportPdf: () => void;
  // Games & 3D Cutscene
  onOpenShootingStar3D: () => void;
  onOpenWaitingArcade: (initialGame?: ArcadeGameId) => void;
  // Create & Studios
  onOpenMediaStudio: (tab: 'image' | 'video') => void;
  onOpenCodeStudio: () => void;
  onOpenCreateStudio: (tab: 'video' | 'visual' | 'music' | 'studio3d' | 'presentations') => void;
  onOpenCreatorChannels: () => void;
  // Social, Research & AI Tools
  onOpenFriends: () => void;
  onOpenVoiceTalk: () => void;
  onOpenResearch: () => void;
  onOpenGoalWorkflow: () => void;
  onOpenPluginsHub: () => void;
  onOpenCouncil: () => void;
  onOpenCommandCenter: () => void;
  onOpenPlanner: () => void;
  onOpenLearning: () => void;
  onOpenProductivity: () => void;
  onOpenWorkspaceHub: () => void;
  onOpenPrompts: () => void;
  onOpenProjects: () => void;
  onOpenDiscover: () => void;
  // Quick Controls
  onOpenWebsite: () => void;
  onOpenGoogleWorkspace?: () => void;
  onOpenTutorial?: () => void;
  onOpenLibrary?: () => void;
  onOpenNotebook?: () => void;
  onOpenNewsFeed?: () => void;
  onOpenGeminiLab?: () => void;
  onOpenPlusBenefits?: () => void;
  onOpenOfflineHub?: () => void;
  onOpenGamePilot?: () => void;
  offlinePendingCount?: number;
  onToggleOffline: () => void;
  onToggleTheme: () => void;
  onOpenShop: () => void;
  onOpenCommandPalette: () => void;
  onOpenShortcuts: () => void;
  onOpenHelpCenter?: () => void;
  // Account & System
  onOpenSettings: () => void;
  onOpenNotifications: () => void;
  onOpenTrustCentre: () => void;
  onOpenOwner2FA: () => void;
  onOpenFeedback: () => void;
  onOpenPrivacyPolicy: () => void;
  onRestartApp: () => void;
  onOpenDeleteData: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

interface MenuItemDef {
  id: string;
  label: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  badge?: string;
  danger?: boolean;
  accent?: boolean;
  disabled?: boolean;
  desktopOnly?: boolean;
  onClick: () => void;
}

interface MenuSectionDef {
  id: HeaderMenuSectionId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  items: MenuItemDef[];
}

export const HeaderOverflowMenu: React.FC<HeaderOverflowMenuProps> = ({
  open,
  onToggle,
  onClose,
  menuRef,
  hasMessages,
  activeBuildStatus,
  onClearBuildNotice,
  effectiveOffline,
  manualOfflineMode,
  isDark,
  isOwnerAdmin,
  ownerTwoFactorVerified,
  notificationsGranted,
  effectiveUserTier,
  socialUsername,
  installedPluginsCount,
  copiedSummary,
  copyingSummary,
  isSignedIn,
  userEmail,
  authLoading,
  onShareSocial,
  onCopyShareLink,
  onToggleChatSearch,
  onCopySummary,
  onExportPdf,
  onOpenShootingStar3D,
  onOpenWaitingArcade,
  onOpenMediaStudio,
  onOpenCodeStudio,
  onOpenCreateStudio,
  onOpenCreatorChannels,
  onOpenFriends,
  onOpenVoiceTalk,
  onOpenResearch,
  onOpenGoalWorkflow,
  onOpenPluginsHub,
  onOpenCouncil,
  onOpenCommandCenter,
  onOpenPlanner,
  onOpenLearning,
  onOpenProductivity,
  onOpenWorkspaceHub,
  onOpenPrompts,
  onOpenProjects,
  onOpenDiscover,
  onOpenWebsite,
  onOpenGoogleWorkspace,
  onOpenTutorial,
  onOpenLibrary,
  onOpenNotebook,
  onOpenNewsFeed,
  onOpenGeminiLab,
  onOpenPlusBenefits,
  onOpenOfflineHub,
  onOpenGamePilot,
  offlinePendingCount = 0,
  onToggleOffline,
  onToggleTheme,
  onOpenShop,
  onOpenCommandPalette,
  onOpenShortcuts,
  onOpenHelpCenter,
  onOpenSettings,
  onOpenNotifications,
  onOpenTrustCentre,
  onOpenOwner2FA,
  onOpenFeedback,
  onOpenPrivacyPolicy,
  onRestartApp,
  onOpenDeleteData,
  onSignIn,
  onSignOut,
}) => {
  const [expanded, setExpanded] = useState<HeaderMenuSectionId | null>('games');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) {
      setQuery('');
      setExpanded(hasMessages ? 'chat' : 'games');
    }
  }, [open, hasMessages]);

  const toggleSection = (id: HeaderMenuSectionId) => {
    setExpanded((prev) => (prev === id ? null : id));
  };

  const runAndClose = (fn: () => void) => {
    onClose();
    fn();
  };

  const sections = useMemo<MenuSectionDef[]>(() => {
    const list: MenuSectionDef[] = [];

    if (hasMessages) {
      list.push({
        id: 'chat',
        title: 'This Chat',
        subtitle: 'Share, copy link, find & PDF export',
        icon: Share2,
        iconClass: 'text-pink-500',
        items: [
          {
            id: 'chat-share',
            label: 'Share Conversation',
            keywords: 'share social instagram x whatsapp',
            icon: Share2,
            iconClass: 'text-pink-500',
            badge: 'IG · X · WA',
            onClick: onShareSocial,
          },
          {
            id: 'chat-link',
            label: 'Copy Share Link',
            keywords: 'copy link url clipboard',
            icon: Link2,
            iconClass: 'text-[#2E7BFF]',
            onClick: onCopyShareLink,
          },
          {
            id: 'chat-find',
            label: 'Find in Conversation',
            keywords: 'search find message thread',
            icon: Search,
            iconClass: 'text-[#2E7BFF]',
            onClick: onToggleChatSearch,
          },
          {
            id: 'chat-summary',
            label: copiedSummary ? 'Summary Copied' : 'Copy Summary',
            keywords: 'summarize tldr recap copy',
            icon: copiedSummary ? ClipboardCheck : FileText,
            iconClass: copiedSummary ? 'text-emerald-500' : 'text-[#2E7BFF]',
            disabled: copyingSummary,
            onClick: onCopySummary,
          },
          {
            id: 'chat-pdf',
            label: 'Export Chat as PDF',
            keywords: 'export download pdf archive print',
            icon: Download,
            iconClass: 'text-emerald-500',
            badge: '.PDF',
            onClick: onExportPdf,
          },
        ],
      });
    }

    list.push({
      id: 'games',
      title: 'Games & Arcade',
      subtitle: '4 instant mini-games & SS-01..07 cutscene',
      icon: Gamepad2,
      iconClass: 'text-orange-500',
      items: [
        ...(onOpenGamePilot
          ? [
              {
                id: 'game-pilot-ai',
                label: 'ApexNova GamePilot (AI Coach)',
                keywords: 'gamepilot ai gaming coach chess lol dota2 minecraft strategy telemetry',
                icon: Trophy,
                iconClass: 'text-amber-500',
                badge: 'PRO',
                accent: true,
                onClick: onOpenGamePilot,
              },
            ]
          : []),
        {
          id: 'game-arcade-all',
          label: 'Waiting Lounge Arcade (Games & Cutscene)',
          keywords: 'arcade waiting lounge games play while ai works shooting star ss-01 ss-07 cutscene',
          icon: Gamepad2,
          iconClass: 'text-[#2E7BFF]',
          badge: '5 Modes',
          onClick: () => onOpenWaitingArcade('blaster'),
        },
        {
          id: 'game-blaster',
          label: 'Nova Blaster (Space Shooter)',
          keywords: 'nova blaster shooter arcade game',
          icon: Crosshair,
          iconClass: 'text-sky-400',
          onClick: () => onOpenWaitingArcade('blaster'),
        },
        {
          id: 'game-runner',
          label: 'Nova Runner (Neon Dash)',
          keywords: 'nova runner endless jump dash game',
          icon: Zap,
          iconClass: 'text-amber-400',
          onClick: () => onOpenWaitingArcade('runner'),
        },
        {
          id: 'game-snake',
          label: 'Neon Snake',
          keywords: 'neon snake classic arcade game',
          icon: Sparkles,
          iconClass: 'text-emerald-400',
          onClick: () => onOpenWaitingArcade('snake'),
        },
        {
          id: 'game-2048',
          label: '2048 Nova',
          keywords: '2048 puzzle tiles numbers game',
          icon: Grid2x2,
          iconClass: 'text-violet-400',
          onClick: () => onOpenWaitingArcade('2048'),
        },
      ],
    });

    list.push({
      id: 'create',
      title: 'Create & Studios',
      subtitle: 'Unified Media, Code IDE, Music, Docs & 3D',
      icon: Sparkles,
      iconClass: 'text-[#2E7BFF]',
      items: [
        {
          id: 'studio-image',
          label: 'AI Image Studio',
          keywords: 'image picture art photo generate gemini openai',
          icon: ImageIcon,
          iconClass: 'text-sky-500',
          badge: 'Media',
          onClick: () => onOpenMediaStudio('image'),
        },
        {
          id: 'studio-video',
          label: 'AI Video Studio (Flow & MP4)',
          keywords: 'video clip omni flash generate movie flow',
          icon: Film,
          iconClass: 'text-rose-500',
          badge: 'Flow',
          onClick: () => onOpenMediaStudio('video'),
        },
        {
          id: 'studio-code',
          label: 'Code & Game Studio IDE',
          keywords: 'code ide game builder website html react programming',
          icon: Code2,
          iconClass: 'text-[#2E7BFF]',
          badge: 'IDE',
          onClick: onOpenCodeStudio,
        },
        {
          id: 'studio-cinema',
          label: 'Cinema Reel Storyboard',
          keywords: 'cinema reel storyboard video production canvas',
          icon: Film,
          iconClass: 'text-fuchsia-500',
          badge: 'Canvas',
          onClick: () => onOpenCreateStudio('video'),
        },
        {
          id: 'studio-visual',
          label: 'Photo Filter & SVG Editor',
          keywords: 'visual art vector svg poster photo editor filter',
          icon: Palette,
          iconClass: 'text-cyan-500',
          badge: 'Vector',
          onClick: () => onOpenCreateStudio('visual'),
        },
        {
          id: 'studio-music',
          label: 'AI Song Studio (Google Lyria 3)',
          keywords: 'music song suno flow lyria audio vocals lyrics soundtrack beat compose mp3',
          icon: Music,
          iconClass: 'text-pink-500',
          badge: 'Lyria 3',
          onClick: () => onOpenCreateStudio('music'),
        },
        {
          id: 'studio-3d',
          label: '3D Worlds & Interactive Games',
          keywords: '3d worlds threejs scenes interactive games builder',
          icon: Gamepad2,
          iconClass: 'text-violet-500',
          onClick: () => onOpenCreateStudio('studio3d'),
        },
        {
          id: 'studio-presentations',
          label: 'Slides, Reports & Sheets',
          keywords: 'slides presentations deck reports spreadsheets xlsx docs',
          icon: Presentation,
          iconClass: 'text-emerald-500',
          onClick: () => onOpenCreateStudio('presentations'),
        },
        {
          id: 'studio-channels',
          label: 'ApexNova Tube — Videos & Channels',
          keywords: 'apexnova tube video creator channels publish feed promote showcase',
          icon: Tv,
          iconClass: 'text-pink-500',
          badge: 'ApexNova Tube',
          onClick: onOpenCreatorChannels,
        },
      ],
    });

    list.push({
      id: 'tools',
      title: 'AI Tools, Research & Social',
      subtitle: `${socialUsername ? `@${socialUsername}, ` : 'Friends, '}voice, council, study & hub`,
      icon: Users,
      iconClass: 'text-emerald-500',
      items: [
        ...(onOpenGoogleWorkspace
          ? [
              {
                id: 'tool-google-workspace',
                label: 'Google Workspace (All 14 Apps)',
                keywords:
                  'google workspace drive sheets gmail calendar docs slides tasks chat forms keep meet contacts picker classroom integrations',
                icon: Grid2x2,
                iconClass: 'text-sky-500',
                badge: '14 Apps',
                accent: true,
                onClick: onOpenGoogleWorkspace,
              },
            ]
          : []),
        {
          id: 'tool-friends',
          label: socialUsername ? `Friends & Calls (@${socialUsername})` : 'Friends, Stories & Calls',
          keywords: 'friends social chat servers calls username stories multiplayer',
          icon: AtSign,
          iconClass: 'text-violet-500',
          onClick: onOpenFriends,
        },
        {
          id: 'tool-voice',
          label: 'Voice Talk Mode',
          keywords: 'voice talk hands free speech live conversation',
          icon: AudioLines,
          iconClass: 'text-emerald-500',
          onClick: onOpenVoiceTalk,
        },
        {
          id: 'tool-research',
          label: 'Deep Research & Web Search',
          keywords: 'deep research web search citations fact check sources',
          icon: Globe,
          iconClass: 'text-sky-500',
          onClick: onOpenResearch,
        },
        {
          id: 'tool-goal',
          label: 'Goal-to-Result & Multi-Output',
          keywords: 'goal workflow plan multi output pack deliverables',
          icon: Target,
          iconClass: 'text-amber-500',
          onClick: onOpenGoalWorkflow,
        },
        {
          id: 'tool-council',
          label: 'Apex Council (3 Minds)',
          keywords: 'council debate three minds consensus reasoning',
          icon: Users,
          iconClass: 'text-violet-500',
          onClick: onOpenCouncil,
        },
        {
          id: 'tool-plugins',
          label: 'Plugins & Assistants Hub',
          keywords: 'plugins extensions custom assistants hub marketplace',
          icon: Puzzle,
          iconClass: 'text-[#2E7BFF]',
          badge: installedPluginsCount > 0 ? String(installedPluginsCount) : undefined,
          onClick: onOpenPluginsHub,
        },
        {
          id: 'tool-command-center',
          label: 'Command Center',
          keywords: 'command center dashboard overview hub',
          icon: LayoutDashboard,
          iconClass: 'text-[#2E7BFF]',
          badge: '⌃⇧C',
          onClick: onOpenCommandCenter,
        },
        {
          id: 'tool-planner',
          label: 'Calm Planner & Tasks',
          keywords: 'calm planner schedule tasks energy calendar',
          icon: Calendar,
          iconClass: 'text-emerald-500',
          badge: 'Schedule',
          onClick: onOpenPlanner,
        },
        {
          id: 'tool-learning',
          label: 'Learning & Study Tutor',
          keywords: 'learn study tutor quiz flashcards homework education',
          icon: GraduationCap,
          iconClass: 'text-indigo-500',
          onClick: onOpenLearning,
        },
        {
          id: 'tool-productivity',
          label: 'Productivity & Brainstorm',
          keywords: 'productivity checklist brainstorm summary work boards',
          icon: Sparkles,
          iconClass: 'text-cyan-500',
          badge: 'Boards',
          onClick: onOpenProductivity,
        },
        {
          id: 'tool-workspace',
          label: 'Workspace Hub (Files & Saved)',
          keywords: 'workspace hub files documents saved answers voice archive',
          icon: FileText,
          iconClass: 'text-amber-500',
          onClick: onOpenWorkspaceHub,
        },
        {
          id: 'tool-prompts',
          label: 'Prompt Library',
          keywords: 'prompts templates library saved prompts',
          icon: BookOpen,
          iconClass: 'text-pink-500',
          onClick: onOpenPrompts,
        },
        {
          id: 'tool-projects',
          label: 'Projects & Folders',
          keywords: 'projects folders organize workspaces',
          icon: FolderKanban,
          iconClass: 'text-amber-500',
          onClick: onOpenProjects,
        },
        ...(onOpenNewsFeed
          ? [
              {
                id: 'tool-latest-news',
                label: 'Latest Live News',
                keywords: 'news headlines world technology science rss feed',
                icon: Newspaper,
                iconClass: 'text-sky-500',
                badge: 'Live',
                onClick: onOpenNewsFeed,
              },
            ]
          : []),
        ...(onOpenNotebook
          ? [
              {
                id: 'tool-notebook-studio',
                label: 'Notebook Studio',
                keywords: 'notebooklm sources mind map audio overview flashcards slides reports',
                icon: BookOpen,
                iconClass: 'text-emerald-500',
                badge: 'Sources',
                onClick: onOpenNotebook,
              },
            ]
          : []),
        ...(onOpenLibrary
          ? [
              {
                id: 'tool-library-workspace',
                label: 'Library Workspace',
                keywords: 'library saved answers images folders favorites pins',
                icon: FolderKanban,
                iconClass: 'text-sky-500',
                onClick: onOpenLibrary,
              },
            ]
          : []),
        ...(onOpenGeminiLab
          ? [
              {
                id: 'tool-gemini-lab',
                label: 'Next-Gen AI Lab (Nano Banana 3 & Genie 4)',
                keywords: 'nano banana 3 genie 4 worlds decisions deep research semantic embeddings',
                icon: Wand2,
                iconClass: 'text-fuchsia-500',
                badge: 'Lab',
                onClick: onOpenGeminiLab,
              },
            ]
          : []),
        {
          id: 'tool-discover',
          label: 'Discover Inspiration',
          keywords: 'discover explore ideas curated prompts',
          icon: Compass,
          iconClass: 'text-sky-500',
          onClick: onOpenDiscover,
        },
      ],
    });

    list.push({
      id: 'controls',
      title: 'Quick Controls',
      subtitle: 'Offline AI, theme, share, shop & shortcuts',
      icon: SlidersHorizontal,
      iconClass: 'text-amber-500',
      items: [
        {
          id: 'ctrl-website',
          label: 'Official 3D Website',
          keywords: 'website 3d official homepage landing overview showcase',
          icon: Globe,
          iconClass: 'text-[#00d4ff]',
          badge: '3D',
          accent: true,
          onClick: onOpenWebsite,
        },
        {
          id: 'ctrl-offline',
          label: manualOfflineMode ? 'Switch Back to Online AI' : 'Offline Edge AI Mode',
          keywords: 'offline edge ai wifi local no internet',
          icon: effectiveOffline ? WifiOff : Wifi,
          iconClass: effectiveOffline ? 'text-amber-500' : 'text-emerald-500',
          badge: effectiveOffline ? 'ON' : 'OFF',
          onClick: onToggleOffline,
        },
        ...(onOpenOfflineHub
          ? [
              {
                id: 'ctrl-offline-hub',
                label: 'Offline Vault, Notes & Sync',
                keywords: 'offline vault notes checklists drafts indexeddb sync cache webgpu',
                icon: Globe,
                iconClass: 'text-emerald-500',
                badge: offlinePendingCount > 0 ? `${offlinePendingCount} pending` : 'Vault',
                onClick: onOpenOfflineHub,
              },
            ]
          : []),
        {
          id: 'ctrl-theme',
          label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          keywords: 'theme dark light mode appearance',
          icon: isDark ? Sun : Moon,
          iconClass: isDark ? 'text-amber-400' : 'text-[#2E7BFF]',
          onClick: onToggleTheme,
        },
        {
          id: 'ctrl-share',
          label: 'Share ApexNova AI',
          keywords: 'share app link friends social',
          icon: Share2,
          iconClass: 'text-pink-500',
          onClick: onShareSocial,
        },
        {
          id: 'ctrl-copy-link',
          label: 'Copy Share Link',
          keywords: 'copy link url share',
          icon: Link2,
          iconClass: 'text-[#2E7BFF]',
          onClick: onCopyShareLink,
        },
        ...(onOpenTutorial
          ? [
              {
                id: 'ctrl-tutorial',
                label: 'Interactive Platform Tutorial',
                keywords: 'tutorial onboarding guide walkthrough help start',
                icon: GraduationCap,
                iconClass: 'text-sky-500',
                badge: 'Guide',
                onClick: onOpenTutorial,
              },
            ]
          : []),
        ...(onOpenHelpCenter
          ? [
              {
                id: 'ctrl-help-center',
                label: 'Help Center & Documentation',
                keywords: 'help center support docs guide faq storage cdn',
                icon: HelpCircle,
                iconClass: 'text-[#2E7BFF]',
                badge: 'Docs',
                onClick: onOpenHelpCenter,
              },
            ]
          : []),
        ...(onOpenPlusBenefits
          ? [
              {
                id: 'ctrl-plus-benefits',
                label: 'Plus Benefits & Custom Themes',
                keywords: 'plus benefits wallpaper custom color accent reactions icon',
                icon: Crown,
                iconClass: 'text-amber-500',
                badge: 'Theme',
                onClick: onOpenPlusBenefits,
              },
            ]
          : []),
        {
          id: 'ctrl-shop',
          label: effectiveUserTier === 'free' ? 'Upgrade / ApexNova Shop' : 'ApexNova Shop',
          keywords: 'shop upgrade tier sovereign credits store',
          icon: ShoppingBag,
          iconClass: 'text-[#2E7BFF]',
          onClick: onOpenShop,
        },
        {
          id: 'ctrl-palette',
          label: 'Command Palette',
          keywords: 'command palette quick jump search',
          icon: Command,
          iconClass: 'text-[#2E7BFF]',
          badge: '⌘K',
          desktopOnly: true,
          onClick: onOpenCommandPalette,
        },
        {
          id: 'ctrl-shortcuts',
          label: 'Keyboard Shortcuts',
          keywords: 'keyboard shortcuts hotkeys keys',
          icon: Keyboard,
          iconClass: 'text-[#2E7BFF]',
          badge: '⌃/',
          desktopOnly: true,
          onClick: onOpenShortcuts,
        },
      ],
    });

    const accountItems: MenuItemDef[] = [
      {
        id: 'acc-settings',
        label: 'Settings & Personalization',
        keywords: 'settings api key gemini openai voice language profile',
        icon: Settings,
        iconClass: 'text-slate-500 dark:text-[#94A3C2]',
        onClick: onOpenSettings,
      },
      {
        id: 'acc-notifications',
        label: 'Notifications & Access',
        keywords: 'notifications permissions mic location alerts',
        icon: Bell,
        iconClass: 'text-amber-500',
        badge: !notificationsGranted ? 'Setup' : undefined,
        onClick: onOpenNotifications,
      },
      {
        id: 'acc-trust',
        label: 'Trust Centre & Privacy',
        keywords: 'trust centre privacy safety compliance memory',
        icon: ShieldCheck,
        iconClass: 'text-emerald-500',
        onClick: onOpenTrustCentre,
      },
    ];

    if (isOwnerAdmin) {
      accountItems.push({
        id: 'acc-2fa',
        label: ownerTwoFactorVerified ? 'Founder 2FA (Verified)' : 'Founder 2FA Security',
        keywords: '2fa founder owner security pin totp',
        icon: Lock,
        iconClass: 'text-emerald-500',
        onClick: onOpenOwner2FA,
      });
    }

    accountItems.push(
      {
        id: 'acc-feedback',
        label: isOwnerAdmin ? 'Owner Feedback Inbox' : 'Send Feedback',
        keywords: 'feedback bug report suggestion support',
        icon: MessageSquarePlus,
        iconClass: 'text-slate-500 dark:text-[#94A3C2]',
        onClick: onOpenFeedback,
      },
      {
        id: 'acc-privacy',
        label: 'Privacy Policy & Terms',
        keywords: 'privacy policy terms of service legal',
        icon: Shield,
        iconClass: 'text-[#2E7BFF]',
        onClick: onOpenPrivacyPolicy,
      },
      {
        id: 'acc-restart',
        label: 'Restart ApexNova AI',
        keywords: 'restart reload refresh reboot app',
        icon: RotateCcw,
        iconClass: 'text-[#2E7BFF]',
        accent: true,
        onClick: onRestartApp,
      },
      {
        id: 'acc-delete',
        label: 'Delete My Data',
        keywords: 'delete data wipe clear account privacy erase',
        icon: Trash2,
        iconClass: 'text-red-500',
        danger: true,
        onClick: onOpenDeleteData,
      }
    );

    list.push({
      id: 'account',
      title: 'Account, Privacy & System',
      subtitle: 'Settings, privacy, restart & account',
      icon: ShieldCheck,
      iconClass: 'text-emerald-500',
      items: accountItems,
    });

    return list;
  }, [
    copiedSummary,
    copyingSummary,
    effectiveOffline,
    effectiveUserTier,
    hasMessages,
    installedPluginsCount,
    isDark,
    isOwnerAdmin,
    manualOfflineMode,
    notificationsGranted,
    onCopyShareLink,
    onCopySummary,
    onExportPdf,
    onOpenCodeStudio,
    onOpenCommandCenter,
    onOpenCommandPalette,
    onOpenCouncil,
    onOpenCreateStudio,
    onOpenCreatorChannels,
    onOpenDeleteData,
    onOpenDiscover,
    onOpenFeedback,
    onOpenFriends,
    onOpenGoalWorkflow,
    onOpenLearning,
    onOpenMediaStudio,
    onOpenNotifications,
    onOpenOwner2FA,
    onOpenPlanner,
    onOpenPluginsHub,
    onOpenPrivacyPolicy,
    onOpenProductivity,
    onOpenProjects,
    onOpenPrompts,
    onOpenResearch,
    onOpenSettings,
    onOpenShootingStar3D,
    onOpenShop,
    onOpenShortcuts,
    onOpenTrustCentre,
    onOpenVoiceTalk,
    onOpenWaitingArcade,
    onOpenWebsite,
    onOpenGoogleWorkspace,
    onOpenTutorial,
    onOpenLibrary,
    onOpenNotebook,
    onOpenNewsFeed,
    onOpenGeminiLab,
    onOpenPlusBenefits,
    onOpenOfflineHub,
    onOpenGamePilot,
    onOpenWorkspaceHub,
    onRestartApp,
    onShareSocial,
    onToggleChatSearch,
    onToggleOffline,
    onToggleTheme,
    ownerTwoFactorVerified,
    socialUsername,
  ]);

  const trimmedQuery = query.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    if (!trimmedQuery) return [];
    const matches: Array<{ sectionTitle: string; item: MenuItemDef }> = [];
    for (const sec of sections) {
      for (const item of sec.items) {
        const hay = `${item.label} ${item.keywords} ${sec.title}`.toLowerCase();
        if (hay.includes(trimmedQuery)) {
          matches.push({ sectionTitle: sec.title, item });
        }
      }
    }
    return matches;
  }, [sections, trimmedQuery]);

  const rowClass =
    'w-full min-h-[40px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#15213D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF] transition-colors';

  const sectionTriggerClass =
    'w-full min-h-[48px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-slate-100/90 dark:hover:bg-[#131E38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF] transition-colors';

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={onToggle}
        className={`relative min-w-[40px] min-h-[40px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF] ${
          open
            ? 'border-[#2E7BFF] bg-[#2E7BFF]/18 text-[#1D64E8] dark:text-[#86B6FF] shadow-[0_0_16px_rgba(46,123,255,0.28)]'
            : 'border-[#2E7BFF]/30 dark:border-[#253763] bg-white/95 dark:bg-[#0E172E] text-slate-700 dark:text-[#D5E1F8] hover:border-[#2E7BFF] hover:text-slate-950 dark:hover:text-white hover:shadow-[0_0_14px_rgba(46,123,255,0.2)]'
        }`}
        title="All Tools, Games, Studios, Friends & Settings"
        aria-label="Open workspace menu"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MoreHorizontal className="w-5 h-5" />
        {activeBuildStatus.busy && (
          <span
            aria-label="Studio build in progress"
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#2E7BFF] animate-pulse"
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Workspace actions menu"
          className="absolute right-0 top-full mt-2 w-[min(340px,calc(100vw-20px))] max-h-[82dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white/98 dark:bg-[#090F20]/98 backdrop-blur-xl shadow-2xl overflow-hidden z-50"
        >
          {/* Neat Panel Header + Quick Search */}
          <div className="px-3.5 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-[#16213B] space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold font-display text-slate-900 dark:text-white">
                Workspace Menu
              </span>
              <span className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
                {effectiveOffline ? 'Offline Edge AI' : 'Games, 3D & All Tools'}
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#66789A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search games, cutscene, studios, tools..."
                aria-label="Search workspace menu"
                className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto apex-scroll p-2 space-y-1">
            {!trimmedQuery && (
              <button
                type="button"
                onClick={() => runAndClose(onOpenWebsite)}
                className="w-full min-h-[46px] px-3 py-2.5 mb-1 rounded-xl border border-[#2E7BFF]/40 bg-gradient-to-r from-[#2E7BFF]/14 via-[#6D4AFF]/14 to-[#ff2ad4]/12 hover:from-[#2E7BFF]/24 hover:to-[#ff2ad4]/22 text-left flex items-center justify-between gap-2.5 transition-all"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-[#2E7BFF]/20 border border-[#2E7BFF]/35 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-[#2E7BFF] dark:text-[#5ce1ff]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                      Official 3D Website
                    </span>
                    <span className="block text-[10px] text-slate-600 dark:text-[#9BB0D4] truncate mt-0.5">
                      Interactive 3D Mascot, Tunnel &amp; Plans
                    </span>
                  </span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#2E7BFF] text-white shrink-0">
                  Open 3D
                </span>
              </button>
            )}
            {!trimmedQuery && onOpenGoogleWorkspace && (
              <button
                type="button"
                onClick={() => runAndClose(onOpenGoogleWorkspace)}
                className="w-full min-h-[44px] px-3 py-2 mb-1 rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-indigo-500/10 hover:from-emerald-500/20 hover:to-indigo-500/20 text-left flex items-center justify-between gap-2.5 transition-all"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Grid2x2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                      Google Workspace Hub
                    </span>
                    <span className="block text-[10px] text-slate-600 dark:text-[#9BB0D4] truncate mt-0.5">
                      Drive, Gmail, Sheets, Docs, Calendar &amp; 9 more
                    </span>
                  </span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-600 text-white shrink-0">
                  14 Apps
                </span>
              </button>
            )}
            {(activeBuildStatus.busy || activeBuildStatus.logs.length > 0) && (
              <div className="pb-1.5">
                <StudioBuildProgressCard
                  buildStatus={activeBuildStatus}
                  onPlayMiniGame={() => runAndClose(() => onOpenWaitingArcade('blaster'))}
                  onClearNotice={onClearBuildNotice}
                />
              </div>
            )}

            {trimmedQuery ? (
              filteredItems.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-[#7E90B0]">
                  No tools matching “{query}”
                </div>
              ) : (
                <div className="space-y-0.5">
                  {filteredItems.map(({ sectionTitle, item }) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={item.disabled}
                        onClick={() => runAndClose(item.onClick)}
                        className={`${rowClass} ${
                          item.danger
                            ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
                            : item.accent
                            ? 'text-[#1D64E8] dark:text-[#7EB0FF]'
                            : ''
                        } disabled:opacity-50`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${item.iconClass}`} />
                          <span className="min-w-0">
                            <span className="block truncate">{item.label}</span>
                            <span className="block text-[10px] text-slate-400 dark:text-[#6F82A6] truncate">
                              {sectionTitle}
                            </span>
                          </span>
                        </span>
                        {item.badge && (
                          <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              sections.map((sec) => {
                const SectionIcon = sec.icon;
                const isOpen = expanded === sec.id;
                return (
                  <div key={sec.id} className="rounded-xl">
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.id)}
                      aria-expanded={isOpen}
                      className={sectionTriggerClass}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <SectionIcon className={`w-4 h-4 shrink-0 ${sec.iconClass}`} />
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
                            {sec.title}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-[#7E90B0] truncate mt-0.5">
                            {sec.subtitle}
                          </span>
                        </span>
                      </span>
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="pl-3 pr-1 pb-1.5 space-y-0.5">
                        {sec.items.map((item) => {
                          const ItemIcon = item.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              disabled={item.disabled}
                              onClick={() => runAndClose(item.onClick)}
                              className={`${item.desktopOnly ? 'hidden sm:flex' : 'flex'} ${rowClass} ${
                                item.danger
                                  ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
                                  : item.accent
                                  ? 'text-[#1D64E8] dark:text-[#7EB0FF]'
                                  : ''
                              } disabled:opacity-50`}
                            >
                              <span className="inline-flex items-center gap-2.5 min-w-0">
                                <ItemIcon className={`w-4 h-4 shrink-0 ${item.iconClass}`} />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {item.badge && (
                                <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Clean Footer Action (Sign In / Sign Out) */}
          <div className="p-2 border-t border-slate-200/80 dark:border-[#16213B] shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => runAndClose(onSignOut)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="truncate">Log Out{userEmail ? ` (${userEmail})` : ''}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => runAndClose(onSignIn)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-[#2E7BFF]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF] transition-colors disabled:opacity-50"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Log In with Account</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
