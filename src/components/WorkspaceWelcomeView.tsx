import React from 'react';
import {
  ArrowRight,
  AudioLines,
  BrainCircuit,
  Bug,
  Check,
  Code2,
  Compass,
  Crown,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Film,
  Flame,
  Gamepad2,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lightbulb,
  MapPin,
  MessageSquare,
  Music,
  PenTool,
  Presentation,
  Search,
  Target,
  Trophy,
  Tv,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MODE_MAP,
  WELCOME_PROMPT_DECKS,
  type AIModeId,
  type Conversation,
  type EntitlementTier,
  type ExperiencePreferences,
  type GitHubPushRecord,
  type GitHubSyncConfig,
  type MemoryItem,
  type ModelDefinition,
  type Project,
  type RegionalCode,
  type SavedAnswer,
} from '../types/apex';
import { FREE_TRIAL_DAYS, REGION_PROFILES } from '../lib/regionalPricing';
import {
  ALL_DISCOVER_CATEGORIES,
  DISCOVER_ITEMS,
  HOME_ACTION_CARDS,
  MODE_QUICK_SUGGESTIONS,
  type HomeActionCard,
} from '../data/experienceEngine';
import { computeCreatorProgression, computeStreakDays } from '../lib/storage';
import { getLevelInfo, type EngagementState } from '../lib/engagementEngine';
import { resolveChatWallpaperStyle } from '../lib/themeCustomizer';
import { ApexLogo } from './ApexLogo';
import { CompanionAvatar } from './CompanionAvatar';
import { DailyGoalRing } from './DailyGoalRing';
import { WEB_3D_TEMPLATES, resolveWeb3DTemplateById } from '../data/web3dTemplates';
import type { CreateStudioTab } from './VisualStudioModal';

interface WorkspaceWelcomeViewProps {
  welcomeScrollRef: React.RefObject<HTMLElement | null>;
  isDark: boolean;
  tagline: string;
  greetingHeadline: string;
  composerSlot: React.ReactNode;
  composerText: string;
  mode: AIModeId;
  models: ModelDefinition[];
  effectiveUserTier: EntitlementTier | string;
  activeRegionCode: RegionalCode;
  regionalStarterPrice: string;
  activeProject: Project | null;
  activityStats: { totalMessages: number; totalBuilds: number; activeDays: string[] };
  conversations: Conversation[];
  engagement: EngagementState;
  experiencePrefs: ExperiencePreferences;
  gitHubConfig: GitHubSyncConfig | null;
  memories: MemoryItem[];
  savedAnswers: SavedAnswer[];
  gitHubPushHistory: GitHubPushRecord[];
  isSignedIn: boolean;
  exploreTab: 'quick' | 'studios' | 'discover';
  setExploreTab: (tab: 'quick' | 'studios' | 'discover') => void;
  welcomeDeckId: keyof typeof WELCOME_PROMPT_DECKS;
  setWelcomeDeckId: (id: keyof typeof WELCOME_PROMPT_DECKS) => void;
  discoverFilter: string;
  setDiscoverFilter: (filter: string) => void;
  discoverCustomizeOpen: boolean;
  setDiscoverCustomizeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  checkInDismissed: boolean;
  setCheckInDismissed: (v: boolean) => void;
  freeHomeBannerDismissed: boolean;
  setFreeHomeBannerDismissed: (v: boolean) => void;
  onUpdateExperiencePrefs: (prefs: ExperiencePreferences) => void;
  onSelectConversation: (id: string) => void;
  onSelectMode: (mode: AIModeId) => void;
  onSelectModel: (modelId: string) => void;
  canAccessModel: (m: ModelDefinition) => boolean;
  onSuggestedPrompt: (promptText: string, mode: AIModeId, model?: string) => void;
  onChangeDailyGoal: (nextTarget: number) => void;
  onFocusComposer: () => void;
  onOpenStudio: (initialPrompt?: string) => void;
  onLoadStudioExternalFiles: (payload: {
    nonce: number;
    files: Array<{ path: string; content: string; language: string }>;
    projectName: string;
  }) => void;
  onOpenApexNovaTube: () => void;
  onOpenMediaStudio: (tab: 'image' | 'video', initialPrompt?: string) => void;
  onOpenGoalWorkflow: (tab: 'goal' | 'multi', initialPrompt?: string) => void;
  onOpenCreateStudio: (tab: CreateStudioTab) => void;
  onOpenCouncil: (initialPrompt?: string) => void;
  onOpenResearch: () => void;
  onOpenLearning: (topic?: string) => void;
  onOpenVisualStudio: () => void;
  onOpenWorkspaceDocuments: () => void;
  onOpenWorkspaceAnswers: () => void;
  onOpenWaitingArcade: () => void;
  onOpenConversationalVoice: () => void;
  onOpenMapsExplorer: () => void;
  onToggleManualOffline: () => void;
  onOpenShop: (tab?: 'store' | 'compare' | 'plan') => void;
  onOpenSignIn: () => void;
  onNavigateWebsite: (route: '/' | '/terms') => void;
  onAwardStudioOrVoice: () => void;
  onPlaySound?: (kind: 'open' | 'click') => void;
  onNotify: (msg: string) => void;
}

