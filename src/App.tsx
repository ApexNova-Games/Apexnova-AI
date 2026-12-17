import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MOTION_TOAST, MOTION_VIEW_TRANSITION } from './components/MotionPrimitives';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  AtSign,
  AudioLines,
  Bell,
  Bot,
  BrainCircuit,
  Bug,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Code2,
  Command,
  Compass,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Film,
  Flame,
  FolderGit2,
  FolderKanban,
  Gamepad2,
  Globe,
  GraduationCap,
  Home,
  Image as ImageIcon,
  Keyboard,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MoreHorizontal,
  Music,
  Pause,
  Pencil,
  PenTool,
  Phone,
  PhoneOff,
  Play,
  Plus,
  Presentation,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Trophy,
  Tv,
  User as UserIcon,
  Users,
  Video,
  Volume2,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { triggerAndroidHaptic, useAndroidBackHandler } from './lib/androidBackBridge';
import {
  fetchVerifiedPlayEntitlement,
  subscribePlayBillingEvents,
  syncAndroidAdFreeStatus,
  verifyPlayPurchaseReceiptOnServer,
  type VerifiedPlayEntitlement,
} from './lib/playBillingAndAds';
import { captureInboundReferral, recordFeatureUse } from './lib/localAnalytics';
import type { DiscoverItem } from './components/DiscoverHubModal';
import {
  DEFAULT_AUTO_THEME_SCHEDULE,
  DEFAULT_SHOP_CONFIG,
  DEFAULT_SHOP_ITEMS,
  DEFAULT_USER_SETTINGS,
  MODE_MAP,
  OWNER_ADMIN_EMAIL,
  TERMS_VERSION,
  WELCOME_PROMPT_DECKS,
  isOwnerAdminEmail,
  type AIActivityStep,
  type AIModeId,
  type AttachmentMeta,
  type AttachmentPayload,
  type ChatMessage,
  type Conversation,
  type EntitlementTier,
  type ExperiencePreferences,
  type FeedbackCategory,
  type FeedbackItem,
  type FeedbackStatus,
  type GeneratedChatMedia,
  type GitHubPushRecord,
  type GitHubSyncConfig,
  type MemoryItem,
  type StudioBuildLogEntry,
  type ModelDefinition,
  type PerformanceMode,
  type PlannerTask,
  type Project,
  type ProjectCategory,
  type PromptCategory,
  type ProviderStatus,
  type RegionalCode,
  type SafetyObservabilityStats,
  type SavedAnswer,
  type SavedPrompt,
  type ShopConfig,
  type ShopItem,
  type ShopOrder,
  type SourceCitation,
  type StudioFile,
  type ThemePresetId,
  type UploadedDocRecord,
  type UserEntitlement,
  type UserProfile,
  type UserSettings,
  type UserTrialRecord,
  type WebImageCard,
} from './types/apex';
import { evaluateAutoThemeSchedule } from './lib/sunSchedule';
import {
  dispatchGlobalMicToggle,
  getAudioPlaybackSnapshot,
  normalizePlaybackSpeed,
  registerAudioElementPlayback,
  setGlobalPlaybackSpeed,
  stopAllAudioPlayback,
  subscribeAudioPlayback,
  togglePauseGlobalAudio,
  type AudioPlaybackSnapshot,
} from './lib/audioPlaybackBus';
import { auth, ensureFreshVisitSignedOut, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  WEB_3D_TEMPLATES,
  getWeb3DTemplateById,
  resolveWeb3DTemplateById,
} from './data/web3dTemplates';
import {
  cancelPendingShopOrderCloud,
  clearAllLocalData,
  clearScopedExperienceData,
  computeCreatorProgression,
  computeStreakDays,
  createConversationCloud,
  createMemoryCloud,
  createProjectCloud,
  createPromptCloud,
  createSafeId,
  deleteConversationCloud,
  deleteFeedbackCloud,
  deleteLocalMessages,
  deleteMemoryCloud,
  deleteMessageCloud,
  deletePlannerTaskCloud,
  deleteProjectCloud,
  deletePromptCloud,
  deleteShopItemCloud,
  deleteShopOrderCloud,
  ensureOwnerMaxEntitlementCloud,
  loadExperiencePrefs,
  loadGitHubPushHistory,
  loadGitHubSyncConfig,
  loadLocalActivityStats,
  loadLocalConversations,
  loadLocalMemories,
  loadLocalMessages,
  loadLocalPlannerTasks,
  loadLocalProjects,
  loadLocalPrompts,
  loadLocalSettings,
  loadLocalTermsAccepted,
  loadProjectMetaMap,
  loadSafetyStats,
  loadSavedAnswers,
  loadUploadedDocs,
  loadUserProfile,
  loadUserTrial,
  recordLocalActivity,
  saveExperiencePrefs,
  saveGitHubPushHistory,
  saveGitHubSyncConfig,
  saveLocalConversations,
  saveLocalMemories,
  saveLocalMessages,
  saveLocalPlannerTasks,
  saveLocalProjects,
  saveLocalPrompts,
  saveLocalSettings,
  saveLocalTermsAccepted,
  saveMessageCloud,
  saveProjectMetaMap,
  saveSafetyStats,
  saveSavedAnswers,
  saveUploadedDocs,
  saveUserProfile,
  saveUserTrial,
  seedDefaultShopCatalogCloud,
  submitFeedbackCloud,
  submitShopOrderCloud,
  subscribeAllEntitlementsCloud,
  subscribeConversationsCloud,
  subscribeFeedbackCloud,
  subscribeMemoriesCloud,
  subscribeMessagesCloud,
  subscribePlannerTasksCloud,
  subscribeProjectsCloud,
  subscribePromptsCloud,
  subscribeShopConfigCloud,
  subscribeShopItemsCloud,
  subscribeShopOrdersCloud,
  subscribeUserEntitlementCloud,
  subscribeUserSettingsCloud,
  updateConversationActivityCloud,
  updateConversationMetaCloud,
  updateFeedbackStatusCloud,
  updateMemoryCloud,
  updateShopOrderStatusCloud,
  upsertPlannerTaskCloud,
  upsertShopConfigCloud,
  upsertShopItemCloud,
  upsertUserSettingsCloud,
  type ProjectExtraMeta,
} from './lib/storage';
import {
  deleteUserApiKeyApi,
  fetchGuestQuotaStatus,
  fetchOwnerTwoFactorStatus,
  fetchProvidersAndModels,
  fetchUserSavedApiKeys,
  fetchWebImages,
  generateVectorVisual,
  hasActiveOfflineFounderSession,
  prewarmTurboConnection,
  requestConversationSummary,
  requestGoogleMapsSearch,
  requestMemoryExtraction,
  requestSmartTitle,
  requestVideoStoryboard,
  resolveWsUrl,
  saveUserApiKeysApi,
  streamChatCompletion,
  synthesizeVoiceAudio,
  uploadAttachments,
  type GuestQuotaInfo,
  type OwnerTwoFactorStatus,
} from './lib/aiClient';
import { apiUrl } from './lib/apiBase';
import {
  clearPersonalKey,
  getActivePersonalKey,
  isPersonalKeyRemembered,
  maskPersonalApiKey,
  persistGuestAccessChoice,
  resolveInitialAccessMode,
  savePersonalKey,
  streamPersonalKeyChat,
  type AiAccessMode,
} from './lib/byokGeminiClient';
import {
  clearPersonalOpenAIKey,
  getActivePersonalOpenAIKey,
  getOpenAIAccessChoice,
  isPersonalOpenAIKeyRemembered,
  maskOpenAIApiKey,
  savePersonalOpenAIKey,
  streamPersonalOpenAIChat,
  type OpenAIAccessChoice,
} from './lib/byokOpenaiClient';
import {
  clearPersonalOpenRouterKey,
  getActivePersonalOpenRouterKey,
  getOpenRouterAccessChoice,
  isPersonalOpenRouterKeyRemembered,
  maskOpenRouterApiKey,
  savePersonalOpenRouterKey,
  streamPersonalOpenRouterChat,
  type OpenRouterAccessChoice,
} from './lib/byokOpenRouterClient';
import {
  ConnectGeminiKeyScreen,
  GuestLimitExhaustedModal,
  type ConnectKeyViewStep,
} from './components/ConnectGeminiKeyScreen';
import { ConnectOpenAIKeyModal } from './components/ConnectOpenAIKeyModal';
import { ConnectOpenRouterKeyModal } from './components/ConnectOpenRouterKeyModal';
import { ProviderModelSelector } from './components/ProviderModelSelector';
import type { AIProviderId } from './types/apex';
import { detectChatMediaIntent } from './lib/mediaIntent';
import { getPromptAvoidanceRules, recordFailureLesson } from './lib/errorLearning';
import {
  getLevelInfo,
  loadEngagementState,
  recordEngagementAction,
  setDailyPromptGoal,
  type EngagementState,
} from './lib/engagementEngine';
import {
  ALL_DISCOVER_CATEGORIES,
  DISCOVER_ITEMS,
  getPersonalizedGreeting,
  HOME_ACTION_CARDS,
  MODE_QUICK_SUGGESTIONS,
  type HomeActionCard,
} from './data/experienceEngine';
import {
  fetchMyServerSubscription,
  sendPresenceHeartbeat,
  type EffectiveServerSubscription,
} from './lib/ownerBackendClient';
import { ApexLogo } from './components/ApexLogo';
import { DailyGoalRing } from './components/DailyGoalRing';
import { Sidebar } from './components/Sidebar';
import { ModeSelector } from './components/ModeSelector';
import { ChatComposer } from './components/ChatComposer';
import { MessageItem } from './components/MessageItem';
import type { CreateStudioTab } from './components/VisualStudioModal';
import type { WorkspaceTab } from './components/WorkspaceHubModal';
import { CompanionAvatar } from './components/CompanionAvatar';
import { SplashIntro } from './components/SplashIntro';
import { OfflineIndicator } from './components/PWAInstallButton';
import { DeleteMyDataModal } from './components/DeleteMyDataModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { PlayStoreSelfTestModal } from './components/PlayStoreSelfTestModal';
import {
  DATA_DELETED_SUCCESS_MESSAGE,
  checkSafeContent,
  normalizePlayStoreError,
  runPlayStoreSelfTest,
  wipeAllDeviceDataFrontendOnly,
  type PlayStoreSelfTestReport,
} from './lib/playStoreCompliance';
import {
  extractLaunchFromPathname,
  extractVideoRouteFromPathname,
  normalizeWebsiteRoute,
  ROUTE_SEO,
  type DeepLaunchTarget,
  type WebsiteRoute,
} from './config/brand';
import {
  FREE_TRIAL_DAYS,
  REGION_PROFILES,
  YEARLY_DISCOUNT_PERCENT,
  convertUsdCentsToRegion,
  detectDefaultRegion,
  formatRegionalMoney,
} from './lib/regionalPricing';
import { redactSensitiveInput } from './lib/piiShield';
import { retrieveHybridRagContext } from './lib/hybridRag';
import {
  hasSeenPermissionsPrompt,
  inspectDevicePermissions,
  markPermissionsPromptSeen,
  requestDevicePermission,
  sendApexNotification,
} from './lib/devicePermissions';
import { countKeywordMatches } from './lib/textHighlight';
import {
  clearAllSwPrivateCaches,
  clearServiceWorkerChatHistory,
  loadCachedChatHistoryFromServiceWorker,
  syncChatHistoryToServiceWorker,
} from './lib/swChatCache';
import {
  deleteVoiceSessionArchive,
  loadVoiceSessions,
  renameVoiceSessionArchive,
  type VoiceSessionArchiveItem,
} from './lib/voiceArchive';
import type { VoiceExchangeTurn } from './components/ConversationalVoiceView';
import { StudioBuildProgressCard } from './components/StudioBuildProgressCard';
import { detectTaskIntent } from './lib/taskIntentRouter';

// Lazy-loaded heavy modals & landing website for ultra-fast initial paint and small JS entry bundle
const OfficialWebsite = lazy(() =>
  import('./components/OfficialWebsite').then((m) => ({ default: m.OfficialWebsite }))
);
const MediaCreationStudioModal = lazy(() =>
  import('./components/MediaCreationStudioModal').then((m) => ({
    default: m.MediaCreationStudioModal,
  }))
);
const GoalWorkflowModal = lazy(() =>
  import('./components/GoalWorkflowModal').then((m) => ({
    default: m.GoalWorkflowModal,
  }))
);
const VisualStudioModal = lazy(() =>
  import('./components/VisualStudioModal').then((m) => ({ default: m.VisualStudioModal }))
);
const GoogleWorkspaceHubModal = lazy(() =>
  import('./components/GoogleWorkspaceHubModal').then((m) => ({
    default: m.GoogleWorkspaceHubModal,
  }))
);
const ProjectsModal = lazy(() =>
  import('./components/ProjectsPromptsModals').then((m) => ({ default: m.ProjectsModal }))
);
const PromptsModal = lazy(() =>
  import('./components/ProjectsPromptsModals').then((m) => ({ default: m.PromptsModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const FeedbackModal = lazy(() =>
  import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
);
const ShopModal = lazy(() =>
  import('./components/ShopModal').then((m) => ({ default: m.ShopModal }))
);
const CalmPlannerModal = lazy(() =>
  import('./components/CalmPlannerModal').then((m) => ({ default: m.CalmPlannerModal }))
);
const AuthTermsModal = lazy(() =>
  import('./components/AuthTermsModal').then((m) => ({ default: m.AuthTermsModal }))
);
const LearningStudioModal = lazy(() =>
  import('./components/LearningStudioModal').then((m) => ({ default: m.LearningStudioModal }))
);
const WorkspaceHubModal = lazy(() =>
  import('./components/WorkspaceHubModal').then((m) => ({ default: m.WorkspaceHubModal }))
);
const LiveVoiceModal = lazy(() =>
  import('./components/LiveVoiceModal').then((m) => ({ default: m.LiveVoiceModal }))
);
const ApexStudioModal = lazy(() =>
  import('./components/ApexStudioModal').then((m) => ({ default: m.ApexStudioModal }))
);
const ResearchStudioModal = lazy(() =>
  import('./components/ResearchStudioModal').then((m) => ({ default: m.ResearchStudioModal }))
);
const ProductivityHubModal = lazy(() =>
  import('./components/ProductivityHubModal').then((m) => ({ default: m.ProductivityHubModal }))
);
const TrustCentreModal = lazy(() =>
  import('./components/TrustCentreModal').then((m) => ({ default: m.TrustCentreModal }))
);
const GitHubSyncModal = lazy(() =>
  import('./components/GitHubSyncModal').then((m) => ({ default: m.GitHubSyncModal }))
);
const UserProfileModal = lazy(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const OwnerTwoFactorModal = lazy(() =>
  import('./components/OwnerTwoFactorModal').then((m) => ({ default: m.OwnerTwoFactorModal }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const WaitingArcadeModal = lazy(() =>
  import('./components/WaitingArcadeModal').then((m) => ({ default: m.WaitingArcadeModal }))
);
const PermissionsHubModal = lazy(() =>
  import('./components/PermissionsHubModal').then((m) => ({ default: m.PermissionsHubModal }))
);
const PerfDiagnosticsModal = lazy(() =>
  import('./components/PerfDiagnosticsModal').then((m) => ({ default: m.PerfDiagnosticsModal }))
);
const ConversationalVoiceView = lazy(() =>
  import('./components/ConversationalVoiceView').then((m) => ({
    default: m.ConversationalVoiceView,
  }))
);
const ApexCouncilModal = lazy(() =>
  import('./components/ApexCouncilModal').then((m) => ({ default: m.ApexCouncilModal }))
);
const PlayStoreComplianceModal = lazy(() =>
  import('./components/PlayStoreComplianceModal').then((m) => ({
    default: m.PlayStoreComplianceModal,
  }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);
const CommandCenterModal = lazy(() =>
  import('./components/CommandCenterModal').then((m) => ({
    default: m.CommandCenterModal,
  }))
);
const ShareConversationModal = lazy(() =>
  import('./components/ShareConversationModal').then((m) => ({
    default: m.ShareConversationModal,
  }))
);
const SharedConversationView = lazy(() =>
  import('./components/SharedConversationView').then((m) => ({
    default: m.SharedConversationView,
  }))
);
const DiscoverHubModal = lazy(() =>
  import('./components/DiscoverHubModal').then((m) => ({
    default: m.DiscoverHubModal,
  }))
);
const CommunityHubModal = lazy(() =>
  import('./components/CommunityHubModal').then((m) => ({
    default: m.CommunityHubModal,
  }))
);
const MultiplayerHubModal = lazy(() =>
  import('./components/MultiplayerHubModal').then((m) => ({
    default: m.MultiplayerHubModal,
  }))
);
const MapsExplorerModal = lazy(() =>
  import('./components/MapsExplorerModal').then((m) => ({
    default: m.MapsExplorerModal,
  }))
);
const CreatorStudioHub = lazy(() =>
  import('./components/CreatorStudioHub').then((m) => ({
    default: m.CreatorStudioHub,
  }))
);
import type { StudioTab } from './components/CreatorStudioHub';
const UsernameClaimModal = lazy(() =>
  import('./components/UsernameClaimModal').then((m) => ({
    default: m.UsernameClaimModal,
  }))
);
const Website3DShowcase = lazy(() =>
  import('./components/Website3DShowcase').then((m) => ({
    default: m.Website3DShowcase,
  }))
);
const LibraryStudioView = lazy(() =>
  import('./components/LibraryStudioView').then((m) => ({
    default: m.LibraryStudioView,
  }))
);
const NotebookStudioModal = lazy(() =>
  import('./components/NotebookStudioModal').then((m) => ({
    default: m.NotebookStudioModal,
  }))
);
const NewsFeedModal = lazy(() =>
  import('./components/NewsFeedModal').then((m) => ({
    default: m.NewsFeedModal,
  }))
);
const AdvancedGeminiToolsModal = lazy(() =>
  import('./components/AdvancedGeminiToolsModal').then((m) => ({
    default: m.AdvancedGeminiToolsModal,
  }))
);
const PlusBenefitsModal = lazy(() =>
  import('./components/PlusBenefitsModal').then((m) => ({
    default: m.PlusBenefitsModal,
  }))
);
const ApexTutorialModal = lazy(() =>
  import('./components/ApexTutorialModal').then((m) => ({
    default: m.ApexTutorialModal,
  }))
);
const OfflineHubModal = lazy(() =>
  import('./components/OfflineHubModal').then((m) => ({
    default: m.OfflineHubModal,
  }))
);
const GamePilotModal = lazy(() =>
  import('./components/GamePilotModal').then((m) => ({
    default: m.GamePilotModal,
  }))
);
import type { TutorialLaunchTarget } from './components/ApexTutorialModal';
import { applyCustomAccentTheme, resolveChatWallpaperStyle } from './lib/themeCustomizer';
import { HeaderOverflowMenu } from './components/HeaderOverflowMenu';
import { ShootingStarLoadingScreen } from './components/ShootingStarLoadingScreen';
import type {
  CommunityCatalogResponse,
  CommunityPlugin,
  CustomAssistant,
} from './types/community';
import type { HubTab } from './components/CommunityHubModal';
import type { MultiplayerTab } from './components/MultiplayerHubModal';
import { fetchCommunityCatalog, fetchSharedAssistant } from './lib/communityClient';
import {
  fetchSocialProfileApi,
  registerReferralCodeApi,
  sendPresenceHeartbeatApi,
  type SocialProfilePayload,
} from './lib/aiClient';
import { generateOfflineAiResponse } from './lib/offlineEngine';
import {
  clearPrivateOfflineVault,
  enqueueOfflineSyncAction,
  getOfflineSyncStatusSnapshot,
  listOfflineDrafts,
  loadConversationsFromOfflineVault,
  loadMessagesFromOfflineVault,
  processOfflineSyncQueue,
  saveConversationsToOfflineVault,
  saveMessagesToOfflineVault,
  saveOfflineDraft,
  subscribeOfflineVault,
} from './lib/offlineVault';
import {
  playUiSound,
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
} from './lib/soundEffects';
import {
  ensureUnlockedAmbientTrackForTier,
  getAmbientMusicState,
  startAmbientMusic,
} from './lib/ambientMusic';
import {
  showLocalDeviceNotification,
  syncExistingPushSubscription,
  triggerServerAiReadyPushApi,
} from './lib/pushNotifications';
import { createPublicConversationShare } from './lib/shareService';
import type { ChatMapsPlace } from './types/apex';

function extractMapsIntentQuery(promptText: string, forceMaps: boolean): string | null {
  const cleaned = promptText.trim();
  if (cleaned.length < 3) return null;
  if (forceMaps) {
    return cleaned.replace(/^show on google maps:\s*/i, '').replace(/^\/map\s*/i, '').trim() || cleaned;
  }
  const explicitPrefix = /^(?:\/map\b|show on google maps:|google maps:?|find on map:?)/i;
  if (explicitPrefix.test(cleaned)) {
    return cleaned.replace(explicitPrefix, '').trim() || cleaned;
  }
  const mapsIntentRegex =
    /\b(near me|nearby|directions to|route (?:from|to)|how to reach|how far is|distance (?:from|between)|map of|on google maps|restaurants? in|cafes? in|hotels? in|hospitals? in|malls? in|places to visit in|tourist (?:spots|places) in|airports? in|metro stations? (?:near|in)|locate\b|where is .+\b(?:located|situated|in)\b)/i;
  if (mapsIntentRegex.test(cleaned)) {
    return cleaned.slice(0, 140);
  }
  return null;
}

function extractShareIdFromPathname(pathname: string): string | null {
  const m = pathname.match(/^\/share\/([a-zA-Z0-9_-]{6,64})\/?$/);
  return m ? m[1] : null;
}

const PROMPT_CATEGORY_STORAGE_KEY = 'apexnova_prompt_categories_v1';

function loadPromptCategoryMap(): Record<string, PromptCategory> {
  try {
    const raw = localStorage.getItem(PROMPT_CATEGORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PromptCategory>) : {};
  } catch {
    return {};
  }
}

function savePromptCategoryEntry(promptId: string, category: PromptCategory): void {
  try {
    const map = loadPromptCategoryMap();
    map[promptId] = category;
    localStorage.setItem(PROMPT_CATEGORY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

function extractVisualImageQueries(promptText: string, activeMode: AIModeId): string[] {
  const text = promptText.trim();
  if (text.length < 6) return [];
  // Never fetch decorative web photos for pure code/debugging/math-only prompts unless user asks for images
  const explicitlyAsksImages =
    /\b(images?|photos?|pictures?|pics|visuals?|show me what .* looks like|with photos|with images)\b/i.test(
      text
    );
  const isPureCode =
    activeMode === 'coding' ||
    /\b(typescript|javascript|python|sql|regex|stack trace|npm|compile|docker|api endpoint|refactor|debug|function\s*\()\b/i.test(
      text
    );
  if (isPureCode && !explicitlyAsksImages) return [];

  const visualTopicRegex =
    /\b(meal|diet|breakfast|lunch|dinner|snack|recipe|food|dish|cuisine|paratha|pulao|biryani|pasta|pizza|salad|smoothie|fruit|milk|travel|itinerary|trip|city|country|landmark|monument|beach|mountain|temple|museum|animal|bird|dog|cat|wildlife|plant|flower|tree|planet|galaxy|nebula|solar system|dinosaur|car|supercar|motorcycle|aircraft|architecture|building|bridge|workout|exercise|yoga|pose|painting|sculpture|instrument|flag|map|history|egypt|rome|japan|paris|london|india)\b/i;

  if (!explicitlyAsksImages && !visualTopicRegex.test(text)) {
    return [];
  }

  // Strip common prompt filler words to build clean Wikimedia search queries
  const cleaned = text
    .replace(
      /\b(please|give me|show me|create|make|write|explain|suggest|plan|for|about|with|images?|photos?|pictures?|a|an|the|my|me|some|good|best|top|ideas?|list|of|and|or|to|in|on|how|what|is|are)\b/gi,
      ' '
    )
    .replace(/[^a-zA-Z0-9,\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const segments = cleaned
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3)
    .slice(0, 3);

  if (segments.length > 0) {
    return segments.map((s) => s.slice(0, 48));
  }
  const fallback = text.replace(/[^a-zA-Z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
  return fallback.length >= 3 ? [fallback] : [];
}

const TIER_ORDER: Record<EntitlementTier, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  pro: 3,
  ultra: 4,
  sovereign: 5,
  founder: 6,
};

const MODEL_CATEGORY_META: Array<{
  id: NonNullable<ModelDefinition['category']>;
  label: string;
}> = [
  { id: 'pinnacle', label: 'Pinnacle Exclusives · ApexNova Max & Max 2' },
  { id: 'core', label: 'Core Fast Engines' },
  { id: 'builder', label: 'Website, Game & Code Builders' },
  { id: 'reasoning', label: 'Reasoning, Research & Specialists' },
  { id: 'early_access', label: 'Day-0 Early Access · Tier 5 Sovereign' },
  { id: 'external', label: 'External Providers (OpenAI)' },
];

const FALLBACK_MODELS: ModelDefinition[] = [
  {
    id: 'apexnova-turbo',
    provider: 'apexnova',
    label: 'ApexNova Turbo 3.1',
    shortLabel: 'ApexNova Turbo',
    description: 'Ultra-fast streaming for everyday answers, vision, PDFs & quick tasks.',
    capabilities: ['Ultra Fast', 'Web Search', 'Vision & PDF', 'Multilingual'],
    tier: 'free',
    category: 'core',
    minTier: 'free',
    speedLabel: '~0.6s',
    available: true,
  },
  {
    id: 'apexnova-web-builder',
    provider: 'apexnova',
    label: 'ApexNova WebForge Studio',
    shortLabel: 'ApexNova WebForge',
    description: 'Builds complete, live-previewable HTML/CSS/JS websites & apps you can download.',
    capabilities: ['Live Preview', 'Website Builder', '1-Click Download'],
    tier: 'free',
    category: 'builder',
    minTier: 'free',
    speedLabel: '~1.2s',
    available: true,
  },
  {
    id: 'apexnova-4-reasoning',
    provider: 'apexnova',
    label: 'ApexNova 4 Reasoning',
    shortLabel: 'ApexNova 4 Reasoning',
    description: 'Deep multi-step reasoning for hard math, science, logic & strategy.',
    capabilities: ['Deep Thinking', 'Math & Logic', 'Web Search'],
    tier: 'free',
    category: 'reasoning',
    minTier: 'free',
    speedLabel: '~1.6s',
    available: true,
  },
  {
    id: 'apexnova-omega-preview',
    provider: 'apexnova',
    label: 'ApexNova Omega Preview (Early Access)',
    shortLabel: 'ApexNova Omega',
    description: 'Day-0 flagship preview blending deep reasoning, live web & full-stack creation.',
    capabilities: ['Day-0 Preview', 'Deep Thinking', 'Live Web', 'Full-Stack'],
    tier: 'paid',
    category: 'early_access',
    minTier: 'sovereign',
    earlyAccess: true,
    speedLabel: 'Flagship',
    available: true,
  },
];

function chooseSmartModel(params: {
  prompt: string;
  mode: AIModeId;
  currentModelId: string;
  models: ModelDefinition[];
  canAccess: (m: ModelDefinition) => boolean;
}): { modelId: string; reason: string | null } {
  const { prompt, mode, currentModelId, models, canAccess } = params;
  const lower = prompt.toLowerCase();
  const findUnlocked = (id: string) => {
    const found = models.find((m) => m.id === id);
    return found && canAccess(found) ? found : null;
  };

  const isFlagshipOrSpecialist =
    currentModelId === 'apexnova/max-2' ||
    currentModelId === 'apexnova-max-2' ||
    currentModelId === 'apexnova/max' ||
    currentModelId === 'apexnova-max' ||
    currentModelId === 'apexnova-omega-preview' ||
    currentModelId === 'apexnova-code-titan' ||
    currentModelId === 'apexnova-game-architect';

  // Playable browser game creation — keep Max 2 / Max / Game Studio, otherwise route to ApexNova Game Studio
  if (
    /\b(game|arcade|shooter|platformer|tetris|snake|pong|chess|racing|rpg|roguelike|puzzle|flappy|breakout|invaders|pacman|2048|runner|clicker|tower defense|playable|mario|space shooter|car game|zombie|dodge|asteroids|dungeon|fighting game)\b/i.test(
      lower
    ) &&
    /\b(make|build|create|code|write|design|generate|give me|play|develop|program)\b/i.test(lower)
  ) {
    if (
      currentModelId === 'apexnova/max-2' ||
      currentModelId === 'apexnova-max-2' ||
      currentModelId === 'apexnova/max' ||
      currentModelId === 'apexnova-max' ||
      currentModelId === 'apexnova-game-architect'
    ) {
      return { modelId: currentModelId, reason: null };
    }
    const gameArchitect = findUnlocked('apexnova-game-architect') || findUnlocked('apexnova-code-titan');
    if (gameArchitect && gameArchitect.id !== currentModelId) {
      return { modelId: gameArchitect.id, reason: 'AAA Game Studio engine routed' };
    }
  }

  // Never downgrade a user who explicitly selected a pinnacle or specialist flagship model
  if (isFlagshipOrSpecialist) {
    return { modelId: currentModelId, reason: null };
  }

  // Website / interactive app building
  if (
    mode === 'coding' ||
    /\b(build|create|make|design)\b.{0,30}\b(website|landing page|portfolio|web app|calculator|dashboard|html)\b/i.test(
      lower
    )
  ) {
    const webBuilder = findUnlocked('apexnova-web-builder');
    if (webBuilder && webBuilder.id !== currentModelId) {
      return { modelId: webBuilder.id, reason: 'Website & app builder detected' };
    }
  }

  // Deep code debugging / architecture / algorithms
  if (
    /\b(debug|refactor|typescript|python|sql|regex|algorithm|stack trace|bug|api endpoint|docker)\b/i.test(
      lower
    )
  ) {
    const codeTitan = findUnlocked('apexnova-code-titan') || findUnlocked('apexnova-web-builder');
    if (codeTitan && codeTitan.id !== currentModelId) {
      return { modelId: codeTitan.id, reason: 'Code specialist routed' };
    }
  }

  // Live current-events / news / comparison research
  if (
    mode === 'research' ||
    /\b(latest|today|2025|2026|current price|news|sources|citations|compare .* vs )\b/i.test(lower)
  ) {
    const researcher = findUnlocked('apexnova-deep-research');
    if (researcher && researcher.id !== currentModelId) {
      return { modelId: researcher.id, reason: 'Live research engine routed' };
    }
  }

  // Heavy math / logic / proofs / multi-step strategy
  if (
    mode === 'thinking' ||
    prompt.length > 340 ||
    /\b(prove|theorem|derive|calculus|probability|system design|trade-?offs|step by step)\b/i.test(
      lower
    )
  ) {
    const reasoner = findUnlocked('apexnova-4-reasoning');
    if (reasoner && reasoner.id !== currentModelId) {
      return { modelId: reasoner.id, reason: 'Deep reasoning engine routed' };
    }
  }

  return { modelId: currentModelId, reason: null };
}

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Providers & models from server
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [models, setModels] = useState<ModelDefinition[]>(FALLBACK_MODELS);

  // Core workspace state
  const [settings, setSettings] = useState<UserSettings>(() => loadLocalSettings());
  const [projects, setProjects] = useState<Project[]>(() => loadLocalProjects());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadLocalConversations());
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadLocalMemories());
  const [prompts, setPrompts] = useState<SavedPrompt[]>(() => loadLocalPrompts());
  const [plannerTasks, setPlannerTasks] = useState<PlannerTask[]>(() => loadLocalPlannerTasks());
  const [localTerms, setLocalTerms] = useState<{ version: string; acceptedAt: number } | null>(() =>
    loadLocalTermsAccepted()
  );
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItem[]>([]);
  const [shopConfig, setShopConfig] = useState<ShopConfig>(DEFAULT_SHOP_CONFIG);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([]);
  const [userEntitlement, setUserEntitlement] = useState<UserEntitlement | null>(null);
  const [playEntitlement, setPlayEntitlement] = useState<VerifiedPlayEntitlement | null>(null);
  const [serverSubscription, setServerSubscription] = useState<EffectiveServerSubscription | null>(
    null
  );
  const [allEntitlements, setAllEntitlements] = useState<UserEntitlement[]>([]);

  // Active conversation state
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<AIModeId>(() => loadLocalSettings().defaultMode);
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>(() => {
    const saved = loadLocalSettings();
    if (saved.preferredProvider === 'openrouter' || saved.preferredProvider === 'apexnova' || saved.preferredProvider === 'openai') {
      return saved.preferredProvider;
    }
    return 'openrouter';
  });
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const saved = loadLocalSettings();
    const normalizeMaxAlias = (id: string) =>
      id === 'apexnova-max-2' ? 'apexnova/max-2' : id === 'apexnova-max' ? 'apexnova/max' : id;
    if (saved.defaultModel && saved.defaultModel !== 'gemini-3.1-flash-lite' && saved.defaultModel !== 'gemini-4-hydrogen') {
      return normalizeMaxAlias(saved.defaultModel);
    }
    if (saved.preferredOpenRouterModel) {
      return normalizeMaxAlias(saved.preferredOpenRouterModel);
    }
    return 'openrouter/auto';
  });
  const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(false);

  // Composer & streaming state
  const [composerText, setComposerText] = useState('');
  const [attachments, setAttachments] = useState<AttachmentPayload[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isStreamingRef = useRef(false);

  // Engagement & Experience Engine state
  const [welcomeDeckId, setWelcomeDeckId] = useState<keyof typeof WELCOME_PROMPT_DECKS>('websites');
  const [modelSearch, setModelSearch] = useState('');
  const [activityStats, setActivityStats] = useState(() => loadLocalActivityStats());
  const [experiencePrefs, setExperiencePrefs] = useState<ExperiencePreferences>(() =>
    loadExperiencePrefs('guest')
  );
  const [savedAnswers, setSavedAnswers] = useState<SavedAnswer[]>(() => loadSavedAnswers('guest'));
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocRecord[]>(() =>
    loadUploadedDocs('guest')
  );
  const [projectMetaMap, setProjectMetaMap] = useState<Record<string, ProjectExtraMeta>>(() =>
    loadProjectMetaMap('guest')
  );
  const [fileTriggerSignal, setFileTriggerSignal] = useState(0);
  const [focusTriggerSignal, setFocusTriggerSignal] = useState(0);
  const [discoverFilter, setDiscoverFilter] = useState<string>('All');
  const [discoverCustomizeOpen, setDiscoverCustomizeOpen] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // UI modals & drawers
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [communityHubOpen, setCommunityHubOpen] = useState(false);
  const [communityHubInitialTab, setCommunityHubInitialTab] = useState<HubTab>('plugins');
  const [communityCatalog, setCommunityCatalog] = useState<CommunityCatalogResponse | null>(null);
  const [activeAssistant, setActiveAssistant] = useState<CustomAssistant | null>(null);
  const [headerRenamingTitle, setHeaderRenamingTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState('');
  const [visualStudioOpen, setVisualStudioOpen] = useState(false);
  const [visualStudioInitialTab, setVisualStudioInitialTab] = useState<CreateStudioTab>('visual');
  const [googleWorkspaceOpen, setGoogleWorkspaceOpen] = useState(false);
  const [ownerTwoFactorToken, setOwnerTwoFactorToken] = useState<string | null>(null);
  const [ownerTwoFactorStatus, setOwnerTwoFactorStatus] = useState<OwnerTwoFactorStatus | null>(null);
  const [ownerTwoFactorOpen, setOwnerTwoFactorOpen] = useState(false);
  const [ownerTwoFactorMode, setOwnerTwoFactorMode] = useState<'manage' | 'challenge'>('manage');
  const [engagement, setEngagement] = useState<EngagementState>(() => loadEngagementState('guest'));
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialPrompt, setStudioInitialPrompt] = useState('');
  const [studioExternalFiles, setStudioExternalFiles] = useState<{
    nonce: number;
    files: StudioFile[];
    projectName?: string;
  } | null>(null);
  const [gitHubConfig, setGitHubConfig] = useState<GitHubSyncConfig | null>(() =>
    loadGitHubSyncConfig('guest')
  );
  const [gitHubPushHistory, setGitHubPushHistory] = useState<GitHubPushRecord[]>(() =>
    loadGitHubPushHistory('guest')
  );
  const [gitHubModalOpen, setGitHubModalOpen] = useState(false);
  const [gitHubModalFiles, setGitHubModalFiles] = useState<StudioFile[]>([]);
  const [gitHubModalSource, setGitHubModalSource] = useState<'studio' | 'chat'>('studio');
  const [gitHubDefaultCommitMsg, setGitHubDefaultCommitMsg] = useState('');
  const [checkInDismissed, setCheckInDismissed] = useState(false);
  const [researchOpen, setResearchOpen] = useState(false);
  const [productivityOpen, setProductivityOpen] = useState(false);
  const [trustCentreOpen, setTrustCentreOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('answers');
  const [learningOpen, setLearningOpen] = useState(false);
  const [learningInitialTopic, setLearningInitialTopic] = useState('');
  const [shopOpen, setShopOpen] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<'store' | 'compare' | 'plan'>('store');
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => loadUserProfile('guest'));
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileIsOnboarding, setProfileIsOnboarding] = useState(false);
  const [userTrial, setUserTrial] = useState<UserTrialRecord | null>(() => loadUserTrial('guest'));
  const [safetyStats, setSafetyStats] = useState<SafetyObservabilityStats>(() =>
    loadSafetyStats('guest')
  );
  const [messageRatings, setMessageRatings] = useState<Record<string, 'up' | 'down'>>({});
  const [freeHomeBannerDismissed, setFreeHomeBannerDismissed] = useState(false);
  const onboardedUidRef = useRef<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    'general' | 'memory' | 'models' | 'voice' | 'financials'
  >('general');
  const [multiplayerHubOpen, setMultiplayerHubOpen] = useState(false);
  const [shootingStar3DOpen, setShootingStar3DOpen] = useState(false);
  const [mediaStudioOpen, setMediaStudioOpen] = useState(false);
  const [mediaStudioTab, setMediaStudioTab] = useState<'image' | 'video'>('image');
  const [mediaStudioInitialPrompt, setMediaStudioInitialPrompt] = useState('');
  const [goalWorkflowOpen, setGoalWorkflowOpen] = useState(false);
  const [goalWorkflowTab, setGoalWorkflowTab] = useState<'goal' | 'multi'>('goal');
  const [goalWorkflowInitialPrompt, setGoalWorkflowInitialPrompt] = useState('');
  const [multiplayerInitialTab, setMultiplayerInitialTab] = useState<MultiplayerTab>('servers');
  const [pendingJoinServerCode, setPendingJoinServerCode] = useState<string | null>(null);
  const [pendingOpenServerId, setPendingOpenServerId] = useState<string | null>(null);
  const [pendingAutoAnswerCallMode, setPendingAutoAnswerCallMode] = useState<'audio' | 'video' | null>(null);
  const [mapsExplorerOpen, setMapsExplorerOpen] = useState(false);
  const [chatMapsEnabled, setChatMapsEnabled] = useState(false);
  const [globalIncomingCall, setGlobalIncomingCall] = useState<{
    serverId: string;
    callerName: string;
    mode: 'audio' | 'video';
  } | null>(null);
  const [globalAnnouncementAlert, setGlobalAnnouncementAlert] = useState<{
    title: string;
    body: string;
    tag?: string;
  } | null>(null);
  const [globalMessageAlert, setGlobalMessageAlert] = useState<{
    serverId: string;
    senderName: string;
    preview: string;
  } | null>(null);
  const [aiReadyBanner, setAiReadyBanner] = useState<{
    title: string;
    preview: string;
  } | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [activeIdToken, setActiveIdToken] = useState<string | null>(null);
  const [authTermsOpen, setAuthTermsOpen] = useState(false);
  const [authTermsMode, setAuthTermsMode] = useState<'signin' | 'terms'>('signin');
  const [exploreTab, setExploreTab] = useState<'quick' | 'studios' | 'discover'>('quick');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [commandCenterOpen, setCommandCenterOpen] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [waitingArcadeOpen, setWaitingArcadeOpen] = useState(false);
  const [arcadeInitialGame, setArcadeInitialGame] = useState<'blaster' | 'runner' | 'snake' | '2048' | 'shooting3d'>('blaster');
  const [permissionsHubOpen, setPermissionsHubOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [conversationalVoiceOpen, setConversationalVoiceOpen] = useState(false);
  const [voiceSessions, setVoiceSessions] = useState<VoiceSessionArchiveItem[]>(() =>
    loadVoiceSessions('guest')
  );
  const [voiceResumeSessionId, setVoiceResumeSessionId] = useState<string | null>(null);
  const [voiceResumeTurns, setVoiceResumeTurns] = useState<VoiceExchangeTurn[]>([]);
  const [councilOpen, setCouncilOpen] = useState(false);
  const [councilInitialPrompt, setCouncilInitialPrompt] = useState('');
  const [playComplianceOpen, setPlayComplianceOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [geminiLabOpen, setGeminiLabOpen] = useState(false);
  const [geminiLabTab, setGeminiLabTab] = useState<
    'nano_banana' | 'genie4' | 'deep_research' | 'decisions' | 'embeddings'
  >('nano_banana');
  const [plusBenefitsOpen, setPlusBenefitsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [copyingSummary, setCopyingSummary] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [chatSearchActiveIdx, setChatSearchActiveIdx] = useState(0);
  const chatSearchInputRef = useRef<HTMLInputElement>(null);
  const welcomeScrollRef = useRef<HTMLElement>(null);
  const [notificationsGranted, setNotificationsGranted] = useState(false);
  const [showPermissionsBanner, setShowPermissionsBanner] = useState(false);
  const [studioBuildStatus, setStudioBuildStatus] = useState<{
    busy: boolean;
    label: string;
    progress: number;
    logs: StudioBuildLogEntry[];
    completedNotice: string | null;
  }>({ busy: false, label: '', progress: 0, logs: [], completedNotice: null });
  const [chatCompletedNotice, setChatCompletedNotice] = useState<string | null>(null);
  const prevStreamingRef = useRef(false);
  const [route, setRoute] = useState<WebsiteRoute>(() =>
    normalizeWebsiteRoute(typeof window !== 'undefined' ? window.location.pathname : '/')
  );
  const [sharedRouteId, setSharedRouteId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractShareIdFromPathname(window.location.pathname) : null
  );
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const headerMoreRef = useRef<HTMLDivElement>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [manualOfflineMode, setManualOfflineMode] = useState(false);
  const effectiveOffline = isOffline || manualOfflineMode;
  const [offlineHubOpen, setOfflineHubOpen] = useState(false);
  const [gamePilotOpen, setGamePilotOpen] = useState(false);
  const [offlinePendingCount, setOfflinePendingCount] = useState(0);
  const lastDraftConvRef = useRef<string | null>(null);
  const [novaTubeLauncherOpen, setNovaTubeLauncherOpen] = useState(false);
  const [novaTubeUrlCopied, setNovaTubeUrlCopied] = useState(false);
  const [creatorHubOpen, setCreatorHubOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? extractVideoRouteFromPathname(window.location.pathname).isVideoHub : false
  );
  const [creatorWatchId, setCreatorWatchId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractVideoRouteFromPathname(window.location.pathname).videoId : null
  );
  const [creatorChannelHandle, setCreatorChannelHandle] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractVideoRouteFromPathname(window.location.pathname).channelHandle : null
  );
  const [creatorInitialTab, setCreatorInitialTab] = useState<StudioTab | null>(() =>
    typeof window !== 'undefined' ? extractVideoRouteFromPathname(window.location.pathname).tab : null
  );
  const [creatorActiveUrlTab, setCreatorActiveUrlTab] = useState<StudioTab>(() =>
    (typeof window !== 'undefined' ? extractVideoRouteFromPathname(window.location.pathname).tab : null) || 'discover'
  );
  const [creatorActiveUrlChannel, setCreatorActiveUrlChannel] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractVideoRouteFromPathname(window.location.pathname).channelHandle : null
  );
  const [socialProfile, setSocialProfile] = useState<SocialProfilePayload | null>(null);
  const [usernameModalOpen, setUsernameModalOpen] = useState(false);
  const promptedUsernameUidRef = useRef<string | null>(null);

  // BYOK Personal Gemini API Key & Server-Enforced 5/day Guest Mode
  const [aiAccessMode, setAiAccessMode] = useState<AiAccessMode>(() => resolveInitialAccessMode());
  const [personalKeyMasked, setPersonalKeyMasked] = useState<string>(() =>
    maskPersonalApiKey(getActivePersonalKey())
  );
  const [personalKeyRemembered, setPersonalKeyRemembered] = useState<boolean>(() =>
    isPersonalKeyRemembered()
  );
  const [guestQuota, setGuestQuota] = useState<GuestQuotaInfo | null>(null);
  const [loadingGuestQuota, setLoadingGuestQuota] = useState(false);
  const [guestReminderText, setGuestReminderText] = useState<string | null>(null);
  const [guestLimitModalOpen, setGuestLimitModalOpen] = useState(false);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyModalStep, setKeyModalStep] = useState<ConnectKeyViewStep>('enter');
  const [keyModalChanging, setKeyModalChanging] = useState(false);

  // Google Play Store Compliance state (Delete My Data, Privacy Policy, Hidden Self-Test)
  const [deleteMyDataOpen, setDeleteMyDataOpen] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [dataDeletedBanner, setDataDeletedBanner] = useState(false);
  const [selfTestModalOpen, setSelfTestModalOpen] = useState(false);
  const [selfTestReport, setSelfTestReport] = useState<PlayStoreSelfTestReport | null>(null);
  const [selfTestRunning, setSelfTestRunning] = useState(false);

  // Founder Code unlock (persists online & offline via salted PBKDF2-SHA256 verifier) + OpenAI BYOK / shared Guest 5/day state
  const [founderCodeUnlocked, setFounderCodeUnlocked] = useState(() =>
    hasActiveOfflineFounderSession()
  );
  const [openaiAccessChoice, setOpenaiAccessChoice] = useState<OpenAIAccessChoice>(() =>
    getOpenAIAccessChoice()
  );
  const [openaiKeyMasked, setOpenaiKeyMasked] = useState<string>(() =>
    maskOpenAIApiKey(getActivePersonalOpenAIKey())
  );
  const [openaiKeyRemembered, setOpenaiKeyRemembered] = useState<boolean>(() =>
    isPersonalOpenAIKeyRemembered()
  );
  const [openaiKeyModalOpen, setOpenaiKeyModalOpen] = useState(false);
  const [openaiPendingModelId, setOpenaiPendingModelId] = useState<string | null>(null);

  // OpenRouter Primary Provider BYOK / Guest / Owner Private state + Clean Provider/Model Selector modal
  const [openrouterAccessChoice, setOpenrouterAccessChoice] = useState<OpenRouterAccessChoice>(() =>
    getOpenRouterAccessChoice()
  );
  const [openrouterKeyMasked, setOpenrouterKeyMasked] = useState<string>(() =>
    maskOpenRouterApiKey(getActivePersonalOpenRouterKey())
  );
  const [openrouterKeyRemembered, setOpenrouterKeyRemembered] = useState<boolean>(() =>
    isPersonalOpenRouterKeyRemembered()
  );
  const [openrouterKeyModalOpen, setOpenrouterKeyModalOpen] = useState(false);
  const [providerSelectorOpen, setProviderSelectorOpen] = useState(false);

  const isOpenAIModelId = useCallback(
    (modelId: string) =>
      modelId === 'gpt-4.1' ||
      modelId === 'gpt-4.1-mini' ||
      modelId === 'o3-mini' ||
      modelId === 'gpt-4o-mini',
    []
  );

  const isOpenRouterModelId = useCallback(
    (modelId: string) => modelId.includes('/'),
    []
  );

  const inferProviderForModel = useCallback(
    (modelId: string, preferred: AIProviderId): AIProviderId => {
      if (isOpenRouterModelId(modelId)) return 'openrouter';
      if (isOpenAIModelId(modelId)) return 'openai';
      if (modelId.startsWith('apexnova-') || modelId.startsWith('gemini-')) return 'apexnova';
      return preferred;
    },
    [isOpenAIModelId, isOpenRouterModelId]
  );

  const refreshGuestQuotaStatus = useCallback(
    async (tokenOverride?: string | null) => {
      setLoadingGuestQuota(true);
      try {
        const status = await fetchGuestQuotaStatus(
          tokenOverride !== undefined ? tokenOverride : activeIdToken
        );
        setGuestQuota(status);
        if (status.founderCodeUnlocked) {
          setFounderCodeUnlocked(true);
        }
        return status;
      } catch {
        const unavailableStatus: GuestQuotaInfo = {
          limit: 5,
          used: 5,
          remaining: 0,
          guestConfigured: false,
          unavailable: true,
          error:
            'Could not verify guest quota status right now. Connect your own Gemini API key to continue.',
        };
        setGuestQuota(unavailableStatus);
        return unavailableStatus;
      } finally {
        setLoadingGuestQuota(false);
      }
    },
    [activeIdToken]
  );

  useEffect(() => {
    if (route !== '/app') return;
    void refreshGuestQuotaStatus(activeIdToken);
  }, [route, activeIdToken, refreshGuestQuotaStatus]);

  // Automatic bidirectional sync of Gemini & OpenAI API keys with user's AES-256-GCM encrypted account vault
  // so users NEVER have to re-enter API keys after logging out, logging back in, or switching devices.
  useEffect(() => {
    if (!activeIdToken) return;
    let cancelled = false;

    const syncKeysWithVault = async () => {
      try {
        const vault = await fetchUserSavedApiKeys(activeIdToken);
        if (cancelled) return;

        const localOpenRouter = getActivePersonalOpenRouterKey();
        const localGemini = getActivePersonalKey();
        const localOpenAI = getActivePersonalOpenAIKey();
        const toUpload: { openrouterKey?: string; geminiKey?: string; openaiKey?: string } = {};

        if (vault.openrouterKey && !localOpenRouter) {
          const saved = savePersonalOpenRouterKey(vault.openrouterKey, true);
          setOpenrouterAccessChoice('personal_key');
          setOpenrouterKeyMasked(saved.maskedPreview);
          setOpenrouterKeyRemembered(true);
        } else if (localOpenRouter && localOpenRouter !== vault.openrouterKey) {
          toUpload.openrouterKey = localOpenRouter;
        }

        if (vault.geminiKey && !localGemini) {
          const saved = savePersonalKey(vault.geminiKey, true);
          setAiAccessMode('personal_key');
          setPersonalKeyMasked(saved.maskedPreview);
          setPersonalKeyRemembered(true);
        } else if (localGemini && localGemini !== vault.geminiKey) {
          toUpload.geminiKey = localGemini;
        }

        if (vault.openaiKey && !localOpenAI) {
          const saved = savePersonalOpenAIKey(vault.openaiKey, true);
          setOpenaiAccessChoice('personal_key');
          setOpenaiKeyMasked(saved.maskedPreview);
          setOpenaiKeyRemembered(true);
        } else if (localOpenAI && localOpenAI !== vault.openaiKey) {
          toUpload.openaiKey = localOpenAI;
        }

        if (toUpload.openrouterKey || toUpload.geminiKey || toUpload.openaiKey) {
          await saveUserApiKeysApi(activeIdToken, toUpload);
        }
      } catch {
        // Non-blocking vault sync
      }
    };

    void syncKeysWithVault();
    return () => {
      cancelled = true;
    };
  }, [activeIdToken]);

  const handleOpenAddOrChangeKeyModal = (
    step: ConnectKeyViewStep = 'enter',
    changing = aiAccessMode === 'personal_key'
  ) => {
    setKeyModalStep(step);
    setKeyModalChanging(changing);
    setKeyModalOpen(true);
  };

  const handlePersonalKeyConnected = (info: {
    storedInBrowser: boolean;
    maskedPreview: string;
  }) => {
    setAiAccessMode('personal_key');
    setPersonalKeyMasked(info.maskedPreview);
    setPersonalKeyRemembered(info.storedInBrowser);
    setKeyModalOpen(false);
    setGuestLimitModalOpen(false);
    setGuestReminderText(null);
    const activeGeminiKey = getActivePersonalKey();
    if (activeIdToken && activeGeminiKey && info.storedInBrowser) {
      void saveUserApiKeysApi(activeIdToken, { geminiKey: activeGeminiKey });
    }
    playUiSound('success');
    showToast('Using Your Gemini API Key — saved & remembered across sessions.');
  };

  const handleContinueAsGuest = async () => {
    setDataDeletedBanner(false);
    persistGuestAccessChoice();
    setAiAccessMode('guest');
    try {
      const latest = await refreshGuestQuotaStatus(activeIdToken);
      if (latest.remaining <= 0 && !latest.unavailable) {
        setGuestLimitModalOpen(true);
      }
    } catch {
      // Offline or unreachable backend: still let Guest Mode open cleanly without crashing
    }
  };

  const handleConfirmDeleteAllMyData = async () => {
    await wipeAllDeviceDataFrontendOnly();
    void clearPrivateOfflineVault();
    try {
      if (user) {
        await signOutUser();
      }
    } catch {
      // Continue cleanly even if offline or auth unavailable
    }
    setUser(null);
    setActiveIdToken(null);
    setOwnerTwoFactorStatus(null);
    setPersonalKeyMasked('');
    setPersonalKeyRemembered(false);
    setOpenaiKeyMasked('');
    setOpenaiKeyRemembered(false);
    setOpenaiAccessChoice('unset');
    clearPersonalOpenRouterKey();
    setOpenrouterKeyMasked('');
    setOpenrouterKeyRemembered(false);
    setOpenrouterAccessChoice('unset');
    setFounderCodeUnlocked(false);
    setGuestReminderText(null);
    setSettings(DEFAULT_USER_SETTINGS);
    setExperiencePrefs(loadExperiencePrefs('guest'));
    setUserProfile(null);
    setSocialProfile(null);
    setProjects([]);
    setProjectMetaMap({});
    setConversations([]);
    setActiveConversationId(null);
    setMessages([]);
    setMemories([]);
    setPrompts([]);
    setPlannerTasks([]);
    setSavedAnswers([]);
    setUploadedDocs([]);
    setGitHubConfig(null);
    setGitHubPushHistory([]);
    setComposerText('');
    setAttachments([]);
    setSettingsOpen(false);
    setHeaderMoreOpen(false);
    setDeleteMyDataOpen(false);
    setPrivacyPolicyOpen(false);
    setAiAccessMode('unset');
    setDataDeletedBanner(true);
    showToast(DATA_DELETED_SUCCESS_MESSAGE);
  };

  const handleRunPlayStoreSelfTest = async (openModalAfter = false) => {
    setSelfTestRunning(true);
    try {
      const report = await runPlayStoreSelfTest({
        hasGuestEntryHandler: true,
        hasDeleteDataHandler: true,
      });
      setSelfTestReport(report);
      console.info(
        `[APEXNOVA:PlayStoreSelfTest] ${report.verdict} (${
          report.tests.filter((t) => t.passed).length
        }/${report.tests.length} PASS)`,
        report.tests.map((t) => `Test ${t.id}: ${t.passed ? 'PASS' : 'FAIL'} — ${t.name}`)
      );
      if (openModalAfter) {
        setSelfTestModalOpen(true);
      }
    } finally {
      setSelfTestRunning(false);
    }
  };

  const handleRemovePersonalKey = () => {
    clearPersonalKey({ resetAccessMode: true });
    setPersonalKeyMasked('');
    setPersonalKeyRemembered(false);
    setAiAccessMode('unset');
    setGuestReminderText(null);
    setSettingsOpen(false);
    if (activeIdToken) {
      void deleteUserApiKeyApi(activeIdToken, 'gemini');
    }
    showToast('Your personal Gemini API key has been removed.');
  };

  const handleFounderCodeUnlocked = async () => {
    setFounderCodeUnlocked(true);
    persistGuestAccessChoice();
    setAiAccessMode('guest');
    setKeyModalOpen(false);
    setGuestLimitModalOpen(false);
    setGuestReminderText(null);
    if (!effectiveOffline) {
      await refreshGuestQuotaStatus(activeIdToken).catch(() => undefined);
    }
    playUiSound('success');
    showToast(
      effectiveOffline
        ? 'Founder Mode unlocked offline — Sovereign Edge AI active with zero internet.'
        : 'Founder Mode unlocked — server Gemini & OpenAI keys active (online & offline ready).'
    );
  };

  const handleOpenAIKeyConnected = (info: {
    storedInBrowser: boolean;
    maskedPreview: string;
  }) => {
    setOpenaiAccessChoice('personal_key');
    setOpenaiKeyMasked(info.maskedPreview);
    setOpenaiKeyRemembered(info.storedInBrowser);
    setOpenaiKeyModalOpen(false);
    const activeOpenAIKey = getActivePersonalOpenAIKey();
    if (activeIdToken && activeOpenAIKey && info.storedInBrowser) {
      void saveUserApiKeysApi(activeIdToken, { openaiKey: activeOpenAIKey });
    }
    if (openaiPendingModelId) {
      setSelectedModel(openaiPendingModelId);
      setOpenaiPendingModelId(null);
    }
    playUiSound('success');
    showToast('Using Your OpenAI API Key — saved & remembered across sessions.');
  };

  const handleContinueOpenAIAsGuest = () => {
    setOpenaiAccessChoice('guest');
    setOpenaiKeyModalOpen(false);
    if (openaiPendingModelId) {
      setSelectedModel(openaiPendingModelId);
      setOpenaiPendingModelId(null);
    }
    showToast('OpenAI Guest Mode enabled (shares your 5 daily guest questions).');
  };

  const handleRemoveOpenAIKey = () => {
    clearPersonalOpenAIKey();
    setOpenaiKeyMasked('');
    setOpenaiKeyRemembered(false);
    setOpenaiAccessChoice('unset');
    if (activeIdToken) {
      void deleteUserApiKeyApi(activeIdToken, 'openai');
    }
    showToast('Your personal OpenAI API key has been removed.');
  };

  const handleOpenRouterKeyConnected = (info: {
    rawKey: string;
    storedInBrowser: boolean;
    maskedPreview: string;
  }) => {
    setOpenrouterAccessChoice('personal_key');
    setOpenrouterKeyMasked(info.maskedPreview);
    setOpenrouterKeyRemembered(info.storedInBrowser);
    setOpenrouterKeyModalOpen(false);
    if (activeIdToken && info.rawKey && info.storedInBrowser) {
      void saveUserApiKeysApi(activeIdToken, { openrouterKey: info.rawKey });
    }
    playUiSound('success');
    showToast('Using Your OpenRouter API Key — connected & remembered across sessions.');
  };

  const handleContinueOpenRouterAsGuest = () => {
    setOpenrouterAccessChoice('guest');
    setOpenrouterKeyModalOpen(false);
    showToast('OpenRouter Guest Mode enabled.');
  };

  const handleRemoveOpenRouterKey = () => {
    clearPersonalOpenRouterKey();
    setOpenrouterKeyMasked('');
    setOpenrouterKeyRemembered(false);
    setOpenrouterAccessChoice('unset');
    if (activeIdToken) {
      void deleteUserApiKeyApi(activeIdToken, 'openrouter');
    }
    showToast('Your personal OpenRouter API key has been disconnected.');
  };

  // Google Maps Platform Tier 1 Quota Defense listener
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Capture ?ref=CODE, ?joinServer=CODE, ?watch=ID, and ?channel=HANDLE invite/share URL parameters
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref')?.trim();
      const joinSrv = params.get('joinServer')?.trim();
      const watchId = params.get('watch')?.trim();
      const channelHandle = params.get('channel')?.trim();
      const launchTarget = params.get('launch')?.trim();
      if (ref) {
        sessionStorage.setItem('apexnova_pending_ref', ref.toUpperCase());
      }
      if (joinSrv) {
        setPendingJoinServerCode(joinSrv.toUpperCase());
        setMultiplayerInitialTab('servers');
        setMultiplayerHubOpen(true);
        setRoute('/app');
      }
      if (watchId || channelHandle) {
        if (watchId) setCreatorWatchId(watchId);
        if (channelHandle) setCreatorChannelHandle(channelHandle);
        setCreatorHubOpen(true);
        setRoute('/app');
      }
      if (launchTarget === 'gamepilot') {
        setGamePilotOpen(true);
        setRoute('/app');
      }
      if (ref || joinSrv || watchId || channelHandle || launchTarget) {
        params.delete('ref');
        params.delete('joinServer');
        params.delete('watch');
        params.delete('channel');
        params.delete('launch');
        const cleanQuery = params.toString();
        const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  // Keep fresh Firebase ID token + auto-apply pending referral + social @username sync + verified 30s online heartbeat
  useEffect(() => {
    if (!user) {
      setActiveIdToken(null);
      setSocialProfile(null);
      promptedUsernameUidRef.current = null;
      return;
    }
    let cancelled = false;
    const displayName = userProfile?.preferredName || user.displayName || user.email?.split('@')[0] || 'APEXNOVA Explorer';

    const syncTokenAndPresence = async () => {
      try {
        const token = await user.getIdToken();
        if (cancelled) return;
        setActiveIdToken(token);

        const pendingRef = sessionStorage.getItem('apexnova_pending_ref');
        if (pendingRef) {
          sessionStorage.removeItem('apexnova_pending_ref');
          await registerReferralCodeApi({
            idToken: token,
            displayName,
            referralCode: pendingRef,
          }).catch(() => undefined);
        }

        if (promptedUsernameUidRef.current !== user.uid) {
          const prof = await fetchSocialProfileApi(token, displayName).catch(() => null);
          if (!cancelled && prof) {
            setSocialProfile(prof);
            promptedUsernameUidRef.current = user.uid;
            if (prof.needsUsernameSetup) {
              setUsernameModalOpen(true);
            }
          }
        }

        if (document.visibilityState === 'visible') {
          await sendPresenceHeartbeatApi(token, displayName).catch(() => undefined);
        }
      } catch {
        // non-fatal
      }
    };

    void syncTokenAndPresence();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncTokenAndPresence();
      }
    }, 30_000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [user, userProfile?.preferredName]);
  const swCachedMessagesRef = useRef<Record<string, ChatMessage[]>>({});
  const [hasVisitedApp, setHasVisitedApp] = useState<boolean>(
    () => normalizeWebsiteRoute(typeof window !== 'undefined' ? window.location.pathname : '/') === '/app'
  );
  // Show progressive 0% -> 100% app loading screen with website AI highlights on startup
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [audioSnap, setAudioSnap] = useState<AudioPlaybackSnapshot>(() => getAudioPlaybackSnapshot());

  useEffect(() => {
    return subscribeAudioPlayback(setAudioSnap);
  }, []);

  // Auto-sync existing Web Push phone notification subscription whenever user signs in
  useEffect(() => {
    if (!activeIdToken) return;
    void syncExistingPushSubscription(activeIdToken);
  }, [activeIdToken]);

  // Handle deep-links from Phone Push Notifications (URL params + Service Worker postMessage)
  useEffect(() => {
    const applyNotificationNavigation = (params: {
      openServer?: string | null;
      answerCall?: boolean;
      callMode?: string | null;
      openHub?: string | null;
    }) => {
      if (params.openServer) {
        setPendingOpenServerId(params.openServer);
        if (params.answerCall) {
          setPendingAutoAnswerCallMode(params.callMode === 'video' ? 'video' : 'audio');
        }
        setMultiplayerInitialTab('servers');
        setMultiplayerHubOpen(true);
      } else if (params.openHub === 'announcements') {
        setMultiplayerInitialTab('announcements');
        setMultiplayerHubOpen(true);
      }
    };

    try {
      const sp = new URLSearchParams(window.location.search);
      const openServer = sp.get('openServer');
      const answerCall = sp.get('answerCall') === '1';
      const callMode = sp.get('callMode');
      const openHub = sp.get('openHub');
      if (openServer || openHub) {
        applyNotificationNavigation({ openServer, answerCall, callMode, openHub });
        sp.delete('openServer');
        sp.delete('answerCall');
        sp.delete('callMode');
        sp.delete('openHub');
        const nextSearch = sp.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
      }
    } catch {
      // ignore invalid URL search
    }

    const onSwMessage = (ev: MessageEvent) => {
      const payload = ev.data;
      if (!payload || payload.type !== 'APEX_NOTIFICATION_CLICK') return;
      const notifData = (payload.data || {}) as Record<string, unknown>;
      stopIncomingCallRingtone();
      setGlobalIncomingCall(null);
      if (payload.action === 'decline') return;
      if (typeof notifData.serverId === 'string') {
        applyNotificationNavigation({
          openServer: notifData.serverId,
          answerCall: notifData.kind === 'call',
          callMode: typeof notifData.callMode === 'string' ? notifData.callMode : 'audio',
        });
      } else if (notifData.kind === 'announcement') {
        applyNotificationNavigation({ openHub: 'announcements' });
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      };
    }
  }, []);

  // Global live WebSocket listener while signed in: rings incoming calls, social messages & Founder broadcasts anywhere in the app!
  useEffect(() => {
    if (!activeIdToken || !user) return;
    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connectGlobalSocket = () => {
      if (closed) return;
      try {
        ws = new WebSocket(resolveWsUrl('/ws/multiplayer'));
      } catch {
        return;
      }

      ws.onopen = () => {
        const displayName =
          socialProfile?.displayName ||
          userProfile?.preferredName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'APEXNOVA Explorer';
        ws?.send(
          JSON.stringify({
            type: 'auth',
            idToken: activeIdToken,
            displayName,
          })
        );
      };

      ws.onmessage = (ev) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(ev.data));
        } catch {
          return;
        }

        if (data.type === 'call:ring') {
          const fromUid = String(data.fromUid || '');
          if (fromUid && fromUid === user.uid) return;
          const serverId = String(data.serverId || '');
          const callerName = String(data.callerName || 'APEXNOVA Friend');
          const callMode: 'audio' | 'video' = data.mode === 'video' ? 'video' : 'audio';
          if (!serverId) return;

          startIncomingCallRingtone();
          setGlobalIncomingCall({ serverId, callerName, mode: callMode });
          void showLocalDeviceNotification({
            title: `📞 Incoming ${callMode === 'video' ? 'Video' : 'Voice'} Call`,
            body: `${callerName} is calling you on ApexNova AI! Tap to answer.`,
            tag: `apex-call-${serverId}`,
            requireInteraction: true,
            url: `/?openServer=${encodeURIComponent(serverId)}&answerCall=1&callMode=${callMode}`,
          });
        } else if (data.type === 'social:message-notify') {
          const serverId = String(data.serverId || '');
          const senderName = String(data.senderName || 'Friend');
          const preview = String(data.preview || 'Sent you a message');
          if (!serverId) return;

          playUiSound('notify');
          setGlobalMessageAlert({ serverId, senderName, preview });
          window.setTimeout(() => {
            setGlobalMessageAlert((prev) => (prev && prev.serverId === serverId ? null : prev));
          }, 6500);

          if (document.hidden || !multiplayerHubOpen) {
            void showLocalDeviceNotification({
              title: `💬 ${senderName}`,
              body: preview,
              tag: `apex-msg-${serverId}`,
              url: `/?openServer=${encodeURIComponent(serverId)}`,
            });
          }
        } else if (data.type === 'announcement:new') {
          const ann = (data.announcement || {}) as Record<string, unknown>;
          const title = String(ann.title || 'New APEXNOVA Announcement');
          const body = String(ann.body || '');
          const tag = typeof ann.tag === 'string' ? ann.tag : 'Update';

          playUiSound('announcement');
          setGlobalAnnouncementAlert({ title, body, tag });
          void showLocalDeviceNotification({
            title: `📢 ${title}`,
            body: body.slice(0, 160) || 'Open ApexNova AI to read the latest update.',
            tag: `apex-ann-${String(ann.id || Date.now())}`,
            url: '/?openHub=announcements',
          });
        }
      };

      ws.onclose = () => {
        if (closed) return;
        reconnectTimer = window.setTimeout(connectGlobalSocket, 4500);
      };
    };

    connectGlobalSocket();
    return () => {
      closed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      stopIncomingCallRingtone();
    };
  }, [activeIdToken, user, socialProfile?.displayName, userProfile?.preferredName, multiplayerHubOpen]);

  const handleFlushOfflineQueue = useCallback(async () => {
    const scopeKey = user?.uid || 'guest';
    const result = await processOfflineSyncQueue({
      scopeKey,
      executor: async (item) => {
        if (!user) return;
        if (item.kind === 'memory_add') {
          const content = String(item.payload.content || '').trim();
          const category = (item.payload.category as MemoryItem['category']) || 'preference';
          if (content) {
            await createMemoryCloud(user.uid, {
              id: createSafeId('mem'),
              content,
              category,
              sourceConversationId: String(item.payload.sourceConversationId || ''),
              createdAt: item.clientUpdatedAt,
              updatedAt: Date.now(),
            });
          }
          return;
        }
        if (item.kind === 'conv_rename') {
          const cid = String(item.payload.convId || '');
          const title = String(item.payload.title || '');
          if (cid && title) {
            await updateConversationMetaCloud(user.uid, cid, {
              title,
              pinned: Boolean(item.payload.pinned),
              projectId: String(item.payload.projectId || ''),
            });
          }
          return;
        }
        if (item.kind === 'conv_delete') {
          const cid = String(item.payload.convId || '');
          if (cid) {
            await deleteConversationCloud(user.uid, cid);
          }
          return;
        }
      },
    });
    const snap = await getOfflineSyncStatusSnapshot(scopeKey);
    setOfflinePendingCount(snap.pendingCount);
    return result;
  }, [user]);

  // Track browser online/offline transitions + popstate for /share/:shareId links
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      void handleFlushOfflineQueue().then((res) => {
        if (res.processed > 0) {
          showToast(`Back online — synced ${res.processed} queued offline change${res.processed === 1 ? '' : 's'}.`);
        } else {
          showToast('Back online — APEXNOVA Cloud AI is ready.');
        }
      });
    };
    const handleOffline = () => {
      setIsOffline(true);
      showToast('Wi-Fi disconnected — APEXNOVA Offline Edge AI activated automatically!');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [handleFlushOfflineQueue]);

  // Keep offline pending sync counter live
  useEffect(() => {
    const scopeKey = user?.uid || 'guest';
    let mounted = true;
    const syncCount = () => {
      void getOfflineSyncStatusSnapshot(scopeKey).then((snap) => {
        if (mounted) setOfflinePendingCount(snap.pendingCount);
      });
    };
    syncCount();
    const unsub = subscribeOfflineVault(syncCount);
    return () => {
      mounted = false;
      unsub();
    };
  }, [user?.uid]);

  // Hidden Play Store Readiness Self-Test on app load (silently verifies all 6 checks; opens report only if ?selftest=1)
  useEffect(() => {
    const wantsOpen =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('selftest') === '1';
    const timer = window.setTimeout(() => {
      void handleRunPlayStoreSelfTest(wantsOpen);
    }, 600);
    return () => window.clearTimeout(timer);
  }, []);

  // Close Header Workspace Menu dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!headerMoreOpen) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (headerMoreRef.current && !headerMoreRef.current.contains(target)) {
        setHeaderMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderMoreOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [headerMoreOpen]);

  // Hydrate recent chat history from IndexedDB Vault & Service Worker cache on boot or when offline
  useEffect(() => {
    const scopeKey = user?.uid || 'guest';
    let cancelled = false;
    void Promise.all([
      loadConversationsFromOfflineVault(scopeKey),
      activeConversationId ? loadMessagesFromOfflineVault(activeConversationId) : Promise.resolve([]),
      loadCachedChatHistoryFromServiceWorker(scopeKey),
    ]).then(([idbConvs, idbMsgs, swCached]) => {
      if (cancelled) return;
      if (swCached) {
        swCachedMessagesRef.current = {
          ...swCachedMessagesRef.current,
          ...swCached.messagesByConversation,
        };
      }
      if (idbMsgs.length > 0 && activeConversationId) {
        swCachedMessagesRef.current[activeConversationId] = idbMsgs;
      }
      const fallbackConvs = idbConvs.length > 0 ? idbConvs : swCached?.conversations || [];
      if (!navigator.onLine || fallbackConvs.length > 0) {
        setConversations((prev) => (prev.length > 0 ? prev : fallbackConvs));
      }
      if (activeConversationId) {
        const fallbackMsgs =
          idbMsgs.length > 0
            ? idbMsgs
            : swCached?.messagesByConversation[activeConversationId] || [];
        if (fallbackMsgs.length > 0 && (!navigator.onLine || !user)) {
          setMessages((prev) => (prev.length > 0 ? prev : fallbackMsgs));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user, isOffline, activeConversationId]);

  // Persist recent chat history into IndexedDB Vault & Service Worker cache whenever chats/messages update
  useEffect(() => {
    if (isStreaming) return;
    const scopeKey = user?.uid || 'guest';
    if (conversations.length === 0 && messages.length === 0) return;

    const timer = window.setTimeout(() => {
      const msgMap: Record<string, ChatMessage[]> = { ...swCachedMessagesRef.current };
      for (const conv of conversations.slice(0, 25)) {
        if (conv.id === activeConversationId && messages.length > 0) {
          msgMap[conv.id] = messages;
        } else if (!msgMap[conv.id]) {
          const localMsgs = loadLocalMessages(conv.id);
          if (localMsgs.length > 0) {
            msgMap[conv.id] = localMsgs;
          }
        }
      }
      swCachedMessagesRef.current = msgMap;
      void saveConversationsToOfflineVault(scopeKey, conversations);
      if (activeConversationId && messages.length > 0) {
        void saveMessagesToOfflineVault(scopeKey, activeConversationId, messages);
      }
      void syncChatHistoryToServiceWorker({
        scopeKey,
        conversations,
        messagesByConversation: msgMap,
      });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [user?.uid, conversations, activeConversationId, messages, isStreaming]);

  // Restore saved offline composer draft when switching threads & persist drafts locally in IndexedDB
  useEffect(() => {
    const scopeKey = user?.uid || 'guest';
    const convKey = activeConversationId || 'new';
    if (lastDraftConvRef.current === convKey) return;
    lastDraftConvRef.current = convKey;
    if (composerText.trim()) return;
    void listOfflineDrafts(scopeKey).then((drafts) => {
      const match = drafts.find((d) => d.conversationId === convKey && d.text.trim().length > 0);
      if (match) {
        setComposerText((curr) => (curr.trim() ? curr : match.text));
      }
    });
  }, [user?.uid, activeConversationId, composerText]);

  useEffect(() => {
    const scopeKey = user?.uid || 'guest';
    const convKey = activeConversationId || 'new';
    const timer = window.setTimeout(() => {
      void saveOfflineDraft({
        id: `${scopeKey}:${convKey}`,
        scopeKey,
        conversationId: convKey,
        text: composerText,
        mode,
        updatedAt: Date.now(),
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [user?.uid, activeConversationId, composerText, mode]);

  useEffect(() => {
    setGlobalPlaybackSpeed(experiencePrefs.voiceRate);
  }, [experiencePrefs.voiceRate]);

  useEffect(() => {
    if (!getAmbientMusicState().enabled) return;
    const onGesture = () => {
      if (getAmbientMusicState().enabled) {
        startAmbientMusic();
      }
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  useEffect(() => {
    if (route === '/app') {
      setHasVisitedApp(true);
    }
  }, [route]);

  // Handle PWA Android/Desktop manifest shortcut query params (?launch=voice | ?launch=council)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const launch = params.get('launch');
    if (launch === 'voice') {
      setRoute('/app');
      setConversationalVoiceOpen(true);
    } else if (launch === 'council') {
      setRoute('/app');
      setCouncilOpen(true);
    }
    if (launch) {
      params.delete('launch');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  // Pre-warm ApexNova Turbo TLS + server keep-alive socket when active in Guest Mode
  useEffect(() => {
    if (route !== '/app' || aiAccessMode !== 'guest') return;
    if (selectedModel === 'apexnova-turbo') {
      prewarmTurboConnection();
    }
  }, [route, selectedModel, aiAccessMode]);

  useEffect(() => {
    if (
      route === '/app' &&
      aiAccessMode === 'guest' &&
      selectedModel === 'apexnova-turbo' &&
      composerText.length === 1
    ) {
      prewarmTurboConnection();
    }
  }, [route, selectedModel, composerText.length, aiAccessMode]);

  // Reload scoped Experience Engine prefs, Profile, Trial, Safety Stats & GitHub Sync on account change
  useEffect(() => {
    const scope = user?.uid || 'guest';
    setExperiencePrefs(loadExperiencePrefs(scope));
    setSavedAnswers(loadSavedAnswers(scope));
    setUploadedDocs(loadUploadedDocs(scope));
    setProjectMetaMap(loadProjectMetaMap(scope));
    setGitHubConfig(loadGitHubSyncConfig(scope));
    setGitHubPushHistory(loadGitHubPushHistory(scope));
    const loadedProfile = loadUserProfile(scope);
    setUserProfile(loadedProfile);
    setUserTrial(loadUserTrial(scope));
    setSafetyStats(loadSafetyStats(scope));
    setCheckInDismissed(false);

    // Prompt signed-in users once to set preferred name, birthday/age, and pricing region
    if (
      user?.uid &&
      !loadedProfile?.onboardingCompleted &&
      onboardedUidRef.current !== user.uid
    ) {
      onboardedUidRef.current = user.uid;
      setProfileIsOnboarding(true);
      setProfileModalOpen(true);
    }
  }, [user?.uid]);

  const activeRegionCode: RegionalCode = useMemo(
    () => userProfile?.regionCode || detectDefaultRegion(),
    [userProfile?.regionCode]
  );

  const regionalStarterPrice = useMemo(
    () =>
      formatRegionalMoney(
        convertUsdCentsToRegion(700, activeRegionCode),
        activeRegionCode
      ),
    [activeRegionCode]
  );

  const handleOpenShop = useCallback((tab: 'store' | 'compare' | 'plan' = 'store') => {
    setShopInitialTab(tab);
    setShopOpen(true);
  }, []);

  const handleSaveUserProfile = useCallback(
    (next: UserProfile) => {
      const scope = user?.uid || 'guest';
      setUserProfile(next);
      saveUserProfile(scope, next);
      setProfileModalOpen(false);
      setProfileIsOnboarding(false);
      const r = REGION_PROFILES[next.regionCode] ?? REGION_PROFILES.US;
      showToast(`Profile saved · Pricing set to ${r.name} (${r.symbol} ${r.currency})`);
    },
    [user?.uid, showToast]
  );

  const handleChangeRegion = useCallback(
    (code: RegionalCode) => {
      const scope = user?.uid || 'guest';
      const now = Date.now();
      const r = REGION_PROFILES[code] ?? REGION_PROFILES.US;
      const next: UserProfile = {
        preferredName: userProfile?.preferredName || user?.displayName?.split(' ')[0] || '',
        birthDate: userProfile?.birthDate || '',
        age: userProfile?.age ?? null,
        regionCode: code,
        currency: r.currency,
        onboardingCompleted: Boolean(userProfile?.onboardingCompleted),
        updatedAt: now,
      };
      setUserProfile(next);
      saveUserProfile(scope, next);
      showToast(`Prices updated to ${r.name} (${r.symbol} ${r.currency})`);
    },
    [user?.uid, user?.displayName, userProfile, showToast]
  );

  const handleStartFreeTrial = useCallback(
    (trial: UserTrialRecord) => {
      const scope = user?.uid || 'guest';
      setUserTrial(trial);
      saveUserTrial(scope, trial);
      showToast(
        `${FREE_TRIAL_DAYS}-day ${trial.planName} free trial active! Cancel anytime in My Plan.`
      );
    },
    [user?.uid, showToast]
  );

  const handleCancelTrialAutoRenew = useCallback(() => {
    if (!userTrial) return;
    const scope = user?.uid || 'guest';
    const next: UserTrialRecord = {
      ...userTrial,
      autoRenew: false,
      status: 'cancelled',
    };
    setUserTrial(next);
    saveUserTrial(scope, next);
    showToast('Auto-renewal canceled. You keep full trial access until your 30-day period ends.');
  }, [user?.uid, userTrial, showToast]);

  const bumpSafetyStats = useCallback(
    (patch: Partial<SafetyObservabilityStats>) => {
      const scope = user?.uid || 'guest';
      setSafetyStats((prev) => {
        const next: SafetyObservabilityStats = {
          piiTokensShielded: prev.piiTokensShielded + (patch.piiTokensShielded || 0),
          ragChunksCited: prev.ragChunksCited + (patch.ragChunksCited || 0),
          autoRoutedTurns: prev.autoRoutedTurns + (patch.autoRoutedTurns || 0),
          thumbsUp: prev.thumbsUp + (patch.thumbsUp || 0),
          thumbsDown: prev.thumbsDown + (patch.thumbsDown || 0),
        };
        saveSafetyStats(scope, next);
        return next;
      });
    },
    [user?.uid]
  );

  const handleRateMessage = useCallback(
    (messageId: string, rating: 'up' | 'down') => {
      setMessageRatings((prev) => {
        if (prev[messageId] === rating) return prev;
        bumpSafetyStats(rating === 'up' ? { thumbsUp: 1 } : { thumbsDown: 1 });
        if (rating === 'down') {
          const flagged = messages.find((m) => m.id === messageId);
          const snippet = flagged?.content?.replace(/\s+/g, ' ').trim().slice(0, 110) || 'flagged answer';
          recordFailureLesson(user?.uid || 'guest', {
            category: flagged?.mode === 'coding' ? 'code' : flagged?.mode === 'research' ? 'research' : 'accuracy',
            symptom: `User flagged unhelpful/inaccurate response: "${snippet}"`,
            avoidanceRule: `Verify all claims, math, and runnable code thoroughly before replying (user previously flagged output starting with "${snippet.slice(0, 70)}").`,
          });
        }
        showToast(
          rating === 'up'
            ? 'Thanks — marked helpful'
            : 'Feedback logged into APEXNOVA Error-Learning Memory'
        );
        return { ...prev, [messageId]: rating };
      });
    },
    [bumpSafetyStats, messages, showToast, user?.uid]
  );

  const handleSyncGitHubConfig = useCallback(
    (next: GitHubSyncConfig | null) => {
      setGitHubConfig(next);
      saveGitHubSyncConfig(user?.uid || 'guest', next);
    },
    [user?.uid]
  );

  const handleRecordGitHubPush = useCallback(
    (record: GitHubPushRecord) => {
      setGitHubPushHistory((prev) => {
        const next = [record, ...prev].slice(0, 20);
        saveGitHubPushHistory(user?.uid || 'guest', next);
        return next;
      });
      setActivityStats(recordLocalActivity({ didBuild: true }));
      showToast(`Pushed ${record.filesCount} file${record.filesCount === 1 ? '' : 's'} to ${record.owner}/${record.repo}`);
    },
    [user?.uid, showToast]
  );

  const handleOpenGitHubFromStudio = useCallback(
    (currentFiles: StudioFile[], projName: string) => {
      setGitHubModalFiles(currentFiles);
      setGitHubModalSource('studio');
      setGitHubDefaultCommitMsg(
        `Sync ${projName.trim() || 'ApexNova Studio project'} from ApexNova Studio`
      );
      setGitHubModalOpen(true);
    },
    []
  );

  const handlePushCodeFromChat = useCallback((files: StudioFile[], commitHint: string) => {
    setGitHubModalFiles(files);
    setGitHubModalSource('chat');
    setGitHubDefaultCommitMsg(commitHint || 'Push generated code from APEXNOVA Chat');
    setGitHubModalOpen(true);
  }, []);

  const handleOpenCodeInStudio = useCallback(
    (files: StudioFile[]) => {
      setStudioExternalFiles({
        nonce: Date.now(),
        files,
        projectName: files.length === 1 ? files[0].path.replace(/\.[^.]+$/, '') : 'apexnova-chat-build',
      });
      setStudioInitialPrompt('');
      setStudioOpen(true);
      showToast(`Loaded ${files.length} file${files.length === 1 ? '' : 's'} into ApexNova Studio`);
    },
    [showToast]
  );

  const handlePullFilesFromGitHub = useCallback(
    (pulledFiles: StudioFile[]) => {
      setStudioExternalFiles({
        nonce: Date.now(),
        files: pulledFiles,
        projectName: gitHubConfig?.repo || 'github-synced-repo',
      });
      setGitHubModalOpen(false);
      setStudioOpen(true);
      showToast(`Pulled ${pulledFiles.length} file${pulledFiles.length === 1 ? '' : 's'} into ApexNova Studio`);
    },
    [gitHubConfig?.repo, showToast]
  );

  // Apply reduced motion, theme preset & accessibility preferences cleanly to document root
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.reducedMotion = String(!experiencePrefs.animationsEnabled);
    root.dataset.themePreset = experiencePrefs.themePreset || 'midnight';
    root.dataset.fontScale = experiencePrefs.fontScale || 'normal';
    root.dataset.highContrast = String(Boolean(experiencePrefs.highContrast));
    root.dataset.dyslexiaSpacing = String(Boolean(experiencePrefs.dyslexiaSpacing));
  }, [
    experiencePrefs.animationsEnabled,
    experiencePrefs.themePreset,
    experiencePrefs.fontScale,
    experiencePrefs.highContrast,
    experiencePrefs.dyslexiaSpacing,
  ]);

  const handleUpdateExperiencePrefs = useCallback(
    (next: ExperiencePreferences) => {
      const prevPreset = experiencePrefs.themePreset;
      setExperiencePrefs(next);
      saveExperiencePrefs(user?.uid || 'guest', next);
      if (next.themePreset && next.themePreset !== prevPreset) {
        const desiredTheme: 'dark' | 'light' = next.themePreset === 'light' ? 'light' : 'dark';
        if (settings.theme !== desiredTheme) {
          const updatedSettings: UserSettings = { ...settings, theme: desiredTheme };
          setSettings(updatedSettings);
          saveLocalSettings(updatedSettings);
          if (user) {
            upsertUserSettingsCloud(user.uid, updatedSettings).catch(() => {});
          }
        }
      }
    },
    [user, settings, experiencePrefs.themePreset]
  );

  const handleApplyThemePreset = useCallback(
    (preset: ThemePresetId) => {
      handleUpdateExperiencePrefs({
        ...experiencePrefs,
        themePreset: preset,
      });
      const labelMap: Record<ThemePresetId, string> = {
        midnight: 'Midnight Blue',
        obsidian: 'Obsidian Black',
        indigo: 'Indigo Slate',
        light: 'Daylight Clean',
      };
      showToast(`Theme applied: ${labelMap[preset]}`);
    },
    [experiencePrefs, handleUpdateExperiencePrefs, showToast]
  );

  // Live Auto-Theme Scheduler: automatically switches between Daylight Clean & Midnight Blue on solar or fixed times
  useEffect(() => {
    const sched = experiencePrefs.autoThemeSchedule
      ? { ...DEFAULT_AUTO_THEME_SCHEDULE, ...experiencePrefs.autoThemeSchedule }
      : null;
    if (!sched?.enabled) return;

    const applyScheduledThemeIfNeeded = () => {
      const evalRes = evaluateAutoThemeSchedule(sched, new Date());
      if (evalRes.activePreset !== experiencePrefs.themePreset) {
        handleUpdateExperiencePrefs({
          ...experiencePrefs,
          themePreset: evalRes.activePreset,
        });
      }
    };

    applyScheduledThemeIfNeeded();
    const timer = window.setInterval(applyScheduledThemeIfNeeded, 30_000);
    return () => window.clearInterval(timer);
  }, [experiencePrefs, handleUpdateExperiencePrefs]);

  const handleSaveAnswer = useCallback(
    (msg: ChatMessage) => {
      const cleanTitle =
        msg.content
          .replace(/[#*`>_]/g, '')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find(Boolean)
          ?.slice(0, 72) || 'Saved APEXNOVA Answer';
      const now = Date.now();
      const entry: SavedAnswer = {
        id: createSafeId('ans'),
        title: cleanTitle,
        content: msg.content,
        mode: msg.mode,
        model: msg.model,
        conversationId: msg.conversationId,
        createdAt: now,
        updatedAt: now,
      };
      setSavedAnswers((prev) => {
        const next = [entry, ...prev.filter((item) => item.content !== msg.content)];
        saveSavedAnswers(user?.uid || 'guest', next);
        return next;
      });
      showToast('Saved to Personal Workspace');
    },
    [user?.uid, showToast]
  );

  const handleRenameSavedAnswer = useCallback(
    (id: string, title: string) => {
      setSavedAnswers((prev) => {
        const next = prev.map((a) => (a.id === id ? { ...a, title, updatedAt: Date.now() } : a));
        saveSavedAnswers(user?.uid || 'guest', next);
        return next;
      });
    },
    [user?.uid]
  );

  const handleDeleteSavedAnswer = useCallback(
    (id: string) => {
      setSavedAnswers((prev) => {
        const next = prev.filter((a) => a.id !== id);
        saveSavedAnswers(user?.uid || 'guest', next);
        return next;
      });
      showToast('Removed saved answer');
    },
    [user?.uid, showToast]
  );

  const handleAddAttachmentsWithArchive = useCallback(
    (items: AttachmentPayload[]) => {
      setAttachments((prev) => [...prev, ...items]);
      const docsToSave: UploadedDocRecord[] = items
        .filter((a) => a.kind !== 'image' || Boolean(a.summary))
        .map((a) => ({
          id: a.id || createSafeId('doc'),
          name: a.name,
          mimeType: a.mimeType,
          size: a.size,
          kind: a.kind,
          summary: a.summary || '',
          extractedText: (a.extractedText || '').slice(0, 8000),
          createdAt: Date.now(),
        }));
      if (docsToSave.length > 0) {
        setUploadedDocs((prev) => {
          const next = [...docsToSave, ...prev.filter((d) => !docsToSave.some((n) => n.name === d.name))];
          saveUploadedDocs(user?.uid || 'guest', next);
          return next;
        });
        showToast(`Attached ${items.length} file${items.length === 1 ? '' : 's'} & saved to Workspace`);
      }
    },
    [user?.uid, showToast]
  );

  const handleDeleteUploadedDoc = useCallback(
    (id: string) => {
      setUploadedDocs((prev) => {
        const next = prev.filter((d) => d.id !== id);
        saveUploadedDocs(user?.uid || 'guest', next);
        return next;
      });
    },
    [user?.uid]
  );

  const handleUploadFilesToHub = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      const uploaded = await uploadAttachments(files);
      const docsToSave: UploadedDocRecord[] = uploaded.map((a) => ({
        id: a.id || createSafeId('doc'),
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
        kind: a.kind,
        summary: a.summary || '',
        extractedText: (a.extractedText || '').slice(0, 12000),
        createdAt: Date.now(),
      }));
      if (docsToSave.length > 0) {
        setUploadedDocs((prev) => {
          const next = [
            ...docsToSave,
            ...prev.filter((d) => !docsToSave.some((n) => n.name === d.name)),
          ];
          saveUploadedDocs(user?.uid || 'guest', next);
          return next;
        });
        showToast(`Uploaded ${docsToSave.length} file${docsToSave.length === 1 ? '' : 's'} to ApexNova Files`);
      }
    },
    [user?.uid, showToast]
  );

  const pushWorkspacePath = useCallback((targetPath: string, replace = false) => {
    const isRelativeBundle = import.meta.env.BASE_URL === './';
    if (isRelativeBundle || typeof window === 'undefined') return;
    if (window.location.pathname === targetPath) return;
    if (replace) {
      window.history.replaceState({}, '', targetPath);
    } else {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  const applyDeepLaunchTarget = useCallback((target: DeepLaunchTarget | null) => {
    setShopOpen(target === 'pricing');
    setStudioOpen(target === 'studio');
    setGamePilotOpen(target === 'gamepilot');
    setSettingsOpen(target === 'settings');
    setProfileModalOpen(target === 'profile');
    setLibraryOpen(target === 'library');
    setNewsOpen(target === 'news');
    setOfflineHubOpen(target === 'offline');
    setCommandPaletteOpen(target === 'search');
    setProjectsOpen(target === 'projects');
    setTutorialOpen(target === 'tutorial' || target === 'help');
    setFeedbackOpen(target === 'feedback');
    if (target === 'files') {
      setWorkspaceTab('documents');
      setWorkspaceOpen(true);
    } else {
      setWorkspaceOpen(false);
    }
  }, []);

  // Apply deep-link modal launch on initial mount (e.g. /pricing, /gamepilot, /news, /settings)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initialLaunch = extractLaunchFromPathname(window.location.pathname);
    if (initialLaunch) {
      applyDeepLaunchTarget(initialLaunch);
    }
  }, [applyDeepLaunchTarget]);

  const navigateTo = useCallback(
    (nextRoute: WebsiteRoute) => {
      setRoute(nextRoute);
      const browserPath = nextRoute === '/' ? '/home' : nextRoute;
      pushWorkspacePath(browserPath);
    },
    [pushWorkspacePath]
  );

  // Unified browser Back/Forward (popstate) listener for Website, Studio, Channels, Videos & Modals
  useEffect(() => {
    const handlePopState = () => {
      const nextPath = window.location.pathname;
      setSharedRouteId(extractShareIdFromPathname(nextPath));
      setRoute(normalizeWebsiteRoute(nextPath));

      const vidRoute = extractVideoRouteFromPathname(nextPath);
      if (vidRoute.isVideoHub) {
        setCreatorWatchId(vidRoute.videoId);
        setCreatorChannelHandle(vidRoute.channelHandle);
        setCreatorInitialTab(vidRoute.tab || 'discover');
        setCreatorActiveUrlTab(vidRoute.tab || 'discover');
        setCreatorActiveUrlChannel(vidRoute.channelHandle);
        setCreatorHubOpen(true);
      } else {
        setCreatorHubOpen(false);
        setCreatorWatchId(null);
        setCreatorChannelHandle(null);
      }

      const modalTarget = extractLaunchFromPathname(nextPath);
      applyDeepLaunchTarget(modalTarget);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [applyDeepLaunchTarget]);

  // Synchronize clean, bookmarkable URLs for Workspace sections & modals
  useEffect(() => {
    if (route !== '/app' || sharedRouteId) return;
    const isRelativeBundle = import.meta.env.BASE_URL === './';
    if (isRelativeBundle || typeof window === 'undefined') return;

    let desiredPath = '/app';
    if (creatorHubOpen) {
      if (creatorWatchId) {
        desiredPath = `/videos/${encodeURIComponent(creatorWatchId)}`;
      } else if (creatorActiveUrlChannel) {
        desiredPath = `/channel/@${encodeURIComponent(creatorActiveUrlChannel.replace(/^@/, ''))}`;
      } else if (creatorActiveUrlTab === 'upload') {
        desiredPath = '/videos/upload';
      } else if (creatorActiveUrlTab === 'content') {
        desiredPath = '/videos/content';
      } else if (creatorActiveUrlTab === 'dashboard') {
        desiredPath = '/videos/dashboard';
      } else if (creatorActiveUrlTab === 'channels') {
        desiredPath = '/channels';
      } else {
        desiredPath = '/videos';
      }
    } else if (shopOpen) desiredPath = '/pricing';
    else if (studioOpen) desiredPath = '/studio';
    else if (gamePilotOpen) desiredPath = '/gamepilot';
    else if (settingsOpen) desiredPath = '/settings';
    else if (profileModalOpen) desiredPath = '/profile';
    else if (libraryOpen) desiredPath = '/library';
    else if (newsOpen) desiredPath = '/news';
    else if (offlineHubOpen) desiredPath = '/offline';
    else if (commandPaletteOpen) desiredPath = '/search';
    else if (projectsOpen) desiredPath = '/projects';
    else if (tutorialOpen) desiredPath = '/tutorial';
    else if (feedbackOpen) desiredPath = '/feedback';
    else if (workspaceOpen && workspaceTab === 'documents') desiredPath = '/files';

    const currentLower = (window.location.pathname.replace(/\/+$/, '') || '/').toLowerCase();
    // Preserve initial `/` landing path until user navigates away from `/`
    if (desiredPath === '/app' && currentLower === '/') return;
    if (window.location.pathname !== desiredPath) {
      window.history.pushState({}, '', desiredPath);
    }
  }, [
    commandPaletteOpen,
    creatorActiveUrlChannel,
    creatorActiveUrlTab,
    creatorHubOpen,
    creatorWatchId,
    feedbackOpen,
    gamePilotOpen,
    libraryOpen,
    newsOpen,
    offlineHubOpen,
    profileModalOpen,
    projectsOpen,
    route,
    settingsOpen,
    sharedRouteId,
    shopOpen,
    studioOpen,
    tutorialOpen,
    workspaceOpen,
    workspaceTab,
  ]);

  // Dynamic per-route SEO metadata (title, description, canonical, OpenGraph & Twitter cards)
  useEffect(() => {
    const seo = ROUTE_SEO[route] ?? ROUTE_SEO['/'];
    document.title = seo.title;

    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const fullUrl =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? `${window.location.origin}${seo.canonicalPath}`
        : seo.canonicalPath;

    setMeta('meta[name="description"]', 'name', 'description', seo.description);
    setMeta('meta[property="og:title"]', 'property', 'og:title', seo.title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', seo.description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', fullUrl);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', fullUrl);
  }, [route]);

  const handleCompleteSplash = useCallback(() => {
    setShowSplash(false);
    try {
      window.sessionStorage.setItem('apexnova_splash_seen', '1');
    } catch {
      // ignore storage restrictions
    }
  }, []);

  // Scroll & dropdown refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);
  const anchoredAssistantIdRef = useRef<string | null>(null);

  // Sync dark/light class + Android Chrome theme-color + custom RGB/Hex accent color
  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#060913' : '#F8FAFD');
    }
  }, [settings.theme]);

  useEffect(() => {
    applyCustomAccentTheme(experiencePrefs.customAccentHex);
  }, [experiencePrefs.customAccentHex]);

  // Load provider & model availability from backend (owner token unlocks ownerOnly models strictly for Owner)
  useEffect(() => {
    fetchProvidersAndModels(activeIdToken)
      .then((res) => {
        setProviders(res.providers);
        if (res.models.length > 0) setModels(res.models);
      })
      .catch(() => {
        // fallback models already set
      });
  }, [activeIdToken]);

  // Firebase Auth listener — always start logged out on fresh app open
  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | null = null;

    void ensureFreshVisitSignedOut().finally(() => {
      if (cancelled) return;
      unsub = onAuthStateChanged(auth, (firebaseUser) => {
        if (cancelled) return;
        setUser(firebaseUser);
        setAuthLoading(false);
      });
    });

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, []);

  const isOwnerAdmin = Boolean(
    user && user.emailVerified && isOwnerAdminEmail(user.email)
  );
  const isFounderSession = isOwnerAdmin || founderCodeUnlocked;

  // Founder account or Founder Code automatically uses server Gemini & OpenAI API keys — never prompt for a key
  useEffect(() => {
    if (!isFounderSession) return;
    if (aiAccessMode === 'unset') {
      persistGuestAccessChoice();
      setAiAccessMode('guest');
    }
    setKeyModalOpen(false);
    setGuestLimitModalOpen(false);
    setGuestReminderText(null);
  }, [isFounderSession, aiAccessMode]);

  const activeTrialEndsAt =
    userTrial && userTrial.trialEndsAt > Date.now()
      ? userTrial.trialEndsAt
      : null;

  // Stable session greeting seed — prevents the hero headline/subtitle from ever changing while typing
  const [greetingSeed] = useState<number>(() => Math.floor(Math.random() * 12));
  const isFirstTimeWelcome = activityStats.totalMessages === 0 && conversations.length === 0;
  const welcomeUserName = userProfile?.preferredName || user?.displayName;
  const personalizedGreeting = useMemo(
    () =>
      getPersonalizedGreeting({
        userName: welcomeUserName,
        mode,
        isFirstTime: isFirstTimeWelcome,
        seedOffset: greetingSeed,
      }),
    [welcomeUserName, mode, isFirstTimeWelcome, greetingSeed]
  );

  // Load server-verified Google Play Billing entitlements & backend subscriptions when user signs in
  useEffect(() => {
    if (!user) {
      setPlayEntitlement(null);
      setServerSubscription(null);
      return;
    }
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        Promise.all([
          fetchVerifiedPlayEntitlement(token).catch(() => null),
          fetchMyServerSubscription(token).catch(() => null),
        ])
      )
      .then(([ent, serverSub]) => {
        if (!cancelled) {
          setPlayEntitlement(ent);
          setServerSubscription(serverSub);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Silent live presence heartbeat (tracks signed-in & guest users on backend without exposing counts to users)
  useEffect(() => {
    let active = true;
    const pulse = async () => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      let token: string | null = null;
      if (user) {
        try {
          token = await user.getIdToken();
        } catch {
          token = null;
        }
      }
      await sendPresenceHeartbeat({
        idToken: token,
        currentView: mode || 'workspace',
      });
    };
    void pulse();
    const intervalId = window.setInterval(() => {
      void pulse();
    }, 45_000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void pulse();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [user, mode]);

  // Verify background/resumed Google Play purchases even when ShopModal is closed
  useEffect(() => {
    if (!user || shopOpen) return;
    return subscribePlayBillingEvents((evt) => {
      if (evt.type !== 'purchase_completed' && evt.type !== 'purchase_restored') return;
      if (!evt.productId || !evt.purchaseToken) return;
      const purchaseType = evt.purchaseType === 'inapp' ? 'inapp' : 'subs';
      user
        .getIdToken()
        .then((authToken) =>
          verifyPlayPurchaseReceiptOnServer({
            authToken,
            productId: evt.productId!,
            purchaseToken: evt.purchaseToken!,
            purchaseType,
            orderId: evt.orderId,
          })
        )
        .then((res) => {
          if (res.verified && res.entitlement) {
            setPlayEntitlement(res.entitlement);
            if (evt.type === 'purchase_completed') {
              showToast(res.message);
            }
          }
        })
        .catch(() => {});
    });
  }, [user, shopOpen]);

  const effectiveUserTier: EntitlementTier = useMemo(() => {
    if (isOwnerAdmin) return 'sovereign';
    const cloudTier: EntitlementTier = userEntitlement?.tier || 'free';
    const playTier: EntitlementTier = playEntitlement?.tier || 'free';
    const serverTier: EntitlementTier =
      serverSubscription?.isActive && serverSubscription.tier
        ? (serverSubscription.tier as EntitlementTier)
        : 'free';
    const trialTier: EntitlementTier =
      userTrial && userTrial.trialEndsAt > Date.now()
        ? userTrial.tier
        : 'free';
    const candidates: EntitlementTier[] = [cloudTier, playTier, serverTier, trialTier];
    return candidates.reduce<EntitlementTier>(
      (best, cur) => (TIER_ORDER[cur] > TIER_ORDER[best] ? cur : best),
      'free'
    );
  }, [isOwnerAdmin, userEntitlement?.tier, playEntitlement?.tier, serverSubscription, userTrial]);

  useEffect(() => {
    ensureUnlockedAmbientTrackForTier(effectiveUserTier);
  }, [effectiveUserTier]);

  const mergedUserEntitlement: UserEntitlement | null = useMemo(() => {
    if (isOwnerAdmin) {
      return {
        userId: userEntitlement?.userId || user?.uid || 'owner',
        userEmail: user?.email || userEntitlement?.userEmail || OWNER_ADMIN_EMAIL,
        userName: user?.displayName || userEntitlement?.userName || 'ApexNova Founder',
        tier: 'sovereign',
        activePassName: 'Founder Sovereign · All Shop Packs & ∞ Usage Unlocked',
        passExpiresAt: 0,
        visualCredits: 999_999_999,
        researchCredits: 999_999_999,
        lastOrderId: userEntitlement?.lastOrderId || 'OWNER_ALL_UNLOCKED',
        updatedAt: Date.now(),
      };
    }
    const serverActive = Boolean(serverSubscription?.isActive && serverSubscription.tier !== 'free');
    if (!userEntitlement && !playEntitlement && !serverActive) return null;
    const baseTier: EntitlementTier = userEntitlement?.tier || 'free';
    const playTier: EntitlementTier = playEntitlement?.tier || 'free';
    const serverTier: EntitlementTier = serverActive
      ? (serverSubscription!.tier as EntitlementTier)
      : 'free';
    const resolvedTier: EntitlementTier = [baseTier, playTier, serverTier].reduce<EntitlementTier>(
      (best, cur) => (TIER_ORDER[cur] > TIER_ORDER[best] ? cur : best),
      'free'
    );
    const serverExpMs = serverSubscription?.expiresAt
      ? Date.parse(serverSubscription.expiresAt) || 0
      : 0;
    return {
      userId: userEntitlement?.userId || playEntitlement?.uid || user?.uid || '',
      userEmail: userEntitlement?.userEmail || user?.email || '',
      userName: userEntitlement?.userName || user?.displayName || 'ApexNova User',
      tier: resolvedTier,
      activePassName:
        serverActive && TIER_ORDER[serverTier] >= Math.max(TIER_ORDER[playTier], TIER_ORDER[baseTier])
          ? serverSubscription!.planName || `ApexNova ${serverTier.toUpperCase()}`
          : TIER_ORDER[playTier] >= TIER_ORDER[baseTier] && playEntitlement?.activePassName
          ? playEntitlement.activePassName
          : userEntitlement?.activePassName || '',
      passExpiresAt:
        playEntitlement?.unlockedSkus?.includes('apexnova_studio_pro_unlock') ||
        (serverActive && serverSubscription?.expiresAt === null)
          ? 0
          : Math.max(
              userEntitlement?.passExpiresAt || 0,
              playEntitlement?.passExpiresAt || 0,
              serverExpMs
            ),
      visualCredits: (userEntitlement?.visualCredits || 0) + (playEntitlement?.visualCredits || 0),
      researchCredits: (userEntitlement?.researchCredits || 0) + (playEntitlement?.researchCredits || 0),
      lastOrderId: playEntitlement?.lastOrderId || userEntitlement?.lastOrderId || '',
      updatedAt: Math.max(userEntitlement?.updatedAt || 0, playEntitlement?.updatedAt || 0),
    };
  }, [
    isOwnerAdmin,
    userEntitlement,
    playEntitlement,
    serverSubscription,
    user?.uid,
    user?.email,
    user?.displayName,
  ]);

  // Keep native Android AdMob 100% disabled for all paid subscribers, permanent unlocks, active trials, and owner accounts
  useEffect(() => {
    syncAndroidAdFreeStatus(
      isOwnerAdmin || effectiveUserTier !== 'free' || Boolean(playEntitlement?.adFree)
    );
  }, [isOwnerAdmin, effectiveUserTier, playEntitlement?.adFree]);

  const ownerSyncedCatalogRef = useRef(false);

  // Automatically grant Owner (khamesravansh@gmail.com) Tier 5 Sovereign Max (max everything + Day-0 Early Access)
  useEffect(() => {
    if (!user || !isOwnerAdmin) return;
    ensureOwnerMaxEntitlementCloud({
      uid: user.uid,
      email: user.email || OWNER_ADMIN_EMAIL,
      displayName: user.displayName || 'APEXNOVA Founder',
    }).catch(() => {});
  }, [user, isOwnerAdmin]);

  // Reload per-user Engagement XP & Daily Quests when signed-in account changes
  useEffect(() => {
    setEngagement(loadEngagementState(user?.uid || 'guest'));
  }, [user?.uid]);

  // Owner 2-Step Verification (2FA) check on sign-in
  useEffect(() => {
    if (!user || !isOwnerAdmin) {
      setOwnerTwoFactorToken(null);
      setOwnerTwoFactorStatus(null);
      setOwnerTwoFactorOpen(false);
      return;
    }
    let cancelled = false;
    void user
      .getIdToken()
      .then((token) => fetchOwnerTwoFactorStatus(token, ownerTwoFactorToken))
      .then((st) => {
        if (cancelled) return;
        setOwnerTwoFactorStatus(st);
        if (st.enabled && !st.sessionVerified) {
          setOwnerTwoFactorMode('challenge');
          setOwnerTwoFactorOpen(true);
        }
      })
      .catch(() => {
        // Ignore transient network failures
      });
    return () => {
      cancelled = true;
    };
  }, [user, isOwnerAdmin, ownerTwoFactorToken]);

  const awardEngagement = useCallback(
    (
      action:
        | { type: 'prompt' }
        | { type: 'creation' }
        | { type: 'arcade'; bonusXp?: number }
        | { type: 'studio_or_voice' }
    ) => {
      const scope = user?.uid || 'guest';
      setEngagement((prev) => {
        const res = recordEngagementAction(scope, prev, action);
        if (res.dailyGoalReached) {
          showToast(`Daily Goal Crushed! (${res.next.dailyGoalTarget} prompts) +100 Bonus XP!`);
        } else if (res.leveledUpTo) {
          const info = getLevelInfo(res.next.xp);
          showToast(`LEVEL UP! Lv.${res.leveledUpTo} ${info.rankTitle} (+${res.xpEarned} XP)`);
        } else if (res.completedQuestTitle) {
          showToast(`Daily Quest Complete: ${res.completedQuestTitle} (+${res.xpEarned} XP)`);
        }
        return res.next;
      });
    },
    [user?.uid, showToast]
  );

  const handleChangeDailyGoal = useCallback(
    (nextTarget: number) => {
      const scope = user?.uid || 'guest';
      setEngagement((prev) => setDailyPromptGoal(scope, prev, nextTarget));
      showToast(`Daily Goal set to ${nextTarget} prompt${nextTarget === 1 ? '' : 's'} today!`);
    },
    [user?.uid, showToast]
  );

  const openCreateStudio = useCallback((tab: CreateStudioTab = 'visual') => {
    setVisualStudioInitialTab(tab);
    setVisualStudioOpen(true);
  }, []);

  // Public Shop Config & Catalog subscriptions (available to both guests & signed-in users)
  useEffect(() => {
    const unsubConfig = subscribeShopConfigCloud((cloudConfig) => {
      setShopConfig(cloudConfig ?? DEFAULT_SHOP_CONFIG);
    });
    const unsubItems = subscribeShopItemsCloud(isOwnerAdmin, (cloudItems) => {
      const honestItems = cloudItems.filter((item) => item.grantTier !== 'none');
      setShopItems(honestItems.length > 0 ? honestItems : DEFAULT_SHOP_ITEMS);
    });
    return () => {
      unsubConfig();
      unsubItems();
    };
  }, [isOwnerAdmin]);

  // Auto-sync the 100% honest Shop catalog to Firestore once if older/fake-credit/manual-service items exist
  useEffect(() => {
    if (!isOwnerAdmin || ownerSyncedCatalogRef.current) return;
    if (shopItems.length === 0) return;
    const legacyFakeIds = [
      'service_custom_setup',
      'service_app_deploy',
      'pack_sandbox_500',
      'pack_media_boost',
      'pack_visual_100',
      'pack_research_50',
      'pack_voice_120',
      'pack_rag_vault',
    ];
    const needsSync =
      !shopItems.some((item) => item.id === 'sub_sovereign') ||
      !shopItems.some((item) => item.id === 'sub_value_99') ||
      !shopItems.some((item) => item.id === 'pack_sovereign_30d') ||
      shopItems.some(
        (item) =>
          item.category === 'service' ||
          item.grantTier === 'none' ||
          legacyFakeIds.includes(item.id) ||
          (item.id === 'pass_founder' && item.billingCycle === 'lifetime') ||
          (item.id === 'sub_plus' && !item.featured)
      );
    if (needsSync) {
      ownerSyncedCatalogRef.current = true;
      Promise.allSettled([
        ...legacyFakeIds.map((id) => deleteShopItemCloud(id)),
        seedDefaultShopCatalogCloud(DEFAULT_SHOP_ITEMS),
      ]).catch(() => {});
    }
  }, [isOwnerAdmin, shopItems]);

  // Firestore real-time subscriptions when signed in, localStorage when guest
  useEffect(() => {
    if (!user) {
      setSettings(loadLocalSettings());
      setProjects(loadLocalProjects());
      setConversations(loadLocalConversations());
      setMemories(loadLocalMemories());
      setPrompts(loadLocalPrompts());
      setPlannerTasks(loadLocalPlannerTasks());
      setFeedbackItems([]);
      setShopOrders([]);
      setUserEntitlement(null);
      setAllEntitlements([]);
      return;
    }

    const uid = user.uid;
    const unsubs = [
      subscribeUserSettingsCloud(uid, (cloudSettings) => {
        setSettings((prev) => ({
          ...cloudSettings,
          performanceMode: prev.performanceMode ?? loadLocalSettings().performanceMode ?? 'balanced',
        }));
      }),
      subscribeProjectsCloud(uid, (cloudProjects) => {
        setProjects(cloudProjects);
      }),
      subscribeConversationsCloud(uid, (cloudConvs) => {
        setConversations(cloudConvs);
      }),
      subscribeMemoriesCloud(uid, (cloudMems) => {
        setMemories(cloudMems);
      }),
      subscribePromptsCloud(uid, (cloudPrompts) => {
        const catMap = loadPromptCategoryMap();
        setPrompts(
          cloudPrompts.map((p) => (catMap[p.id] ? { ...p, category: catMap[p.id] } : p))
        );
      }),
      subscribePlannerTasksCloud(uid, (cloudTasks) => {
        setPlannerTasks(cloudTasks);
      }),
      subscribeFeedbackCloud(uid, isOwnerAdmin, (cloudFeedback) => {
        setFeedbackItems(cloudFeedback);
      }),
      subscribeShopOrdersCloud(uid, isOwnerAdmin, (cloudOrders) => {
        setShopOrders(cloudOrders);
      }),
      subscribeUserEntitlementCloud(uid, (cloudEnt) => {
        setUserEntitlement(cloudEnt);
      }),
    ];

    if (isOwnerAdmin) {
      unsubs.push(
        subscribeAllEntitlementsCloud((list) => {
          setAllEntitlements(list);
        })
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, isOwnerAdmin]);

  // Subscribe to active conversation's messages
  useEffect(() => {
    if (!activeConversationId) {
      if (!isStreamingRef.current) {
        setMessages([]);
      }
      return;
    }
    if (!user) {
      // Never clobber an active turn's live streaming placeholder when a brand-new conversation ID is assigned
      if (!isStreamingRef.current) {
        setMessages(loadLocalMessages(activeConversationId));
      }
      return;
    }

    const unsub = subscribeMessagesCloud(user.uid, activeConversationId, (cloudMsgs) => {
      // Do not overwrite live streaming token buffer while mid-stream
      if (!isStreamingRef.current) {
        setMessages((prev) => {
          // Guard against momentary empty cloud snapshot right after local optimistic render
          if (cloudMsgs.length === 0 && prev.some((m) => m.conversationId === activeConversationId)) {
            return prev;
          }
          return cloudMsgs;
        });
      }
    });
    return () => unsub();
  }, [user, activeConversationId]);

  // Close model dropdown on outside click
  useEffect(() => {
    if (!modelDropdownOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-model-selector-trigger="true"]')) return;
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [modelDropdownOpen]);

  // Inspect browser notification & device permissions on workspace load
  useEffect(() => {
    let active = true;
    void inspectDevicePermissions().then((snap) => {
      if (!active) return;
      const granted = snap.notifications === 'granted';
      setNotificationsGranted(granted);
      if (!granted && !hasSeenPermissionsPrompt()) {
        setShowPermissionsBanner(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Notify user when a background AI response finishes while playing in Waiting Arcade or on another tab
  useEffect(() => {
    if (prevStreamingRef.current && !isStreaming) {
      if (waitingArcadeOpen || (typeof document !== 'undefined' && document.hidden)) {
        setChatCompletedNotice('Your ApexNova AI response has finished generating!');
        sendApexNotification('ApexNova AI Response Ready', 'Your answer is ready to view.');
      }
    }
    if (isStreaming) {
      setChatCompletedNotice(null);
    }
    prevStreamingRef.current = isStreaming;
  }, [isStreaming, waitingArcadeOpen]);

  const activeBuildStatus = useMemo<{
    busy: boolean;
    label: string;
    progress: number;
    logs: StudioBuildLogEntry[];
    completedNotice: string | null;
  }>(() => {
    if (studioBuildStatus.busy) {
      return {
        busy: true,
        label: studioBuildStatus.label || 'ApexNova Studio is building your project...',
        progress: studioBuildStatus.progress > 0 ? studioBuildStatus.progress : 28,
        logs: studioBuildStatus.logs,
        completedNotice: null,
      };
    }
    if (isStreaming) {
      return {
        busy: true,
        label: 'ApexNova AI is generating your answer...',
        progress: 64,
        logs: [
          {
            id: 'chat-stream-log',
            time: new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            message: 'Streaming verified response in active chat thread',
            status: 'active',
          },
        ],
        completedNotice: null,
      };
    }
    const notice = studioBuildStatus.completedNotice || chatCompletedNotice;
    return {
      busy: false,
      label: '',
      progress: studioBuildStatus.progress,
      logs: studioBuildStatus.logs,
      completedNotice: notice,
    };
  }, [studioBuildStatus, isStreaming, chatCompletedNotice]);

  // Smart scroll tracking — anchor ONCE at the top of each newly started AI response (never drag reader to bottom while streaming)
  const handleMessagesScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isUp = distFromBottom > 48;
    userScrolledUpRef.current = isUp;
    setShowScrollToBottom(distFromBottom > (isStreaming ? 84 : 160));
  };

  const scrollToLatestMessage = () => {
    userScrolledUpRef.current = false;
    setShowScrollToBottom(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || messages.length === 0) {
      setShowScrollToBottom(false);
      return;
    }

    const lastMsg = messages[messages.length - 1];
    if (lastMsg?.role === 'assistant' && anchoredAssistantIdRef.current !== lastMsg.id) {
      anchoredAssistantIdRef.current = lastMsg.id;
      const raf = window.requestAnimationFrame(() => {
        const escaped =
          typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(lastMsg.id)
            : lastMsg.id.replace(/["\\]/g, '\\$&');
        const msgEl = container.querySelector<HTMLElement>(`[data-message-id="${escaped}"]`);
        if (msgEl) {
          msgEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (lastMsg?.role === 'user' && !userScrolledUpRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    // While AI streams past the viewport fold (or user scrolled up), show the floating 'New response below' badge
    const raf = window.requestAnimationFrame(() => {
      const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      setShowScrollToBottom(distFromBottom > (isStreaming ? 84 : 160));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [messages, isStreaming]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const refreshCommunityCatalog = useCallback(async () => {
    try {
      const data = await fetchCommunityCatalog(user);
      setCommunityCatalog(data);
    } catch {
      // non-fatal on offline boot
    }
  }, [user]);

  useEffect(() => {
    void refreshCommunityCatalog();
  }, [refreshCommunityCatalog]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sharedSlug = params.get('assistant');
      if (sharedSlug) {
        fetchSharedAssistant(sharedSlug)
          .then((assistant) => {
            setActiveAssistant(assistant);
            showToast(`Loaded shared assistant: ${assistant.name}`);
          })
          .catch(() => {});
      }
    } catch {
      // ignore URL parse error
    }
  }, []);

  const activeInstalledPlugins = useMemo(() => {
    if (!communityCatalog) return [];
    const enabledIds = new Set(
      communityCatalog.installedPlugins.filter((r) => r.enabled).map((r) => r.pluginId)
    );
    return communityCatalog.plugins.filter((p) => enabledIds.has(p.id));
  }, [communityCatalog]);

  const activeModelObj = useMemo(() => {
    const exact = models.find((m) => m.id === selectedModel);
    if (exact) return exact;
    if (selectedModel.includes('/')) {
      const tail = selectedModel.split('/').pop() || selectedModel;
      const pretty =
        selectedModel === 'apexnova/max-2'
          ? 'ApexNova Max 2'
          : selectedModel === 'apexnova/max'
          ? 'ApexNova Max'
          : selectedModel === 'openrouter/auto'
          ? 'ApexNova Auto'
          : selectedModel === 'openrouter/free'
          ? 'ApexNova Free Core'
          : `ApexNova · ${tail.replace(/:free$/, '').replace(/[-_]/g, ' ')}`;
      return {
        id: selectedModel,
        provider: 'openrouter' as const,
        label: pretty,
        shortLabel: pretty.slice(0, 24),
        tagline: 'OpenRouter live catalogue model',
        description: selectedModel,
        available: true,
        supportsStreaming: true,
        supportsSearch: false,
        supportsVision: true,
        category: 'flagship' as const,
        speedLabel: 'OR',
      };
    }
    return models[0] ?? FALLBACK_MODELS[0];
  }, [models, selectedModel]);

  const handleUpdateSettings = useCallback(
    async (next: UserSettings) => {
      setSettings(next);
      saveLocalSettings(next);
      if (user) {
        await upsertUserSettingsCloud(user.uid, next);
      }
    },
    [user]
  );

  const handlePerformanceModeChange = useCallback(
    (nextMode: PerformanceMode) => {
      const nextSettings: UserSettings = { ...settings, performanceMode: nextMode };
      void handleUpdateSettings(nextSettings);
      const label =
        nextMode === 'quick'
          ? 'Quick (Ultra-fast TTFT)'
          : nextMode === 'deep'
          ? 'Deep (Full reasoning)'
          : 'Balanced (Smart speed + depth)';
      showToast(`AI Speed Mode: ${label}`);
    },
    [settings, handleUpdateSettings, showToast]
  );

  const totalActivityPrompts = Math.max(activityStats.totalMessages, engagement.totalPrompts);

  const hasApexMaxUnlock = useMemo(() => {
    if (isOwnerAdmin) return true;
    const activeCatalog = (shopItems.length > 0 ? shopItems : DEFAULT_SHOP_ITEMS).filter(
      (item) => item.active
    );
    if (!user || activeCatalog.length === 0) return false;
    const ownedItemIds = new Set(
      shopOrders
        .filter((o) => o.buyerUid === user.uid && o.status === 'active')
        .map((o) => o.itemId)
    );
    return ownedItemIds.size >= activeCatalog.length && totalActivityPrompts >= 50;
  }, [isOwnerAdmin, shopItems, shopOrders, user, totalActivityPrompts]);

  const canAccessModel = useCallback(
    (m: ModelDefinition) => {
      if (!m.available) return false;
      if (m.ownerOnly) return isOwnerAdmin;
      if (m.requiresAllPurchasesAndTopUsage) return hasApexMaxUnlock;
      if (isOwnerAdmin) return true;
      const required: EntitlementTier = m.minTier ?? 'free';
      return TIER_ORDER[effectiveUserTier] >= TIER_ORDER[required];
    },
    [effectiveUserTier, isOwnerAdmin, hasApexMaxUnlock]
  );

  const groupedModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    const filtered = models.filter((m) => {
      if (!q) return true;
      return (
        m.shortLabel.toLowerCase().includes(q) ||
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.capabilities.some((c) => c.toLowerCase().includes(q))
      );
    });
    return MODEL_CATEGORY_META.map((cat) => ({
      ...cat,
      items: filtered.filter((m) => (m.category ?? 'core') === cat.id),
    })).filter((group) => group.items.length > 0);
  }, [models, modelSearch]);

  const handleSelectMode = (nextMode: AIModeId) => {
    setMode(nextMode);
    const modeDef = MODE_MAP[nextMode];
    if (modeDef) {
      setWebSearchEnabled(modeDef.defaultWebSearch);
      const recommended = models.find((m) => m.id === modeDef.recommendedModel);
      if (recommended && canAccessModel(recommended)) {
        setSelectedModel(recommended.id);
      }
    }
  };

  const handleNewChat = useCallback(() => {
    console.log('[APEXNOVA:handleNewChat] Triggered', {
      hadAbortController: Boolean(abortControllerRef.current),
      wasStreamingRef: isStreamingRef.current,
    });
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isStreamingRef.current = false;
    setIsStreaming(false);
    setActiveConversationId(null);
    setMessages([]);
    setAttachments([]);
    setComposerText('');
    setChatSearchOpen(false);
    setChatSearchQuery('');
    setChatSearchActiveIdx(0);
    userScrolledUpRef.current = false;
    if (welcomeScrollRef.current) {
      welcomeScrollRef.current.scrollTop = 0;
    }
    // Synchronously bump focus signal so ChatComposer's useLayoutEffect focuses before paint (zero frame delay)
    setFocusTriggerSignal((n) => {
      const next = n + 1;
      console.log('[APEXNOVA:handleNewChat] Bumped focusTriggerSignal', { next });
      return next;
    });
  }, []);

  // Capture optional inbound referral link (?ref=...) cleanly once on app boot
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref');
      if (ref && captureInboundReferral(ref)) {
        showToast('Welcome to ApexNova AI — invited via friend link.');
      }
    } catch {
      // Ignore malformed query parameters safely
    }
  }, [showToast]);

  // Android hardware back & predictive back navigation stack
  const hasAnyModalOrOverlayOpen = Boolean(
    commandPaletteOpen ||
      shortcutsModalOpen ||
      shareModalOpen ||
      playComplianceOpen ||
      feedbackOpen ||
      ownerTwoFactorOpen ||
      permissionsHubOpen ||
      diagnosticsOpen ||
      discoverOpen ||
      commandCenterOpen ||
      studioOpen ||
      visualStudioOpen ||
      researchOpen ||
      councilOpen ||
      conversationalVoiceOpen ||
      liveVoiceOpen ||
      waitingArcadeOpen ||
      gamePilotOpen ||
      offlineHubOpen ||
      projectsOpen ||
      promptsOpen ||
      workspaceOpen ||
      plannerOpen ||
      productivityOpen ||
      learningOpen ||
      trustCentreOpen ||
      gitHubModalOpen ||
      shopOpen ||
      profileModalOpen ||
      settingsOpen ||
      authTermsOpen ||
      sidebarOpen ||
      headerMoreOpen ||
      modelDropdownOpen ||
      chatSearchOpen
  );

  const handleAndroidBackNavigation = useCallback((): boolean => {
    if (commandPaletteOpen) { setCommandPaletteOpen(false); return true; }
    if (shortcutsModalOpen) { setShortcutsModalOpen(false); return true; }
    if (shareModalOpen) { setShareModalOpen(false); return true; }
    if (playComplianceOpen) { setPlayComplianceOpen(false); return true; }
    if (feedbackOpen) { setFeedbackOpen(false); return true; }
    if (ownerTwoFactorOpen) { setOwnerTwoFactorOpen(false); return true; }
    if (permissionsHubOpen) { setPermissionsHubOpen(false); return true; }
    if (diagnosticsOpen) { setDiagnosticsOpen(false); return true; }
    if (discoverOpen) { setDiscoverOpen(false); return true; }
    if (commandCenterOpen) { setCommandCenterOpen(false); return true; }
    if (studioOpen) { setStudioOpen(false); return true; }
    if (visualStudioOpen) { setVisualStudioOpen(false); return true; }
    if (googleWorkspaceOpen) { setGoogleWorkspaceOpen(false); return true; }
    if (researchOpen) { setResearchOpen(false); return true; }
    if (councilOpen) { setCouncilOpen(false); return true; }
    if (conversationalVoiceOpen) { setConversationalVoiceOpen(false); return true; }
    if (liveVoiceOpen) { setLiveVoiceOpen(false); return true; }
    if (waitingArcadeOpen) { setWaitingArcadeOpen(false); return true; }
    if (gamePilotOpen) { setGamePilotOpen(false); return true; }
    if (offlineHubOpen) { setOfflineHubOpen(false); return true; }
    if (projectsOpen) { setProjectsOpen(false); return true; }
    if (promptsOpen) { setPromptsOpen(false); return true; }
    if (workspaceOpen) { setWorkspaceOpen(false); return true; }
    if (plannerOpen) { setPlannerOpen(false); return true; }
    if (productivityOpen) { setProductivityOpen(false); return true; }
    if (learningOpen) { setLearningOpen(false); return true; }
    if (trustCentreOpen) { setTrustCentreOpen(false); return true; }
    if (gitHubModalOpen) { setGitHubModalOpen(false); return true; }
    if (shopOpen) { setShopOpen(false); return true; }
    if (profileModalOpen) {
      setProfileModalOpen(false);
      setProfileIsOnboarding(false);
      return true;
    }
    if (settingsOpen) { setSettingsOpen(false); return true; }
    if (authTermsOpen) { setAuthTermsOpen(false); return true; }
    if (sidebarOpen) { setSidebarOpen(false); return true; }
    if (headerMoreOpen) { setHeaderMoreOpen(false); return true; }
    if (modelDropdownOpen) { setModelDropdownOpen(false); return true; }
    if (chatSearchOpen) { setChatSearchOpen(false); return true; }
    // If user is inside an active conversation, Android Back returns smoothly to Home
    if (activeConversationId || messages.length > 0) {
      handleNewChat();
      return true;
    }
    return false;
  }, [
    activeConversationId,
    authTermsOpen,
    chatSearchOpen,
    commandCenterOpen,
    commandPaletteOpen,
    conversationalVoiceOpen,
    councilOpen,
    diagnosticsOpen,
    discoverOpen,
    feedbackOpen,
    gitHubModalOpen,
    handleNewChat,
    headerMoreOpen,
    learningOpen,
    liveVoiceOpen,
    messages.length,
    modelDropdownOpen,
    ownerTwoFactorOpen,
    permissionsHubOpen,
    plannerOpen,
    playComplianceOpen,
    productivityOpen,
    profileModalOpen,
    projectsOpen,
    promptsOpen,
    researchOpen,
    settingsOpen,
    shareModalOpen,
    shopOpen,
    shortcutsModalOpen,
    sidebarOpen,
    studioOpen,
    trustCentreOpen,
    visualStudioOpen,
    waitingArcadeOpen,
    gamePilotOpen,
    offlineHubOpen,
    workspaceOpen,
  ]);

  useAndroidBackHandler(
    handleAndroidBackNavigation,
    hasAnyModalOrOverlayOpen || Boolean(activeConversationId) || messages.length > 0
  );

  // Local in-thread conversation search matching & auto-scroll
  const chatSearchMatches = useMemo(() => {
    const q = chatSearchQuery.trim();
    if (!chatSearchOpen || !q) {
      return { matchedMessageIds: [] as string[], totalOccurrences: 0 };
    }
    const matchedMessageIds: string[] = [];
    let totalOccurrences = 0;
    for (const msg of messages) {
      const hits = countKeywordMatches(msg.content, q);
      if (hits > 0) {
        matchedMessageIds.push(msg.id);
        totalOccurrences += hits;
      }
    }
    return { matchedMessageIds, totalOccurrences };
  }, [chatSearchOpen, chatSearchQuery, messages]);

  const activeSearchMessageId =
    chatSearchOpen && chatSearchMatches.matchedMessageIds.length > 0
      ? chatSearchMatches.matchedMessageIds[
          ((chatSearchActiveIdx % chatSearchMatches.matchedMessageIds.length) +
            chatSearchMatches.matchedMessageIds.length) %
            chatSearchMatches.matchedMessageIds.length
        ]
      : null;

  useEffect(() => {
    setChatSearchActiveIdx(0);
  }, [chatSearchQuery, activeConversationId]);

  useEffect(() => {
    if (!chatSearchOpen) return;
    const id = window.requestAnimationFrame(() => {
      chatSearchInputRef.current?.focus();
      chatSearchInputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(id);
  }, [chatSearchOpen]);

  useEffect(() => {
    if (!chatSearchOpen || !activeSearchMessageId || !scrollContainerRef.current) return;
    const escapedId = activeSearchMessageId.replace(/"/g, '\\"');
    const target = scrollContainerRef.current.querySelector<HTMLElement>(
      `[data-message-id="${escapedId}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [chatSearchOpen, activeSearchMessageId, chatSearchActiveIdx]);

  // Keep per-user Voice Session Archive synchronized when account scope changes
  useEffect(() => {
    setVoiceSessions(loadVoiceSessions(user?.uid || 'guest'));
  }, [user?.uid]);

  // Global keyboard shortcuts (Ctrl+K Command Palette, Ctrl+Shift+C Command Center, Ctrl+/ or ? Shortcuts, Ctrl+F Find in Chat, Alt+M Mic, Alt+P Pause Audio)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (mod && key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if (mod && e.shiftKey && key === 'c') {
        e.preventDefault();
        setCommandCenterOpen((v) => !v);
      } else if ((mod && e.key === '/') || (!mod && !e.altKey && !isEditable && e.key === '?')) {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
      } else if (mod && !e.shiftKey && !e.altKey && key === 'f' && messages.length > 0 && !conversationalVoiceOpen) {
        e.preventDefault();
        setChatSearchOpen(true);
        window.requestAnimationFrame(() => {
          chatSearchInputRef.current?.focus();
          chatSearchInputRef.current?.select();
        });
      } else if (mod && e.shiftKey && key === 'n') {
        e.preventDefault();
        handleNewChat();
      } else if ((e.altKey && !mod && key === 'm') || (mod && e.shiftKey && key === 'm')) {
        e.preventDefault();
        const toggled = dispatchGlobalMicToggle();
        if (toggled) {
          showToast('Microphone toggled (Alt+M)');
        }
      } else if ((e.altKey && !mod && key === 'p') || (mod && e.shiftKey && e.key === '.')) {
        e.preventDefault();
        const outcome = togglePauseGlobalAudio();
        if (outcome === 'paused') {
          showToast('Audio output paused (Alt+P to resume)');
        } else if (outcome === 'resumed') {
          showToast('Audio output resumed (Alt+P to pause)');
        } else {
          showToast('No active AI audio playing right now');
        }
      } else if (mod && e.key === ',') {
        e.preventDefault();
        setSettingsTab('general');
        setSettingsOpen(true);
      } else if (e.key === 'Escape') {
        setChatSearchOpen(false);
        setCommandPaletteOpen(false);
        setShortcutsModalOpen(false);
        setCommandCenterOpen(false);
        setWaitingArcadeOpen(false);
        setPermissionsHubOpen(false);
        setSidebarOpen(false);
        setModelDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [conversationalVoiceOpen, handleNewChat, messages.length, showToast]);

  const handleCopyConversationSummary = useCallback(async () => {
    if (messages.length === 0 || copyingSummary) return;
    setCopyingSummary(true);
    const activeConv = conversations.find((c) => c.id === activeConversationId);
    const title = activeConv?.title || 'ApexNova AI Conversation';
    const cleanTurns = messages
      .filter((m) => m.content.trim() && !m.error)
      .map((m) => ({ role: m.role, content: m.content.trim() }));

    const buildFallbackMarkdown = () => {
      const userPts = cleanTurns
        .filter((m) => m.role === 'user')
        .slice(-5)
        .map((m) => `- ${m.content.replace(/\s+/g, ' ').slice(0, 140)}`);
      const lastReply =
        cleanTurns
          .filter((m) => m.role === 'assistant')
          .slice(-1)[0]
          ?.content.replace(/\s+/g, ' ')
          .slice(0, 260) || 'Conversation recap generated locally.';
      return [
        `### ${title}`,
        `> **TL;DR:** ${lastReply}`,
        '',
        '**Key Topics Discussed**',
        ...(userPts.length ? userPts : ['- General discussion']),
      ].join('\n');
    };

    try {
      let markdown = '';
      try {
        markdown = await requestConversationSummary({
          title,
          messages: cleanTurns,
          preferredLanguage: experiencePrefs.preferredLanguage,
        });
      } catch {
        markdown = buildFallbackMarkdown();
      }
      if (!markdown.trim()) markdown = buildFallbackMarkdown();
      await navigator.clipboard.writeText(markdown);
      setCopiedSummary(true);
      showToast('Conversation summary copied — ready for Notion or Slack');
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      showToast('Could not copy summary to clipboard.');
    } finally {
      setCopyingSummary(false);
    }
  }, [
    messages,
    copyingSummary,
    conversations,
    activeConversationId,
    experiencePrefs.preferredLanguage,
    showToast,
  ]);

  const handleExportConversationPdf = useCallback(async () => {
    if (messages.length === 0) {
      showToast('Start a conversation first before exporting to PDF.');
      return;
    }
    try {
      const { exportConversationToPdf } = await import('./lib/pdfExport');
      const activeConv = conversations.find((c) => c.id === activeConversationId);
      const title =
        activeConv?.title ||
        messages.find((m) => m.role === 'user')?.content.slice(0, 72) ||
        'ApexNova AI Conversation';
      const result = exportConversationToPdf({
        title,
        modeLabel: MODE_MAP[mode]?.label || mode,
        modelLabel: activeModelObj?.label || selectedModel,
        messages,
      });
      showToast(
        `Exported PDF (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}, ${result.messageCount} messages)`
      );
    } catch {
      showToast('Could not generate PDF archive. Please try again.');
    }
  }, [messages, conversations, activeConversationId, mode, activeModelObj, selectedModel, showToast]);

  const handleSelectConversation = (convId: string) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isStreamingRef.current = false;
    setIsStreaming(false);
    setActiveConversationId(convId);
    setChatSearchOpen(false);
    setChatSearchQuery('');
    setChatSearchActiveIdx(0);
    const conv = conversations.find((c) => c.id === convId);
    if (conv) {
      setMode(conv.mode);
      setSelectedModel(conv.model);
      setWebSearchEnabled(conv.mode === 'research');
    }
    if (!user) {
      const localMsgs = loadLocalMessages(convId);
      setMessages(localMsgs.length > 0 ? localMsgs : swCachedMessagesRef.current[convId] || []);
    } else if (!navigator.onLine && swCachedMessagesRef.current[convId]) {
      setMessages(swCachedMessagesRef.current[convId]);
    }
    userScrolledUpRef.current = false;
  };

  const handleAddMemory = useCallback(
    async (content: string, category: MemoryItem['category'], sourceConversationId = '') => {
      const cleaned = content.trim().slice(0, 1000);
      if (!cleaned) return;
      const item: MemoryItem = {
        id: createSafeId('mem'),
        content: cleaned,
        category,
        sourceConversationId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      if (user && navigator.onLine) {
        try {
          await createMemoryCloud(user.uid, item);
          return;
        } catch {
          // Fall through to local + sync queue when offline or unreachable
        }
      }
      setMemories((prev) => {
        const next = [item, ...prev];
        saveLocalMemories(next);
        return next;
      });
      if (user) {
        void enqueueOfflineSyncAction({
          scopeKey: user.uid,
          kind: 'memory_add',
          entityId: item.id,
          payload: { content: cleaned, category, sourceConversationId },
        });
      }
    },
    [user]
  );

  const handleEditMemory = async (
    id: string,
    content: string,
    category: MemoryItem['category']
  ) => {
    const cleaned = content.trim().slice(0, 1000);
    if (!cleaned) return;
    if (user) {
      await updateMemoryCloud(user.uid, id, { content: cleaned, category });
    } else {
      setMemories((prev) => {
        const next = prev.map((m) =>
          m.id === id ? { ...m, content: cleaned, category, updatedAt: Date.now() } : m
        );
        saveLocalMemories(next);
        return next;
      });
    }
    showToast('Memory updated');
  };

  const handleDeleteMemory = async (id: string) => {
    if (user) {
      await deleteMemoryCloud(user.uid, id);
    } else {
      setMemories((prev) => {
        const next = prev.filter((m) => m.id !== id);
        saveLocalMemories(next);
        return next;
      });
    }
  };

  const handleClearAllMemories = async () => {
    if (user) {
      for (const m of memories) {
        await deleteMemoryCloud(user.uid, m.id);
      }
    } else {
      setMemories([]);
      saveLocalMemories([]);
    }
    showToast('All memories cleared');
  };

  const handleCreateProject = async (data: {
    name: string;
    description: string;
    instructions: string;
    color: string;
    category?: ProjectCategory;
  }) => {
    const project: Project = {
      id: createSafeId('proj'),
      name: data.name,
      description: data.description,
      instructions: data.instructions,
      color: data.color,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (user) {
      await createProjectCloud(user.uid, project);
    } else {
      setProjects((prev) => {
        const next = [project, ...prev];
        saveLocalProjects(next);
        return next;
      });
    }
    if (data.category) {
      setProjectMetaMap((prev) => {
        const next = {
          ...prev,
          [project.id]: { category: data.category!, docIds: [] },
        };
        saveProjectMetaMap(user?.uid || 'guest', next);
        return next;
      });
    }
    setActiveProjectId(project.id);
    showToast(`Workspace "${project.name}" created`);
  };

  const handleToggleProjectDoc = useCallback(
    (projectId: string, docId: string) => {
      setProjectMetaMap((prev) => {
        const existing = prev[projectId] || { category: 'coding' as ProjectCategory, docIds: [] };
        const has = existing.docIds.includes(docId);
        const nextDocIds = has
          ? existing.docIds.filter((id) => id !== docId)
          : [...existing.docIds, docId];
        const next = {
          ...prev,
          [projectId]: { ...existing, docIds: nextDocIds },
        };
        saveProjectMetaMap(user?.uid || 'guest', next);
        return next;
      });
    },
    [user?.uid]
  );

  const handleDeleteProject = async (id: string) => {
    if (activeProjectId === id) setActiveProjectId('');
    if (user) {
      await deleteProjectCloud(user.uid, id);
    } else {
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== id);
        saveLocalProjects(next);
        return next;
      });
    }
    setProjectMetaMap((prev) => {
      const next = { ...prev };
      delete next[id];
      saveProjectMetaMap(user?.uid || 'guest', next);
      return next;
    });
  };

  const handleCreatePrompt = async (data: {
    title: string;
    content: string;
    mode: AIModeId;
    category?: PromptCategory;
  }) => {
    const item: SavedPrompt = {
      id: createSafeId('prm'),
      ...data,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (data.category) {
      savePromptCategoryEntry(item.id, data.category);
    }
    if (user) {
      await createPromptCloud(user.uid, item);
    } else {
      setPrompts((prev) => {
        const next = [item, ...prev];
        saveLocalPrompts(next);
        return next;
      });
    }
  };

  const handleDeletePrompt = async (id: string) => {
    if (user) {
      await deletePromptCloud(user.uid, id);
    } else {
      setPrompts((prev) => {
        const next = prev.filter((p) => p.id !== id);
        saveLocalPrompts(next);
        return next;
      });
    }
  };

  const handlePinConversation = async (id: string) => {
    const target = conversations.find((c) => c.id === id);
    if (!target) return;
    if (user) {
      await updateConversationMetaCloud(user.uid, id, {
        title: target.title,
        pinned: !target.pinned,
        projectId: target.projectId,
      });
    } else {
      setConversations((prev) => {
        const next = prev
          .map((c) => (c.id === id ? { ...c, pinned: !c.pinned, updatedAt: Date.now() } : c))
          .sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.updatedAt - a.updatedAt));
        saveLocalConversations(next);
        return next;
      });
    }
  };

  const handleRenameConversation = async (id: string, newTitle: string) => {
    const target = conversations.find((c) => c.id === id);
    if (!target) return;
    if (user && navigator.onLine) {
      try {
        await updateConversationMetaCloud(user.uid, id, {
          title: newTitle,
          pinned: target.pinned,
          projectId: target.projectId,
        });
        return;
      } catch {
        // Queue offline rename if cloud fails
      }
    }
    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === id ? { ...c, title: newTitle, updatedAt: Date.now() } : c
      );
      saveLocalConversations(next);
      return next;
    });
    if (user) {
      void enqueueOfflineSyncAction({
        scopeKey: user.uid,
        kind: 'conv_rename',
        entityId: id,
        payload: { convId: id, title: newTitle, pinned: target.pinned, projectId: target.projectId },
      });
    }
  };

  const handleDeleteConversation = async (id: string) => {
    if (activeConversationId === id) {
      handleNewChat();
    }
    if (user && navigator.onLine) {
      try {
        await deleteConversationCloud(user.uid, id);
        return;
      } catch {
        // Queue offline delete if cloud fails
      }
    }
    deleteLocalMessages(id);
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveLocalConversations(next);
      return next;
    });
    if (user) {
      void enqueueOfflineSyncAction({
        scopeKey: user.uid,
        kind: 'conv_delete',
        entityId: id,
        payload: { convId: id },
      });
    }
  };

  const handleExportConversation = (id: string) => {
    const conv = conversations.find((c) => c.id === id);
    const convMsgs = id === activeConversationId ? messages : loadLocalMessages(id);
    const md = [
      `# ${conv?.title || 'ApexNova AI Conversation'}`,
      `Exported: ${new Date().toISOString()}`,
      '',
      ...convMsgs.map(
        (m) =>
          `## ${m.role === 'user' ? 'User' : 'ApexNova AI'} (${MODE_MAP[m.mode]?.label ?? m.mode})\n\n${m.content}\n`
      ),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(conv?.title || 'apexnova-chat').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      brand: 'ApexNova AI',
      settings,
      projects,
      memories,
      prompts,
      conversations: conversations.map((c) => ({
        ...c,
        messages: c.id === activeConversationId ? messages : loadLocalMessages(c.id),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apexnova-ai-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStopGeneration = () => {
    console.log('[APEXNOVA:handleStopGeneration] Aborting active stream', {
      hadController: Boolean(abortControllerRef.current),
      wasStreamingRef: isStreamingRef.current,
    });
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isStreamingRef.current = false;
    setIsStreaming(false);
  };

  // Core send / stream orchestration
  const executeTurn = async (params: {
    promptText: string;
    turnAttachments: AttachmentPayload[];
    overrideMode?: AIModeId;
    overrideModel?: string;
    baseMessages?: ChatMessage[];
    existingConvId?: string | null;
  }) => {
    console.log('[APEXNOVA:executeTurn] ENTRY', {
      rawPromptLength: params.promptText.length,
      rawPromptPreview: params.promptText.slice(0, 80),
      attachmentsCount: params.turnAttachments.length,
      overrideMode: params.overrideMode ?? null,
      overrideModel: params.overrideModel ?? null,
      existingConvId: params.existingConvId ?? activeConversationId ?? null,
      priorIsStreamingRef: isStreamingRef.current,
      hadPriorAbortController: Boolean(abortControllerRef.current),
    });

    // Block non-founder chat requests before user chooses Personal Key or Guest Mode
    if (aiAccessMode === 'unset' && !isFounderSession) {
      return;
    }

    const preCheckModel = params.overrideModel ?? selectedModel;
    const preCheckIsOpenAI = isOpenAIModelId(preCheckModel);
    // Always ask non-founder users for their own OpenAI API key or Guest Mode when using an OpenAI model
    if (
      preCheckIsOpenAI &&
      !isFounderSession &&
      openaiAccessChoice === 'unset' &&
      !getActivePersonalOpenAIKey()
    ) {
      setOpenaiPendingModelId(preCheckModel);
      setOpenaiKeyModalOpen(true);
      return;
    }

    const usingGuestQuotaForTurn =
      !isFounderSession &&
      !effectiveOffline &&
      (preCheckIsOpenAI ? openaiAccessChoice !== 'personal_key' : aiAccessMode === 'guest');

    // Block non-founder guest requests locally once the server-confirmed daily allowance of 5 is reached
    if (usingGuestQuotaForTurn) {
      if (guestQuota && guestQuota.unavailable) {
        showToast(
          guestQuota.error ||
            'Guest mode is temporarily unavailable. Connect your own API key to continue.'
        );
        return;
      }
      if (guestQuota && guestQuota.remaining <= 0) {
        setGuestLimitModalOpen(true);
        return;
      }
    }

    // Always cleanly abort and reset any leftover controller before starting a fresh turn
    if (abortControllerRef.current) {
      console.log('[APEXNOVA:executeTurn] Aborting leftover AbortController before new turn');
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isStreamingRef.current = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    isStreamingRef.current = true;
    setIsStreaming(true);

    const activeMode = params.overrideMode ?? mode;
    const modeDef = MODE_MAP[activeMode] ?? MODE_MAP.instant;

    // 1. Client-side PII Privacy Shield before leaving browser
    let cleanPromptText = params.promptText.trim();
    if (!cleanPromptText && params.turnAttachments.length === 0) {
      console.warn('[APEXNOVA:executeTurn] ABORTED — empty promptText and zero attachments!');
      if (abortControllerRef.current === controller) {
        isStreamingRef.current = false;
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
      return;
    }
    let piiMaskedCount = 0;
    if (experiencePrefs.piiShieldEnabled && cleanPromptText) {
      const shieldResult = redactSensitiveInput(cleanPromptText, {
        maskContacts: Boolean(experiencePrefs.piiMaskContacts),
      });
      if (shieldResult.totalMasked > 0) {
        cleanPromptText = shieldResult.sanitizedText;
        piiMaskedCount = shieldResult.totalMasked;
        bumpSafetyStats({ piiTokensShielded: piiMaskedCount });
        showToast(
          `Privacy Shield masked ${piiMaskedCount} sensitive token${piiMaskedCount === 1 ? '' : 's'} before sending`
        );
      }
    }

    // 2. Smart Model Auto-Router (when enabled and no explicit model override)
    let effectiveModel = params.overrideModel ?? selectedModel;
    if (effectiveModel === 'apexnova-max') effectiveModel = 'apexnova/max';
    if (effectiveModel === 'apexnova-max-2') effectiveModel = 'apexnova/max-2';
    // Guard against stale owner-only model selection when guest/non-owner or auth hasn't hydrated yet
    if (effectiveModel === 'apexnova/max-2' && (!user || !isOwnerAdmin)) {
      effectiveModel = 'openrouter/auto';
    }
    let autoRouteReason: string | null = null;
    if (experiencePrefs.autoRouteModels && !params.overrideModel && cleanPromptText) {
      const routed = chooseSmartModel({
        prompt: cleanPromptText,
        mode: activeMode,
        currentModelId: effectiveModel,
        models,
        canAccess: canAccessModel,
      });
      if (routed.modelId !== effectiveModel && routed.reason) {
        effectiveModel = routed.modelId;
        autoRouteReason = routed.reason;
        bumpSafetyStats({ autoRoutedTurns: 1 });
      }
    }

    const effectiveSearch = webSearchEnabled || activeMode === 'research';

    const now = Date.now();
    const priorMessages = params.baseMessages ?? messages;
    let convId = params.existingConvId !== undefined ? params.existingConvId : activeConversationId;
    const isBrandNewConv = !convId;

    const initialTitle =
      cleanPromptText.slice(0, 56) ||
      params.turnAttachments[0]?.name ||
      'New Conversation';

    let cloudSaveChain: Promise<void> = Promise.resolve();

    if (!convId) {
      convId = createSafeId('conv');
      const newConv: Conversation = {
        id: convId,
        projectId: activeProjectId,
        title: initialTitle,
        mode: activeMode,
        model: effectiveModel,
        pinned: false,
        messageCount: 0,
        lastMessagePreview: params.promptText.trim().slice(0, 180),
        createdAt: now,
        updatedAt: now,
      };
      setActiveConversationId(convId);
      // Optimistically insert conversation immediately so Sidebar, Projects, and Top Header always display it without waiting for cloud sync
      setConversations((prev) => {
        const next = [newConv, ...prev.filter((c) => c.id !== newConv.id)];
        if (!user) saveLocalConversations(next);
        return next;
      });
      if (user) {
        const uid = user.uid;
        cloudSaveChain = cloudSaveChain.then(() =>
          createConversationCloud(uid, newConv).catch(() => {})
        );
      }
    }

    const attMeta: AttachmentMeta[] = params.turnAttachments.map((a) => ({
      id: a.id,
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
      kind: a.kind,
      summary: a.summary,
    }));

    const userMsg: ChatMessage = {
      id: createSafeId('msg'),
      conversationId: convId,
      role: 'user',
      content: cleanPromptText || 'Analyze the attached file(s).',
      mode: activeMode,
      model: effectiveModel,
      sources: [],
      attachments: attMeta,
      chartSpec: '',
      thinkingNotes: '',
      createdAt: now,
      updatedAt: now,
    };

    const assistantMsgId = createSafeId('msg');
    const initialSteps: AIActivityStep[] = [
      ...(piiMaskedCount > 0
        ? [
            {
              id: 'step_pii',
              label: `Privacy Shield masked ${piiMaskedCount} sensitive item${piiMaskedCount === 1 ? '' : 's'}`,
              status: 'done' as const,
              timestamp: now,
            },
          ]
        : []),
      ...(autoRouteReason
        ? [
            {
              id: 'step_route',
              label: `Auto-routed engine (${autoRouteReason})`,
              status: 'done' as const,
              timestamp: now,
            },
          ]
        : []),
      {
        id: 'step_init',
        label: `Preparing ${modeDef.label}`,
        status: 'active',
        timestamp: now,
      },
    ];
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      conversationId: convId,
      role: 'assistant',
      content: '',
      mode: activeMode,
      model: effectiveModel,
      sources: [],
      attachments: [],
      chartSpec: '',
      thinkingNotes: '',
      createdAt: now + 1,
      updatedAt: now + 1,
      isStreaming: true,
      activitySteps: initialSteps,
    };

    const updatedWithBoth = [...priorMessages, userMsg, assistantPlaceholder];
    setMessages(updatedWithBoth);
    userScrolledUpRef.current = false;

    // Persist user message without blocking AI stream start (0ms latency)
    if (user) {
      const uid = user.uid;
      cloudSaveChain = cloudSaveChain.then(() => saveMessageCloud(uid, userMsg).catch(() => {}));
    } else {
      saveLocalMessages(convId, [...priorMessages, userMsg]);
    }

    console.log('[APEXNOVA:executeTurn] DISPATCHING_STREAM', {
      convId,
      activeMode,
      effectiveModel,
      cleanPromptLength: cleanPromptText.length,
      userMsgContentLength: userMsg.content.length,
      historyLength: priorMessages.length,
      effectiveSearch,
    });

    let fullContent = '';
    let collectedSources: SourceCitation[] = [];
    let collectedSteps: AIActivityStep[] = [...initialSteps];
    let collectedThinking = '';
    let collectedGeneratedMedia: GeneratedChatMedia | undefined;
    let resolvedModelName = effectiveModel;
    let resolvedDurationMs: number | undefined;
    let streamErr: string | undefined;

    // Detect direct photo/image or video/animation creation requests in chat
    const imageAttachmentForMedia = params.turnAttachments.find(
      (a) => a.kind === 'image' && Boolean(a.base64Data)
    );
    const detectedMediaIntent = detectChatMediaIntent(
      userMsg.content,
      Boolean(imageAttachmentForMedia)
    );

    const activePerformanceMode: PerformanceMode = settings.performanceMode ?? 'balanced';
    const historyWindow =
      activePerformanceMode === 'quick' ? 6 : activePerformanceMode === 'deep' ? 14 : 10;
    const historyForModel = priorMessages.slice(-historyWindow).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // Non-blocking parallel web-image lookup for visual real-world topics (adds 0ms to text TTFT)
    let collectedWebImages: WebImageCard[] = [];
    const visualQueries =
      activePerformanceMode !== 'quick' && !detectedMediaIntent
        ? extractVisualImageQueries(userMsg.content, activeMode)
        : [];
    if (visualQueries.length > 0) {
      void fetchWebImages(visualQueries, 1, 4)
        .then((cards) => {
          if (cards.length === 0 || controller.signal.aborted) return;
          collectedWebImages = cards;
          // Only attach gallery cards if the model didn't already embed inline web-image cards
          if (!/web-image:/i.test(fullContent)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, webImages: cards } : m
              )
            );
          }
        })
        .catch(() => {});
    }

    // Non-blocking parallel Google Maps grounding when Maps is toggled ON or location intent is detected
    let collectedMapsQuery: string | undefined;
    let collectedMapsPlaces: ChatMapsPlace[] | undefined;
    const mapsQueryCandidate = !effectiveOffline && !detectedMediaIntent
      ? extractMapsIntentQuery(userMsg.content, chatMapsEnabled)
      : null;
    if (mapsQueryCandidate) {
      collectedMapsQuery = mapsQueryCandidate;
      void requestGoogleMapsSearch({ query: mapsQueryCandidate })
        .then((mapsRes) => {
          if (controller.signal.aborted) return;
          if (Array.isArray(mapsRes.places) && mapsRes.places.length > 0) {
            collectedMapsPlaces = mapsRes.places.map((p) => ({
              title: p.title,
              uri: p.uri,
              placeId: p.placeId,
              reviewSnippets: p.reviewSnippets,
            }));
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, mapsQuery: mapsQueryCandidate, mapsPlaces: collectedMapsPlaces }
                : m
            )
          );
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, mapsQuery: mapsQueryCandidate } : m
            )
          );
        });
    }

    const pushActivityStep = (label: string, detail?: string) => {
      const prevSteps: AIActivityStep[] = collectedSteps.map((s) => ({ ...s, status: 'done' as const }));
      const last = prevSteps[prevSteps.length - 1];
      if (last && last.label === label && last.detail === detail) {
        collectedSteps = [
          ...prevSteps.slice(0, -1),
          { ...last, status: 'active' as const },
        ];
      } else {
        collectedSteps = [
          ...prevSteps,
          {
            id: `step_${Date.now()}_${prevSteps.length}`,
            label,
            detail,
            status: 'active' as const,
            timestamp: Date.now(),
          },
        ].slice(-8);
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, activitySteps: collectedSteps } : m))
      );
    };

    const linkedProjectDocs = activeProject
      ? (projectMetaMap[activeProject.id]?.docIds || [])
          .map((docId) => uploadedDocs.find((d) => d.id === docId))
          .filter((d): d is UploadedDocRecord => Boolean(d))
      : [];

    // 3. Hybrid BM25 + Semantic RAG across linked project docs (or all uploaded docs)
    const ragCandidateDocs = linkedProjectDocs.length > 0 ? linkedProjectDocs : uploadedDocs;
    const ragResult =
      ragCandidateDocs.length > 0
        ? retrieveHybridRagContext(userMsg.content, ragCandidateDocs, 4)
        : { matches: [], contextPrompt: '', citations: [] as SourceCitation[] };

    if (ragResult.matches.length > 0) {
      collectedSources = [...ragResult.citations];
      bumpSafetyStats({ ragChunksCited: ragResult.matches.length });
      pushActivityStep(
        `Retrieved ${ragResult.matches.length} document chunk${ragResult.matches.length === 1 ? '' : 's'} via Hybrid RAG`
      );
    }

    const projectFilesContext =
      ragResult.contextPrompt
        ? `\n\n${ragResult.contextPrompt}`
        : linkedProjectDocs.length > 0
        ? `\n\nLinked Project Files (${linkedProjectDocs.length}):\n` +
          linkedProjectDocs
            .map(
              (d) =>
                `- ${d.name} (${d.kind}): ${(d.extractedText || d.summary).slice(0, 1500)}`
            )
            .join('\n')
        : '';

    let authToken: string | null = activeIdToken;
    if (user && (!authToken || effectiveModel === 'apexnova/max-2')) {
      authToken = await user.getIdToken().catch(() => authToken);
      if (!authToken && effectiveModel === 'apexnova/max-2') {
        authToken = await user.getIdToken(true).catch(() => null);
      }
      if (!authToken && effectiveModel === 'apexnova/max-2') {
        effectiveModel = 'openrouter/auto';
      }
    }

    let receivedFirstDelta = false;
    let deltaRafId: number | null = null;
    const flushDeltaToUi = () => {
      deltaRafId = null;
      const snapshot = fullContent;
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, content: snapshot } : m))
      );
    };
    const cancelPendingDeltaFrame = () => {
      if (deltaRafId !== null) {
        window.cancelAnimationFrame(deltaRafId);
        deltaRafId = null;
      }
    };

    playUiSound('send');

    try {
      // Google Play 13+ Safe Content Filter — refuse sexual, violent, illegal, or self-harm requests immediately
      const safetyCheck = checkSafeContent(userMsg.content);
      if (!safetyCheck.safe) {
        fullContent =
          safetyCheck.refusalMessage ||
          "I can't help with that. Let's talk about something else.";
        resolvedModelName = 'apexnova-safety-guard';
        resolvedDurationMs = Math.max(10, Date.now() - now);
        flushDeltaToUi();
      } else if (effectiveOffline) {
        pushActivityStep('Running APEXNOVA Offline Edge AI', '100% on-device · zero internet needed');
        const offlineRes = generateOfflineAiResponse(userMsg.content, {
          memories: memories.map((m) => ({ content: m.content, category: m.category })),
          recentConversationTitles: conversations.slice(0, 12).map((c) => c.title),
          recentMessages: priorMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        });
        fullContent = offlineRes.reply;
        resolvedModelName = `apexnova-offline-edge (${offlineRes.capabilityUsed})`;
        resolvedDurationMs = Math.max(18, Date.now() - now);
        flushDeltaToUi();
      } else if (detectedMediaIntent?.kind === 'photo') {
        pushActivityStep(
          'Creating your photo & visual artwork',
          `${detectedMediaIntent.aspectRatio} · ${detectedMediaIntent.style}`
        );
        const visualRes = await generateVectorVisual({
          prompt: detectedMediaIntent.prompt,
          aspectRatio: detectedMediaIntent.aspectRatio,
          style: detectedMediaIntent.style,
        });
        if (!controller.signal.aborted) {
          collectedGeneratedMedia = {
            kind: 'photo',
            title: visualRes.title,
            description: visualRes.description,
            svg: visualRes.svg,
            aspectRatio: visualRes.aspectRatio || detectedMediaIntent.aspectRatio,
            prompt: detectedMediaIntent.prompt,
            realPhotoUrl: visualRes.realPhotoUrl,
            realPhotoCredit: visualRes.realPhotoCredit,
          };
          fullContent = visualRes.realPhotoUrl
            ? `**${visualRes.title}** — ${visualRes.description}\n\nYour visual is ready below. You can switch between the **Photo** and **AI Art** views, open it fullscreen, download it as PNG, or customize it in **Creator Lab**.`
            : `**${visualRes.title}** — ${visualRes.description}\n\nYour generated visual is ready below. You can view it fullscreen, download it as PNG, or refine it further in **Creator Lab**.`;
          resolvedModelName = 'apexnova-creator-visual';
          resolvedDurationMs = Date.now() - now;
          recordFeatureUse('creator');
          awardEngagement({ type: 'creation' });
        }
      } else if (detectedMediaIntent?.kind === 'video') {
        pushActivityStep(
          'Directing multi-scene cinema video',
          `${detectedMediaIntent.durationSec}s · ${detectedMediaIntent.aspectRatio}`
        );
        const rawSourceBase64 = imageAttachmentForMedia?.base64Data;
        const sourceImageUrl =
          imageAttachmentForMedia?.previewUrl ||
          (rawSourceBase64 && imageAttachmentForMedia
            ? rawSourceBase64.startsWith('data:')
              ? rawSourceBase64
              : `data:${imageAttachmentForMedia.mimeType || 'image/png'};base64,${rawSourceBase64}`
            : null);
        const storyboard = await requestVideoStoryboard({
          prompt: detectedMediaIntent.prompt,
          aspectRatio: detectedMediaIntent.aspectRatio,
          durationSec: detectedMediaIntent.durationSec,
          visualMode: 'hybrid',
          imageBase64: rawSourceBase64,
          imageMimeType: imageAttachmentForMedia?.mimeType,
        });
        if (!controller.signal.aborted) {
          collectedGeneratedMedia = {
            kind: 'video',
            prompt: detectedMediaIntent.prompt,
            sourceImageUrl,
            storyboard,
          };
          fullContent = `**${storyboard.title}** (${storyboard.scenes.length} scenes · ${storyboard.aspectRatio})\n\nYour playable cinema video is ready right below — press **Play** to watch with live soundtrack, go fullscreen, download as **.webm**, or customize scenes in **Creator Lab**.`;
          resolvedModelName = 'apexnova-cinema-director';
          resolvedDurationMs = Date.now() - now;
          recordFeatureUse('creator');
          awardEngagement({ type: 'creation' });
        }
      } else {
        const usableAssistant =
          activeAssistant && (activeAssistant.status === 'approved' || isOwnerAdmin)
            ? activeAssistant
            : null;
        const assistantContextBlock = usableAssistant
          ? [
              `\n\n[ACTIVE CUSTOM ASSISTANT: ${usableAssistant.name} (${usableAssistant.isOfficial ? 'Official APEXNOVA' : `Community-created by ${usableAssistant.creatorName}`})]`,
              `Preferred response style: ${usableAssistant.responseStyle}`,
              `Custom instructions:\n${usableAssistant.instructions}`,
              usableAssistant.knowledgeFiles.length > 0
                ? `Attached knowledge files:\n${usableAssistant.knowledgeFiles
                    .map((kf) => `--- ${kf.name} ---\n${kf.excerpt.slice(0, 3000)}`)
                    .join('\n')}`
                : '',
            ]
              .filter(Boolean)
              .join('\n')
          : '';
        if (usableAssistant) {
          pushActivityStep(
            `Using ${usableAssistant.isOfficial ? 'Official' : 'Community'} Assistant: ${usableAssistant.name}`
          );
        }
        const effectiveProvider = inferProviderForModel(effectiveModel, selectedProvider);
        const isOpenRouterTurn = effectiveProvider === 'openrouter';
        const isOpenAITurn = effectiveProvider === 'openai';

        if (isOpenRouterTurn && !isFounderSession && openrouterAccessChoice === 'personal_key') {
          const personalOpenRouterKey = getActivePersonalOpenRouterKey();
          if (!personalOpenRouterKey) {
            streamErr =
              'Your personal OpenRouter API key is not currently loaded. Connect your OpenRouter key or switch to Guest Mode to continue.';
            setOpenrouterKeyModalOpen(true);
          } else {
            await streamPersonalOpenRouterChat({
              apiKey: personalOpenRouterKey,
              model: effectiveModel,
              mode: activeMode,
              performanceMode: activePerformanceMode,
              message: userMsg.content,
              history: historyForModel,
              attachments: params.turnAttachments,
              personality: settings.personality,
              responseLength: settings.responseLength,
              customInstructions: settings.customInstructions,
              projectInstructions:
                `${activeProject?.instructions || ''}${assistantContextBlock}${projectFilesContext}`.trim(),
              memories:
                settings.memoryEnabled && !experiencePrefs.memoryPaused
                  ? memories.map((m) => m.content)
                  : [],
              signal: controller.signal,
              onStatus: (step) => {
                if (abortControllerRef.current !== controller) return;
                pushActivityStep(step.label, step.detail);
              },
              onThinking: (note) => {
                if (abortControllerRef.current !== controller) return;
                collectedThinking += note;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, thinkingNotes: collectedThinking } : m
                  )
                );
              },
              onDelta: (delta) => {
                if (abortControllerRef.current !== controller) return;
                fullContent += delta;
                if (!receivedFirstDelta) {
                  receivedFirstDelta = true;
                  flushDeltaToUi();
                  return;
                }
                if (deltaRafId === null) {
                  deltaRafId = window.requestAnimationFrame(flushDeltaToUi);
                }
              },
              onDone: (meta) => {
                cancelPendingDeltaFrame();
                resolvedModelName = meta.model || effectiveModel;
                resolvedDurationMs = meta.durationMs ?? Date.now() - now;
              },
              onError: (errMsg) => {
                // Personal OpenRouter key errors NEVER fall back to guest or owner keys
                cancelPendingDeltaFrame();
                streamErr = errMsg;
              },
            });
          }
        } else if (isOpenAITurn && !isFounderSession && openaiAccessChoice === 'personal_key') {
          const personalOpenAIKey = getActivePersonalOpenAIKey();
          if (!personalOpenAIKey) {
            streamErr =
              'Your personal OpenAI API key is not currently loaded. Add your OpenAI API key or switch to Guest Mode to continue.';
            setOpenaiPendingModelId(effectiveModel);
            setOpenaiKeyModalOpen(true);
          } else {
            await streamPersonalOpenAIChat({
              apiKey: personalOpenAIKey,
              model: effectiveModel,
              mode: activeMode,
              performanceMode: activePerformanceMode,
              message: userMsg.content,
              history: historyForModel,
              attachments: params.turnAttachments,
              personality: settings.personality,
              responseLength: settings.responseLength,
              customInstructions: settings.customInstructions,
              projectInstructions:
                `${activeProject?.instructions || ''}${assistantContextBlock}${projectFilesContext}`.trim(),
              memories:
                settings.memoryEnabled && !experiencePrefs.memoryPaused
                  ? memories.map((m) => m.content)
                  : [],
              signal: controller.signal,
              onStatus: (step) => {
                if (abortControllerRef.current !== controller) return;
                pushActivityStep(step.label, step.detail);
              },
              onDelta: (delta) => {
                if (abortControllerRef.current !== controller) return;
                fullContent += delta;
                if (!receivedFirstDelta) {
                  receivedFirstDelta = true;
                  flushDeltaToUi();
                  return;
                }
                if (deltaRafId === null) {
                  deltaRafId = window.requestAnimationFrame(flushDeltaToUi);
                }
              },
              onDone: (meta) => {
                cancelPendingDeltaFrame();
                resolvedModelName = meta.model || effectiveModel;
                resolvedDurationMs = meta.durationMs ?? Date.now() - now;
              },
              onError: (errMsg) => {
                // Personal OpenAI key errors NEVER fall back to guest/founder keys
                cancelPendingDeltaFrame();
                streamErr = errMsg;
              },
            });
          }
        } else if (!isOpenAITurn && !isOpenRouterTurn && aiAccessMode === 'personal_key' && !isFounderSession) {
          const personalApiKey = getActivePersonalKey();
          if (!personalApiKey) {
            streamErr =
              'Your personal Gemini API key is not currently loaded. Connect your Gemini API key in Settings to continue.';
            handleOpenAddOrChangeKeyModal('enter', false);
          } else {
            await streamPersonalKeyChat({
              apiKey: personalApiKey,
              model: effectiveModel,
              mode: activeMode,
              performanceMode: activePerformanceMode,
              message: userMsg.content,
              history: historyForModel,
              attachments: params.turnAttachments,
              webSearchEnabled: effectiveSearch,
              personality: settings.personality,
              responseLength: settings.responseLength,
              responseStyle: experiencePrefs.responseStyle,
              preferredLanguage: experiencePrefs.preferredLanguage,
              companionName: usableAssistant ? usableAssistant.name : experiencePrefs.companionName,
              personaBackstory: experiencePrefs.personaBackstory,
              userPreferredName: userProfile?.preferredName || '',
              customInstructions: settings.customInstructions,
              projectInstructions:
                `${activeProject?.instructions || ''}${assistantContextBlock}${projectFilesContext}`.trim(),
              memories:
                settings.memoryEnabled && !experiencePrefs.memoryPaused
                  ? memories.map((m) => m.content)
                  : [],
              avoidanceLessons: getPromptAvoidanceRules(user?.uid || 'guest'),
              signal: controller.signal,
              onStatus: (step) => {
                if (abortControllerRef.current !== controller) return;
                pushActivityStep(step.label, step.detail);
              },
              onDelta: (delta) => {
                if (abortControllerRef.current !== controller) return;
                fullContent += delta;
                if (!receivedFirstDelta) {
                  receivedFirstDelta = true;
                  flushDeltaToUi();
                  return;
                }
                if (deltaRafId === null) {
                  deltaRafId = window.requestAnimationFrame(flushDeltaToUi);
                }
              },
              onSources: (sources) => {
                if (abortControllerRef.current !== controller) return;
                const merged = [...ragResult.citations, ...sources];
                const deduped = merged.filter(
                  (s, idx, arr) =>
                    arr.findIndex((x) => x.uri === s.uri && x.title === s.title) === idx
                );
                collectedSources = deduped;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, sources: collectedSources } : m
                  )
                );
              },
              onDone: (meta) => {
                cancelPendingDeltaFrame();
                resolvedModelName = meta.model || effectiveModel;
                if (meta.sources.length > 0) {
                  const merged = [...ragResult.citations, ...meta.sources];
                  collectedSources = merged.filter(
                    (s, idx, arr) =>
                      arr.findIndex((x) => x.uri === s.uri && x.title === s.title) === idx
                  );
                }
                resolvedDurationMs = meta.durationMs ?? Date.now() - now;
              },
              onError: (errMsg) => {
                // Personal key errors NEVER fall back to ApexNova's shared guest key
                cancelPendingDeltaFrame();
                streamErr = errMsg;
              },
            });
          }
        } else {
        await streamChatCompletion({
        provider: effectiveProvider,
        useOwnerOpenRouterRoute: Boolean(isOpenRouterTurn && isFounderSession),
        model: effectiveModel,
        mode: activeMode,
        performanceMode: activePerformanceMode,
        message: userMsg.content,
        history: historyForModel,
        attachments: params.turnAttachments,
        webSearchEnabled: effectiveSearch,
        personality: settings.personality,
        responseLength: settings.responseLength,
        responseStyle: experiencePrefs.responseStyle,
        preferredLanguage: experiencePrefs.preferredLanguage,
        toneMirroring: experiencePrefs.toneMirroring,
        companionName: usableAssistant ? usableAssistant.name : experiencePrefs.companionName,
        personaBackstory: experiencePrefs.personaBackstory,
        userPreferredName: userProfile?.preferredName || '',
        customInstructions: settings.customInstructions,
        projectInstructions: `${activeProject?.instructions || ''}${assistantContextBlock}${projectFilesContext}`.trim(),
        memories:
          settings.memoryEnabled && !experiencePrefs.memoryPaused
            ? memories.map((m) => m.content)
            : [],
        avoidanceLessons: getPromptAvoidanceRules(user?.uid || 'guest'),
        authToken,
        twoFactorToken: ownerTwoFactorToken,
        signal: controller.signal,
        onStatus: (step) => {
          if (abortControllerRef.current !== controller) return;
          pushActivityStep(step.label, step.detail);
        },
        onRouting: (routing) => {
          if (abortControllerRef.current !== controller) return;
          const toolsText =
            routing.toolsActive.length > 0 ? ` · Tools: ${routing.toolsActive.join(', ')}` : '';
          const downgradeText =
            routing.downgraded && routing.downgradeReason ? ` · Note: ${routing.downgradeReason}` : '';
          pushActivityStep(
            `${routing.modelLabel} (${routing.provider.toUpperCase()})`,
            `${routing.taskLabel}${toolsText}${downgradeText}`
          );
        },
        onThinking: (note) => {
          if (abortControllerRef.current !== controller) return;
          collectedThinking += note;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, thinkingNotes: collectedThinking } : m))
          );
        },
        onDelta: (delta) => {
          if (abortControllerRef.current !== controller) return;
          fullContent += delta;
          if (!receivedFirstDelta) {
            receivedFirstDelta = true;
            console.log('[APEXNOVA:executeTurn] FIRST_DELTA', {
              convId,
              ttftMs: Date.now() - now,
              firstChunkPreview: delta.slice(0, 40),
            });
            flushDeltaToUi();
            return;
          }
          if (deltaRafId === null) {
            deltaRafId = window.requestAnimationFrame(flushDeltaToUi);
          }
        },
        onSources: (sources) => {
          if (abortControllerRef.current !== controller) return;
          const merged = [...ragResult.citations, ...sources];
          const deduped = merged.filter(
            (s, idx, arr) => arr.findIndex((x) => x.uri === s.uri && x.title === s.title) === idx
          );
          collectedSources = deduped;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, sources: collectedSources } : m))
          );
        },
        onGuestQuota: (updatedQuota) => {
          setGuestQuota((prev) => ({
            ...(prev ?? { limit: 5, used: 0, remaining: 5 }),
            ...updatedQuota,
            unavailable: false,
          }));
        },
        onGuestLimitReached: (exhaustedQuota) => {
          setGuestQuota({ ...exhaustedQuota, remaining: 0, unavailable: false });
          setGuestReminderText(null);
          setGuestLimitModalOpen(true);
        },
        onDone: (meta) => {
          cancelPendingDeltaFrame();
          resolvedModelName = meta.model || effectiveModel;
          if (meta.sources.length > 0) {
            const merged = [...ragResult.citations, ...meta.sources];
            collectedSources = merged.filter(
              (s, idx, arr) => arr.findIndex((x) => x.uri === s.uri && x.title === s.title) === idx
            );
          }
          resolvedDurationMs = meta.durationMs ?? Date.now() - now;
          if (meta.guestQuota) {
            const rem = meta.guestQuota.remaining;
            setGuestQuota((prev) => ({
              ...(prev ?? { limit: 5, used: 0, remaining: 5 }),
              ...meta.guestQuota!,
              unavailable: false,
            }));
            if (rem <= 0) {
              setGuestReminderText(null);
              setGuestLimitModalOpen(true);
            } else {
              setGuestReminderText(
                `${rem} guest question${rem === 1 ? '' : 's'} left today. Add your own Gemini key to use your own quota.`
              );
            }
          }
          console.log('[APEXNOVA:executeTurn] STREAM_DONE', {
            convId,
            resolvedModelName,
            contentLength: fullContent.length,
            durationMs: resolvedDurationMs,
          });
        },
        onError: (errMsg) => {
          cancelPendingDeltaFrame();
          streamErr = errMsg;
          console.error('[APEXNOVA:executeTurn] STREAM_ERROR', {
            convId,
            effectiveModel,
            errMsg,
          });
          if (
            isOwnerAdmin &&
            (errMsg.toLowerCase().includes('2-step verification') ||
              errMsg.includes('TWO_FACTOR_REQUIRED'))
          ) {
            setOwnerTwoFactorMode('challenge');
            setOwnerTwoFactorOpen(true);
          }
        },
      });
        }
      }

      // If streaming returned a network/offline error (e.g. Wi-Fi dropped right as Send was pressed),
      // automatically activate APEXNOVA Offline Edge AI so the user still gets an instant reply.
      if (
        !controller.signal.aborted &&
        !fullContent.trim() &&
        streamErr &&
        ((typeof navigator !== 'undefined' && !navigator.onLine) ||
          /failed to fetch|networkerror|load failed|unable to reach|offline/i.test(streamErr))
      ) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsOffline(true);
        }
        pushActivityStep('Wi-Fi disconnected — Offline Edge AI auto-activated', '100% on-device response');
        const offlineFallback = generateOfflineAiResponse(userMsg.content, {
          memories: memories.map((m) => ({ content: m.content, category: m.category })),
          recentConversationTitles: conversations.slice(0, 12).map((c) => c.title),
          recentMessages: priorMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        });
        fullContent = offlineFallback.reply;
        resolvedModelName = `apexnova-offline-edge (${offlineFallback.capabilityUsed})`;
        resolvedDurationMs = Math.max(25, Date.now() - now);
        streamErr = undefined;
        flushDeltaToUi();
      }
    } catch (unexpectedErr) {
      cancelPendingDeltaFrame();
      console.error('[APEXNOVA:executeTurn] UNEXPECTED_THROW', unexpectedErr);
      const errText =
        unexpectedErr instanceof Error
          ? unexpectedErr.message
          : 'Unexpected error while streaming AI response.';
      const looksNetworkOffline =
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        /failed to fetch|networkerror|load failed|offline/i.test(errText);
      if (!controller.signal.aborted && !fullContent.trim() && looksNetworkOffline) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsOffline(true);
        }
        const offlineFallback = generateOfflineAiResponse(userMsg.content, {
          memories: memories.map((m) => ({ content: m.content, category: m.category })),
          recentConversationTitles: conversations.slice(0, 12).map((c) => c.title),
          recentMessages: priorMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        });
        fullContent = offlineFallback.reply;
        resolvedModelName = `apexnova-offline-edge (${offlineFallback.capabilityUsed})`;
        resolvedDurationMs = Math.max(25, Date.now() - now);
        streamErr = undefined;
      } else if (!controller.signal.aborted && !streamErr) {
        streamErr = errText;
      }
    } finally {
      cancelPendingDeltaFrame();
      if (abortControllerRef.current === controller) {
        isStreamingRef.current = false;
        setIsStreaming(false);
        abortControllerRef.current = null;
        console.log('[APEXNOVA:executeTurn] FINALLY_REFS_RESET', { convId });
      }
    }

    // If a newer turn or handleNewChat/handleSelectConversation already superseded this controller,
    // exit immediately so we never overwrite the newer conversation's messages or refs!
    if (controller.signal.aborted && !fullContent.trim()) {
      console.log('[APEXNOVA:executeTurn] Superseded/aborted turn exiting cleanly without clobbering state', {
        convId,
      });
      return;
    }

    if (!fullContent.trim() && !streamErr && !controller.signal.aborted) {
      streamErr = 'No response was received from the AI engine. Please click Regenerate to try again.';
    }

    if (streamErr) {
      streamErr = normalizePlayStoreError(
        streamErr,
        typeof navigator !== 'undefined' && !navigator.onLine
      );
    }

    const completedSteps: AIActivityStep[] = collectedSteps.map((s) => ({
      ...s,
      status: 'done',
    }));

    const hasInlineWebImages = /web-image:/i.test(fullContent);
    const finalAssistant: ChatMessage = {
      ...assistantPlaceholder,
      content: fullContent,
      model: resolvedModelName,
      sources: collectedSources,
      webImages:
        !hasInlineWebImages && !collectedGeneratedMedia && collectedWebImages.length > 0
          ? collectedWebImages
          : undefined,
      generatedMedia: collectedGeneratedMedia,
      mapsQuery: collectedMapsQuery,
      mapsPlaces: collectedMapsPlaces,
      thinkingNotes: collectedThinking.slice(0, 12000),
      activitySteps: completedSteps,
      responseTimeMs: resolvedDurationMs ?? Date.now() - now,
      isStreaming: false,
      error: streamErr,
      updatedAt: Date.now(),
    };

    const finalMessages = [...priorMessages, userMsg, finalAssistant];
    setMessages(finalMessages);

    if (fullContent.trim() && !streamErr) {
      playUiSound('ai_ding');
      const didBuild = /```html/i.test(fullContent) || /<!doctype\s+html/i.test(fullContent);
      const isGamePrompt = /\b(game|arcade|canvas|playable|shooter|puzzle|snake|platformer|chess)\b/i.test(
        userMsg.content
      );
      const readyTitle =
        didBuild && isGamePrompt
          ? '🎮 Your playable game is ready!'
          : didBuild
          ? '🚀 Your interactive build is ready!'
          : '✨ ApexNova AI answered your prompt!';
      const readyPreview = fullContent.replace(/```[\s\S]*?```/g, '[Interactive Build]').replace(/[#*_`]/g, '').trim().slice(0, 130);

      setAiReadyBanner({ title: readyTitle, preview: readyPreview || 'Tap to view your answer.' });
      window.setTimeout(() => {
        setAiReadyBanner((prev) => (prev && prev.title === readyTitle ? null : prev));
      }, 5500);

      // Fire native phone/OS notification whenever tab is backgrounded OR for builds/longer answers
      if (document.hidden || didBuild || (resolvedDurationMs ?? 0) >= 3500) {
        void showLocalDeviceNotification({
          title: readyTitle,
          body: readyPreview || 'Open ApexNova AI to view your completed response.',
          tag: `apex-ai-ready-${assistantMsgId}`,
          url: '/app',
        });
      }
      if (document.hidden && activeIdToken) {
        void triggerServerAiReadyPushApi(activeIdToken, readyTitle, readyPreview || 'Your AI response is ready!');
      }

      setActivityStats(recordLocalActivity({ didBuild }));
      awardEngagement({ type: 'prompt' });
    }

    // Persist assistant message & update conversation metadata cleanly after initial writes
    const currentConv = conversations.find((c) => c.id === convId);
    const titleToUse = currentConv?.title || initialTitle;
    const preview = (fullContent || streamErr || userMsg.content).replace(/[#*`]/g, '').slice(0, 180);

    if (user) {
      const uid = user.uid;
      const targetConvId = convId;
      cloudSaveChain = cloudSaveChain.then(async () => {
        if (finalAssistant.content || finalAssistant.error) {
          await saveMessageCloud(uid, {
            ...finalAssistant,
            content: finalAssistant.content || `Error: ${finalAssistant.error}`,
          }).catch(() => {});
        }
        await updateConversationActivityCloud(uid, targetConvId, {
          title: titleToUse,
          mode: activeMode,
          model: resolvedModelName,
          messageCount: finalMessages.length,
          lastMessagePreview: preview,
        }).catch(() => {});
      });
    } else {
      saveLocalMessages(convId, finalMessages);
      setConversations((prev) => {
        const next = prev
          .map((c) =>
            c.id === convId
              ? {
                  ...c,
                  mode: activeMode,
                  model: resolvedModelName,
                  messageCount: finalMessages.length,
                  lastMessagePreview: preview,
                  updatedAt: Date.now(),
                }
              : c
          )
          .sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.updatedAt - a.updatedAt));
        saveLocalConversations(next);
        return next;
      });
    }

    // Optional auto-speak via neural TTS with synced playback speed & global pause/resume
    if (settings.autoSpeak && finalAssistant.content && !streamErr) {
      const playbackSpeed = normalizePlaybackSpeed(experiencePrefs.voiceRate);
      synthesizeVoiceAudio(
        finalAssistant.content,
        settings.voiceName,
        experiencePrefs.voiceMood || experiencePrefs.voiceStyle || 'warm'
      )
        .then((url) => {
          const audio = new Audio(url);
          registerAudioElementPlayback(audio, `Auto-Speak · ${settings.voiceName}`, {
            speed: playbackSpeed,
          });
          audio.play().catch(() => {});
        })
        .catch(() => {});
    }

    // Background smart AI-generated title for every new conversation (optimistic UI update + cloud persistence)
    if (isBrandNewConv && userMsg.content.trim().length >= 2) {
      requestSmartTitle(userMsg.content).then((smartTitle) => {
        const cleanedTitle = smartTitle?.trim();
        if (!cleanedTitle || cleanedTitle === titleToUse) return;
        setConversations((prev) => {
          const next = prev.map((c) => (c.id === convId ? { ...c, title: cleanedTitle } : c));
          if (!user) saveLocalConversations(next);
          return next;
        });
        if (user) {
          updateConversationMetaCloud(user.uid, convId!, {
            title: cleanedTitle,
            pinned: false,
            projectId: activeProjectId,
          }).catch(() => {});
        }
      });
    }

    // Background privacy-safe memory extraction if memory is enabled and not paused
    if (
      settings.memoryEnabled &&
      !experiencePrefs.memoryPaused &&
      userMsg.content.length >= 16
    ) {
      requestMemoryExtraction(
        userMsg.content,
        memories.map((m) => m.content)
      ).then((extracted) => {
        for (const item of extracted) {
          handleAddMemory(item.content, item.category, convId || '');
        }
      });
    }
  };

  const handleSubmitComposer = (overrideText?: string) => {
    const effectiveComposerText = typeof overrideText === 'string' ? overrideText : composerText;
    console.log('[APEXNOVA:handleSubmitComposer] INVOKED', {
      composerTextLength: effectiveComposerText.length,
      composerTextPreview: effectiveComposerText.slice(0, 80),
      attachmentsCount: attachments.length,
      isStreamingState: isStreaming,
      isStreamingRef: isStreamingRef.current,
      hasAbortController: Boolean(abortControllerRef.current),
      activeConversationId,
      mode,
      selectedModel,
    });

    // Self-heal any desynced streaming state where ref is already false
    if (isStreaming && !isStreamingRef.current) {
      console.warn('[APEXNOVA:handleSubmitComposer] Detected stale isStreaming=true with isStreamingRef=false; recovering');
      setIsStreaming(false);
    }
    if (isStreamingRef.current) {
      console.log('[APEXNOVA:handleSubmitComposer] BLOCKED — stream already active');
      return;
    }
    if (abortControllerRef.current) {
      console.log('[APEXNOVA:handleSubmitComposer] Clearing leftover AbortController before submit');
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const text = effectiveComposerText;
    const files = attachments;
    if (!text.trim() && files.length === 0) {
      console.log('[APEXNOVA:handleSubmitComposer] IGNORED — empty input and no attachments');
      return;
    }

    console.log('[APEXNOVA:handleSubmitComposer] CAPTURED_INPUT -> calling executeTurn', {
      capturedTextLength: text.length,
      capturedFilesCount: files.length,
    });
    setComposerText('');
    setAttachments([]);
    void executeTurn({ promptText: text, turnAttachments: files });
  };

  const handleSuggestedPrompt = (promptText: string, suggestedMode: AIModeId, suggestedModel?: string) => {
    console.log('[APEXNOVA:handleSuggestedPrompt] INVOKED', {
      promptPreview: promptText.slice(0, 80),
      suggestedMode,
      suggestedModel: suggestedModel ?? null,
      isStreamingState: isStreaming,
      isStreamingRef: isStreamingRef.current,
      hasAbortController: Boolean(abortControllerRef.current),
    });

    // Ensure any previous or stale stream controller is cleanly aborted & reset before firing suggested prompt
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    isStreamingRef.current = false;
    setIsStreaming(false);

    setMode(suggestedMode);
    const modeDef = MODE_MAP[suggestedMode];
    if (modeDef) {
      setWebSearchEnabled(modeDef.defaultWebSearch);
    }
    const targetModelId = suggestedModel || modeDef?.recommendedModel || selectedModel;
    const targetModelObj = models.find((m) => m.id === targetModelId);
    const resolvedModel = targetModelObj && canAccessModel(targetModelObj) ? targetModelObj.id : selectedModel;
    setSelectedModel(resolvedModel);
    setComposerText('');
    setAttachments([]);
    void executeTurn({
      promptText,
      turnAttachments: [],
      overrideMode: suggestedMode,
      overrideModel: resolvedModel,
    });
  };

  const handleRegenerate = async () => {
    if (isStreaming && !isStreamingRef.current) {
      setIsStreaming(false);
    }
    if (isStreamingRef.current || messages.length < 2) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = messages.length - 1 - lastUserIdx;
    const userMessage = messages[actualUserIdx];
    const removedMessages = messages.slice(actualUserIdx);
    const baseMessages = messages.slice(0, actualUserIdx);

    if (user && activeConversationId) {
      for (const m of removedMessages) {
        await deleteMessageCloud(user.uid, activeConversationId, m.id).catch(() => {});
      }
    }

    await executeTurn({
      promptText: userMessage.content,
      turnAttachments: [],
      baseMessages,
      existingConvId: activeConversationId,
    });
  };

  const handleEditUserMessage = async (messageId: string, newContent: string) => {
    if (isStreaming && !isStreamingRef.current) {
      setIsStreaming(false);
    }
    if (isStreamingRef.current) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const removed = messages.slice(idx);
    const baseMessages = messages.slice(0, idx);

    if (user && activeConversationId) {
      for (const m of removed) {
        await deleteMessageCloud(user.uid, activeConversationId, m.id).catch(() => {});
      }
    }

    await executeTurn({
      promptText: newContent,
      turnAttachments: [],
      baseMessages,
      existingConvId: activeConversationId,
    });
  };

  const termsAccepted = Boolean(
    localTerms?.version === TERMS_VERSION || settings.termsAcceptedVersion === TERMS_VERSION
  );
  const termsAcceptedAt = settings.termsAcceptedAt || localTerms?.acceptedAt;

  const persistTermsAcceptance = async (targetUser: User | null) => {
    const now = Date.now();
    saveLocalTermsAccepted(TERMS_VERSION, now);
    setLocalTerms({ version: TERMS_VERSION, acceptedAt: now });
    const nextSettings: UserSettings = {
      ...settings,
      termsAcceptedVersion: TERMS_VERSION,
      termsAcceptedAt: now,
    };
    setSettings(nextSettings);
    if (targetUser) {
      await upsertUserSettingsCloud(targetUser.uid, nextSettings).catch(() => {});
    } else {
      saveLocalSettings(nextSettings);
    }
  };

  const handleOpenSignInModal = () => {
    setAuthTermsMode('signin');
    setAuthTermsOpen(true);
  };

  const handleOpenTermsModal = () => {
    setAuthTermsMode('terms');
    setAuthTermsOpen(true);
  };

  const handleAgreeAndSignIn = async () => {
    setAuthNotice(null);
    const cred = await signInWithGoogle();
    persistTermsAcceptance(cred.user).catch(() => {});
    setAuthTermsOpen(false);
  };

  const handleAgreeAsGuest = async () => {
    await persistTermsAcceptance(user);
    setAuthTermsOpen(false);
  };

  const handleSignOut = async () => {
    setOwnerTwoFactorToken(null);
    setOwnerTwoFactorStatus(null);
    setOwnerTwoFactorOpen(false);
    setGuestReminderText(null);
    // Preserve remembered Gemini & OpenAI API keys across logout & re-login
    // so users never have to re-enter their keys when signing back in.
    const savedGemini = getActivePersonalKey();
    const savedOpenAI = getActivePersonalOpenAIKey();
    if (savedGemini) {
      setAiAccessMode('personal_key');
      setPersonalKeyMasked(maskPersonalApiKey(savedGemini));
      setPersonalKeyRemembered(isPersonalKeyRemembered());
    }
    if (savedOpenAI) {
      setOpenaiAccessChoice('personal_key');
      setOpenaiKeyMasked(maskOpenAIApiKey(savedOpenAI));
      setOpenaiKeyRemembered(isPersonalOpenAIKeyRemembered());
    }
    // Wipe offline Service Worker private chat history cache on logout so shared devices
    // never expose a signed-out user's private conversations.
    void clearAllSwPrivateCaches();
    void clearPrivateOfflineVault();
    await signOutUser();
    handleNewChat();
  };

  const handleRequestAccountDataWipe = async () => {
    const scope = user?.uid || 'guest';
    if (user) {
      for (const m of memories) {
        await deleteMemoryCloud(user.uid, m.id).catch(() => {});
      }
      for (const pr of prompts) {
        await deletePromptCloud(user.uid, pr.id).catch(() => {});
      }
      for (const pj of projects) {
        await deleteProjectCloud(user.uid, pj.id).catch(() => {});
      }
      for (const t of plannerTasks) {
        await deletePlannerTaskCloud(user.uid, t.id).catch(() => {});
      }
      for (const c of conversations) {
        await deleteConversationCloud(user.uid, c.id).catch(() => {});
      }
    }
    clearPersonalKey({ resetAccessMode: true });
    setPersonalKeyMasked('');
    setPersonalKeyRemembered(false);
    setAiAccessMode('unset');
    clearAllLocalData();
    clearScopedExperienceData(scope);
    setSettings(DEFAULT_USER_SETTINGS);
    setProjects([]);
    setProjectMetaMap({});
    setConversations([]);
    setMemories([]);
    setPrompts([]);
    setPlannerTasks([]);
    setSavedAnswers([]);
    setUploadedDocs([]);
    setGitHubConfig(null);
    setGitHubPushHistory([]);
    handleNewChat();
    showToast('Workspace data erased cleanly');
  };

  const handleSavePlannerTask = async (task: PlannerTask) => {
    if (user) {
      await upsertPlannerTaskCloud(user.uid, task);
    } else {
      setPlannerTasks((prev) => {
        const exists = prev.some((t) => t.id === task.id);
        const next = (exists ? prev.map((t) => (t.id === task.id ? task : t)) : [...prev, task]).sort(
          (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
        );
        saveLocalPlannerTasks(next);
        return next;
      });
    }
  };

  const handleDeletePlannerTask = async (taskId: string) => {
    if (user) {
      await deletePlannerTaskCloud(user.uid, taskId);
    } else {
      setPlannerTasks((prev) => {
        const next = prev.filter((t) => t.id !== taskId);
        saveLocalPlannerTasks(next);
        return next;
      });
    }
  };

  const todayDateStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const plannerTodayCount = useMemo(
    () => plannerTasks.filter((t) => t.date === todayDateStr && !t.completed).length,
    [plannerTasks, todayDateStr]
  );

  const handleLaunchApp = (opts?: { mode?: AIModeId; prompt?: string; autoRun?: boolean }) => {
    navigateTo('/app');
    if (opts?.mode) {
      handleSelectMode(opts.mode);
    }
    if (opts?.prompt) {
      if (opts.autoRun) {
        const targetMode = opts.mode ?? mode;
        const modeDef = MODE_MAP[targetMode];
        const recModel = models.find((m) => m.id === modeDef?.recommendedModel);
        const resolvedModel = recModel && canAccessModel(recModel) ? recModel.id : selectedModel;
        handleNewChat();
        setMode(targetMode);
        setSelectedModel(resolvedModel);
        void executeTurn({
          promptText: opts.prompt,
          turnAttachments: [],
          overrideMode: targetMode,
          overrideModel: resolvedModel,
          baseMessages: [],
          existingConvId: null,
        });
      } else {
        setComposerText(opts.prompt);
      }
    }
  };

  const isDark = settings.theme === 'dark';
  const showWelcome = messages.length === 0;
  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  // Dedicated public read-only view when opening a shared conversation URL (/share/:shareId)
  if (sharedRouteId) {
    return (
      <Suspense fallback={null}>
        <SharedConversationView
          shareId={sharedRouteId}
          isDark={isDark}
          onContinueInApp={() => {
            setSharedRouteId(null);
            if (import.meta.env.BASE_URL !== './') {
              window.history.pushState({}, '', '/app');
            }
            setRoute('/app');
          }}
        />
      </Suspense>
    );
  }

  if (route !== '/app') {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={null}>
          {showSplash && <SplashIntro onComplete={handleCompleteSplash} />}
          <motion.div key={`website-${route}`} {...MOTION_VIEW_TRANSITION}>
            <OfficialWebsite
              route={route}
              onNavigate={navigateTo}
              onLaunchApp={handleLaunchApp}
              onOpenShop={(tab) => handleOpenShop(tab || 'store')}
              onOpenSignIn={handleOpenSignInModal}
              onOpenCreatorHub={() => {
                navigateTo('/app');
                setNovaTubeLauncherOpen(true);
                playUiSound('open');
              }}
              onOpenMultiplayerHub={(tab = 'servers') => {
                navigateTo('/app');
                setMultiplayerInitialTab(tab);
                setMultiplayerHubOpen(true);
                playUiSound('open');
              }}
              onOpen3DStudio={(templateId) => {
                const fallbackTpl = (templateId && getWeb3DTemplateById(templateId)) || WEB_3D_TEMPLATES[0];
                navigateTo('/app');
                setStudioInitialPrompt(fallbackTpl.promptHint);
                setStudioOpen(true);
                playUiSound('open');
                void resolveWeb3DTemplateById(templateId).then((tpl) => {
                  setStudioExternalFiles({
                    nonce: Date.now(),
                    files: tpl.files.map((f) => ({ ...f })),
                    projectName: tpl.id,
                  });
                });
              }}
              isDark={isDark}
              onToggleTheme={() => handleUpdateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })}
              user={user}
              isOwnerAdmin={isOwnerAdmin}
              models={models}
              providers={providers}
              shopItems={shopItems}
              hasVisitedApp={hasVisitedApp}
              regionCode={activeRegionCode}
              onChangeRegion={handleChangeRegion}
            />
          </motion.div>

        {authTermsOpen && (
          <AuthTermsModal
            open={authTermsOpen}
            mode={authTermsMode}
            onClose={() => setAuthTermsOpen(false)}
            user={user}
            termsAccepted={termsAccepted}
            termsAcceptedAt={termsAcceptedAt}
            authLoading={authLoading}
            onAgreeAndSignIn={handleAgreeAndSignIn}
            onAgreeAsGuest={handleAgreeAsGuest}
            onOpenFullTerms={() => {
              setAuthTermsOpen(false);
              navigateTo('/terms');
            }}
            onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
          />
        )}

        <DeleteMyDataModal
          open={deleteMyDataOpen}
          onClose={() => setDeleteMyDataOpen(false)}
          onConfirmDeleteAll={handleConfirmDeleteAllMyData}
        />

        <PrivacyPolicyModal
          open={privacyPolicyOpen}
          onClose={() => setPrivacyPolicyOpen(false)}
          onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
        />

        <PlayStoreSelfTestModal
          open={selfTestModalOpen}
          onClose={() => setSelfTestModalOpen(false)}
          report={selfTestReport}
          running={selfTestRunning}
          onRerun={() => void handleRunPlayStoreSelfTest(true)}
        />

        {profileModalOpen && (
          <UserProfileModal
            open={profileModalOpen}
            onClose={() => {
              setProfileModalOpen(false);
              setProfileIsOnboarding(false);
            }}
            profile={userProfile}
            defaultDisplayName={user?.displayName || ''}
            onSave={handleSaveUserProfile}
            isOnboarding={profileIsOnboarding}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenPlayStoreCenter={() => setPlayComplianceOpen(true)}
            onNotify={showToast}
          />
        )}

        {shopOpen && (
          <ShopModal
            open={shopOpen}
            onClose={() => setShopOpen(false)}
            user={user}
            isOwnerAdmin={isOwnerAdmin}
            onSignIn={handleOpenSignInModal}
            shopConfig={shopConfig}
            shopItems={shopItems}
            hasCloudCatalog={shopItems.length > 0}
            orders={shopOrders}
            userEntitlement={mergedUserEntitlement}
            playEntitlement={playEntitlement}
            onPlayEntitlementUpdated={setPlayEntitlement}
            allEntitlements={allEntitlements}
            regionCode={activeRegionCode}
            onChangeRegion={handleChangeRegion}
            userTrial={userTrial}
            onStartFreeTrial={handleStartFreeTrial}
            onCancelTrialAutoRenew={handleCancelTrialAutoRenew}
            initialTab={shopInitialTab}
            activityCount={totalActivityPrompts}
            hasApexMaxUnlock={hasApexMaxUnlock}
            onOpenPrivacyCenter={() => {
              setShopOpen(false);
              setPlayComplianceOpen(true);
            }}
            onNotify={showToast}
            onSubmitOrder={async (params) => {
              if (!user) throw new Error('Please sign in first.');
              return submitShopOrderCloud({
                buyerUid: user.uid,
                buyerName: userProfile?.preferredName || user.displayName || user.email || 'APEXNOVA Customer',
                buyerEmail: user.email || '',
                ...params,
              });
            }}
            onCancelPendingOrder={async (orderId) => {
              await cancelPendingShopOrderCloud(orderId);
            }}
            onUpdateOrderStatus={async (order, patch) => {
              await updateShopOrderStatusCloud(order, patch);
            }}
            onDeleteOrder={async (orderId) => {
              await deleteShopOrderCloud(orderId);
            }}
            onSaveConfig={async (cfg) => {
              await upsertShopConfigCloud(cfg);
            }}
            onSaveItem={async (item) => {
              await upsertShopItemCloud(item);
            }}
            onDeleteItem={async (itemId) => {
              await deleteShopItemCloud(itemId);
            }}
            onSeedDefaultCatalog={async () => {
              await seedDefaultShopCatalogCloud(DEFAULT_SHOP_ITEMS);
            }}
          />
        )}
        </Suspense>
      </MotionConfig>
    );
  }

  // First-use Gemini API Key / Guest Mode / Founder Code gate before non-founder users can start chatting in /app.
  // When Wi-Fi is disconnected (or manual Offline Mode is enabled), ALWAYS let users open the Workspace immediately in Offline Edge AI mode!
  if (aiAccessMode === 'unset' && !isFounderSession && !effectiveOffline) {
    return (
      <MotionConfig reducedMotion="user">
        {showSplash && <SplashIntro onComplete={handleCompleteSplash} />}
        <ConnectGeminiKeyScreen
          variant="fullpage"
          initialStep="choice"
          guestQuota={guestQuota}
          loadingGuestQuota={loadingGuestQuota}
          isOffline={effectiveOffline}
          isSignedIn={Boolean(user)}
          isOwnerAdmin={isOwnerAdmin}
          onKeyConnected={handlePersonalKeyConnected}
          onContinueAsGuest={handleContinueAsGuest}
          onOpenOfflineWorkspace={() => {
            setManualOfflineMode(true);
            persistGuestAccessChoice();
            setAiAccessMode('guest');
            playUiSound('click');
            showToast('Offline Edge AI Workspace opened — works 100% locally with zero internet!');
          }}
          onOpenFounderSignIn={handleOpenSignInModal}
          onFounderCodeUnlocked={
            user || effectiveOffline ? () => void handleFounderCodeUnlocked() : undefined
          }
          onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
          onOpenInAppPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
          dataDeletedNotice={dataDeletedBanner}
        />
        <Suspense fallback={null}>
          {authTermsOpen && (
            <AuthTermsModal
              open={authTermsOpen}
              mode={authTermsMode}
              onClose={() => setAuthTermsOpen(false)}
              user={user}
              termsAccepted={termsAccepted}
              termsAcceptedAt={termsAcceptedAt}
              authLoading={authLoading}
              onAgreeAndSignIn={handleAgreeAndSignIn}
              onAgreeAsGuest={handleAgreeAsGuest}
              onOpenFullTerms={() => {
                setAuthTermsOpen(false);
                navigateTo('/terms');
              }}
              onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
            />
          )}
        </Suspense>
        <DeleteMyDataModal
          open={deleteMyDataOpen}
          onClose={() => setDeleteMyDataOpen(false)}
          onConfirmDeleteAll={handleConfirmDeleteAllMyData}
        />
        <PrivacyPolicyModal
          open={privacyPolicyOpen}
          onClose={() => setPrivacyPolicyOpen(false)}
          onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
        />
        <PlayStoreSelfTestModal
          open={selfTestModalOpen}
          onClose={() => setSelfTestModalOpen(false)}
          report={selfTestReport}
          running={selfTestRunning}
          onRerun={() => void handleRunPlayStoreSelfTest(true)}
        />
        <OfflineIndicator />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col h-[100dvh] w-full overflow-hidden bg-[#F8FAFD] dark:bg-[#050914] text-slate-900 dark:text-[#F4F7FC]"
    >
      {quotaExceeded && (
        <div className="sticky top-0 z-50 w-full bg-amber-500 text-slate-950 px-4 py-2 text-sm flex items-center justify-between gap-4 shrink-0">
          <span>Google Maps demo quota exceeded. Add your own Maps API key in Settings &gt; Environment Variables to continue.</span>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
            className="font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
      {showSplash && <SplashIntro onComplete={handleCompleteSplash} />}
      {/* Persistent Desktop Sidebar + Mobile Slide-Over Drawer */}
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        activeMessages={messages}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={(pid) => {
          setActiveProjectId(pid);
          if (activeConversationId) {
            const c = conversations.find((x) => x.id === activeConversationId);
            if (pid && c && c.projectId !== pid) {
              handleNewChat();
            }
          }
        }}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onPinConversation={handlePinConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onExportConversation={handleExportConversation}
        onShareConversation={(convId) => {
          if (convId !== activeConversationId) {
            void handleSelectConversation(convId);
          }
          setShareModalOpen(true);
          playUiSound('open');
        }}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenPrompts={() => setPromptsOpen(true)}
        onOpenWorkspace={() => {
          setWorkspaceTab('answers');
          setWorkspaceOpen(true);
        }}
        onOpenFiles={() => {
          setWorkspaceTab('documents');
          setWorkspaceOpen(true);
        }}
        uploadedDocsCount={uploadedDocs.length}
        savedAnswersCount={savedAnswers.length}
        onOpenStudio={() => {
          setStudioInitialPrompt('');
          setStudioOpen(true);
        }}
        onOpenLiveVoice={() => setLiveVoiceOpen(true)}
        onOpenResearch={() => setResearchOpen(true)}
        onOpenLearningStudio={() => {
          setLearningInitialTopic('');
          setLearningOpen(true);
        }}
        onOpenVisualStudio={() => setVisualStudioOpen(true)}
        onOpenSongStudio={() => {
          setVisualStudioInitialTab('music');
          setVisualStudioOpen(true);
        }}
        onOpenGoogleWorkspace={() => setGoogleWorkspaceOpen(true)}
        onOpenProductivity={() => setProductivityOpen(true)}
        plannerTodayCount={plannerTodayCount}
        onOpenMemory={() => {
          setSettingsTab('memory');
          setSettingsOpen(true);
        }}
        memoryPaused={Boolean(experiencePrefs.memoryPaused)}
        onOpenTrustCentre={() => setTrustCentreOpen(true)}
        onOpenShop={handleOpenShop}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onOpenSettings={() => {
          setSettingsTab('general');
          setSettingsOpen(true);
        }}
        onOpenProfile={() => {
          setProfileIsOnboarding(false);
          setProfileModalOpen(true);
        }}
        onOpenWebsite={() => navigateTo('/')}
        onOpenTerms={handleOpenTermsModal}
        onOpenTermsPage={() => navigateTo('/terms')}
        user={user}
        userProfile={userProfile}
        regionCode={activeRegionCode}
        activeTrialEndsAt={activeTrialEndsAt}
        isOwnerAdmin={isOwnerAdmin}
        unreadFeedbackCount={feedbackItems.filter((f) => f.status === 'new').length}
        pendingOrdersCount={shopOrders.filter((o) => o.status === 'pending').length}
        userTier={effectiveUserTier}
        authLoading={authLoading}
        onSignIn={handleOpenSignInModal}
        onSignOut={handleSignOut}
        memoryCount={memories.length}
        themePreset={experiencePrefs.themePreset || (isDark ? 'midnight' : 'light')}
        onApplyThemePreset={handleApplyThemePreset}
        onOpenDiagnostics={() => setDiagnosticsOpen(true)}
        onOpenCouncil={() => {
          setCouncilInitialPrompt(composerText.trim());
          setCouncilOpen(true);
        }}
        onOpenConversationalVoice={() => {
          setConversationalVoiceOpen(true);
          awardEngagement({ type: 'studio_or_voice' });
        }}
        onOpenPlayCompliance={() => setPlayComplianceOpen(true)}
        onOpenCommunityHub={() => {
          setCommunityHubInitialTab('plugins');
          setCommunityHubOpen(true);
        }}
        onOpenMultiplayerHub={(initialTab = 'servers') => {
          setMultiplayerInitialTab(initialTab);
          setMultiplayerHubOpen(true);
          playUiSound('open');
        }}
        onOpenCreatorHub={() => {
          setNovaTubeLauncherOpen(true);
          playUiSound('open');
        }}
        onOpenMapsExplorer={() => setMapsExplorerOpen(true)}
        onOpenFinancials={() => {
          setSettingsTab('financials');
          setSettingsOpen(true);
        }}
        installedPluginsCount={activeInstalledPlugins.length}
        onNotify={showToast}
        onOpenMediaStudio={(tab) => {
          setMediaStudioTab(tab);
          setMediaStudioInitialPrompt(composerText.trim());
          setMediaStudioOpen(true);
          playUiSound('open');
        }}
        onOpenGoalWorkflow={(tab) => {
          setGoalWorkflowTab(tab);
          setGoalWorkflowInitialPrompt(composerText.trim());
          setGoalWorkflowOpen(true);
          playUiSound('open');
        }}
        onOpenDeleteData={() => setTrustCentreOpen(true)}
        onOpenPrivacyPolicy={() => navigateTo('/privacy')}
        onToggleOfflineMode={() => {
          playUiSound('click');
          if (isOffline) {
            showToast('Wi-Fi is disconnected — APEXNOVA Offline Edge AI is running automatically on-device!');
            return;
          }
          setManualOfflineMode((prev) => {
            const next = !prev;
            showToast(
              next
                ? 'Offline Edge AI enabled — works 100% locally with zero internet!'
                : 'Switched back to Online Cloud AI mode.'
            );
            return next;
          });
        }}
        onRestartApp={() => {
          playUiSound('click');
          try {
            sessionStorage.removeItem('apexnova_splash_shown_v3');
          } catch {
            // ignore
          }
          window.location.reload();
        }}
        onOpenShootingStar3D={() => {
          setShootingStar3DOpen(true);
          playUiSound('open');
        }}
        onOpenTutorial={() => setTutorialOpen(true)}
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenNotebook={() => setNotebookOpen(true)}
        onOpenNewsFeed={() => setNewsOpen(true)}
        onOpenGeminiLab={() => {
          setGeminiLabTab('nano_banana');
          setGeminiLabOpen(true);
        }}
        onOpenPlusBenefits={() => setPlusBenefitsOpen(true)}
        onOpenOfflineHub={() => setOfflineHubOpen(true)}
        onOpenGamePilot={() => setGamePilotOpen(true)}
        offlinePendingCount={offlinePendingCount}
        effectiveOffline={effectiveOffline}
      />

      {/* Main Workspace Column */}
      <div data-apex-shell="main" className="flex-1 flex flex-col min-w-0 h-full">
        {/* Sleek Illuminated Top Ribbon (56px — filled & cool on desktop, zero overlap down to 320px phones) */}
        <header data-apex-shell="header" className="relative h-[56px] px-2 sm:px-4 lg:px-5 border-b border-slate-200/80 dark:border-[#18264A] bg-[#F8FAFD]/95 dark:bg-[#070B18]/95 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-2.5 shrink-0 z-20">
          {/* Subtle top-bar ambient cobalt-cyan light rail */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-[#2E7BFF]/45 to-transparent"
          />
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-200/60 dark:hover:bg-[#131C33] shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Clean Mobile-First Provider & Model Selector Hub */}
            <div className="relative min-w-0 shrink-0" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setProviderSelectorOpen(true)}
                className="min-h-[38px] px-2.5 sm:px-3.5 rounded-xl border border-[#2E7BFF]/45 bg-gradient-to-r from-white via-[#F5F9FF] to-white dark:from-[#0E1834] dark:via-[#122044] dark:to-[#0C152E] hover:border-[#2E7BFF] shadow-[0_0_20px_-6px_rgba(46,123,255,0.45)] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold font-display text-slate-900 dark:text-white transition-all whitespace-nowrap"
                title="Switch AI Provider (OpenRouter, Gemini, OpenAI) and Model"
                aria-label={`Select AI provider and model (current: ${activeModelObj.shortLabel})`}
                aria-expanded={providerSelectorOpen}
              >
                {('earlyAccess' in activeModelObj && activeModelObj.earlyAccess) || activeModelObj.category === 'pinnacle' ? (
                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                )}
                <span className="hidden xs:inline text-[10px] font-bold uppercase tracking-wide text-[#2E7BFF]">
                  {selectedProvider === 'openrouter'
                    ? 'OR'
                    : selectedProvider === 'openai'
                      ? 'OpenAI'
                      : 'Gemini'}
                </span>
                <span className="truncate max-w-[96px] sm:max-w-[180px] md:max-w-[220px]">{activeModelObj.shortLabel}</span>
                <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-wide bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#86B6FF]">
                  {selectedProvider === 'openrouter'
                    ? openrouterAccessChoice === 'personal_key'
                      ? 'BYOK'
                      : isFounderSession
                        ? 'Owner'
                        : 'Guest'
                    : selectedProvider === 'openai'
                      ? openaiAccessChoice === 'personal_key'
                        ? 'BYOK'
                        : isFounderSession
                          ? 'Owner'
                          : 'Guest'
                      : aiAccessMode === 'personal_key'
                        ? 'BYOK'
                        : isFounderSession
                          ? 'Owner'
                          : 'Guest'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {modelDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-[min(340px,calc(100vw-24px))] sm:w-[410px] max-h-[74dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] shadow-2xl overflow-hidden z-40">
                  <div className="p-2.5 border-b border-slate-200/80 dark:border-[#18223C] space-y-2 shrink-0">
                    <div className="flex items-center justify-between px-1 text-xs">
                      <span className="font-semibold font-display text-slate-900 dark:text-white">
                        APEXNOVA Model Hub ({models.length})
                      </span>
                      <span className="text-[11px] font-medium text-[#2E7BFF]">
                        {isOwnerAdmin
                          ? 'Founder Sovereign · Max 2 Ready'
                          : effectiveUserTier === 'sovereign' || effectiveUserTier === 'founder'
                          ? 'Tier 5 Sovereign'
                          : `Plan: ${effectiveUserTier.toUpperCase()}`}
                      </span>
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#66789A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={modelSearch}
                        onChange={(e) => setModelSearch(e.target.value)}
                        placeholder="Search Max, Max 2, websites, games, reasoning..."
                        className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-1.5 space-y-3">
                    {groupedModels.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-500 dark:text-[#7E90B0]">
                        No models match "{modelSearch}".
                      </div>
                    ) : (
                      groupedModels.map((group) => (
                        <div key={group.id} className="space-y-0.5">
                          <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-[#6E82A6] uppercase">
                            {group.label}
                          </div>
                          {group.items.map((m) => {
                            const active = m.id === selectedModel;
                            const unlocked = canAccessModel(m);
                            const needsOwner = Boolean(m.ownerOnly && !isOwnerAdmin);
                            const needsLegendShop = Boolean(m.requiresAllPurchasesAndTopUsage && !hasApexMaxUnlock);
                            const needsTierUpgrade = m.available && !unlocked && !needsOwner;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                disabled={!m.available}
                                onClick={() => {
                                  if (needsOwner) {
                                    setModelDropdownOpen(false);
                                    showToast('ApexNova Max 2 is exclusively reserved for the APEXNOVA Founder account.');
                                    return;
                                  }
                                  if (needsLegendShop || needsTierUpgrade) {
                                    setModelDropdownOpen(false);
                                    setShopInitialTab('store');
                                    setShopOpen(true);
                                    return;
                                  }
                                  if (
                                    (m.id === 'apexnova/max-2' || m.id === 'apexnova-max-2') &&
                                    isOwnerAdmin &&
                                    ownerTwoFactorStatus?.enabled &&
                                    !ownerTwoFactorStatus.sessionVerified
                                  ) {
                                    setModelDropdownOpen(false);
                                    setOwnerTwoFactorMode('challenge');
                                    setOwnerTwoFactorOpen(true);
                                    return;
                                  }
                                  if (
                                    isOpenAIModelId(m.id) &&
                                    !isFounderSession &&
                                    openaiAccessChoice === 'unset' &&
                                    !getActivePersonalOpenAIKey()
                                  ) {
                                    setModelDropdownOpen(false);
                                    setOpenaiPendingModelId(m.id);
                                    setOpenaiKeyModalOpen(true);
                                    return;
                                  }
                                  setSelectedModel(m.id);
                                  setModelDropdownOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl transition-colors ${
                                  active
                                    ? 'bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#86B6FF]'
                                    : unlocked
                                    ? 'hover:bg-slate-100 dark:hover:bg-[#15203B] text-slate-800 dark:text-[#E8EEF9]'
                                    : needsOwner || needsTierUpgrade || needsLegendShop
                                    ? 'hover:bg-slate-100/70 dark:hover:bg-[#131D35] text-slate-500 dark:text-[#8E9FBE]'
                                    : 'opacity-50 cursor-not-allowed text-slate-500'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold flex items-center gap-1.5 min-w-0 truncate">
                                    {(m.earlyAccess || m.category === 'pinnacle') && (
                                      <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                    )}
                                    <span className="truncate">{m.shortLabel}</span>
                                  </span>
                                  <span className="text-[11px] shrink-0 flex items-center gap-1">
                                    {needsOwner ? (
                                      <>
                                        <Shield className="w-3 h-3 text-purple-500" />
                                        <span className="text-purple-600 dark:text-purple-400 font-semibold">
                                          Founder Only
                                        </span>
                                      </>
                                    ) : needsLegendShop ? (
                                      <>
                                        <Trophy className="w-3 h-3 text-amber-500" />
                                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                          Buy All + Top Active
                                        </span>
                                      </>
                                    ) : needsTierUpgrade ? (
                                      <>
                                        <Lock className="w-3 h-3 text-amber-500" />
                                        <span className="text-amber-600 dark:text-amber-400 font-medium capitalize">
                                          {m.minTier === 'sovereign' ? 'Tier 5 Sovereign' : m.minTier}
                                        </span>
                                      </>
                                    ) : m.available ? (
                                      <span className="text-slate-400 dark:text-[#7E90B0]">
                                        {m.speedLabel || 'APEXNOVA'}
                                      </span>
                                      ) : (
                                        <span className="text-slate-400">Standby</span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 line-clamp-2 leading-snug">
                                    {m.requiresNote || m.description}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

            {/* Active Mode & Command Palette Quick Status Pill (md+ — fills ribbon cleanly with zero overlap) */}
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden md:inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl border border-slate-200/80 dark:border-[#1D2D52] bg-white/80 dark:bg-[#0C1428]/90 hover:border-[#2E7BFF]/60 text-xs font-medium text-slate-700 dark:text-[#C5D4EE] transition-colors whitespace-nowrap shrink-0"
              title="Open Quick Command Palette (Ctrl+K)"
              aria-label={`Active mode: ${MODE_MAP[mode]?.label || mode}. Open Quick Command Palette`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0" />
              <span>{MODE_MAP[mode]?.shortLabel || MODE_MAP[mode]?.label || 'Instant'}</span>
              <span className="hidden xl:inline-flex items-center gap-0.5 ml-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#15213D] text-[10px] font-semibold text-slate-400 dark:text-[#7F94BA]">
                <Command className="w-2.5 h-2.5" />K
              </span>
            </button>

            {activeProject && (
              <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#8E9FBE] min-w-0">
                <span aria-hidden="true">/</span>
                <FolderKanban className="w-3.5 h-3.5 shrink-0" style={{ color: activeProject.color }} />
                <span className="truncate max-w-[110px]">{activeProject.name}</span>
              </div>
            )}

            {/* Active Conversation AI-Generated Title with 1-Click Inline Rename (xl+ so tablet/mobile never crowd) */}
            {activeConversation && (
              <div className="hidden xl:flex items-center gap-1 text-xs text-slate-600 dark:text-[#B9C6DF] min-w-0">
                <span aria-hidden="true" className="text-slate-300 dark:text-[#2D3E66]">/</span>
                {headerRenamingTitle ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={headerTitleDraft}
                      onChange={(e) => setHeaderTitleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && headerTitleDraft.trim()) {
                          void handleRenameConversation(activeConversation.id, headerTitleDraft.trim());
                          setHeaderRenamingTitle(false);
                        }
                        if (e.key === 'Escape') setHeaderRenamingTitle(false);
                      }}
                      className="h-7 w-44 px-2 rounded-lg border border-[#2E7BFF] bg-white dark:bg-[#0B1224] text-xs text-slate-900 dark:text-white focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (headerTitleDraft.trim()) {
                          void handleRenameConversation(activeConversation.id, headerTitleDraft.trim());
                        }
                        setHeaderRenamingTitle(false);
                      }}
                      className="p-1 rounded-lg text-emerald-500 hover:bg-slate-200/70 dark:hover:bg-[#141F3A]"
                      aria-label="Save chat title"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderTitleDraft(activeConversation.title);
                      setHeaderRenamingTitle(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-[#131C33] min-w-0 max-w-[200px] transition-colors"
                    title="Click to rename this conversation"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-[#E8EEF9]">
                      {activeConversation.title}
                    </span>
                    <Pencil className="w-3 h-3 text-slate-400 shrink-0" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Active AI Audio Control Pill (only visible while AI speech is playing) */}
            {audioSnap.active && (
              <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 px-1.5 py-1 text-xs font-medium text-[#1D64E8] dark:text-[#86B6FF] shrink-0">
                <Volume2 className={`w-3.5 h-3.5 ${audioSnap.paused ? 'opacity-50' : 'animate-pulse'}`} />
                <span className="hidden md:inline tabular-nums font-semibold px-0.5">{audioSnap.speed}x</span>
                <button
                  type="button"
                  onClick={() => {
                    const outcome = togglePauseGlobalAudio();
                    if (outcome === 'paused') showToast('Audio paused (Alt+P)');
                    else if (outcome === 'resumed') showToast('Audio resumed (Alt+P)');
                  }}
                  className="p-1 rounded-lg hover:bg-[#2E7BFF]/20 transition-colors"
                  title={audioSnap.paused ? 'Resume AI audio (Alt+P)' : 'Pause AI audio (Alt+P)'}
                  aria-label={audioSnap.paused ? 'Resume audio output' : 'Pause audio output'}
                >
                  {audioSnap.paused ? (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => stopAllAudioPlayback()}
                  className="p-1 rounded-lg hover:bg-red-500/20 hover:text-red-500 transition-colors"
                  title="Stop AI audio"
                  aria-label="Stop audio output"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Quiet Offline Status Chip (only appears when offline so normal header stays uncluttered) */}
            {effectiveOffline && (
              <button
                type="button"
                onClick={() => {
                  playUiSound('click');
                  if (isOffline) {
                    showToast('Wi-Fi is disconnected — APEXNOVA Offline Edge AI is running automatically on-device!');
                    return;
                  }
                  setManualOfflineMode(false);
                  showToast('Switched back to Online Cloud AI mode.');
                }}
                aria-pressed={effectiveOffline}
                aria-label="Offline AI Active — click to switch online"
                className="min-h-[38px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                title={
                  isOffline
                    ? 'Wi-Fi disconnected — APEXNOVA Offline Edge AI auto-activated!'
                    : 'Offline Edge AI active — click to switch back to Online Cloud AI'
                }
              >
                <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                <span className="hidden sm:inline">{isOffline ? 'Offline · Auto' : 'Offline AI'}</span>
              </button>
            )}

            {(effectiveOffline || offlinePendingCount > 0) && (
              <button
                type="button"
                onClick={() => setOfflineHubOpen(true)}
                className="min-h-[38px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                title="Open Offline Vault, Notes & Pending Sync Queue"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">
                  {offlinePendingCount > 0 ? `Vault (${offlinePendingCount} sync)` : 'Offline Vault'}
                </span>
              </button>
            )}

            {/* Sleek Desktop Quick-Access Pills (lg+/xl+ only — keeps ribbon cool & filled with zero overlap) */}
            <button
              type="button"
              onClick={() => {
                setVoiceResumeSessionId(null);
                setVoiceResumeTurns([]);
                setConversationalVoiceOpen(true);
                awardEngagement({ type: 'studio_or_voice' });
              }}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-200/80 dark:border-[#1D2D52] bg-white/85 dark:bg-[#0D162E] hover:border-emerald-400/60 hover:text-emerald-600 dark:hover:text-emerald-300 text-xs font-semibold text-slate-700 dark:text-[#DCE5F5] transition-colors whitespace-nowrap shrink-0"
              title="Open Live Voice Conversation"
            >
              <AudioLines className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Voice</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStudioInitialPrompt('');
                setStudioOpen(true);
                awardEngagement({ type: 'studio_or_voice' });
              }}
              className={`hidden lg:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeBuildStatus.busy
                  ? 'border-[#2E7BFF]/60 bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#86B6FF]'
                  : 'border-slate-200/80 dark:border-[#1D2D52] bg-white/85 dark:bg-[#0D162E] hover:border-[#2E7BFF]/60 text-slate-700 dark:text-[#DCE5F5]'
              }`}
              title="Open Code & App Studio IDE"
            >
              {activeBuildStatus.busy ? (
                <Loader2 className="w-3.5 h-3.5 text-[#2E7BFF] animate-spin shrink-0" />
              ) : (
                <Code2 className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
              )}
              <span>{activeBuildStatus.busy ? `Building ${activeBuildStatus.progress}%` : 'Studio'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNovaTubeLauncherOpen(true);
                playUiSound('open');
              }}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-pink-500/35 bg-gradient-to-r from-pink-500/10 to-violet-500/10 hover:border-pink-500/70 text-xs font-semibold text-pink-600 dark:text-pink-300 transition-colors whitespace-nowrap shrink-0"
              title="NovaTube — Watch on https://novatube.ai.studio, Open Studio, or Download Standalone novatube Project"
            >
              <Tv className="w-3.5 h-3.5 text-pink-500 shrink-0" />
              <span>NovaTube</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShareModalOpen(true);
                playUiSound('open');
              }}
              className="hidden xl:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-indigo-400/35 bg-gradient-to-r from-[#2E7BFF]/12 to-violet-500/12 hover:from-[#2E7BFF]/20 hover:to-violet-500/20 text-xs font-semibold text-[#1D64E8] dark:text-[#A5C8FF] transition-colors whitespace-nowrap shrink-0"
              title="Share ApexNova AI or this conversation"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => handleUpdateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })}
              className="hidden md:inline-flex min-w-[38px] min-h-[38px] items-center justify-center rounded-xl border border-slate-200/80 dark:border-[#1D2D52] bg-white/85 dark:bg-[#0D162E] hover:border-[#2E7BFF]/60 text-slate-600 dark:text-[#C5D4EE] transition-colors shrink-0"
              title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>

            {/* Compact New Chat Action (mobile always; desktop only when inside an active chat) */}
            {showWelcome ? (
              <button
                type="button"
                onClick={handleNewChat}
                className="lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-[#1E2B4A] bg-white/90 dark:bg-[#0D1426] text-slate-700 dark:text-[#DCE5F5] hover:border-[#2E7BFF] shrink-0 transition-colors"
                title="Start new chat"
                aria-label="New chat"
              >
                <Plus className="w-4 h-4 text-[#2E7BFF]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNewChat}
                className="min-w-[40px] min-h-[38px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#1D64E8] hover:from-[#3B86FF] hover:to-[#256DF0] shadow-[0_0_16px_-4px_rgba(46,123,255,0.6)] text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0"
                title="New chat"
                aria-label="New chat"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            )}

            {/* Sign In button only when signed out (signed-in users have clean Log Out in sidebar + menu) */}
            {!user && (
              <button
                type="button"
                onClick={handleOpenSignInModal}
                disabled={authLoading}
                className="min-h-[38px] px-2.5 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1426] hover:border-[#2E7BFF] text-xs font-semibold text-slate-800 dark:text-[#E8EEF9] transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Log In</span>
              </button>
            )}

            {/* Sleek Collapsible 3-Dot Workspace Menu (matches clean Left Sidebar architecture — zero overlapping ribbon buttons) */}
            <HeaderOverflowMenu
              open={headerMoreOpen}
              onToggle={() => setHeaderMoreOpen((v) => !v)}
              onClose={() => setHeaderMoreOpen(false)}
              menuRef={headerMoreRef}
              hasMessages={messages.length > 0}
              activeBuildStatus={activeBuildStatus}
              onClearBuildNotice={() =>
                setStudioBuildStatus((prev) => ({
                  ...prev,
                  logs: [],
                  completedNotice: null,
                  progress: 0,
                }))
              }
              effectiveOffline={effectiveOffline}
              manualOfflineMode={manualOfflineMode}
              isDark={isDark}
              isOwnerAdmin={isOwnerAdmin}
              ownerTwoFactorVerified={Boolean(ownerTwoFactorStatus?.sessionVerified)}
              notificationsGranted={notificationsGranted}
              effectiveUserTier={effectiveUserTier}
              socialUsername={socialProfile?.username}
              installedPluginsCount={activeInstalledPlugins.length}
              copiedSummary={copiedSummary}
              copyingSummary={copyingSummary}
              isSignedIn={Boolean(user)}
              userEmail={user?.email}
              authLoading={authLoading}
              onShareSocial={() => {
                setShareModalOpen(true);
                playUiSound('open');
              }}
              onCopyShareLink={async () => {
                const writeClip = async (text: string) => {
                  try {
                    await navigator.clipboard.writeText(text);
                    return true;
                  } catch {
                    const ta = document.createElement('textarea');
                    ta.value = text;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    const ok = document.execCommand('copy');
                    document.body.removeChild(ta);
                    return ok;
                  }
                };
                try {
                  let urlToCopy = window.location.href;
                  if (messages.length > 0 && !effectiveOffline) {
                    const created = await createPublicConversationShare({
                      title:
                        conversations.find((c) => c.id === activeConversationId)?.title ||
                        messages.find((m) => m.role === 'user')?.content.slice(0, 80) ||
                        'ApexNova AI Conversation',
                      mode,
                      model: selectedModel,
                      messages,
                    });
                    urlToCopy = created.shareUrl;
                  }
                  const copied = await writeClip(urlToCopy);
                  if (copied) {
                    playUiSound('copy');
                    showToast('Share link copied to clipboard!');
                  } else {
                    setShareModalOpen(true);
                  }
                } catch {
                  const copied = await writeClip(window.location.href);
                  if (copied) {
                    playUiSound('copy');
                    showToast('Current conversation URL copied to clipboard!');
                  } else {
                    setShareModalOpen(true);
                  }
                }
              }}
              onToggleChatSearch={() => setChatSearchOpen((v) => !v)}
              onCopySummary={() => void handleCopyConversationSummary()}
              onExportPdf={() => void handleExportConversationPdf()}
              onOpenMediaStudio={(tab) => {
                setMediaStudioTab(tab);
                setMediaStudioInitialPrompt(composerText.trim());
                setMediaStudioOpen(true);
                playUiSound('open');
              }}
              onOpenShootingStar3D={() => {
                setShootingStar3DOpen(true);
                playUiSound('open');
              }}
              onOpenCodeStudio={() => {
                setStudioInitialPrompt('');
                setStudioOpen(true);
                awardEngagement({ type: 'studio_or_voice' });
              }}
              onOpenCreateStudio={(tab) => openCreateStudio(tab)}
              onOpenCreatorChannels={() => {
                setNovaTubeLauncherOpen(true);
                playUiSound('open');
              }}
              onOpenFriends={() => {
                setMultiplayerInitialTab('friends');
                setMultiplayerHubOpen(true);
                playUiSound('open');
              }}
              onOpenVoiceTalk={() => {
                setVoiceResumeSessionId(null);
                setVoiceResumeTurns([]);
                setConversationalVoiceOpen(true);
                awardEngagement({ type: 'studio_or_voice' });
              }}
              onOpenResearch={() => {
                setResearchOpen(true);
                playUiSound('open');
              }}
              onOpenGoalWorkflow={() => {
                setGoalWorkflowTab('goal');
                setGoalWorkflowInitialPrompt(composerText.trim());
                setGoalWorkflowOpen(true);
                playUiSound('open');
              }}
              onOpenPluginsHub={() => {
                setCommunityHubInitialTab('plugins');
                setCommunityHubOpen(true);
                playUiSound('open');
              }}
              onOpenCouncil={() => {
                setCouncilInitialPrompt(composerText.trim());
                setCouncilOpen(true);
              }}
              onOpenCommandCenter={() => setCommandCenterOpen(true)}
              onOpenPlanner={() => setPlannerOpen(true)}
              onOpenLearning={() => {
                setLearningOpen(true);
                playUiSound('open');
              }}
              onOpenProductivity={() => {
                setProductivityOpen(true);
                playUiSound('open');
              }}
              onOpenWorkspaceHub={() => {
                setWorkspaceTab('answers');
                setWorkspaceOpen(true);
                playUiSound('open');
              }}
              onOpenPrompts={() => {
                setPromptsOpen(true);
                playUiSound('open');
              }}
              onOpenProjects={() => {
                setProjectsOpen(true);
                playUiSound('open');
              }}
              onOpenDiscover={() => {
                setDiscoverOpen(true);
                playUiSound('open');
              }}
              onOpenWaitingArcade={(game) => {
                setArcadeInitialGame(game || 'blaster');
                setWaitingArcadeOpen(true);
                playUiSound('open');
              }}
              onOpenWebsite={() => {
                playUiSound('open');
                navigateTo('/');
              }}
              onOpenGoogleWorkspace={() => {
                playUiSound('open');
                setGoogleWorkspaceOpen(true);
              }}
              onToggleOffline={() => {
                playUiSound('click');
                if (isOffline) {
                  showToast('Wi-Fi is disconnected — APEXNOVA Offline Edge AI is running automatically on-device!');
                  return;
                }
                setManualOfflineMode((prev) => {
                  const next = !prev;
                  showToast(
                    next
                      ? 'Offline Edge AI Mode ON — answers work 100% locally with zero internet!'
                      : 'Online Cloud AI Mode restored.'
                  );
                  return next;
                });
              }}
              onToggleTheme={() => handleUpdateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })}
              onOpenShop={() => handleOpenShop('store')}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              onOpenShortcuts={() => setShortcutsModalOpen(true)}
              onOpenSettings={() => {
                setSettingsTab('general');
                setSettingsOpen(true);
              }}
              onOpenNotifications={() => setPermissionsHubOpen(true)}
              onOpenTrustCentre={() => setTrustCentreOpen(true)}
              onOpenOwner2FA={() => {
                setOwnerTwoFactorMode(ownerTwoFactorStatus?.sessionVerified ? 'manage' : 'challenge');
                setOwnerTwoFactorOpen(true);
              }}
              onOpenFeedback={() => setFeedbackOpen(true)}
              onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
              onRestartApp={() => {
                playUiSound('click');
                try {
                  sessionStorage.removeItem('apexnova_splash_shown_v3');
                } catch {
                  // ignore
                }
                window.location.reload();
              }}
              onOpenDeleteData={() => setDeleteMyDataOpen(true)}
              onSignIn={handleOpenSignInModal}
              onSignOut={() => void handleSignOut()}
              onOpenTutorial={() => setTutorialOpen(true)}
              onOpenLibrary={() => setLibraryOpen(true)}
              onOpenNotebook={() => setNotebookOpen(true)}
              onOpenNewsFeed={() => setNewsOpen(true)}
              onOpenGeminiLab={() => {
                setGeminiLabTab('nano_banana');
                setGeminiLabOpen(true);
              }}
              onOpenPlusBenefits={() => setPlusBenefitsOpen(true)}
              onOpenOfflineHub={() => setOfflineHubOpen(true)}
              onOpenGamePilot={() => setGamePilotOpen(true)}
              offlinePendingCount={offlinePendingCount}
            />
          </div>
        </header>

        {/* Founder 2FA is always enforced via challenge gate on sign-in (never prompts to re-setup) */}

        {authNotice && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 text-center">
            {authNotice}
          </div>
        )}

        {/* Polite, Non-Blocking Notifications & Device Access Prompt Strip */}
        {showPermissionsBanner && !notificationsGranted && (
          <div className="px-3 sm:px-5 py-2 border-b border-[#2E7BFF]/25 bg-[#2E7BFF]/8 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-[#DCE6F8] min-w-0">
              <Bell className="w-4 h-4 text-[#2E7BFF] shrink-0" />
              <span className="truncate sm:whitespace-normal">
                Allow notifications, microphone dictation, location &amp; offline storage so APEXNOVA alerts you when builds finish across devices.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  markPermissionsPromptSeen();
                  setShowPermissionsBanner(false);
                  setPermissionsHubOpen(true);
                }}
                className="min-h-[32px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold whitespace-nowrap"
              >
                Allow Access
              </button>
              <button
                type="button"
                onClick={() => {
                  markPermissionsPromptSeen();
                  setShowPermissionsBanner(false);
                }}
                className="min-h-[32px] px-2.5 rounded-lg text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white"
              >
                Later
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport: APEXNOVA Experience Engine Home OR Live Conversation Thread */}
        {showWelcome ? (
          (() => {
            const greeting = personalizedGreeting;
            const modeSuggestions = MODE_QUICK_SUGGESTIONS[mode] || MODE_QUICK_SUGGESTIONS.instant;
            const enabledCats = new Set(experiencePrefs.discoverCategories);
            const visibleDiscoverItems = DISCOVER_ITEMS.filter(
              (item) =>
                enabledCats.has(item.category) &&
                (discoverFilter === 'All' || item.category === discoverFilter)
            ).slice(0, 6);

            const densityPad =
              experiencePrefs.interfaceDensity === 'compact'
                ? 'py-5 sm:py-7'
                : experiencePrefs.interfaceDensity === 'spacious'
                ? 'py-10 sm:py-14'
                : 'py-7 sm:py-10';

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

            const handleHomeCardClick = (card: HomeActionCard) => {
              handleSelectMode(card.mode);
              if (card.model) {
                const targetModel = models.find((m) => m.id === card.model);
                if (targetModel && canAccessModel(targetModel)) {
                  setSelectedModel(targetModel.id);
                }
              }
              if (card.id === 'build-3d-website') {
                const fallbackTpl = WEB_3D_TEMPLATES[0];
                setStudioInitialPrompt(fallbackTpl.promptHint);
                setStudioOpen(true);
                playUiSound('open');
                void resolveWeb3DTemplateById(fallbackTpl.id).then((tpl) => {
                  setStudioExternalFiles({
                    nonce: Date.now(),
                    files: tpl.files.map((f) => ({ ...f })),
                    projectName: tpl.id,
                  });
                });
                return;
              }
              if (card.id === 'build-website') {
                setStudioInitialPrompt('');
                setStudioOpen(true);
                return;
              }
              if (card.id === 'flow-video') {
                setMediaStudioTab('video');
                setMediaStudioInitialPrompt(composerText.trim());
                setMediaStudioOpen(true);
                playUiSound('open');
                return;
              }
              if (card.id === 'visual-studio') {
                setMediaStudioTab('image');
                setMediaStudioInitialPrompt(composerText.trim());
                setMediaStudioOpen(true);
                playUiSound('open');
                return;
              }
              if (card.id === 'multi-output-pack') {
                setGoalWorkflowTab('multi');
                setGoalWorkflowInitialPrompt(composerText.trim());
                setGoalWorkflowOpen(true);
                playUiSound('open');
                return;
              }
              if (card.id === 'apex-council') {
                setCouncilInitialPrompt(composerText.trim());
                setCouncilOpen(true);
                playUiSound('open');
                return;
              }
              if (card.id === 'excel-studio') {
                openCreateStudio('spreadsheets');
                return;
              }
              if (card.id === 'slides-docs-studio') {
                openCreateStudio('presentations');
                return;
              }
              if (card.id === 'music-studio') {
                openCreateStudio('music');
                return;
              }
              if (card.id === 'research-topic') {
                setResearchOpen(true);
                return;
              }
              if (card.action === 'learn') {
                setLearningInitialTopic('');
                setLearningOpen(true);
                return;
              }
              if (card.action === 'visual') {
                setVisualStudioOpen(true);
                return;
              }
              if (card.action === 'upload') {
                setWorkspaceTab('documents');
                setWorkspaceOpen(true);
                return;
              }
              if (card.action === 'prompt' && card.starterPrompt) {
                handleSuggestedPrompt(card.starterPrompt, card.mode, card.model);
                return;
              }
              setComposerText(card.prefillInput ?? '');
              setFocusTriggerSignal((s) => s + 1);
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
                  {/* 1. Clean Chat-First Header — Purposeful, Calm, and Immediately Focused on Mobile & Desktop */}
                  {(() => {
                    const streakDays = computeStreakDays(activityStats.activeDays);
                    const progression = computeCreatorProgression({
                      totalMessages: activityStats.totalMessages,
                      totalBuilds: activityStats.totalBuilds,
                      streakDays,
                      githubPushes: gitHubPushHistory.length,
                      savedAnswers: savedAnswers.length,
                    });
                    return (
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
                            {greeting.headline}
                          </h1>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-[#96A6C4] max-w-xl">
                          Turn questions, ideas and goals into useful results.
                          {activeProject ? ` · Project: ${activeProject.name}` : ''}
                        </p>

                        {(effectiveUserTier !== 'free' ||
                          activityStats.totalMessages > 0 ||
                          streakDays > 0) && (
                          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-[#7E90B0] tabular-nums">
                            {(effectiveUserTier === 'sovereign' ||
                              effectiveUserTier === 'founder') && (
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
                    );
                  })()}

                  {/* 2. Pre-Allocated Zero-Shift Instant-Focus Chat Composer (First Interactive Control on Screen) */}
                  <div className="w-full max-w-3xl min-h-[124px] space-y-2.5">
                    {activeAssistant && (
                      <div className="rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 dark:bg-[#0D1833] px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Bot className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {activeAssistant.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                            · {activeAssistant.isOfficial ? 'Official APEXNOVA' : `Community (${activeAssistant.creatorName})`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveAssistant(null)}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
                        >
                          Switch to Default
                        </button>
                      </div>
                    )}
                    {/* Clean ApexNova AI Access Strip (guest allowance only — zero third-party or API-key nag clutter) */}
                    {!isFounderSession && aiAccessMode === 'guest' && (
                      <div className="rounded-xl border border-slate-200/80 dark:border-[#1C2A48] bg-white/85 dark:bg-[#0B1222]/90 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                            <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                            <span>
                              ApexNova AI · {guestQuota ? guestQuota.remaining : 100} of{' '}
                              {guestQuota ? guestQuota.limit : 100} free chats remaining today
                            </span>
                          </span>
                          {guestQuota && guestQuota.remaining <= 0 && (
                            <span className="text-amber-600 dark:text-amber-300 font-medium">
                              · Daily free limit reached.
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {!user ? (
                            <button
                              type="button"
                              onClick={handleOpenSignInModal}
                              className="text-xs font-semibold text-[#2E7BFF] hover:underline whitespace-nowrap"
                            >
                              Sign In
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenShop('store')}
                              className="text-xs font-semibold text-[#2E7BFF] hover:underline whitespace-nowrap"
                            >
                              Upgrade Plan
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {aiAccessMode === 'guest' && !isFounderSession && guestReminderText && (
                      <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 dark:bg-[#0D1833] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-[#C5D2E8]">
                        <span className="tabular-nums">{guestReminderText}</span>
                        <button
                          type="button"
                          onClick={() => setGuestReminderText(null)}
                          className="text-slate-400 hover:text-slate-800 dark:hover:text-white shrink-0"
                          aria-label="Dismiss guest quota reminder"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <ChatComposer
                      value={composerText}
                      onChange={setComposerText}
                      attachments={attachments}
                      onAddAttachments={handleAddAttachmentsWithArchive}
                      onRemoveAttachment={(id) =>
                        setAttachments((prev) => prev.filter((a) => a.id !== id))
                      }
                      mode={mode}
                      onModeChange={handleSelectMode}
                      performanceMode={settings.performanceMode ?? 'balanced'}
                      onPerformanceModeChange={handlePerformanceModeChange}
                      responseStyle={experiencePrefs.responseStyle}
                      onResponseStyleChange={(nextStyle) => {
                        handleUpdateExperiencePrefs({
                          ...experiencePrefs,
                          responseStyle: nextStyle,
                        });
                        showToast(`Response style set to ${nextStyle}`);
                      }}
                      webSearchEnabled={webSearchEnabled}
                      onToggleWebSearch={() => setWebSearchEnabled((v) => !v)}
                      mapsEnabled={chatMapsEnabled}
                      onToggleMaps={() => {
                        setChatMapsEnabled((v) => {
                          const next = !v;
                          showToast(
                            next
                              ? 'Google Maps pinned live in AI Chat!'
                              : 'Google Maps set to automatic location detection.'
                          );
                          return next;
                        });
                      }}
                      onOpenVisualStudio={() => setVisualStudioOpen(true)}
                      onOpenCreatorStudio={() => {
                        setCreatorHubOpen(true);
                        playUiSound('open');
                      }}
                      onOpenMapsExplorer={() => setMapsExplorerOpen(true)}
                      onOpenWaitingArcade={() => setWaitingArcadeOpen(true)}
                      onOpenConversationalVoice={() => {
                        setConversationalVoiceOpen(true);
                        awardEngagement({ type: 'studio_or_voice' });
                      }}
                      onOpenCouncil={() => {
                        setCouncilInitialPrompt(composerText.trim());
                        setCouncilOpen(true);
                      }}
                      onExportPdf={handleExportConversationPdf}
                      onOpenShop={() => {
                        setShopInitialTab('store');
                        setShopOpen(true);
                      }}
                      activeModelLabel={activeModelObj.shortLabel}
                      onOpenModelSelector={() => setModelDropdownOpen((v) => !v)}
                      preferredLanguage={experiencePrefs.preferredLanguage}
                      onSubmit={handleSubmitComposer}
                      onStop={handleStopGeneration}
                      isStreaming={isStreaming}
                      autoFocus
                      fileTriggerSignal={fileTriggerSignal}
                      focusTriggerSignal={focusTriggerSignal}
                      onNotify={showToast}
                      piiShieldEnabled={Boolean(experiencePrefs.piiShieldEnabled)}
                      onTogglePiiShield={() => {
                        const nextVal = !experiencePrefs.piiShieldEnabled;
                        handleUpdateExperiencePrefs({
                          ...experiencePrefs,
                          piiShieldEnabled: nextVal,
                        });
                        showToast(nextVal ? 'PII Privacy Shield enabled' : 'PII Privacy Shield paused');
                      }}
                      autoRouteEnabled={Boolean(experiencePrefs.autoRouteModels)}
                      onToggleAutoRoute={() => {
                        const nextVal = !experiencePrefs.autoRouteModels;
                        handleUpdateExperiencePrefs({
                          ...experiencePrefs,
                          autoRouteModels: nextVal,
                        });
                        showToast(
                          nextVal
                            ? 'Smart Auto-Router enabled — picks the best model per task'
                            : 'Smart Auto-Router turned off'
                        );
                      }}
                      voiceCleanupMode={experiencePrefs.voiceCleanupMode ?? 'smart_cleanup'}
                      voicePersonalDictionary={experiencePrefs.voicePersonalDictionary ?? []}
                      voiceSensitiveLock={experiencePrefs.voiceSensitiveLock ?? true}
                    />

                    {/* Contextual Smart Task Intent Suggestion (appears only when user types a matching task) */}
                    {(() => {
                      const detected = detectTaskIntent(composerText);
                      if (!detected) return null;
                      return (
                        <div className="rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 dark:bg-[#0E1935] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-700 dark:text-[#C8D6F0] min-w-0">
                            <strong className="text-slate-950 dark:text-white">{detected.label}:</strong>{' '}
                            {detected.hint}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const promptVal = composerText.trim();
                              if (detected.kind === 'image') {
                                setMediaStudioTab('image');
                                setMediaStudioInitialPrompt(promptVal);
                                setMediaStudioOpen(true);
                              } else if (detected.kind === 'video') {
                                setMediaStudioTab('video');
                                setMediaStudioInitialPrompt(promptVal);
                                setMediaStudioOpen(true);
                              } else if (detected.kind === 'goal_workflow') {
                                setGoalWorkflowTab('goal');
                                setGoalWorkflowInitialPrompt(promptVal);
                                setGoalWorkflowOpen(true);
                              } else if (detected.kind === 'multi_output') {
                                setGoalWorkflowTab('multi');
                                setGoalWorkflowInitialPrompt(promptVal);
                                setGoalWorkflowOpen(true);
                              } else if (detected.kind === 'research') {
                                setWebSearchEnabled(true);
                                handleSelectMode('research');
                                showToast('Deep Research mode enabled with live web grounding.');
                              } else if (detected.kind === 'coding') {
                                setStudioInitialPrompt(promptVal);
                                setStudioOpen(true);
                              }
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold whitespace-nowrap shrink-0 transition-colors"
                          >
                            {detected.actionLabel}
                          </button>
                        </div>
                      );
                    })()}

                    {/* Intelligent Mode Selector directly under the composer (sm+ inline; phones pick AI Mode inside Tools) */}
                    <div className="hidden sm:flex flex-col items-center gap-1.5">
                      <ModeSelector activeMode={mode} onSelect={handleSelectMode} compact />
                    </div>
                  </div>

                  {/* Clean ChatGPT-Style Mode-Contextual Starter Prompts (2x2 on phones, single tidy row on desktop) */}
                  <div className="w-full max-w-3xl grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center gap-2">
                    {modeSuggestions.map((suggestionText) => (
                      <button
                        key={suggestionText}
                        type="button"
                        onClick={() => handleSuggestedPrompt(suggestionText, mode)}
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
                              onClick={() => handleSelectConversation(latestConv.id)}
                              className="px-3 py-1.5 min-h-[34px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                            >
                              Resume
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setStudioInitialPrompt('');
                                setStudioOpen(true);
                              }}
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

                  {/* Tasteful, Dismissible Free-Plan Upgrade Ribbon (desktop/tablet only to keep mobile home uncluttered) */}
                  {effectiveUserTier === 'free' && !freeHomeBannerDismissed && (
                    <div className="hidden sm:flex w-full max-w-3xl rounded-2xl border border-[#2E7BFF]/30 bg-white/95 dark:bg-[#0B1328]/95 px-3.5 py-3 flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Crown className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                        <div className="text-xs text-slate-700 dark:text-[#CBD6EC] leading-snug">
                          <span className="font-semibold text-slate-950 dark:text-white">
                            Try all {models.filter((m) => m.available).length} AI engines free for {FREE_TRIAL_DAYS} days
                          </span>{' '}
                          <span className="text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                            · From {regionalStarterPrice}/mo ({REGION_PROFILES[activeRegionCode].currency})
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenShop('store')}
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

                  {/* Mobile 1-Tap Creation Bar — instant access to ApexNova's creation studios on phones */}
                  <section className="md:hidden w-full pt-1">
                    <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
                      {[
                        {
                          label: 'Flow Video',
                          icon: Film,
                          color: 'text-purple-500',
                          onClick: () => {
                            setMediaStudioTab('video');
                            setMediaStudioInitialPrompt(composerText.trim());
                            setMediaStudioOpen(true);
                          },
                        },
                        {
                          label: 'Free Image',
                          icon: ImageIcon,
                          color: 'text-sky-500',
                          onClick: () => {
                            setMediaStudioTab('image');
                            setMediaStudioInitialPrompt(composerText.trim());
                            setMediaStudioOpen(true);
                          },
                        },
                        {
                          label: 'Build App',
                          icon: Code2,
                          color: 'text-[#2E7BFF]',
                          onClick: () => {
                            setStudioInitialPrompt('');
                            setStudioOpen(true);
                          },
                        },
                        {
                          label: 'Multi-Pack',
                          icon: Layers,
                          color: 'text-fuchsia-500',
                          onClick: () => {
                            setGoalWorkflowTab('multi');
                            setGoalWorkflowInitialPrompt(composerText.trim());
                            setGoalWorkflowOpen(true);
                          },
                        },
                        {
                          label: 'AI Council',
                          icon: Users,
                          color: 'text-violet-500',
                          onClick: () => {
                            setCouncilInitialPrompt(composerText.trim());
                            setCouncilOpen(true);
                          },
                        },
                        {
                          label: 'Excel .xlsx',
                          icon: FileSpreadsheet,
                          color: 'text-emerald-500',
                          onClick: () => openCreateStudio('spreadsheets'),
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

                  {/* Organized Tabbed Explore Workspace — desktop/tablet inline; on phones use the clean 3-line menu drawer */}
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
                                onClick={() => {
                                  setWorkspaceTab('answers');
                                  setWorkspaceOpen(true);
                                }}
                                className="inline-flex items-center gap-1 font-medium text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                              >
                                <LayoutGrid className="w-3.5 h-3.5" />
                                <span>Workspace</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setLearningInitialTopic('');
                                  setLearningOpen(true);
                                }}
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
                                Object.keys(WELCOME_PROMPT_DECKS) as Array<
                                  keyof typeof WELCOME_PROMPT_DECKS
                                >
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
                                onClick={() =>
                                  handleSuggestedPrompt(item.prompt, item.mode, item.model)
                                }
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
                            onClick={() => {
                              setCouncilInitialPrompt(composerText.trim());
                              setCouncilOpen(true);
                            }}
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
                              setConversationalVoiceOpen(true);
                              awardEngagement({ type: 'studio_or_voice' });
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

                        {/* Create Everything Studios Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {[
                            {
                              label: 'Website & App',
                              sub: 'Live preview IDE',
                              icon: Code2,
                              color: 'text-[#2E7BFF]',
                              onClick: () => {
                                setStudioInitialPrompt('');
                                setStudioOpen(true);
                                awardEngagement({ type: 'studio_or_voice' });
                              },
                            },
                            {
                              label: 'Image Studio',
                              sub: 'Free HD + Pro photoreal',
                              icon: ImageIcon,
                              color: 'text-sky-500',
                              onClick: () => {
                                setMediaStudioTab('image');
                                setMediaStudioInitialPrompt(composerText.trim());
                                setMediaStudioOpen(true);
                              },
                            },
                            {
                              label: 'ApexNova Flow',
                              sub: 'Free .webm + Pro MP4',
                              icon: Film,
                              color: 'text-purple-500',
                              onClick: () => {
                                setMediaStudioTab('video');
                                setMediaStudioInitialPrompt(composerText.trim());
                                setMediaStudioOpen(true);
                              },
                            },
                            {
                              label: 'Multi-Output Pack',
                              sub: '5 deliverables, 1 prompt',
                              icon: Layers,
                              color: 'text-fuchsia-500',
                              onClick: () => {
                                setGoalWorkflowTab('multi');
                                setGoalWorkflowInitialPrompt(composerText.trim());
                                setGoalWorkflowOpen(true);
                              },
                            },
                            {
                              label: 'Goal-to-Result',
                              sub: 'Trackable AI action plan',
                              icon: Target,
                              color: 'text-cyan-500',
                              onClick: () => {
                                setGoalWorkflowTab('goal');
                                setGoalWorkflowInitialPrompt(composerText.trim());
                                setGoalWorkflowOpen(true);
                              },
                            },
                            {
                              label: 'Spreadsheet',
                              sub: 'Real .xlsx & .csv',
                              icon: FileSpreadsheet,
                              color: 'text-emerald-500',
                              onClick: () => openCreateStudio('spreadsheets'),
                            },
                            {
                              label: 'Document',
                              sub: 'Word .doc & PDF',
                              icon: FileText,
                              color: 'text-blue-500',
                              onClick: () => openCreateStudio('documents'),
                            },
                            {
                              label: 'Playable Game',
                              sub: 'Build or Play Arcade',
                              icon: Gamepad2,
                              color: 'text-amber-500',
                              onClick: () => setWaitingArcadeOpen(true),
                            },
                            {
                              label: 'Slide Deck',
                              sub: 'Keynote HTML deck',
                              icon: Presentation,
                              color: 'text-indigo-500',
                              onClick: () => openCreateStudio('presentations'),
                            },
                            {
                              label: 'Music Track',
                              sub: 'Studio .wav audio',
                              icon: Music,
                              color: 'text-pink-500',
                              onClick: () => openCreateStudio('music'),
                            },
                            {
                              label: 'Live Maps AI',
                              sub: 'Places, pins & routes',
                              icon: MapPin,
                              color: 'text-rose-500',
                              onClick: () => setMapsExplorerOpen(true),
                            },
                            {
                              label: 'Offline Edge AI',
                              sub: 'Works with zero Wi-Fi',
                              icon: WifiOff,
                              color: 'text-amber-500',
                              onClick: () => {
                                setManualOfflineMode((prev) => !prev);
                              },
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
                        {(() => {
                          const lvl = getLevelInfo(engagement.xp);
                          const mult = Math.min(2.0, 1 + Math.max(0, engagement.streakDays - 1) * 0.1).toFixed(1);
                          const completedCount = engagement.quests.filter((q) => q.completed).length;
                          return (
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
                                        if (q.id === 'create_asset') openCreateStudio('spreadsheets');
                                        else if (q.id === 'play_arcade') setWaitingArcadeOpen(true);
                                        else if (q.id === 'use_studio_or_voice') {
                                          setStudioInitialPrompt('');
                                          setStudioOpen(true);
                                          awardEngagement({ type: 'studio_or_voice' });
                                        } else {
                                          setFocusTriggerSignal((n) => n + 1);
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
                                onChangeTarget={handleChangeDailyGoal}
                                variant="card"
                              />
                            </div>
                          );
                        })()}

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
                                    handleUpdateExperiencePrefs({
                                      ...experiencePrefs,
                                      showDiscover: false,
                                    });
                                    showToast('Discover hidden — re-enable anytime here or in Settings');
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
                                        handleUpdateExperiencePrefs({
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
                                      setLearningInitialTopic(item.learnTopic);
                                      setLearningOpen(true);
                                    } else {
                                      handleSuggestedPrompt(item.prompt, item.mode);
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
                                handleUpdateExperiencePrefs({ ...experiencePrefs, showDiscover: true })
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
                      onClick={() => navigateTo('/')}
                      className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] underline underline-offset-2 transition-colors"
                    >
                      Official Website
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => navigateTo('/terms')}
                      className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] underline underline-offset-2 transition-colors"
                    >
                      Terms of Service
                    </button>
                    {!user && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={handleOpenSignInModal}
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
          })()
        ) : (
          <div className="relative flex-1 flex flex-col min-h-0">
            {/* Live Chat XP & Daily Goal Progress Strip (updates live as you chat) */}
            {(() => {
              const lvl = getLevelInfo(engagement.xp);
              return (
                <div className="hidden md:flex shrink-0 px-3 sm:px-6 py-1.5 border-b border-slate-200/70 dark:border-[#141E36] bg-[#F8FAFD]/85 dark:bg-[#070B17]/85 backdrop-blur-sm items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1 max-w-md">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold font-display text-slate-800 dark:text-[#E8EEF9] shrink-0">
                      <Trophy className="w-3.5 h-3.5" style={{ color: lvl.rankAccent }} />
                      <span>Lv.{lvl.level}</span>
                    </span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-[#17233F] overflow-hidden min-w-[60px]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(4, lvl.progressPct)}%`,
                          backgroundColor: lvl.rankAccent,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[#2E7BFF] tabular-nums shrink-0">
                      {engagement.xp} XP
                    </span>
                    <span
                      className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0"
                      title={`${engagement.streakDays}-day consecutive visit streak`}
                    >
                      <Flame
                        className={`w-3.5 h-3.5 ${
                          experiencePrefs.animationsEnabled
                            ? engagement.streakPoppedToday || engagement.streakDays >= 2
                              ? 'apex-streak-flame-pop'
                              : 'apex-streak-flame-idle'
                            : ''
                        }`}
                      />
                      <span>{engagement.streakDays}d</span>
                    </span>
                  </div>
                  <DailyGoalRing
                    completed={engagement.dailyPromptsToday}
                    target={engagement.dailyGoalTarget}
                    onChangeTarget={handleChangeDailyGoal}
                    variant="compact"
                  />
                </div>
              );
            })()}

            {/* In-Thread Live Keyword Search Bar (Ctrl+F) */}
            {chatSearchOpen && (
              <div
                role="search"
                aria-label="Find in conversation"
                className="px-3.5 sm:px-6 py-2 border-b border-slate-200/80 dark:border-[#16203B] bg-white/95 dark:bg-[#0A1122]/95 backdrop-blur-md"
              >
                <div className="max-w-3xl mx-auto flex items-center gap-2">
                  <div className="relative flex-1 flex items-center">
                    <Search className="w-3.5 h-3.5 text-[#2E7BFF] absolute left-3 pointer-events-none" />
                    <input
                      ref={chatSearchInputRef}
                      type="text"
                      value={chatSearchQuery}
                      onChange={(e) => setChatSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && chatSearchMatches.matchedMessageIds.length > 0) {
                          e.preventDefault();
                          setChatSearchActiveIdx((idx) =>
                            e.shiftKey
                              ? (idx - 1 + chatSearchMatches.matchedMessageIds.length) %
                                chatSearchMatches.matchedMessageIds.length
                              : (idx + 1) % chatSearchMatches.matchedMessageIds.length
                          );
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setChatSearchOpen(false);
                        }
                      }}
                      placeholder="Find keywords in this conversation…"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#223254] bg-slate-50 dark:bg-[#0F182F] pl-8.5 pr-8 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#2E7BFF] focus:outline-none"
                    />
                    {chatSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setChatSearchQuery('');
                          chatSearchInputRef.current?.focus();
                        }}
                        aria-label="Clear search query"
                        className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {chatSearchQuery.trim() && (
                    <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-[#8E9FBE] whitespace-nowrap">
                      {chatSearchMatches.matchedMessageIds.length > 0
                        ? `${
                            ((chatSearchActiveIdx % chatSearchMatches.matchedMessageIds.length) +
                              chatSearchMatches.matchedMessageIds.length) %
                              chatSearchMatches.matchedMessageIds.length +
                            1
                          }/${chatSearchMatches.matchedMessageIds.length} msgs · ${
                            chatSearchMatches.totalOccurrences
                          } ${chatSearchMatches.totalOccurrences === 1 ? 'hit' : 'hits'}`
                        : 'No matches'}
                    </span>
                  )}

                  <div className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={chatSearchMatches.matchedMessageIds.length === 0}
                      onClick={() =>
                        setChatSearchActiveIdx(
                          (idx) =>
                            (idx - 1 + chatSearchMatches.matchedMessageIds.length) %
                            chatSearchMatches.matchedMessageIds.length
                        )
                      }
                      title="Previous match (Shift+Enter)"
                      aria-label="Previous match"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-100 dark:hover:bg-[#141E36] disabled:opacity-40 transition-colors"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={chatSearchMatches.matchedMessageIds.length === 0}
                      onClick={() =>
                        setChatSearchActiveIdx(
                          (idx) => (idx + 1) % chatSearchMatches.matchedMessageIds.length
                        )
                      }
                      title="Next match (Enter)"
                      aria-label="Next match"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-100 dark:hover:bg-[#141E36] disabled:opacity-40 transition-colors"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setChatSearchOpen(false)}
                    title="Close search (Esc)"
                    aria-label="Close conversation search"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable Conversation Thread */}
            <main
              ref={scrollContainerRef}
              onScroll={handleMessagesScroll}
              style={resolveChatWallpaperStyle(experiencePrefs, isDark)}
              className="flex-1 overflow-y-auto apex-scroll px-2.5 sm:px-6 lg:px-8 py-4 sm:py-7"
            >
              <div
                className={`max-w-3xl lg:max-w-4xl 2xl:max-w-5xl mx-auto pb-14 ${
                  experiencePrefs.interfaceDensity === 'compact'
                    ? 'space-y-5'
                    : experiencePrefs.interfaceDensity === 'spacious'
                    ? 'space-y-9'
                    : 'space-y-7'
                }`}
              >
                {(() => {
                  let assistantOrdinal = 0;
                  return messages.map((msg, msgIdx) => {
                    if (msg.role === 'assistant') assistantOrdinal += 1;
                    let precedingUserPrompt = '';
                    if (msg.role === 'assistant') {
                      for (let k = msgIdx - 1; k >= 0; k -= 1) {
                        if (messages[k]?.role === 'user') {
                          precedingUserPrompt = messages[k].content;
                          break;
                        }
                      }
                    }
                    const showQuietNudge =
                      effectiveUserTier === 'free' &&
                      msg.role === 'assistant' &&
                      !msg.isStreaming &&
                      assistantOrdinal > 0 &&
                      assistantOrdinal % 3 === 0;
                    return (
                      <MessageItem
                        key={msg.id}
                        message={msg}
                        isDark={isDark}
                        voiceName={settings.voiceName}
                        voicePlaybackSpeed={normalizePlaybackSpeed(experiencePrefs.voiceRate)}
                        voiceStyle={experiencePrefs.voiceMood || experiencePrefs.voiceStyle || 'warm'}
                        avatarId={experiencePrefs.avatarId}
                        companionName={experiencePrefs.companionName}
                        isLastAssistant={msg.id === lastAssistantId}
                        isStreaming={isStreaming}
                        showFollowUps={experiencePrefs.showFollowUps}
                        animationsEnabled={experiencePrefs.animationsEnabled}
                        highlightQuery={chatSearchOpen ? chatSearchQuery : ''}
                        isActiveSearchMatch={Boolean(activeSearchMessageId && msg.id === activeSearchMessageId)}
                        onRegenerate={handleRegenerate}
                        onEditUserMessage={handleEditUserMessage}
                        onSaveMemory={(excerpt) =>
                          handleAddMemory(excerpt, 'fact', activeConversationId || '')
                        }
                        onSaveAnswer={handleSaveAnswer}
                        onQuickFollowUp={(followUpPrompt) => {
                          if (isStreaming) return;
                          executeTurn({ promptText: followUpPrompt, turnAttachments: [] });
                        }}
                        onPushCodeToGitHub={handlePushCodeFromChat}
                        onOpenCodeInStudio={handleOpenCodeInStudio}
                        feedbackRating={messageRatings[msg.id] ?? null}
                        onRateMessage={handleRateMessage}
                        showFreeUpgradeNudge={showQuietNudge}
                        regionalStarterPrice={regionalStarterPrice}
                        onOpenShop={(tab) => handleOpenShop(tab || 'store')}
                        onDebateInCouncil={(topic) => {
                          setCouncilInitialPrompt(topic);
                          setCouncilOpen(true);
                        }}
                        previousUserPrompt={precedingUserPrompt}
                        preferredLanguage={experiencePrefs.preferredLanguage}
                        onApplyTruthCorrection={(targetId, correctedContent) => {
                          setMessages((prev) => {
                            const updated = prev.map((m) =>
                              m.id === targetId
                                ? { ...m, content: correctedContent, updatedAt: Date.now() }
                                : m
                            );
                            if (activeConversationId) {
                              saveLocalMessages(activeConversationId, updated);
                            }
                            return updated;
                          });
                        }}
                        onOpenInCreatorLab={(tab, mediaPrompt) => {
                          setComposerText(mediaPrompt);
                          openCreateStudio(tab);
                        }}
                        onOpenPaidKeyUpgrade={() => handleOpenAddOrChangeKeyModal('enter')}
                        onOpenMapsExplorer={() => setMapsExplorerOpen(true)}
                        onNotify={showToast}
                      />
                    );
                  });
                })()}
                <div ref={messagesEndRef} />
              </div>
            </main>

            {/* Floating 'New response below' / 'Jump to latest' Badge anchored cleanly above composer dock */}
            {showScrollToBottom && (
              <div className="relative h-0 z-20 shrink-0">
                <div className="pointer-events-none absolute -top-12 inset-x-0 flex justify-center px-4">
                  <button
                    type="button"
                    onClick={scrollToLatestMessage}
                    className={`pointer-events-auto h-9 px-3.5 rounded-full border shadow-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      isStreaming
                        ? 'border-[#2E7BFF]/60 bg-[#2E7BFF] text-white hover:bg-[#1E6AE8]'
                        : 'border-slate-300 dark:border-[#243459] bg-white/95 dark:bg-[#0D162C]/95 backdrop-blur-md text-slate-700 dark:text-[#E2EAF7] hover:border-[#2E7BFF]'
                    }`}
                  >
                    <ArrowDown className={`w-3.5 h-3.5 ${isStreaming ? 'text-white animate-bounce' : 'text-[#2E7BFF]'}`} />
                    <span>{isStreaming ? 'New response below' : 'Jump to latest'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Anchored Mobile-Ergonomic Composer Dock */}
            <div className="shrink-0 border-t border-slate-200/70 dark:border-[#141E36] bg-[#F8FAFD]/95 dark:bg-[#060913]/95 backdrop-blur-md px-2 sm:px-6 lg:px-8 pt-2 pb-2.5 md:pb-3 pb-safe">
              <div className="max-w-3xl lg:max-w-4xl 2xl:max-w-5xl mx-auto space-y-2">
                {(activeAssistant || activeInstalledPlugins.length > 0) && (
                  <div className="flex items-center justify-between gap-2 text-xs overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-2 min-w-0">
                      {activeAssistant && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#8BB8FF] font-semibold whitespace-nowrap">
                          <Bot className="w-3.5 h-3.5" />
                          <span>{activeAssistant.name}</span>
                          <span className="opacity-70 font-normal">
                            ({activeAssistant.isOfficial ? 'Official' : 'Community'})
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveAssistant(null)}
                            className="ml-1 hover:text-red-500"
                            aria-label="Clear active assistant"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      )}
                      {activeInstalledPlugins.slice(0, 3).map((plg) => (
                        <button
                          key={plg.id}
                          type="button"
                          onClick={() => {
                            setCommunityHubInitialTab('plugins');
                            setCommunityHubOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-[11px] font-medium text-slate-600 dark:text-[#A5B4CF] hover:border-[#2E7BFF] whitespace-nowrap"
                          title={`Run installed plugin: ${plg.name}`}
                        >
                          <Puzzle className="w-3 h-3 text-[#2E7BFF]" />
                          <span>{plg.name}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCommunityHubInitialTab('plugins');
                        setCommunityHubOpen(true);
                      }}
                      className="text-[11px] font-semibold text-[#2E7BFF] hover:underline whitespace-nowrap shrink-0"
                    >
                      Open Hub
                    </button>
                  </div>
                )}
                <div className="hidden sm:block">
                  <ModeSelector activeMode={mode} onSelect={handleSelectMode} compact />
                </div>
                {/* Clean ApexNova AI Access Strip (only when on free guest allowance — zero Gemini/API-key clutter) */}
                {!isFounderSession && aiAccessMode === 'guest' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-[#E2EAF8]">
                        <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                        <span>
                          ApexNova AI · {guestQuota ? guestQuota.remaining : 100} of{' '}
                          {guestQuota ? guestQuota.limit : 100} free chats remaining today
                        </span>
                      </span>
                      {guestQuota && guestQuota.remaining <= 0 && (
                        <span className="text-amber-600 dark:text-amber-300 font-medium">
                          · Daily free limit reached.
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {!user ? (
                        <button
                          type="button"
                          onClick={handleOpenSignInModal}
                          className="text-xs font-semibold text-[#2E7BFF] hover:underline whitespace-nowrap"
                        >
                          Sign In
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenShop('store')}
                          className="text-xs font-semibold text-[#2E7BFF] hover:underline whitespace-nowrap"
                        >
                          Upgrade Plan
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {aiAccessMode === 'guest' && !isFounderSession && guestReminderText && (
                  <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 dark:bg-[#0D1833] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-[#C5D2E8]">
                    <span className="tabular-nums">{guestReminderText}</span>
                    <button
                      type="button"
                      onClick={() => setGuestReminderText(null)}
                      className="text-slate-400 hover:text-slate-800 dark:hover:text-white shrink-0"
                      aria-label="Dismiss guest quota reminder"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <ChatComposer
                  value={composerText}
                  onChange={setComposerText}
                  attachments={attachments}
                  onAddAttachments={handleAddAttachmentsWithArchive}
                  onRemoveAttachment={(id) =>
                    setAttachments((prev) => prev.filter((a) => a.id !== id))
                  }
                  mode={mode}
                  onModeChange={handleSelectMode}
                  performanceMode={settings.performanceMode ?? 'balanced'}
                  onPerformanceModeChange={handlePerformanceModeChange}
                  responseStyle={experiencePrefs.responseStyle}
                  onResponseStyleChange={(nextStyle) => {
                    handleUpdateExperiencePrefs({
                      ...experiencePrefs,
                      responseStyle: nextStyle,
                    });
                    showToast(`Response style set to ${nextStyle}`);
                  }}
                  webSearchEnabled={webSearchEnabled}
                  onToggleWebSearch={() => setWebSearchEnabled((v) => !v)}
                  mapsEnabled={chatMapsEnabled}
                  onToggleMaps={() => {
                    setChatMapsEnabled((v) => {
                      const next = !v;
                      showToast(
                        next
                          ? 'Google Maps pinned live in AI Chat!'
                          : 'Google Maps set to automatic location detection.'
                      );
                      return next;
                    });
                  }}
                  onOpenVisualStudio={() => setVisualStudioOpen(true)}
                  onOpenCreatorStudio={() => {
                    setCreatorHubOpen(true);
                    playUiSound('open');
                  }}
                  onOpenMapsExplorer={() => setMapsExplorerOpen(true)}
                  onOpenWaitingArcade={() => setWaitingArcadeOpen(true)}
                  onOpenConversationalVoice={() => {
                    setConversationalVoiceOpen(true);
                    awardEngagement({ type: 'studio_or_voice' });
                  }}
                  onOpenCouncil={() => {
                    setCouncilInitialPrompt(composerText.trim());
                    setCouncilOpen(true);
                  }}
                  onExportPdf={handleExportConversationPdf}
                  onOpenShop={() => {
                    setShopInitialTab('store');
                    setShopOpen(true);
                  }}
                  activeModelLabel={activeModelObj.shortLabel}
                  onOpenModelSelector={() => setModelDropdownOpen((v) => !v)}
                  preferredLanguage={experiencePrefs.preferredLanguage}
                  onSubmit={handleSubmitComposer}
                  onStop={handleStopGeneration}
                  isStreaming={isStreaming}
                  fileTriggerSignal={fileTriggerSignal}
                  focusTriggerSignal={focusTriggerSignal}
                  placeholder={`Message ApexNova AI (${MODE_MAP[mode].label})...`}
                  onNotify={showToast}
                  piiShieldEnabled={Boolean(experiencePrefs.piiShieldEnabled)}
                  onTogglePiiShield={() => {
                    const nextVal = !experiencePrefs.piiShieldEnabled;
                    handleUpdateExperiencePrefs({
                      ...experiencePrefs,
                      piiShieldEnabled: nextVal,
                    });
                    showToast(nextVal ? 'PII Privacy Shield enabled' : 'PII Privacy Shield paused');
                  }}
                  autoRouteEnabled={Boolean(experiencePrefs.autoRouteModels)}
                  onToggleAutoRoute={() => {
                    const nextVal = !experiencePrefs.autoRouteModels;
                    handleUpdateExperiencePrefs({
                      ...experiencePrefs,
                      autoRouteModels: nextVal,
                    });
                    showToast(
                      nextVal
                        ? 'Smart Auto-Router enabled — picks the best model per task'
                        : 'Smart Auto-Router turned off'
                    );
                  }}
                  voiceCleanupMode={experiencePrefs.voiceCleanupMode ?? 'smart_cleanup'}
                  voicePersonalDictionary={experiencePrefs.voicePersonalDictionary ?? []}
                  voiceSensitiveLock={experiencePrefs.voiceSensitiveLock ?? true}
                />
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Lazy-Loaded Modals (fetched on demand to keep initial bundle ultra-fast) */}
      <Suspense fallback={null}>
        {mediaStudioOpen && (
          <MediaCreationStudioModal
            open={mediaStudioOpen}
            initialTab={mediaStudioTab}
            initialPrompt={mediaStudioInitialPrompt}
            onClose={() => setMediaStudioOpen(false)}
            onOpenApiKeySettings={() => {
              handleOpenAddOrChangeKeyModal('enter');
            }}
            onNotify={showToast}
          />
        )}
        {goalWorkflowOpen && (
          <GoalWorkflowModal
            open={goalWorkflowOpen}
            initialTab={goalWorkflowTab}
            initialPrompt={goalWorkflowInitialPrompt}
            activeProjectId={activeProjectId}
            activeModel={selectedModel}
            onClose={() => setGoalWorkflowOpen(false)}
            onRunPromptInChat={(promptText) => {
              setComposerText(promptText);
              void handleSubmitComposer(promptText);
            }}
            onOpenImageStudioWithPrompt={(promptText) => {
              setMediaStudioTab('image');
              setMediaStudioInitialPrompt(promptText);
              setMediaStudioOpen(true);
            }}
            onNotify={showToast}
          />
        )}
        {visualStudioOpen && (
          <VisualStudioModal
            open={visualStudioOpen}
            onClose={() => setVisualStudioOpen(false)}
            initialTab={visualStudioInitialTab}
            scopeKey={user?.uid || 'guest'}
            currentTier={effectiveUserTier}
            isOwnerAdmin={isOwnerAdmin}
            onOpenShop={() => {
              setShopInitialTab('store');
              setShopOpen(true);
            }}
            onLaunchGameInStudio={(gamePrompt) => {
              setVisualStudioOpen(false);
              setStudioInitialPrompt(gamePrompt);
              setStudioOpen(true);
            }}
            onBuildStateChange={(busy, label, completedMessage, progress, logs) => {
              setStudioBuildStatus((prev) => ({
                busy,
                label,
                progress: typeof progress === 'number' ? progress : busy ? Math.max(prev.progress, 30) : 100,
                logs: Array.isArray(logs) ? logs : prev.logs,
                completedNotice: completedMessage || null,
              }));
              if (!busy && completedMessage) {
                sendApexNotification('ApexNova Create Studio Ready', completedMessage);
              }
            }}
            onOpenWaitingArcade={() => setWaitingArcadeOpen(true)}
            onCreationComplete={() => awardEngagement({ type: 'creation' })}
          />
        )}

        {googleWorkspaceOpen && (
          <GoogleWorkspaceHubModal
            open={googleWorkspaceOpen}
            onClose={() => setGoogleWorkspaceOpen(false)}
            onInjectToChat={(promptText) => {
              setComposerText(promptText);
              showToast('Google Workspace context inserted into chat composer!');
            }}
            onNotify={showToast}
          />
        )}

        {plannerOpen && (
          <CalmPlannerModal
            open={plannerOpen}
            onClose={() => setPlannerOpen(false)}
            tasks={plannerTasks}
            onSaveTask={handleSavePlannerTask}
            onDeleteTask={handleDeletePlannerTask}
            onWorkWithAI={(promptText, suggestedMode) => {
              handleSelectMode(suggestedMode);
              executeTurn({ promptText, turnAttachments: [], overrideMode: suggestedMode });
            }}
            isSignedIn={Boolean(user)}
          />
        )}

        {authTermsOpen && (
          <AuthTermsModal
            open={authTermsOpen}
            mode={authTermsMode}
            onClose={() => setAuthTermsOpen(false)}
            user={user}
            termsAccepted={termsAccepted}
            termsAcceptedAt={termsAcceptedAt}
            authLoading={authLoading}
            onAgreeAndSignIn={handleAgreeAndSignIn}
            onAgreeAsGuest={handleAgreeAsGuest}
            onOpenFullTerms={() => {
              setAuthTermsOpen(false);
              navigateTo('/terms');
            }}
            onOpenDeleteMyData={() => {
              setAuthTermsOpen(false);
              setDeleteMyDataOpen(true);
            }}
          />
        )}

        {projectsOpen && (
          <ProjectsModal
            open={projectsOpen}
            onClose={() => setProjectsOpen(false)}
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={(id) => setActiveProjectId(id)}
            onCreateProject={handleCreateProject}
            onDeleteProject={handleDeleteProject}
            conversations={conversations}
            uploadedDocs={uploadedDocs}
            projectMetaMap={projectMetaMap}
            onToggleProjectDoc={handleToggleProjectDoc}
            onSelectConversation={handleSelectConversation}
            onRenameConversation={handleRenameConversation}
          />
        )}

        {promptsOpen && (
          <PromptsModal
            open={promptsOpen}
            onClose={() => setPromptsOpen(false)}
            prompts={prompts}
            onCreatePrompt={handleCreatePrompt}
            onDeletePrompt={handleDeletePrompt}
            onUsePrompt={(pr) => {
              handleSelectMode(pr.mode);
              setComposerText(pr.content);
            }}
          />
        )}

        {profileModalOpen && (
          <UserProfileModal
            open={profileModalOpen}
            onClose={() => {
              setProfileModalOpen(false);
              setProfileIsOnboarding(false);
            }}
            profile={userProfile}
            defaultDisplayName={user?.displayName || ''}
            onSave={handleSaveUserProfile}
            isOnboarding={profileIsOnboarding}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenPlayStoreCenter={() => setPlayComplianceOpen(true)}
            onNotify={showToast}
          />
        )}

        {shopOpen && (
          <ShopModal
            open={shopOpen}
            onClose={() => setShopOpen(false)}
            user={user}
            isOwnerAdmin={isOwnerAdmin}
            onSignIn={handleOpenSignInModal}
            shopConfig={shopConfig}
            shopItems={shopItems}
            hasCloudCatalog={shopItems.length > 0}
            orders={shopOrders}
            userEntitlement={mergedUserEntitlement}
            playEntitlement={playEntitlement}
            onPlayEntitlementUpdated={setPlayEntitlement}
            allEntitlements={allEntitlements}
            regionCode={activeRegionCode}
            onChangeRegion={handleChangeRegion}
            userTrial={userTrial}
            onStartFreeTrial={handleStartFreeTrial}
            onCancelTrialAutoRenew={handleCancelTrialAutoRenew}
            initialTab={shopInitialTab}
            activityCount={totalActivityPrompts}
            hasApexMaxUnlock={hasApexMaxUnlock}
            onOpenPrivacyCenter={() => {
              setShopOpen(false);
              setPlayComplianceOpen(true);
            }}
            onNotify={showToast}
            onSubmitOrder={async (params) => {
              if (!user) throw new Error('Please sign in first.');
              return submitShopOrderCloud({
                buyerUid: user.uid,
                buyerName: userProfile?.preferredName || user.displayName || user.email || 'APEXNOVA Customer',
                buyerEmail: user.email || '',
                ...params,
              });
            }}
            onCancelPendingOrder={async (orderId) => {
              await cancelPendingShopOrderCloud(orderId);
            }}
            onUpdateOrderStatus={async (order, patch) => {
              await updateShopOrderStatusCloud(order, patch);
            }}
            onDeleteOrder={async (orderId) => {
              await deleteShopOrderCloud(orderId);
            }}
            onSaveConfig={async (cfg) => {
              await upsertShopConfigCloud(cfg);
            }}
            onSaveItem={async (item) => {
              await upsertShopItemCloud(item);
            }}
            onDeleteItem={async (itemId) => {
              await deleteShopItemCloud(itemId);
            }}
            onSeedDefaultCatalog={async () => {
              await Promise.allSettled([
                deleteShopItemCloud('service_custom_setup'),
                deleteShopItemCloud('service_app_deploy'),
                deleteShopItemCloud('pack_sandbox_500'),
              ]);
              await seedDefaultShopCatalogCloud(DEFAULT_SHOP_ITEMS);
            }}
          />
        )}

        {feedbackOpen && (
          <FeedbackModal
            open={feedbackOpen}
            onClose={() => setFeedbackOpen(false)}
            user={user}
            isOwnerAdmin={isOwnerAdmin}
            onSignIn={handleOpenSignInModal}
            feedbackItems={feedbackItems}
            activeContext={`${MODE_MAP[mode].shortLabel} · ${activeModelObj.shortLabel}`}
            onSubmitFeedback={async (data: {
              category: FeedbackCategory;
              rating: number;
              subject: string;
              message: string;
              pageContext: string;
            }) => {
              if (!user) return;
              await submitFeedbackCloud({
                senderUid: user.uid,
                senderName: user.displayName || user.email || 'APEXNOVA User',
                senderEmail: user.email || '',
                ...data,
              });
            }}
            onUpdateFeedback={async (id: string, patch: { status: FeedbackStatus; adminNote: string }) => {
              await updateFeedbackStatusCloud(id, patch);
            }}
            onDeleteFeedback={async (id: string) => {
              await deleteFeedbackCloud(id);
            }}
          />
        )}

        <SettingsModal
          open={settingsOpen}
          initialTab={settingsTab}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          experiencePrefs={experiencePrefs}
          onUpdateExperiencePrefs={handleUpdateExperiencePrefs}
          memories={memories}
          onAddMemory={(content, cat) => handleAddMemory(content, cat)}
          onEditMemory={handleEditMemory}
          onDeleteMemory={handleDeleteMemory}
          onClearAllMemories={handleClearAllMemories}
          providers={providers}
          models={models}
          onExportAllData={handleExportAllData}
          onOpenDiagnostics={() => {
            setSettingsOpen(false);
            setDiagnosticsOpen(true);
          }}
          onOpenPlusBenefits={() => {
            setSettingsOpen(false);
            setPlusBenefitsOpen(true);
          }}
          onClearLocalData={() => {
            clearPersonalKey({ resetAccessMode: true });
            setPersonalKeyMasked('');
            setPersonalKeyRemembered(false);
            setAiAccessMode('unset');
            clearAllLocalData();
            clearScopedExperienceData(user?.uid || 'guest');
            setSettings(DEFAULT_USER_SETTINGS);
            setProjects([]);
            setProjectMetaMap({});
            setConversations([]);
            setMemories([]);
            setPrompts([]);
            setPlannerTasks([]);
            setSavedAnswers([]);
            setUploadedDocs([]);
            setGitHubConfig(null);
            setGitHubPushHistory([]);
            handleNewChat();
          }}
          isSignedIn={Boolean(user)}
          userEmail={user?.email ?? null}
          userDisplayName={user?.displayName ?? null}
          onSignOut={() => void handleSignOut()}
          idToken={activeIdToken}
          isOwnerAdmin={isFounderSession}
          onRequireSignIn={() => {
            setSettingsOpen(false);
            handleOpenSignInModal();
          }}
          aiAccessMode={aiAccessMode}
          personalKeyMasked={personalKeyMasked}
          personalKeyRemembered={personalKeyRemembered}
          guestQuota={guestQuota}
          onOpenChangeKey={() => {
            setSettingsOpen(false);
            handleOpenAddOrChangeKeyModal('enter', aiAccessMode === 'personal_key');
          }}
          onRemovePersonalKey={handleRemovePersonalKey}
          openrouterKeyMasked={openrouterKeyMasked}
          openrouterKeyRemembered={openrouterKeyRemembered}
          openrouterAccessChoice={openrouterAccessChoice}
          onOpenOpenRouterKeyModal={() => {
            setSettingsOpen(false);
            setOpenrouterKeyModalOpen(true);
          }}
          onRemoveOpenRouterKey={handleRemoveOpenRouterKey}
          openaiKeyMasked={openaiKeyMasked}
          openaiKeyRemembered={openaiKeyRemembered}
          openaiAccessChoice={openaiAccessChoice}
          onOpenOpenAIKeyModal={() => {
            setSettingsOpen(false);
            setOpenaiPendingModelId(null);
            setOpenaiKeyModalOpen(true);
          }}
          onRemoveOpenAIKey={handleRemoveOpenAIKey}
          onOpenFounderCodeModal={() => {
            setSettingsOpen(false);
            if (!user && !effectiveOffline) {
              handleOpenSignInModal();
              return;
            }
            handleOpenAddOrChangeKeyModal('founder', false);
          }}
          onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
          onOpenInAppPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
          onOpenPlayStoreSelfTest={() => void handleRunPlayStoreSelfTest(true)}
          onOpenWebsite={() => navigateTo('/')}
          onOpenGoogleWorkspace={() => setGoogleWorkspaceOpen(true)}
          onOpenShop={(shopTab) => {
            setSettingsOpen(false);
            handleOpenShop(shopTab || 'store');
          }}
          userTier={effectiveUserTier}
          isOffline={effectiveOffline}
        />

        <ProviderModelSelector
          open={providerSelectorOpen}
          onClose={() => setProviderSelectorOpen(false)}
          activeProvider={selectedProvider}
          activeModel={selectedModel}
          providers={providers}
          models={models}
          isOwner={isFounderSession}
          currentTier={userEntitlement?.tier ?? 'free'}
          hasOpenRouterByok={openrouterAccessChoice === 'personal_key' && Boolean(openrouterKeyMasked)}
          hasGeminiByok={aiAccessMode === 'personal_key' && Boolean(personalKeyMasked)}
          hasOpenAIByok={openaiAccessChoice === 'personal_key' && Boolean(openaiKeyMasked)}
          maskedOpenRouterKey={openrouterKeyMasked}
          maskedGeminiKey={personalKeyMasked}
          maskedOpenAIKey={openaiKeyMasked}
          guestQuota={guestQuota}
          onOpenShop={() => {
            setShopOpen(true);
          }}
          onSelectProviderAndModel={(nextProvider, nextModelId) => {
            setSelectedProvider(nextProvider);
            setSelectedModel(nextModelId);
            const updatedSettings: UserSettings = {
              ...settings,
              preferredProvider: nextProvider,
              defaultModel: nextModelId,
              ...(nextProvider === 'openrouter' ? { preferredOpenRouterModel: nextModelId } : {}),
            };
            void handleUpdateSettings(updatedSettings);
            showToast(
              `Switched to ${
                nextProvider === 'openrouter'
                  ? 'OpenRouter'
                  : nextProvider === 'openai'
                    ? 'OpenAI'
                    : 'Gemini'
              } · ${nextModelId}`
            );
          }}
          onOpenByokModal={(targetProvider) => {
            setProviderSelectorOpen(false);
            if (targetProvider === 'openrouter') {
              setOpenrouterKeyModalOpen(true);
            } else if (targetProvider === 'openai') {
              setOpenaiPendingModelId(null);
              setOpenaiKeyModalOpen(true);
            } else {
              handleOpenAddOrChangeKeyModal('enter', aiAccessMode === 'personal_key');
            }
          }}
        />

        <ConnectOpenRouterKeyModal
          open={openrouterKeyModalOpen}
          modelLabel={activeModelObj.label || 'ApexNova Auto'}
          guestQuota={guestQuota}
          hasExistingKey={openrouterAccessChoice === 'personal_key' && Boolean(openrouterKeyMasked)}
          maskedExistingKey={openrouterKeyMasked}
          onClose={() => setOpenrouterKeyModalOpen(false)}
          onKeyConnected={handleOpenRouterKeyConnected}
          onKeyDisconnected={handleRemoveOpenRouterKey}
          onContinueWithGuest={handleContinueOpenRouterAsGuest}
        />

        {keyModalOpen && (
          <ConnectGeminiKeyScreen
            variant="modal"
            initialStep={keyModalStep}
            guestQuota={guestQuota}
            loadingGuestQuota={loadingGuestQuota}
            isChangingExistingKey={keyModalChanging}
            isOffline={effectiveOffline}
            isSignedIn={Boolean(user)}
            isOwnerAdmin={isOwnerAdmin}
            onKeyConnected={handlePersonalKeyConnected}
            onOpenFounderSignIn={() => {
              setKeyModalOpen(false);
              handleOpenSignInModal();
            }}
            onFounderCodeUnlocked={() => void handleFounderCodeUnlocked()}
            onCancelModal={() => setKeyModalOpen(false)}
          />
        )}

        <ConnectOpenAIKeyModal
          open={openaiKeyModalOpen}
          modelLabel={
            models.find((m) => m.id === (openaiPendingModelId || selectedModel))?.label ||
            'OpenAI Model'
          }
          guestQuota={guestQuota}
          onClose={() => {
            setOpenaiKeyModalOpen(false);
            setOpenaiPendingModelId(null);
          }}
          onKeyConnected={handleOpenAIKeyConnected}
          onContinueWithGuest={handleContinueOpenAIAsGuest}
        />

        <GuestLimitExhaustedModal
          open={guestLimitModalOpen}
          resetsAt={guestQuota?.resetsAt}
          onAddKey={() => {
            setGuestLimitModalOpen(false);
            handleOpenAddOrChangeKeyModal('enter', false);
          }}
          onComeBackTomorrow={() => setGuestLimitModalOpen(false)}
        />

        {learningOpen && (
          <LearningStudioModal
            open={learningOpen}
            initialTopic={learningInitialTopic}
            preferredLanguage={experiencePrefs.preferredLanguage}
            onClose={() => setLearningOpen(false)}
            onContinueInChat={(promptText) => {
              handleSelectMode('study');
              executeTurn({ promptText, turnAttachments: [], overrideMode: 'study' });
            }}
          />
        )}

        {liveVoiceOpen && (
          <LiveVoiceModal
            open={liveVoiceOpen}
            onClose={() => setLiveVoiceOpen(false)}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            experiencePrefs={experiencePrefs}
            onUpdateExperiencePrefs={handleUpdateExperiencePrefs}
            memories={
              settings.memoryEnabled && !experiencePrefs.memoryPaused
                ? memories.map((m) => m.content)
                : []
            }
            projectInstructions={activeProject?.instructions || ''}
            scopeKey={user?.uid || 'guest'}
            currentTier={effectiveUserTier}
            isOwnerAdmin={isOwnerAdmin}
            onOpenShop={() => {
              setShopInitialTab('store');
              setShopOpen(true);
            }}
            onSendTranscriptToChat={(transcriptText) => {
              setLiveVoiceOpen(false);
              executeTurn({
                promptText: `Continue our Live Voice conversation. Here is the transcript so far — give a concise summary and recommended next steps:\n\n${transcriptText}`,
                turnAttachments: [],
              });
            }}
          />
        )}

        {studioOpen && (
          <ApexStudioModal
            open={studioOpen}
            onClose={() => setStudioOpen(false)}
            scopeKey={user?.uid || 'guest'}
            initialPrompt={studioInitialPrompt}
            gitHubConfig={gitHubConfig}
            onOpenGitHubSync={handleOpenGitHubFromStudio}
            externalFiles={studioExternalFiles}
            onBuildStateChange={(busy, label, completedMessage, progress, logs) => {
              setStudioBuildStatus((prev) => ({
                busy,
                label,
                progress: typeof progress === 'number' ? progress : busy ? Math.max(prev.progress, 25) : 100,
                logs: Array.isArray(logs) ? logs : prev.logs,
                completedNotice: completedMessage || null,
              }));
              if (!busy && completedMessage) {
                sendApexNotification('ApexNova Studio Build Ready', completedMessage);
              }
            }}
            onOpenWaitingArcade={() => setWaitingArcadeOpen(true)}
          />
        )}

        {gitHubModalOpen && (
          <GitHubSyncModal
            open={gitHubModalOpen}
            onClose={() => setGitHubModalOpen(false)}
            files={gitHubModalFiles}
            source={gitHubModalSource}
            defaultCommitMessage={gitHubDefaultCommitMsg}
            syncConfig={gitHubConfig}
            onSyncConfigChange={handleSyncGitHubConfig}
            pushHistory={gitHubPushHistory}
            onRecordPush={handleRecordGitHubPush}
            onPullFiles={handlePullFilesFromGitHub}
          />
        )}

        {researchOpen && (
          <ResearchStudioModal
            open={researchOpen}
            onClose={() => setResearchOpen(false)}
            scopeKey={user?.uid || 'guest'}
            preferredLanguage={experiencePrefs.preferredLanguage}
            onContinueInChat={(promptText) => {
              setResearchOpen(false);
              handleSelectMode('research');
              setWebSearchEnabled(true);
              executeTurn({
                promptText,
                turnAttachments: [],
                overrideMode: 'research',
              });
            }}
          />
        )}

        {productivityOpen && (
          <ProductivityHubModal
            open={productivityOpen}
            onClose={() => setProductivityOpen(false)}
            scopeKey={user?.uid || 'guest'}
            onOpenCalmPlanner={() => {
              setProductivityOpen(false);
              setPlannerOpen(true);
            }}
            plannerTodayCount={plannerTodayCount}
          />
        )}

        {trustCentreOpen && (
          <TrustCentreModal
            open={trustCentreOpen}
            onClose={() => setTrustCentreOpen(false)}
            user={user}
            userTier={effectiveUserTier}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            experiencePrefs={experiencePrefs}
            onUpdateExperiencePrefs={handleUpdateExperiencePrefs}
            memoryCount={memories.length}
            conversationCount={conversations.length}
            onExportAllData={handleExportAllData}
            onClearAllMemories={handleClearAllMemories}
            onClearLocalData={() => {
              clearAllLocalData();
              clearScopedExperienceData(user?.uid || 'guest');
              setSettings(DEFAULT_USER_SETTINGS);
              setProjects([]);
              setProjectMetaMap({});
              setConversations([]);
              setMemories([]);
              setPrompts([]);
              setPlannerTasks([]);
              setSavedAnswers([]);
              setUploadedDocs([]);
              setGitHubConfig(null);
              setGitHubPushHistory([]);
              handleNewChat();
              showToast('Local data cleared');
            }}
            onRequestAccountDataWipe={handleRequestAccountDataWipe}
            onSignOut={handleSignOut}
            onOpenTerms={handleOpenTermsModal}
            safetyStats={safetyStats}
          />
        )}

        {workspaceOpen && (
          <WorkspaceHubModal
            open={workspaceOpen}
            initialTab={workspaceTab}
            onClose={() => setWorkspaceOpen(false)}
            savedAnswers={savedAnswers}
            onRenameSavedAnswer={handleRenameSavedAnswer}
            onDeleteSavedAnswer={handleDeleteSavedAnswer}
            onOpenConversation={handleSelectConversation}
            conversations={conversations}
            onTogglePinConversation={(conv) => handlePinConversation(conv.id)}
            onRenameConversation={(conv, title) => handleRenameConversation(conv.id, title)}
            onDeleteConversation={handleDeleteConversation}
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={(id) => setActiveProjectId(id)}
            onCreateProject={() => setProjectsOpen(true)}
            onDeleteProject={handleDeleteProject}
            savedPrompts={prompts}
            onUsePrompt={(content, targetMode) => {
              if (targetMode) handleSelectMode(targetMode);
              setComposerText(content);
              setFocusTriggerSignal((s) => s + 1);
            }}
            onCreatePrompt={(title, content, targetMode) =>
              handleCreatePrompt({ title, content, mode: targetMode })
            }
            onDeletePrompt={handleDeletePrompt}
            uploadedDocs={uploadedDocs}
            onUploadFilesToHub={handleUploadFilesToHub}
            onAnalyzeUploadedDoc={(docItem, action = 'analyze') => {
              const contentSnippet = docItem.extractedText || docItem.summary || '(No extracted text)';
              const promptByAction: Record<string, string> = {
                summarize: `Summarize my uploaded file "${docItem.name}" (${docItem.kind}) into an executive brief with bulleted highlights and key takeaways:\n\n${contentSnippet}`,
                extract: `Extract all structured facts, metrics, dates, entities, action items, and key tables from my uploaded file "${docItem.name}" (${docItem.kind}):\n\n${contentSnippet}`,
                analyze: `Perform a deep analysis of my uploaded file "${docItem.name}" (${docItem.kind}). Give key insights, patterns, potential gaps, and actionable next steps:\n\n${contentSnippet}`,
                ask: `I want to ask questions about my uploaded file "${docItem.name}" (${docItem.kind}). Here is its content:\n\n${contentSnippet}\n\nMy question: `,
              };
              handleSelectMode('data');
              if (action === 'ask') {
                setComposerText(promptByAction.ask);
                setFocusTriggerSignal((s) => s + 1);
                return;
              }
              executeTurn({
                promptText: promptByAction[action] || promptByAction.analyze,
                turnAttachments: [],
                overrideMode: 'data',
              });
            }}
            onDeleteUploadedDoc={handleDeleteUploadedDoc}
            voiceSessions={voiceSessions}
            onContinueVoiceSession={(session) => {
              setVoiceResumeSessionId(session.id);
              setVoiceResumeTurns(session.turns);
              setConversationalVoiceOpen(true);
              showToast(`Continuing voice session: ${session.title}`);
            }}
            onContinueVoiceInChat={(session) => {
              const formatted = session.turns
                .map((t) => `**${t.role === 'user' ? 'Me' : 'APEXNOVA'}:** ${t.content}`)
                .join('\n\n');
              executeTurn({
                promptText: `Continue our archived voice discussion "${session.title}". Give a crisp recap and recommended next steps:\n\n${formatted}`,
                turnAttachments: [],
              });
            }}
            onRenameVoiceSession={(id, title) => {
              const updated = renameVoiceSessionArchive(user?.uid || 'guest', id, title);
              setVoiceSessions(updated);
              showToast('Voice session renamed');
            }}
            onDeleteVoiceSession={(id) => {
              const updated = deleteVoiceSessionArchive(user?.uid || 'guest', id);
              setVoiceSessions(updated);
              showToast('Voice session deleted');
            }}
            onLaunchTool={(tool) => {
              if (tool === 'studio') {
                setStudioInitialPrompt('');
                setStudioOpen(true);
              } else if (tool === 'voice') {
                setVoiceResumeSessionId(null);
                setVoiceResumeTurns([]);
                setConversationalVoiceOpen(true);
              } else if (tool === 'research') {
                setResearchOpen(true);
              } else if (tool === 'builder') {
                setStudioInitialPrompt('');
                setStudioOpen(true);
              } else if (tool === 'learn') {
                setLearningInitialTopic('');
                setLearningOpen(true);
              } else if (tool === 'visual') {
                setVisualStudioOpen(true);
              } else if (tool === 'planner') {
                setPlannerOpen(true);
              } else if (tool === 'productivity') {
                setProductivityOpen(true);
              } else if (tool === 'trust') {
                setTrustCentreOpen(true);
              } else if (tool === 'settings') {
                setSettingsTab('general');
                setSettingsOpen(true);
              }
            }}
          />
        )}

        {commandPaletteOpen && (
          <CommandPaletteModal
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            isDark={isDark}
            activeMode={mode}
            activeModelId={selectedModel}
            models={models}
            conversations={conversations}
            onNewChat={handleNewChat}
            onSelectConversation={handleSelectConversation}
            onSelectMode={handleSelectMode}
            onSelectModel={(modelId) => {
              setSelectedModel(modelId);
              showToast('Switched active AI engine');
            }}
            onToggleTheme={() =>
              handleUpdateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })
            }
            onOpenStudio={() => {
              setStudioInitialPrompt('');
              setStudioOpen(true);
            }}
            onOpenCreateStudio={() => setVisualStudioOpen(true)}
            onOpenLiveVoice={() => setLiveVoiceOpen(true)}
            onOpenArcade={() => setWaitingArcadeOpen(true)}
            onOpenPermissions={() => setPermissionsHubOpen(true)}
            onOpenPlanner={() => setPlannerOpen(true)}
            onOpenLearning={() => {
              setLearningInitialTopic('');
              setLearningOpen(true);
            }}
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenPrompts={() => setPromptsOpen(true)}
            onOpenResearch={() => setResearchOpen(true)}
            onOpenShop={() => handleOpenShop('store')}
            onOpenSettings={(tab) => {
              setSettingsTab(tab || 'general');
              setSettingsOpen(true);
            }}
            onOpenTrustCentre={() => setTrustCentreOpen(true)}
            onOpenDiagnostics={() => setDiagnosticsOpen(true)}
            onOpenCouncil={() => {
              setCouncilInitialPrompt(composerText.trim());
              setCouncilOpen(true);
            }}
            onOpenConversationalVoice={() => {
              setVoiceResumeSessionId(null);
              setVoiceResumeTurns([]);
              setConversationalVoiceOpen(true);
              awardEngagement({ type: 'studio_or_voice' });
            }}
            onOpenPlayCompliance={() => setPlayComplianceOpen(true)}
            onOpenKeyboardShortcuts={() => setShortcutsModalOpen(true)}
            onOpenCommandCenter={() => setCommandCenterOpen(true)}
            onCopyConversationSummary={
              messages.length > 0 ? () => void handleCopyConversationSummary() : undefined
            }
            onExportConversationPdf={
              messages.length > 0 ? () => void handleExportConversationPdf() : undefined
            }
            onOpenWebsite={() => navigateTo('/')}
          />
        )}

        {waitingArcadeOpen && (
          <WaitingArcadeModal
            open={waitingArcadeOpen}
            initialGame={arcadeInitialGame}
            onClose={() => setWaitingArcadeOpen(false)}
            buildBusy={isStreaming || activeBuildStatus.busy}
            buildLabel={
              activeBuildStatus.busy
                ? activeBuildStatus.label
                : isStreaming
                ? 'ApexNova AI is generating your answer…'
                : activeBuildStatus.label
            }
            buildCompletedMessage={activeBuildStatus.completedNotice}
            onReturnToBuild={() => {
              setWaitingArcadeOpen(false);
              setStudioBuildStatus((prev) => ({ ...prev, completedNotice: null }));
              setChatCompletedNotice(null);
            }}
            onOpenShootingStar3D={() => {
              setShootingStar3DOpen(true);
              playUiSound('open');
            }}
            onEarnXp={(xp, reason) => {
              awardEngagement({ type: 'arcade', bonusXp: xp });
              if (reason) showToast(`+${xp} XP · ${reason}`);
            }}
          />
        )}

        {isOwnerAdmin && (
          <OwnerTwoFactorModal
            open={ownerTwoFactorOpen}
            mode={ownerTwoFactorMode}
            ownerEmail={user?.email || OWNER_ADMIN_EMAIL}
            getIdToken={() => (user ? user.getIdToken() : Promise.resolve(null))}
            twoFactorToken={ownerTwoFactorToken}
            onVerified={(token, statusPatch) => {
              setOwnerTwoFactorToken(token);
              setOwnerTwoFactorStatus((prev) => ({
                email: statusPatch?.email ?? prev?.email ?? user?.email ?? OWNER_ADMIN_EMAIL,
                enabled: true,
                enabledAt: statusPatch?.enabledAt ?? prev?.enabledAt ?? Date.now(),
                lastVerifiedAt: statusPatch?.lastVerifiedAt ?? Date.now(),
                remainingRecoveryCodes:
                  statusPatch?.remainingRecoveryCodes ?? prev?.remainingRecoveryCodes ?? 8,
                sessionVerified: true,
              }));
            }}
            onStatusChanged={(status) => {
              setOwnerTwoFactorStatus(status);
              if (!status.enabled) {
                setOwnerTwoFactorToken(null);
              }
            }}
            onSecurityLogout={async (reason) => {
              setOwnerTwoFactorOpen(false);
              setOwnerTwoFactorToken(null);
              setOwnerTwoFactorStatus(null);
              await handleSignOut();
              showToast(reason);
            }}
            onClose={() => setOwnerTwoFactorOpen(false)}
            onNotify={showToast}
          />
        )}

        {permissionsHubOpen && (
          <PermissionsHubModal
            open={permissionsHubOpen}
            onClose={() => setPermissionsHubOpen(false)}
            onPermissionsChanged={(snap) => {
              const granted = snap.notifications === 'granted';
              setNotificationsGranted(granted);
              if (granted) {
                setShowPermissionsBanner(false);
              }
            }}
          />
        )}

        {diagnosticsOpen && (
          <PerfDiagnosticsModal
            open={diagnosticsOpen}
            onClose={() => setDiagnosticsOpen(false)}
          />
        )}

        {conversationalVoiceOpen && (
          <ConversationalVoiceView
            isOpen={conversationalVoiceOpen}
            onClose={() => {
              setConversationalVoiceOpen(false);
              setVoiceResumeSessionId(null);
              setVoiceResumeTurns([]);
              setVoiceSessions(loadVoiceSessions(user?.uid || 'guest'));
            }}
            scopeKey={user?.uid || 'guest'}
            initialSessionId={voiceResumeSessionId}
            initialArchivedTurns={voiceResumeTurns}
            onVoiceArchiveUpdated={() => setVoiceSessions(loadVoiceSessions(user?.uid || 'guest'))}
            defaultVoice={settings.voiceName}
            preferredLanguage={experiencePrefs.preferredLanguage}
            voiceMood={experiencePrefs.voiceMood || 'warm'}
            onChangeVoiceMood={(mood) => {
              handleUpdateExperiencePrefs({ ...experiencePrefs, voiceMood: mood });
              showToast(`Voice mood set to ${mood.charAt(0).toUpperCase() + mood.slice(1)}`);
            }}
            voicePlaybackSpeed={normalizePlaybackSpeed(experiencePrefs.voiceRate)}
            onChangeVoicePlaybackSpeed={(speed) => {
              handleUpdateExperiencePrefs({ ...experiencePrefs, voiceRate: speed });
              setGlobalPlaybackSpeed(speed);
            }}
            initialHistory={messages
              .filter((m) => m.content.trim() && !m.error)
              .slice(-6)
              .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }))}
            onVoiceNewChat={() => handleNewChat()}
            onVoiceSummarizeChat={async () => {
              const transcript = messages
                .filter((m) => m.content.trim() && !m.error)
                .slice(-20)
                .map((m) => ({ role: m.role, content: m.content }));
              if (transcript.length === 0) return '';
              const activeTitle =
                conversations.find((c) => c.id === activeConversationId)?.title || 'ApexNova AI Chat';
              const md = await requestConversationSummary({
                title: activeTitle,
                messages: transcript,
                preferredLanguage: experiencePrefs.preferredLanguage,
              });
              try {
                await navigator.clipboard.writeText(md);
              } catch {
                // ignore
              }
              return md;
            }}
            onVoiceOpenSettings={() => {
              setSettingsTab('general');
              setSettingsOpen(true);
            }}
            onVoiceOpenCouncil={() => {
              setCouncilInitialPrompt('');
              setCouncilOpen(true);
            }}
            onVoiceSwitchTheme={(preset) => handleApplyThemePreset(preset)}
            voiceCleanupMode={experiencePrefs.voiceCleanupMode ?? 'smart_cleanup'}
            voicePersonalDictionary={experiencePrefs.voicePersonalDictionary ?? []}
            onNotify={showToast}
            onSaveTranscriptToChat={(turns, personaLabel) => {
              const formatted = turns
                .map((t) => `**${t.role === 'user' ? 'Me' : 'APEXNOVA'}:** ${t.content}`)
                .join('\n\n');
              executeTurn({
                promptText: `Here is our spoken Conversational Voice session (${personaLabel}). Give me a brief summary of what we covered and any recommended next steps:\n\n${formatted}`,
                turnAttachments: [],
              });
            }}
          />
        )}

        {councilOpen && (
          <ApexCouncilModal
            isOpen={councilOpen}
            onClose={() => setCouncilOpen(false)}
            initialPrompt={councilInitialPrompt}
            preferredLanguage={experiencePrefs.preferredLanguage}
            onNotify={showToast}
            onContinueInChat={(markdownReport, topic) => {
              executeTurn({
                promptText: `Let's execute on this APEX COUNCIL verdict for "${topic}". Help me start Step 1 immediately:\n\n${markdownReport}`,
                turnAttachments: [],
              });
            }}
          />
        )}

        {playComplianceOpen && (
          <PlayStoreComplianceModal
            isOpen={playComplianceOpen}
            onClose={() => setPlayComplianceOpen(false)}
            userEmail={user?.email}
            onDeleteAllUserData={async () => {
              await handleRequestAccountDataWipe();
              clearAllLocalData();
              clearScopedExperienceData(user?.uid || 'guest');
              await clearServiceWorkerChatHistory(user?.uid || 'guest');
              swCachedMessagesRef.current = {};
              setSettings(DEFAULT_USER_SETTINGS);
              setProjects([]);
              setConversations([]);
              setMemories([]);
              setPrompts([]);
              setSavedAnswers([]);
              setUploadedDocs([]);
              handleNewChat();
            }}
            onNotify={showToast}
          />
        )}

        {shareModalOpen && (
          <ShareConversationModal
            open={shareModalOpen}
            onClose={() => setShareModalOpen(false)}
            title={
              conversations.find((c) => c.id === activeConversationId)?.title ||
              messages.find((m) => m.role === 'user')?.content.slice(0, 80) ||
              'ApexNova AI Conversation'
            }
            mode={mode}
            model={selectedModel}
            messages={messages}
            onOpenSharedPreview={(shareId) => {
              window.history.pushState({}, '', `/share/${shareId}`);
              setSharedRouteId(shareId);
            }}
            onNotify={showToast}
          />
        )}

        {shortcutsModalOpen && (
          <KeyboardShortcutsModal
            open={shortcutsModalOpen}
            onClose={() => setShortcutsModalOpen(false)}
          />
        )}

        {commandCenterOpen && (
          <CommandCenterModal
            open={commandCenterOpen}
            onClose={() => setCommandCenterOpen(false)}
            scopeKey={user?.uid || 'guest'}
            userName={userProfile?.preferredName || user?.displayName}
            preferredLanguage={experiencePrefs.preferredLanguage}
            conversations={conversations}
            projects={projects}
            savedAnswers={savedAnswers}
            savedPrompts={prompts}
            uploadedDocs={uploadedDocs}
            voiceSessions={voiceSessions}
            studioBuildStatus={activeBuildStatus}
            onSelectConversation={handleSelectConversation}
            onStartNewChatWithPrompt={(promptText, targetMode) => {
              if (targetMode) handleSelectMode(targetMode);
              if (promptText.trim()) {
                executeTurn({
                  promptText,
                  turnAttachments: [],
                  overrideMode: targetMode,
                });
              } else {
                handleNewChat();
              }
            }}
            onOpenStudio={(promptText) => {
              setStudioInitialPrompt(promptText || '');
              setStudioOpen(true);
            }}
            onOpenStudioWithDeliverable={({ files, projectType, prompt }) => {
              const studioFiles: StudioFile[] = files.map((f) => ({
                path: f.path,
                content: f.content,
                language: f.path.endsWith('.html')
                  ? 'html'
                  : f.path.endsWith('.css')
                  ? 'css'
                  : f.path.endsWith('.ts') || f.path.endsWith('.tsx')
                  ? 'typescript'
                  : f.path.endsWith('.json')
                  ? 'json'
                  : 'javascript',
              }));
              setStudioExternalFiles({
                nonce: Date.now(),
                files: studioFiles,
                projectName: projectType === 'game' ? 'APEXNOVA GameForge Build' : 'APEXNOVA Autonomous App',
              });
              setStudioInitialPrompt(prompt || '');
              setStudioOpen(true);
            }}
            onOpenResearch={() => setResearchOpen(true)}
            onOpenCreatorLab={() => openCreateStudio('video')}
            onOpenDocumentStudio={() => openCreateStudio('presentations')}
            onOpenVoiceMode={(session) => {
              if (session) {
                setVoiceResumeSessionId(session.id);
                setVoiceResumeTurns(session.turns);
              } else {
                setVoiceResumeSessionId(null);
                setVoiceResumeTurns([]);
              }
              setConversationalVoiceOpen(true);
            }}
            onOpenSettings={() => {
              setSettingsTab('general');
              setSettingsOpen(true);
            }}
            onOpenWorkspaceHub={(tab) => {
              setWorkspaceTab(tab === 'files' ? 'documents' : tab === 'voice' ? 'voice' : 'answers');
              setWorkspaceOpen(true);
            }}
            onDeleteUploadedDoc={handleDeleteUploadedDoc}
          />
        )}

        {discoverOpen && (
          <DiscoverHubModal
            open={discoverOpen}
            onClose={() => setDiscoverOpen(false)}
            onNotify={showToast}
            onLaunchDiscovery={(item: DiscoverItem) => {
              if (item.target === 'genius_chat') {
                handleSelectMode('thinking');
                void executeTurn({
                  promptText: item.prompt,
                  turnAttachments: [],
                  overrideMode: 'thinking',
                });
              } else if (item.target === 'factcheck_research') {
                handleSelectMode('research');
                void executeTurn({
                  promptText: item.prompt,
                  turnAttachments: [],
                  overrideMode: 'research',
                });
              } else if (item.target === 'gameforge_studio') {
                setStudioInitialPrompt(item.prompt);
                setStudioOpen(true);
                awardEngagement({ type: 'studio_or_voice' });
              } else if (item.target === 'creator_lab') {
                setComposerText(item.prompt);
                openCreateStudio('visual');
              } else if (item.target === 'command_center') {
                setCommandCenterOpen(true);
                showToast(`Opened Command Center — ready for: ${item.title}`);
              }
            }}
          />
        )}

        {communityHubOpen && (
          <CommunityHubModal
            open={communityHubOpen}
            onClose={() => setCommunityHubOpen(false)}
            user={user}
            isOwnerAdmin={isOwnerAdmin}
            catalog={communityCatalog}
            onRefreshCatalog={refreshCommunityCatalog}
            activeAssistantId={activeAssistant?.id ?? null}
            onActivateAssistant={(assistant) => {
              if (assistant && assistant.status !== 'approved' && !isOwnerAdmin) {
                showToast('This custom assistant is waiting for Owner approval before it can be used.');
                return;
              }
              setActiveAssistant(assistant);
              showToast(
                assistant
                  ? `Active assistant: ${assistant.name} (${assistant.isOfficial ? 'Official' : 'Community'})`
                  : 'Switched back to default ApexNova AI'
              );
            }}
            onSendToolOutputToChat={(plugin: CommunityPlugin, toolInput: string, toolOutput: string) => {
              const formattedPrompt = `I ran the sandboxed plugin **${plugin.name}** (v${plugin.version}) with input:\n\`\`\`\n${toolInput.slice(0, 600)}\n\`\`\`\n\nTool output:\n\`\`\`\n${toolOutput.slice(0, 3000)}\n\`\`\`\n\nPlease help me interpret or build on this result.`;
              void executeTurn({
                promptText: formattedPrompt,
                turnAttachments: [],
              });
            }}
            onRequestSignIn={handleOpenSignInModal}
            onNotify={showToast}
            initialTab={communityHubInitialTab}
          />
        )}
        {/* Shooting Star 3D Waiting Lounge Experience with dedicated 0-100% loading screen */}
        {shootingStar3DOpen && (
          <Suspense
            fallback={
              <ShootingStarLoadingScreen
                fullScreen
                aiWorking={isStreaming || activeBuildStatus.busy}
                aiStatusLabel={
                  activeBuildStatus.busy
                    ? activeBuildStatus.label
                    : 'ApexNova AI is generating your answer in the background…'
                }
                onClose={() => setShootingStar3DOpen(false)}
                onOpenArcade={() => {
                  setShootingStar3DOpen(false);
                  setWaitingArcadeOpen(true);
                }}
              />
            }
          >
            <Website3DShowcase
              isDark={isDark}
              fullScreen
              autoPlayCutscene
              aiWorking={isStreaming || activeBuildStatus.busy}
              aiStatusLabel={
                activeBuildStatus.busy
                  ? activeBuildStatus.label
                  : 'ApexNova AI is generating your answer in the background…'
              }
              onCloseFullScreen={() => setShootingStar3DOpen(false)}
              onOpenArcade={() => {
                setShootingStar3DOpen(false);
                setWaitingArcadeOpen(true);
              }}
              onLaunchFeature={(opts) => {
                setShootingStar3DOpen(false);
                if (opts.action === 'creator') {
                  setCreatorHubOpen(true);
                } else if (opts.action === 'multiplayer') {
                  setMultiplayerInitialTab('servers');
                  setMultiplayerHubOpen(true);
                } else if (opts.action === 'contact') {
                  navigateTo('/contact');
                } else {
                  if (opts.mode) setMode(opts.mode);
                  if (opts.prompt) setComposerText(opts.prompt);
                }
              }}
            />
          </Suspense>
        )}
        {multiplayerHubOpen && (
          <MultiplayerHubModal
            open={multiplayerHubOpen}
            initialTab={multiplayerInitialTab}
            onClose={() => setMultiplayerHubOpen(false)}
            idToken={activeIdToken}
            currentUid={user?.uid ?? null}
            currentDisplayName={
              socialProfile?.displayName ||
              userProfile?.preferredName ||
              user?.displayName ||
              user?.email?.split('@')[0] ||
              'APEXNOVA Explorer'
            }
            socialProfile={socialProfile}
            onOpenUsernameModal={() => setUsernameModalOpen(true)}
            isOwnerAdmin={isOwnerAdmin}
            onRequireSignIn={() => {
              setMultiplayerHubOpen(false);
              handleOpenSignInModal();
            }}
            onUsePromptInChat={(promptText) => {
              setComposerText(promptText);
              showToast('Prompt loaded into chat — press Send whenever ready!');
            }}
            currentConversation={
              activeConversationId && messages.length > 0
                ? {
                    title:
                      conversations.find((c) => c.id === activeConversationId)?.title ||
                      'Shared APEXNOVA Chat',
                    messages: messages
                      .filter((m) => m.role === 'user' || m.role === 'assistant')
                      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
                  }
                : null
            }
            pendingJoinServerCode={pendingJoinServerCode}
            onConsumedJoinServerCode={() => setPendingJoinServerCode(null)}
            pendingOpenServerId={pendingOpenServerId}
            pendingAutoAnswerCallMode={pendingAutoAnswerCallMode}
            onConsumedOpenServer={() => {
              setPendingOpenServerId(null);
              setPendingAutoAnswerCallMode(null);
            }}
            chatWallpaperStyle={resolveChatWallpaperStyle(experiencePrefs, isDark)}
            onOpenPlusBenefits={() => setPlusBenefitsOpen(true)}
            onOpenThemeCustomizer={() => {
              setMultiplayerHubOpen(false);
              setSettingsTab('general');
              setSettingsOpen(true);
            }}
          />
        )}

        {usernameModalOpen && (
          <UsernameClaimModal
            open={usernameModalOpen}
            idToken={activeIdToken}
            profile={socialProfile}
            required={false}
            onClose={() => setUsernameModalOpen(false)}
            onUpdated={(updated) => {
              setSocialProfile(updated);
              showToast(
                updated.username
                  ? `Your unique handle @${updated.username} is now live!`
                  : 'Social profile saved!'
              );
            }}
          />
        )}

        {mapsExplorerOpen && (
          <MapsExplorerModal
            open={mapsExplorerOpen}
            onClose={() => setMapsExplorerOpen(false)}
          />
        )}

        {novaTubeLauncherOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="NovaTube Destination Launcher"
            onClick={() => setNovaTubeLauncherOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] p-5 sm:p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899] flex items-center justify-center text-white shadow-lg shrink-0">
                    <Tv className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold font-display">Choose How to Open NovaTube</h3>
                    <p className="text-xs text-slate-500 dark:text-[#9BB0D4]">
                      Watch on <span className="font-semibold text-pink-600 dark:text-pink-300">https://novatube.ai.studio</span>, launch the studio here, or download the standalone <span className="font-mono font-semibold">novatube</span> project.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNovaTubeLauncherOpen(false)}
                  className="w-8 h-8 rounded-xl border border-slate-200 dark:border-[#1E2B4A] inline-flex items-center justify-center text-slate-500 dark:text-[#9BB0D4] hover:border-[#2E7BFF]"
                  aria-label="Close NovaTube Launcher"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="p-3.5 rounded-2xl border border-pink-500/40 bg-gradient-to-r from-pink-500/10 to-violet-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ExternalLink className="w-4 h-4 text-pink-500 shrink-0" />
                      <span>Watch on novatube.ai.studio</span>
                    </div>
                    <div className="text-[11px] font-mono text-pink-600 dark:text-pink-300 truncate">
                      https://novatube.ai.studio
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText('https://novatube.ai.studio').catch(() => undefined);
                        setNovaTubeUrlCopied(true);
                        playUiSound('copy');
                        showToast('Copied https://novatube.ai.studio');
                        window.setTimeout(() => setNovaTubeUrlCopied(false), 2000);
                      }}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1529] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#2E7BFF]"
                      title="Copy https://novatube.ai.studio"
                    >
                      {novaTubeUrlCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{novaTubeUrlCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href="https://novatube.ai.studio"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setNovaTubeLauncherOpen(false)}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-violet-600 hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Watch Now</span>
                    </a>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNovaTubeLauncherOpen(false);
                    setCreatorInitialTab('discover');
                    setCreatorActiveUrlTab('discover');
                    setCreatorHubOpen(true);
                    playUiSound('open');
                  }}
                  className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] hover:border-[#2E7BFF] text-left flex items-center justify-between gap-3 transition-colors"
                >
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <Play className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Open NovaTube Studio Here</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#9BB0D4]">
                      Browse Discover, upload videos up to 150 MB, save drafts, or replace uploads inside ApexNova.
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <a
                  href={apiUrl('/api/release/novatube-project.zip')}
                  download="novatube-project.zip"
                  onClick={() => {
                    playUiSound('success');
                    showToast('Downloading standalone "novatube" project ZIP…');
                  }}
                  className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] hover:border-emerald-500/60 text-left flex items-center justify-between gap-3 transition-colors"
                >
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <Download className="w-4 h-4 text-emerald-500" />
                      <span>Create Standalone &ldquo;novatube&rdquo; Project (.zip)</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#9BB0D4]">
                      Self-contained Vite + React + TypeScript project named <span className="font-mono font-semibold">novatube</span> configured for <span className="font-mono">novatube.ai.studio</span>.
                    </div>
                  </div>
                  <Download className="w-4 h-4 text-emerald-500 shrink-0" />
                </a>
              </div>
            </div>
          </div>
        )}

        {creatorHubOpen && (
          <CreatorStudioHub
            open={creatorHubOpen}
            onClose={() => {
              setCreatorHubOpen(false);
              setCreatorWatchId(null);
              setCreatorChannelHandle(null);
              setCreatorActiveUrlChannel(null);
              pushWorkspacePath('/app');
              playUiSound('close');
            }}
            idToken={activeIdToken}
            currentUid={user?.uid ?? null}
            currentEmail={user?.email ?? null}
            currentDisplayName={
              userProfile?.preferredName ||
              user?.displayName ||
              user?.email?.split('@')[0] ||
              'APEXNOVA Creator'
            }
            onRequireSignIn={() => {
              setCreatorHubOpen(false);
              handleOpenSignInModal();
            }}
            onUsePromptInChat={(promptText) => {
              setCreatorHubOpen(false);
              setComposerText(promptText);
              showToast('Prompt loaded into chat — press Send whenever ready!');
            }}
            initialWatchId={creatorWatchId}
            initialChannelHandle={creatorChannelHandle}
            initialTab={creatorInitialTab}
            onConsumedDeepLink={() => {
              setCreatorWatchId(null);
              setCreatorChannelHandle(null);
            }}
            onWatchChange={(vid) => {
              setCreatorWatchId(vid);
            }}
            onTabChange={(nextTab) => {
              setCreatorActiveUrlTab(nextTab);
              setCreatorInitialTab(nextTab);
            }}
            onChannelChange={(handle) => {
              setCreatorActiveUrlChannel(handle ? handle.replace(/^@/, '') : null);
            }}
            onNotify={showToast}
          />
        )}

        {libraryOpen && (
          <LibraryStudioView
            open={libraryOpen}
            onClose={() => setLibraryOpen(false)}
            conversations={conversations}
            savedAnswers={savedAnswers}
            uploadedDocs={uploadedDocs}
            projects={projects}
            onSelectConversation={(cid) => {
              setLibraryOpen(false);
              void handleSelectConversation(cid);
            }}
            onSelectProject={(pid) => {
              setLibraryOpen(false);
              setActiveProjectId(pid);
              setProjectsOpen(true);
            }}
            onUseContentInChat={(promptText) => {
              setLibraryOpen(false);
              setComposerText(promptText);
              setFocusTriggerSignal((n) => n + 1);
            }}
          />
        )}

        {notebookOpen && (
          <NotebookStudioModal
            open={notebookOpen}
            onClose={() => setNotebookOpen(false)}
            uploadedDocs={uploadedDocs}
            savedAnswers={savedAnswers}
            onTriggerUpload={() => {
              setNotebookOpen(false);
              setWorkspaceTab('documents');
              setWorkspaceOpen(true);
            }}
            onGenerateInChat={(promptText, targetMode) => {
              setNotebookOpen(false);
              if (targetMode) handleSelectMode(targetMode);
              executeTurn({
                promptText,
                turnAttachments: [],
                overrideMode: targetMode,
              });
            }}
            onOpenCreateStudio={(tab) => {
              setNotebookOpen(false);
              openCreateStudio(tab);
            }}
          />
        )}

        {newsOpen && (
          <NewsFeedModal
            open={newsOpen}
            onClose={() => setNewsOpen(false)}
            onAnalyzeInChat={(promptText) => {
              setNewsOpen(false);
              handleSelectMode('research');
              executeTurn({
                promptText,
                turnAttachments: [],
                overrideMode: 'research',
              });
            }}
            onDeepResearch={(topic) => {
              setNewsOpen(false);
              handleSelectMode('research');
              executeTurn({
                promptText: `Run a structured Deep Research briefing with verified facts, background context, and key implications on: ${topic}`,
                turnAttachments: [],
                overrideMode: 'research',
              });
            }}
          />
        )}

        {geminiLabOpen && (
          <AdvancedGeminiToolsModal
            open={geminiLabOpen}
            initialTab={geminiLabTab}
            onClose={() => setGeminiLabOpen(false)}
            savedAnswers={savedAnswers}
            onSendReportToChat={(text) => {
              setGeminiLabOpen(false);
              setComposerText(text);
              setFocusTriggerSignal((n) => n + 1);
            }}
          />
        )}

        {plusBenefitsOpen && (
          <PlusBenefitsModal
            open={plusBenefitsOpen}
            onClose={() => setPlusBenefitsOpen(false)}
            currentTier={effectiveUserTier}
            onOpenCustomizer={() => {
              setSettingsTab('general');
              setSettingsOpen(true);
            }}
            onOpenShop={() => handleOpenShop('store')}
          />
        )}

        {tutorialOpen && (
          <ApexTutorialModal
            open={tutorialOpen}
            onClose={(markSeen = true) => {
              setTutorialOpen(false);
              if (markSeen) {
                try {
                  window.localStorage.setItem('apexnova_tutorial_seen_v1', '1');
                } catch {
                  // ignore storage errors
                }
              }
            }}
            onLaunchTarget={(target: TutorialLaunchTarget) => {
              setTutorialOpen(false);
              try {
                window.localStorage.setItem('apexnova_tutorial_seen_v1', '1');
              } catch {
                // ignore
              }
              switch (target) {
                case 'chat':
                  setFocusTriggerSignal((n) => n + 1);
                  break;
                case 'models':
                  setProviderSelectorOpen(true);
                  break;
                case 'code_studio':
                  setStudioInitialPrompt('');
                  setStudioOpen(true);
                  break;
                case 'music_studio':
                  openCreateStudio('music');
                  break;
                case 'creator_hub':
                  setCreatorHubOpen(true);
                  break;
                case 'notebook':
                  setNotebookOpen(true);
                  break;
                case 'library':
                  setLibraryOpen(true);
                  break;
                case 'news':
                  setNewsOpen(true);
                  break;
                case 'social':
                  setMultiplayerInitialTab('friends');
                  setMultiplayerHubOpen(true);
                  break;
                case 'workspace':
                  setGoogleWorkspaceOpen(true);
                  break;
                case 'ai_lab':
                  setGeminiLabTab('nano_banana');
                  setGeminiLabOpen(true);
                  break;
                case 'customize':
                  setSettingsTab('general');
                  setSettingsOpen(true);
                  break;
                case 'voice':
                  setConversationalVoiceOpen(true);
                  break;
              }
            }}
          />
        )}

        {offlineHubOpen && (
          <OfflineHubModal
            open={offlineHubOpen}
            onClose={() => setOfflineHubOpen(false)}
            scopeKey={user?.uid || 'guest'}
            isOffline={effectiveOffline}
            onSyncNow={handleFlushOfflineQueue}
            onSelectConversation={(convId) => {
              void handleSelectConversation(convId);
              setOfflineHubOpen(false);
            }}
            onUseDraftInComposer={(text) => {
              setComposerText(text);
              setOfflineHubOpen(false);
              setFocusTriggerSignal((n) => n + 1);
            }}
            onNotify={showToast}
          />
        )}

        {gamePilotOpen && (
          <GamePilotModal
            open={gamePilotOpen}
            isDark={isDark}
            onClose={() => setGamePilotOpen(false)}
            user={user}
            idToken={activeIdToken}
            onOpenShop={(tab) => handleOpenShop(tab || 'store')}
            onRequestSignIn={handleOpenSignInModal}
            onRefreshSubscription={async () => {
              if (!user) return;
              const token = await user.getIdToken();
              const [ent, serverSub] = await Promise.all([
                fetchVerifiedPlayEntitlement(token).catch(() => null),
                fetchMyServerSubscription(token).catch(() => null),
              ]);
              setPlayEntitlement(ent);
              setServerSubscription(serverSub);
            }}
            onNotify={showToast}
          />
        )}
      </Suspense>

      <DeleteMyDataModal
        open={deleteMyDataOpen}
        onClose={() => setDeleteMyDataOpen(false)}
        onConfirmDeleteAll={handleConfirmDeleteAllMyData}
      />

      <PrivacyPolicyModal
        open={privacyPolicyOpen}
        onClose={() => setPrivacyPolicyOpen(false)}
        onOpenDeleteMyData={() => setDeleteMyDataOpen(true)}
      />

      <PlayStoreSelfTestModal
        open={selfTestModalOpen}
        onClose={() => setSelfTestModalOpen(false)}
        report={selfTestReport}
        running={selfTestRunning}
        onRerun={() => void handleRunPlayStoreSelfTest(true)}
      />

      <OfflineIndicator />

      {/* Global Incoming Call Ringing Overlay (works from anywhere in the app!) */}
      <AnimatePresence>
        {globalIncomingCall && (
          <motion.div
            key="global-incoming-call"
            initial={{ opacity: 0, y: -24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.94 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[95] w-[min(420px,calc(100vw-24px))] rounded-3xl border border-pink-500/50 bg-gradient-to-br from-[#0F1736] via-[#1B1242] to-[#260F38] text-white p-4 shadow-2xl shadow-purple-600/40 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 flex items-center justify-center shrink-0 animate-pulse shadow-lg">
                  {globalIncomingCall.mode === 'video' ? (
                    <Video className="w-6 h-6 text-white" />
                  ) : (
                    <Phone className="w-6 h-6 text-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
                    Incoming {globalIncomingCall.mode === 'video' ? 'Video' : 'Voice'} Call…
                  </div>
                  <div className="text-sm font-extrabold truncate">
                    {globalIncomingCall.callerName}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    stopIncomingCallRingtone();
                    setGlobalIncomingCall(null);
                  }}
                  className="w-11 h-11 rounded-2xl bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
                  title="Decline call"
                  aria-label="Decline call"
                >
                  <PhoneOff className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const call = globalIncomingCall;
                    stopIncomingCallRingtone();
                    setGlobalIncomingCall(null);
                    setPendingOpenServerId(call.serverId);
                    setPendingAutoAnswerCallMode(call.mode);
                    setMultiplayerInitialTab('servers');
                    setMultiplayerHubOpen(true);
                  }}
                  className="h-11 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg transition-transform active:scale-95"
                >
                  <Phone className="w-4 h-4" />
                  <span>Answer</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Founder Broadcast Announcement Banner */}
      <AnimatePresence>
        {globalAnnouncementAlert && !globalIncomingCall && (
          <motion.div
            key="global-announcement-banner"
            initial={{ opacity: 0, y: -22 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -22 }}
            className="fixed top-4 right-4 z-[88] w-[min(420px,calc(100vw-24px))] rounded-2xl border border-purple-500/50 bg-gradient-to-r from-[#111B3D] via-[#21134D] to-[#321044] text-white p-4 shadow-2xl shadow-purple-700/35 backdrop-blur-xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-pink-300">
                    Founder Broadcast · {globalAnnouncementAlert.tag || 'Update'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGlobalAnnouncementAlert(null)}
                    className="text-slate-300 hover:text-white"
                    aria-label="Dismiss announcement"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-xs font-extrabold leading-snug">
                  {globalAnnouncementAlert.title}
                </div>
                {globalAnnouncementAlert.body && (
                  <p className="text-[11px] text-slate-200 line-clamp-2">
                    {globalAnnouncementAlert.body}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setGlobalAnnouncementAlert(null);
                    setMultiplayerInitialTab('announcements');
                    setMultiplayerHubOpen(true);
                  }}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-pink-300 hover:text-white"
                >
                  <span>Open Announcement</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Incoming Direct/Server Message Alert */}
      <AnimatePresence>
        {globalMessageAlert && !globalIncomingCall && !multiplayerHubOpen && (
          <motion.div
            key="global-msg-alert"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            className="fixed bottom-20 right-4 z-[82] w-[min(340px,calc(100vw-24px))] rounded-2xl border border-indigo-500/45 bg-[#0D1530]/95 text-white p-3.5 shadow-2xl backdrop-blur-xl flex items-start gap-3"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold truncate">{globalMessageAlert.senderName}</span>
                <button
                  type="button"
                  onClick={() => setGlobalMessageAlert(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5">
                {globalMessageAlert.preview}
              </p>
              <button
                type="button"
                onClick={() => {
                  const target = globalMessageAlert.serverId;
                  setGlobalMessageAlert(null);
                  setPendingOpenServerId(target);
                  setMultiplayerInitialTab('servers');
                  setMultiplayerHubOpen(true);
                }}
                className="mt-1.5 text-[11px] font-bold text-pink-300 hover:text-white"
              >
                Reply now →
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Celebratory AI Answer Ready Ding Banner */}
      <AnimatePresence>
        {aiReadyBanner && !globalIncomingCall && (
          <motion.div
            key="ai-ready-ding-banner"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            className="fixed bottom-20 left-4 z-[70] w-[min(360px,calc(100vw-32px))] rounded-2xl border border-purple-500/45 bg-gradient-to-r from-[#0F1838]/95 via-[#1C1242]/95 to-[#2B1040]/95 text-white px-4 py-3 shadow-2xl shadow-purple-600/30 backdrop-blur-xl flex items-start gap-3"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">{aiReadyBanner.title}</span>
                <button
                  type="button"
                  onClick={() => setAiReadyBanner(null)}
                  className="text-slate-300 hover:text-white"
                  aria-label="Dismiss AI ready alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-300 line-clamp-1 mt-0.5">
                {aiReadyBanner.preview}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Micro-Interaction Toast Feedback with Framer Motion Entry/Exit */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key="apexnova-toast"
            {...MOTION_TOAST}
            role="status"
            aria-live="polite"
            className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-[65] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs sm:text-sm font-medium shadow-xl pointer-events-none max-w-[90vw] truncate"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </motion.div>
    </MotionConfig>
  );
}