const renderHomeIcon = (iconName: HomeActionCard['iconName']) => {
  const cls = 'w-4 h-4 text-[#2E7BFF] shrink-0';
  switch (iconName) {
    case 'MessageSquare':
      return <MessageSquare className={cls} />;
    case 'BrainCircuit':
      return <BrainCircuit className={cls} />;
    case 'Globe':
      return <Globe className={cls} />;
    case 'PenTool':
      return <PenTool className={cls} />;
    case 'Search':
      return <Search className={cls} />;
    case 'GraduationCap':
      return <GraduationCap className={cls} />;
    case 'FileSpreadsheet':
      return <FileSpreadsheet className={cls} />;
    case 'Image':
      return <ImageIcon className={cls} />;
    case 'Bug':
      return <Bug className={cls} />;
    case 'Lightbulb':
      return <Lightbulb className={cls} />;
    case 'Film':
      return <Film className="w-4 h-4 text-purple-500 shrink-0" />;
    case 'Gamepad2':
      return <Gamepad2 className="w-4 h-4 text-amber-500 shrink-0" />;
    case 'Layers':
      return <Layers className="w-4 h-4 text-fuchsia-500 shrink-0" />;
    case 'Users':
      return <Users className="w-4 h-4 text-violet-500 shrink-0" />;
    case 'Presentation':
      return <Presentation className="w-4 h-4 text-indigo-500 shrink-0" />;
    case 'Music':
      return <Music className="w-4 h-4 text-pink-500 shrink-0" />;
  }
};

export const WorkspaceWelcomeView: React.FC<WorkspaceWelcomeViewProps> = ({
  welcomeScrollRef,
  isDark,
  tagline,
  greetingHeadline,
  composerSlot,
  composerText,
  mode,
  models,
  effectiveUserTier,
  activeRegionCode,
  regionalStarterPrice,
  activeProject,
  activityStats,
  conversations,
  engagement,
  experiencePrefs,
  gitHubConfig,
  memories,
  savedAnswers,
  gitHubPushHistory,
  isSignedIn,
  exploreTab,
  setExploreTab,
  welcomeDeckId,
  setWelcomeDeckId,
  discoverFilter,
  setDiscoverFilter,
  discoverCustomizeOpen,
  setDiscoverCustomizeOpen,
  checkInDismissed,
  setCheckInDismissed,
  freeHomeBannerDismissed,
  setFreeHomeBannerDismissed,
  onUpdateExperiencePrefs,
  onSelectConversation,
  onSelectMode,
  onSelectModel,
  canAccessModel,
  onSuggestedPrompt,
  onChangeDailyGoal,
  onFocusComposer,
  onOpenStudio,
  onLoadStudioExternalFiles,
  onOpenApexNovaTube,
  onOpenMediaStudio,
  onOpenGoalWorkflow,
  onOpenCreateStudio,
  onOpenCouncil,
  onOpenResearch,
  onOpenLearning,
  onOpenVisualStudio,
  onOpenWorkspaceDocuments,
  onOpenWorkspaceAnswers,
  onOpenWaitingArcade,
  onOpenConversationalVoice,
  onOpenMapsExplorer,
  onToggleManualOffline,
  onOpenShop,
  onOpenSignIn,
  onNavigateWebsite,
  onAwardStudioOrVoice,
  onPlaySound,
  onNotify,
}) => {
  const modeSuggestions = MODE_QUICK_SUGGESTIONS[mode] || MODE_QUICK_SUGGESTIONS.instant;
  const enabledCats = new Set(experiencePrefs.discoverCategories);
  const visibleDiscoverItems = DISCOVER_ITEMS.filter(
    (item) =>
      enabledCats.has(item.category) &&
      (discoverFilter === 'All' || item.category === discoverFilter)
  ).slice(0, 6);

  const hasPreviousActivity = activityStats.totalMessages > 0 || conversations.length > 0;
  const streakDays = computeStreakDays(activityStats.activeDays);
  const progression = computeCreatorProgression({
    totalMessages: activityStats.totalMessages,
    totalBuilds: activityStats.totalBuilds,
    streakDays,
    githubPushes: gitHubPushHistory.length,
    savedAnswers: savedAnswers.length,
  });

  const lvl = getLevelInfo(engagement.xp);
  const mult = Math.min(2.0, 1 + Math.max(0, engagement.streakDays - 1) * 0.1).toFixed(1);
  const completedCount = engagement.quests.filter((q) => q.completed).length;

  const handleHomeCardClick = (card: HomeActionCard) => {
    onSelectMode(card.mode);
    if (card.model) {
      const targetModel = models.find((m) => m.id === card.model);
      if (targetModel && canAccessModel(targetModel)) {
        onSelectModel(targetModel.id);
      }
    }
    if (card.id === 'build-3d-website') {
      const fallbackTpl = WEB_3D_TEMPLATES[0];
      onOpenStudio(fallbackTpl.promptHint);
      onPlaySound?.('open');
      void resolveWeb3DTemplateById(fallbackTpl.id).then((tpl) => {
        onLoadStudioExternalFiles({
          nonce: Date.now(),
          files: tpl.files.map((f) => ({ ...f })),
          projectName: tpl.id,
        });
      });
      return;
    }
    if (card.id === 'build-website') {
      onOpenStudio('');
      return;
    }
    if (card.id === 'flow-video') {
      onOpenMediaStudio('video', composerText.trim());
      onPlaySound?.('open');
      return;
    }
    if (card.id === 'visual-studio') {
      onOpenMediaStudio('image', composerText.trim());
      onPlaySound?.('open');
      return;
    }
    if (card.id === 'multi-output-pack') {
      onOpenGoalWorkflow('multi', composerText.trim());
      onPlaySound?.('open');
      return;
    }
    if (card.id === 'apex-council') {
      onOpenCouncil(composerText.trim());
      onPlaySound?.('open');
      return;
    }
    if (card.id === 'excel-studio') {
      onOpenCreateStudio('spreadsheets');
      return;
    }
    if (card.id === 'slides-docs-studio') {
      onOpenCreateStudio('presentations');
      return;
    }
    if (card.id === 'music-studio') {
      onOpenCreateStudio('music');
      return;
    }
    if (card.id === 'research-topic') {
      onOpenResearch();
      return;
    }
    if (card.action === 'learn') {
      onOpenLearning('');
      return;
    }
    if (card.action === 'visual') {
      onOpenVisualStudio();
      return;
    }
    if (card.action === 'upload') {
      onOpenWorkspaceDocuments();
      return;
    }
    if (card.action === 'prompt' && card.starterPrompt) {
      onSuggestedPrompt(card.starterPrompt, card.mode, card.model);
      return;
    }
    onFocusComposer();
  };

  return (
    <main
      ref={welcomeScrollRef}
      style={resolveChatWallpaperStyle(experiencePrefs, isDark)}
      className="relative flex-1 overflow-y-auto apex-scroll px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-7 pb-8 pb-safe"
    >
      {/* Subtle signature ApexNova ambient midnight radial glow in dark mode */}
      <div
        className="hidden dark:block pointer-events-none absolute inset-x-0 top-0 h-80 opacity-70"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 15%, rgba(37,99,235,0.14) 0%, rgba(14,165,233,0.06) 45%, transparent 75%)',
        }}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-4xl 2xl:max-w-5xl mx-auto flex flex-col items-center space-y-4 sm:space-y-6">
        {/* 1. Clean Chat-First Header */}
        <div className="w-full max-w-3xl flex flex-col items-center text-center space-y-1.5">
          <div className="flex items-center justify-center gap-2.5">
            {experiencePrefs.avatarId && experiencePrefs.avatarId !== 'apex-core' ? (
              <CompanionAvatar
                avatarId={experiencePrefs.avatarId}
                size={36}
                state="happy"
                reducedMotion={!experiencePrefs.animationsEnabled}
              />
            ) : (
              <ApexLogo size={34} glow={isDark} />
            )}
            <h1 className="text-xl sm:text-3xl font-bold font-display tracking-tight text-slate-950 dark:text-white leading-tight">
              {greetingHeadline}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#96A6C4] max-w-xl">
            {tagline}
            {activeProject ? ` · Project: ${activeProject.name}` : ''}
          </p>

          {(effectiveUserTier !== 'free' || activityStats.totalMessages > 0 || streakDays > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-[#7E90B0] tabular-nums">
              {(effectiveUserTier === 'sovereign' || effectiveUserTier === 'founder') && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                  <Crown className="w-3.5 h-3.5" />
                  <span>
                    Sovereign Max · All {models.filter((m) => m.available).length} Engines
                  </span>
                </span>
              )}
              {activityStats.totalMessages > 0 && (
                <span className="font-medium text-slate-700 dark:text-[#C5D2E8]">
                  Lv.{progression.level} {progression.title} ({progression.xp} XP)
                </span>
              )}
              {streakDays > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Flame
                    className={`w-3.5 h-3.5 text-amber-500 ${
                      experiencePrefs.animationsEnabled
                        ? engagement.streakPoppedToday || streakDays >= 2
                          ? 'apex-streak-flame-pop'
                          : 'apex-streak-flame-idle'
                        : ''
                    }`}
                  />
                  <span>{streakDays}d streak</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* 2. Pre-Allocated Zero-Shift Instant-Focus Chat Composer */}
        {composerSlot}

        {/* 3. Three Core Pillars Focus Strip: AI Chat, Studio IDE, ApexNova Tube */}
        <section
          aria-label="Core Workspaces"
          className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          <button
            type="button"
            onClick={onFocusComposer}
            className="text-left rounded-xl border border-slate-200 dark:border-[#1B2744] bg-white/95 dark:bg-[#0B1224]/95 hover:border-[#2E7BFF] px-3.5 py-3 flex items-center justify-between gap-2.5 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MessageSquare className="w-4 h-4 text-[#2E7BFF] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  AI Chat
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                  Ask, research &amp; solve
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenStudio('');
              onAwardStudioOrVoice();
            }}
            className="text-left rounded-xl border border-slate-200 dark:border-[#1B2744] bg-white/95 dark:bg-[#0B1224]/95 hover:border-[#2E7BFF] px-3.5 py-3 flex items-center justify-between gap-2.5 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Code2 className="w-4 h-4 text-sky-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  Studio IDE
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                  Apps, sites &amp; 3D previews
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenApexNovaTube}
            className="text-left rounded-xl border border-slate-200 dark:border-[#1B2744] bg-white/95 dark:bg-[#0B1224]/95 hover:border-pink-500/70 px-3.5 py-3 flex items-center justify-between gap-2.5 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Tv className="w-4 h-4 text-pink-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  ApexNova Tube
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                  Watch &amp; upload up to 150 MB
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        </section>

        {/* Clean Mode-Contextual Starter Prompts */}
        <div className="w-full max-w-3xl grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center gap-2">
          {modeSuggestions.map((suggestionText) => (
            <button
              key={suggestionText}
              type="button"
              onClick={() => onSuggestedPrompt(suggestionText, mode)}
              className="px-3 py-2.5 min-h-[42px] max-w-full sm:max-w-[260px] rounded-xl border border-slate-200 dark:border-[#1B2744] bg-white dark:bg-[#0B1224] hover:border-[#2E7BFF] text-xs font-medium text-slate-700 dark:text-[#D3DEF0] inline-flex items-center justify-between sm:justify-center gap-1.5 transition-colors text-left"
            >
              <span className="truncate">{suggestionText}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
            </button>
          ))}
        </div>

        {/* Opt-in Proactive Welcome Check-In */}
        {(() => {
          const latestConv = conversations[0];
          const showCheckIn =
            experiencePrefs.proactiveCheckIns &&
            !checkInDismissed &&
            Boolean(latestConv || memories.length > 0 || gitHubConfig);
          if (!showCheckIn) return null;
          return (
            <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-[#1B2744] bg-white/90 dark:bg-[#0B1224]/90 px-3.5 py-3 flex items-center justify-between gap-2.5 text-left">
              <div className="flex items-center gap-2.5 min-w-0">
                <CompanionAvatar
                  avatarId={experiencePrefs.avatarId}
                  size={32}
                  state="happy"
                  reducedMotion={!experiencePrefs.animationsEnabled}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {latestConv
                      ? `Continue "${latestConv.title}"`
                      : gitHubConfig
                        ? `Continue syncing to ${gitHubConfig.owner}/${gitHubConfig.repo}`
                        : `Welcome back — ${memories.length} saved preference${memories.length === 1 ? '' : 's'} active`}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
                    {latestConv
                      ? 'Pick up right where you left off.'
                      : 'Your personalized workspace settings are ready.'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {latestConv ? (
                  <button
                    type="button"
                    onClick={() => onSelectConversation(latestConv.id)}
                    className="px-3 py-1.5 min-h-[34px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenStudio('')}
                    className="px-3 py-1.5 min-h-[34px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    Studio
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCheckInDismissed(true)}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#15203A]"
                  aria-label="Dismiss welcome check-in"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

        {/* Defer free-plan upgrade ribbon until user has prior session activity (zero first-run friction) */}
        {hasPreviousActivity && effectiveUserTier === 'free' && !freeHomeBannerDismissed && (
          <div className="hidden sm:flex w-full max-w-3xl rounded-2xl border border-[#2E7BFF]/30 bg-white/95 dark:bg-[#0B1328]/95 px-3.5 py-3 flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Crown className="w-4 h-4 text-[#2E7BFF] shrink-0" />
              <div className="text-xs text-slate-700 dark:text-[#CBD6EC] leading-snug">
                <span className="font-semibold text-slate-950 dark:text-white">
                  Try all {models.filter((m) => m.available).length} AI engines free for{' '}
                  {FREE_TRIAL_DAYS} days
                </span>{' '}
                <span className="text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                  · From {regionalStarterPrice}/mo ({REGION_PROFILES[activeRegionCode].currency})
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenShop('store')}
                className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                Free Trial
              </button>
              <button
                type="button"
                onClick={() => setFreeHomeBannerDismissed(true)}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Dismiss upgrade ribbon"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Mobile 1-Tap Creation Bar */}
        <section className="md:hidden w-full pt-1">
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
            {[
              {
                label: 'Flow Video',
                icon: Film,
                color: 'text-purple-500',
                onClick: () => onOpenMediaStudio('video', composerText.trim()),
              },
              {
                label: 'Free Image',
                icon: ImageIcon,
                color: 'text-sky-500',
                onClick: () => onOpenMediaStudio('image', composerText.trim()),
              },
              {
                label: 'Build App',
                icon: Code2,
                color: 'text-[#2E7BFF]',
                onClick: () => onOpenStudio(''),
              },
              {
                label: 'Multi-Pack',
                icon: Layers,
                color: 'text-fuchsia-500',
                onClick: () => onOpenGoalWorkflow('multi', composerText.trim()),
              },
              {
                label: 'AI Council',
                icon: Users,
                color: 'text-violet-500',
                onClick: () => onOpenCouncil(composerText.trim()),
              },
              {
                label: 'Excel .xlsx',
                icon: FileSpreadsheet,
                color: 'text-emerald-500',
                onClick: () => onOpenCreateStudio('spreadsheets'),
              },
            ].map((chip) => {
              const Icon = chip.icon;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={chip.onClick}
                  className="shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#1B2744] bg-white/95 dark:bg-[#0B1224]/95 text-xs font-semibold text-slate-800 dark:text-white active:scale-[0.98]"
                >
                  <Icon className={`w-3.5 h-3.5 ${chip.color}`} />
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Organized Tabbed Explore Workspace */}
        <section className="hidden md:block w-full pt-2 space-y-4 border-t border-slate-200/70 dark:border-[#141E36]">
          <div className="flex items-center justify-center">
            <div
              role="tablist"
              aria-label="Explore APEXNOVA sections"
              className="inline-flex items-center gap-1 p-1 rounded-2xl border border-slate-200 dark:border-[#1B2744] bg-white/90 dark:bg-[#0A1122]/90 max-w-full overflow-x-auto no-scrollbar"
            >
              {[
                { id: 'quick' as const, label: 'Quick Start' },
                { id: 'studios' as const, label: 'Studios & Voice' },
                { id: 'discover' as const, label: 'Progress & Discover' },
              ].map((tab) => {
                const active = exploreTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setExploreTab(tab.id)}
                    className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#2E7BFF] text-white shadow-sm'
                        : 'text-slate-600 dark:text-[#96A6C4] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {exploreTab === 'quick' && (
            <div className="space-y-5">
              {/* Start Instantly Grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-[#7E90B0]">
                    Start Instantly
                  </h2>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={onOpenWorkspaceAnswers}
                      className="inline-flex items-center gap-1 font-medium text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Workspace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLearning('')}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-[#9AA9C6] hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Learn</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {HOME_ACTION_CARDS.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleHomeCardClick(card)}
                      className="group text-left rounded-2xl border border-slate-200 dark:border-[#1A2540] bg-white dark:bg-[#0B1120] hover:border-[#2E7BFF]/80 hover:bg-slate-50 dark:hover:bg-[#101932] p-3.5 transition-all flex flex-col justify-between min-h-[92px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        {renderHomeIcon(card.iconName)}
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-[#334466] group-hover:text-[#2E7BFF] group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <div className="mt-2">
                        <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white group-hover:text-[#1D64E8] dark:group-hover:text-[#68A2FF] leading-snug">
                          {card.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 line-clamp-2 leading-snug">
                          {card.description}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Featured Templates */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-[#7E90B0]">
                    Featured Templates
                  </h2>
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
                    {(
                      Object.keys(WELCOME_PROMPT_DECKS) as Array<keyof typeof WELCOME_PROMPT_DECKS>
                    ).map((deckKey) => {
                      const deck = WELCOME_PROMPT_DECKS[deckKey];
                      const active = deckKey === welcomeDeckId;
                      return (
                        <button
                          key={deckKey}
                          type="button"
                          onClick={() => setWelcomeDeckId(deckKey)}
                          className={`px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-slate-900 dark:bg-[#19284C] text-white'
                              : 'text-slate-600 dark:text-[#8E9FBE] hover:bg-slate-200/60 dark:hover:bg-[#101930]'
                          }`}
                        >
                          {deck.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {WELCOME_PROMPT_DECKS[welcomeDeckId].cards.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => onSuggestedPrompt(item.prompt, item.mode, item.model)}
                      className="group text-left rounded-2xl border border-slate-200 dark:border-[#1A2540] bg-white dark:bg-[#0B1120] hover:border-[#2E7BFF]/70 hover:bg-slate-50 dark:hover:bg-[#0F172C] px-4 py-3.5 transition-all min-h-[68px]"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-[#F4F7FC] group-hover:text-[#1D64E8] dark:group-hover:text-[#68A2FF] transition-colors">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#7E90B0] mt-0.5">
                        {item.subtitle} · {MODE_MAP[item.mode].shortLabel}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {exploreTab === 'studios' && (
            <div className="space-y-4">
              {/* Signature Spotlight: APEX COUNCIL + Conversational Voice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenCouncil(composerText.trim())}
                  className="group text-left rounded-2xl border border-violet-500/35 bg-gradient-to-r from-violet-500/12 via-bg-secondary/90 to-apex-blue/10 hover:border-violet-400 px-4 py-3.5 flex items-center justify-between gap-3 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-violet-500/20 text-violet-500 dark:text-violet-300 flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          APEX COUNCIL
                        </span>
                        <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
                          Exclusive
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                        3 rival AI minds debate live &amp; forge one Master Verdict
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-violet-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenConversationalVoice();
                    onAwardStudioOrVoice();
                  }}
                  className="group text-left rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-bg-secondary/90 to-sky-500/10 hover:border-emerald-400 px-4 py-3.5 flex items-center justify-between gap-3 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <AudioLines className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        Talk with APEXNOVA Voice
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                        Full-screen hands-free conversation · interrupt anytime
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>
              </div>

              {/* Unified Create Everything Studios Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    label: 'Website & App',
                    sub: 'Live preview IDE',
                    icon: Code2,
                    color: 'text-[#2E7BFF]',
                    onClick: () => {
                      onOpenStudio('');
                      onAwardStudioOrVoice();
                    },
                  },
                  {
                    label: 'Image Studio',
                    sub: 'Free HD + Pro photoreal',
                    icon: ImageIcon,
                    color: 'text-sky-500',
                    onClick: () => onOpenMediaStudio('image', composerText.trim()),
                  },
                  {
                    label: 'ApexNova Flow',
                    sub: 'Free .webm + Pro MP4',
                    icon: Film,
                    color: 'text-purple-500',
                    onClick: () => onOpenMediaStudio('video', composerText.trim()),
                  },
                  {
                    label: 'Multi-Output Pack',
                    sub: '5 deliverables, 1 prompt',
                    icon: Layers,
                    color: 'text-fuchsia-500',
                    onClick: () => onOpenGoalWorkflow('multi', composerText.trim()),
                  },
                  {
                    label: 'Goal-to-Result',
                    sub: 'Trackable AI action plan',
                    icon: Target,
                    color: 'text-cyan-500',
                    onClick: () => onOpenGoalWorkflow('goal', composerText.trim()),
                  },
                  {
                    label: 'Spreadsheet',
                    sub: 'Real .xlsx & .csv',
                    icon: FileSpreadsheet,
                    color: 'text-emerald-500',
                    onClick: () => onOpenCreateStudio('spreadsheets'),
                  },
                  {
                    label: 'Document',
                    sub: 'Word .doc & PDF',
                    icon: FileText,
                    color: 'text-blue-500',
                    onClick: () => onOpenCreateStudio('documents'),
                  },
                  {
                    label: 'Playable Game',
                    sub: 'Build or Play Arcade',
                    icon: Gamepad2,
                    color: 'text-amber-500',
                    onClick: onOpenWaitingArcade,
                  },
                  {
                    label: 'Slide Deck',
                    sub: 'Keynote HTML deck',
                    icon: Presentation,
                    color: 'text-indigo-500',
                    onClick: () => onOpenCreateStudio('presentations'),
                  },
                  {
                    label: 'Music Track',
                    sub: 'Studio .wav audio',
                    icon: Music,
                    color: 'text-pink-500',
                    onClick: () => onOpenCreateStudio('music'),
                  },
                  {
                    label: 'Live Maps AI',
                    sub: 'Places, pins & routes',
                    icon: MapPin,
                    color: 'text-rose-500',
                    onClick: onOpenMapsExplorer,
                  },
                  {
                    label: 'Offline Edge AI',
                    sub: 'Works with zero Wi-Fi',
                    icon: WifiOff,
                    color: 'text-amber-500',
                    onClick: onToggleManualOffline,
                  },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.label}
                      type="button"
                      onClick={tile.onClick}
                      className="group min-h-[58px] px-3 py-2.5 rounded-xl border border-slate-200/90 dark:border-[#1B2744] bg-white/90 dark:bg-[#0B1224]/90 hover:border-[#2E7BFF] transition-colors flex items-center gap-2.5 text-left"
                    >
                      <Icon className={`w-4.5 h-4.5 shrink-0 ${tile.color}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tile.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-[#7E90B0] truncate">
                          {tile.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {exploreTab === 'discover' && (
            <div className="space-y-5">
              {/* Daily XP, Rank Progress & Quests + Goal Ring */}
              <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-2.5 items-stretch">
                <div className="rounded-2xl border border-slate-200/90 dark:border-[#1B2744] bg-white/90 dark:bg-[#0B1224]/90 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-4 h-4 shrink-0" style={{ color: lvl.rankAccent }} />
                      <span className="font-bold font-display text-slate-900 dark:text-white">
                        Lv.{lvl.level} {lvl.rankTitle}
                      </span>
                      <span className="text-[11px] font-semibold text-[#2E7BFF] tabular-nums">
                        {engagement.xp} XP
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                        <Flame className="w-3.5 h-3.5" />
                        {engagement.streakDays}d · {mult}x XP
                      </span>
                      <span>
                        Quests {completedCount}/{engagement.quests.length}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#17233F] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(4, lvl.progressPct)}%`,
                        backgroundColor: lvl.rankAccent,
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {engagement.quests.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          if (q.id === 'create_asset') onOpenCreateStudio('spreadsheets');
                          else if (q.id === 'play_arcade') onOpenWaitingArcade();
                          else if (q.id === 'use_studio_or_voice') {
                            onOpenStudio('');
                            onAwardStudioOrVoice();
                          } else {
                            onFocusComposer();
                          }
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-[11px] transition-colors ${
                          q.completed
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200/80 dark:border-[#1A2644] hover:border-[#2E7BFF]/60 text-slate-700 dark:text-[#C5D2E8]'
                        }`}
                      >
                        <span className="truncate font-medium">
                          {q.completed ? '✓ ' : ''}
                          {q.title}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {q.completed ? `+${q.xpReward} XP` : `${q.progress}/${q.target}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <DailyGoalRing
                  completed={engagement.dailyPromptsToday}
                  target={engagement.dailyGoalTarget}
                  onChangeTarget={onChangeDailyGoal}
                  variant="card"
                />
              </div>

              {/* Discover Something New */}
              {experiencePrefs.showDiscover ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Compass className="w-4 h-4 text-[#2E7BFF]" />
                      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-[#9AA9C6]">
                        Discover Something New
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDiscoverCustomizeOpen((v) => !v)}
                        className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                      >
                        {discoverCustomizeOpen ? 'Done' : 'Customize'}
                      </button>
                      <span aria-hidden="true" className="text-slate-300 dark:text-[#2A3A5E]">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateExperiencePrefs({
                            ...experiencePrefs,
                            showDiscover: false,
                          });
                          onNotify('Discover hidden — re-enable anytime here or in Settings');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide</span>
                      </button>
                    </div>
                  </div>

                  {discoverCustomizeOpen && (
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0C1428] p-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-500 dark:text-[#8E9FBE] mr-1">
                        Topics:
                      </span>
                      {ALL_DISCOVER_CATEGORIES.map((cat) => {
                        const active = enabledCats.has(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? experiencePrefs.discoverCategories.filter((c) => c !== cat)
                                : [...experiencePrefs.discoverCategories, cat];
                              if (next.length === 0) return;
                              onUpdateExperiencePrefs({
                                ...experiencePrefs,
                                discoverCategories: next,
                              });
                            }}
                            className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                              active
                                ? 'bg-[#2E7BFF] text-white'
                                : 'border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#0A1122] text-slate-600 dark:text-[#9AA9C6]'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                            <span>{cat}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {['All', ...experiencePrefs.discoverCategories].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDiscoverFilter(cat)}
                        className={`px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                          discoverFilter === cat
                            ? 'bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#68A2FF]'
                            : 'text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-200/60 dark:hover:bg-[#111B33]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {visibleDiscoverItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.action === 'learn' && item.learnTopic) {
                            onOpenLearning(item.learnTopic);
                          } else {
                            onSuggestedPrompt(item.prompt, item.mode);
                          }
                        }}
                        className="group text-left rounded-2xl border border-slate-200 dark:border-[#1A2540] bg-white dark:bg-[#0B1120] hover:border-[#2E7BFF]/70 p-4 flex flex-col justify-between gap-2 transition-colors"
                      >
                        <div>
                          <div className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
                            {item.category} ·{' '}
                            {item.action === 'learn' ? 'Interactive Lesson' : 'Explore in Chat'}
                          </div>
                          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#1D64E8] dark:group-hover:text-[#68A2FF] leading-snug">
                            {item.title}
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                            {item.summary}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateExperiencePrefs({ ...experiencePrefs, showDiscover: true })
                    }
                    className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#7E90B0] hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Show “Discover Something New”</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Clean Copyright & Legal Footer */}
        <footer className="pt-4 pb-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-400 dark:text-[#66789A] text-center">
          <span>© 2026 APEXNOVA · All rights reserved</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onNavigateWebsite('/')}
            className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] underline underline-offset-2 transition-colors"
          >
            Official Website
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onNavigateWebsite('/terms')}
            className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] underline underline-offset-2 transition-colors"
          >
            Terms of Service
          </button>
          {!isSignedIn && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenSignIn}
                className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] underline underline-offset-2 transition-colors"
              >
                Sign In
              </button>
            </>
          )}
        </footer>
      </div>
    </main>
  );
};
