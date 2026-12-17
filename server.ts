import 'dotenv/config';
import http from 'http';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { attachLiveVoiceWebSocket } from './server/liveVoiceBridge.ts';
import {
  attachMultiplayerWebSocket,
  broadcastAnnouncementEvent,
  broadcastServerMembersUpdated,
  broadcastServerMessage,
  broadcastServerMessageDeleted,
  broadcastServerReaction,
  broadcastServerReadReceipt,
  getLiveOnlineUserIds,
  getServerOnlineMembers,
  isUserSubscribedToServer,
  notifyUserEvent,
} from './server/multiplayerHub.ts';
import {
  requireAuth,
  requireOwnerAdmin,
  verifyBearerIdentity,
  type AuthenticatedRequest,
} from './src/middleware/auth.ts';
import {
  renderStandaloneAccountDeletionHtml,
  renderStandalonePrivacyPolicyHtml,
  renderStandaloneTermsOfServiceHtml,
} from './src/lib/legalDocuments.ts';
import {
  buildProviderActorKey,
  DAILY_GUEST_LIMIT,
  guestQuotaManager,
  isGuestGeminiConfigured,
  isGuestOpenAIConfigured,
  isGuestOpenRouterConfigured,
  isHttpsRequest,
  isLocalOrPackagedOrigin,
  isValidCsrfOrigin,
  MAX_GUEST_ATTACHMENTS,
  MAX_GUEST_HISTORY_ITEMS,
  resolveOrIssueGuestActor,
  validateGuestChatPayload,
} from './server/guestQuotaStore.ts';
import {
  sanitizePersonalGeminiError,
  streamPersonalKeyChatOnServer,
  validatePersonalKeyOnServer,
  type ByokStreamChatPayload,
} from './server/byokGeminiProxy.ts';
import {
  streamPersonalOpenAIChatOnServer,
  validatePersonalOpenAIKeyOnServer,
} from './server/byokOpenaiProxy.ts';
import {
  streamPersonalOpenRouterChatOnServer,
  validatePersonalOpenRouterKeyOnServer,
} from './server/byokOpenRouterProxy.ts';
import {
  APEXNOVA_OMNI_OPENROUTER_MODELS,
  brandApexNovaOpenRouterName,
  classifyOpenRouterModelMinTier,
  fetchLiveOpenRouterCatalog,
  getOwnerOpenRouterApiKey,
  isOwnerSecondaryOpenRouterConfigured,
  sanitizeOpenRouterErrorMessage,
} from './server/providers/openRouterProvider.ts';
import {
  addChatServerMember,
  addChatServerMessage,
  addCommentToPublishedCreation,
  areUsersFriends,
  checkUsernameAvailability,
  claimVerifiedReward,
  createAnnouncement,
  createChatServer,
  createCreatorChannel,
  updateCreatorChannel,
  createPublishedCreation,
  createSharedShowcaseEntry,
  createSocialStory,
  deleteAnnouncement,
  deleteChatServerMessage,
  deletePublishedCreation,
  deletePushSubscription,
  deleteShowcaseEntry,
  ensureOfficialCreatorChannel,
  findTransactionByIdOrOrderRef,
  flagPublishedCreation,
  getChatServerById,
  getOrSyncSocialProfile,
  getPublishedCreationById,
  getRewardStatusForUser,
  getUserStudioModerationStatus,
  isChatServerMember,
  joinChatServerByInviteCode,
  listAllUsersForOwnerDirectory,
  listAnnouncements,
  listChatServerMembers,
  listChatServerMemberUids,
  listChatServerMessages,
  listCreatorChannels,
  listFriendsAndRequests,
  listPublishedCreations,
  listRecentTransactionsForOwner,
  listSharedShowcase,
  listTransactionsLedger,
  listUserChatServers,
  listVisibleSocialStories,
  openOrCreateDirectMessageRoom,
  ownerConfirmTransactionStatus,
  recordPaymentTransaction,
  recordStudioModerationStrike,
  recordVerifiedPresenceHeartbeat,
  registerReferralInvite,
  removeFriendship,
  removeOrLeaveChatServerMember,
  respondToFriendRequest,
  searchPeopleByUsernameOrName,
  sendFriendRequest,
  STUDIO_MAX_STRIKES,
  submitUserFeedback,
  toggleFollowCreatorChannel,
  toggleLikePublishedCreation,
  toggleLikeShowcaseEntry,
  toggleServerMessageReaction,
  toggleTrustedFriend,
  updateChatServerDetails,
  updateChatServerMemberRole,
  updatePublishedCreation,
  updateSocialProfile,
  upsertPushSubscription,
  upsertUserRecord,
  VALID_STUDIO_KINDS,
  type StudioCreationKind,
} from './src/db/repository.ts';
import {
  getVapidPublicKey,
  getVapidStatus,
  sendWebPushToAllSubscribers,
  sendWebPushToUsers,
} from './server/pushService.ts';
import {
  blockUser,
  getGroupAvatar,
  getIceServerConfig,
  getServerReadReceipts,
  getUserCommsPreferences,
  isBlockedEitherWay,
  isServerMutedForUser,
  listBlockedUsers,
  listCallHistoryForUser,
  listMutedServers,
  markServerReadForUser,
  setGroupAvatar,
  setServerMutedForUser,
  submitCommsAbuseReport,
  unblockUser,
  updateUserCommsPreferences,
} from './server/commsStore.ts';
import {
  screenStudioContentSafety,
  VALID_FLAG_CATEGORIES,
  type StudioSafetyCategory,
} from './server/studioSafety.ts';
import {
  deleteUserApiKeyFromVault,
  getUserApiKeysFromVault,
  saveUserApiKeysToVault,
} from './server/userKeyVault.ts';
import {
  DEFAULT_SHOP_ITEMS,
  type AIModeId,
  type AIPersonality,
  type AIProviderId,
  type AttachmentPayload,
  type LearningLevel,
  type PerformanceMode,
  type PromptAssistAction,
  type ResponseLength,
  type ResponseStyleId,
  type VoiceName,
} from './src/types/apex.ts';
import { convertUsdCentsToRegion } from './src/lib/regionalPricing.ts';
import { parseUploadedFile } from './server/fileParser.ts';
import { createRateLimiter } from './server/rateLimiter.ts';
import { buildCustomFilesZipBuffer } from './server/projectExporter.ts';
import fs from 'fs';
import { execFileSync } from 'child_process';
import dns from 'dns';
import zlib from 'zlib';
import { isPrivateOrReservedIp } from './server/pluginRuntime.ts';
import {
  deleteContactInquiry,
  isOwnerAdminEmail,
  listContactInquiries,
  updateContactInquiryStatus,
  validateAndSaveInquiry,
  verifyFirebaseBearerUser,
  verifyOwnerBearerToken,
  verifyOwnerBearerTokenWithEmail,
} from './server/contactStore.ts';
import {
  addAssistantReview,
  addPluginReview,
  applyAdminModeration,
  createCommunityReport,
  createCustomAssistant,
  createOrSubmitPlugin,
  deleteOwnedAssistant,
  deleteOwnedPlugin,
  deleteUserPluginCredential,
  getAdminModerationOverview,
  getCommunityCatalog,
  getPluginById,
  getSharedAssistantBySlug,
  installPluginForUser,
  saveUserPluginCredential,
  toggleSaveAssistantForUser,
  uninstallPluginForUser,
  updateOwnedAssistant,
  updateOwnedPlugin,
  updateUserPluginInstallState,
  validatePluginManifest,
} from './server/communityHubStore.ts';
import { executeSandboxedPlugin } from './server/pluginRuntime.ts';
import {
  ALLOWED_CRYPTO_TOKENS,
  buildVerifiedUpiCheckoutIntent,
  getOwnerCryptoPayoutConfig,
  getOwnerPayoutSummary,
  getPublicUpiStatus,
  getSupportedCryptoChain,
  getSupportedCryptoChainByName,
  isValidCryptoTxHash,
  isValidEvmAddress,
  lookupPaymentIntentByTransactionOrRef,
  maskWalletAddress,
  saveEncryptedOwnerPayoutConfig,
  saveOwnerCryptoPayoutConfig,
  validateUpiTransactionIdFormat,
  verifyAndLockUtrSubmission,
  verifyCryptoTxOnChain,
} from './server/payoutVault.ts';
import {
  buildAppAdsTxtContent,
  claimRewardedAdBonus,
  getPublicPlayConfig,
  getVerifiedPlayEntitlement,
  listAllVerifiedPlayEntitlements,
  verifyGooglePlayPurchase,
} from './server/playBillingService.ts';
import {
  buildOwnerDashboardSnapshot,
  getEffectiveUserSubscription,
  getLivePresenceSnapshot,
  grantOrUpdateUserSubscription,
  recordPresenceHeartbeat,
  recordSubscriptionFromVerifiedPayment,
  revokeUserSubscription,
} from './server/ownerBackendStore.ts';
import {
  attachFounderSessionCookie,
  beginOwnerTwoFactorSetup,
  canClaimStandaloneFounderCode,
  claimStandaloneFounderCode,
  clearFounderSessionCookie,
  confirmEnableOwnerTwoFactor,
  disableOwnerTwoFactor,
  enableOwnerTwoFactorPin,
  getOwnerTwoFactorStatus,
  isFounderCodeConfigured,
  isOwnerTwoFactorEnabled,
  isVerifiedFounderCodeRequest,
  verifyOwnerTwoFactorChallenge,
  verifyOwnerTwoFactorSessionToken,
  verifyStandaloneFounderCode,
} from './server/ownerTwoFactor.ts';
import {
  geminiProvider,
  getAllModels,
  getAllProviderStatuses,
  openRouterProvider,
  resolveProviderForModel,
} from './server/providers/registry.ts';
import { runTruthShieldAudit } from './server/providers/truthShieldEngine.ts';
import {
  getServerPerfMetrics,
  startUpstreamKeepAlive,
  warmUpTurboConnection,
} from './server/providers/geminiProvider.ts';
import { searchWebImagesForQueries } from './server/webImageSearch.ts';
import {
  generateConversationSummaryMarkdown,
  runApexCouncilStream,
} from './server/providers/councilEngine.ts';
import {
  createSharedConversationRecord,
  deleteSharedConversationRecord,
  getSharedConversationRecord,
  isValidShareId,
} from './server/shareStore.ts';
import {
  executeAutonomousGoal,
  planAutonomousGoal,
} from './server/services/autonomousAgent.ts';
import {
  generateRealImage,
  generateVideoProductionPlan,
  getMediaCapabilities,
  pollRealVideoJob,
  startRealVideoJob,
  type ImageAspectRatio,
  type ImageProviderId,
  type ImageQualityTier,
  type ImageStylePreset,
  type VideoAspectRatio,
  type VideoResolution,
} from './server/mediaProviders.ts';
import { executeCodeInIsolatedSandbox } from './server/codeSandbox.ts';
import { getRoutingMatrixSummary, routeTaskToOptimalModel } from './server/modelRouter.ts';
import {
  GAMEPILOT_CATALOG,
  GAMEPILOT_MODES,
  assertFairPlaySafePrompt,
  connectGamePilotSession,
  createAutomationPlanForGame,
  disconnectGamePilotSession,
  getOrCreateUserGamePilotSession,
  isValidGameId,
  isValidModeId,
  normalizeAndStoreTelemetry,
  recordPracticeSessionEntry,
  runGamePilotCoachAnalysis,
  updateAutomationPlanStepOrStop,
  verifyGamePilotGsiToken,
  type GamePilotIntegrationMethod,
} from './server/gamePilotService.ts';
import {
  MAX_PRIVATE_UPLOAD_BYTES,
  buildPublicAssetManifestPayload,
  createPrivateSignedDownloadUrl,
  deletePrivateAssetForOwner,
  getExternalStorageStatus,
  getPrivateAssetById,
  listPrivateAssetsForOwner,
  resolvePublicAssetDiskPath,
  savePrivateAssetRecord,
  verifyPrivateSignedDownloadParams,
} from './server/assetStorageService.ts';

const VALID_PERF_MODES = new Set<PerformanceMode>(['quick', 'balanced', 'plan', 'deep']);

const VALID_MODES = new Set<AIModeId>([
  'instant',
  'thinking',
  'research',
  'coding',
  'study',
  'creative',
  'data',
]);
const VALID_PERSONALITIES = new Set<AIPersonality>([
  'balanced',
  'executive',
  'academic',
  'engineer',
  'creative',
  'socratic',
]);
const VALID_LENGTHS = new Set<ResponseLength>(['concise', 'balanced', 'detailed']);
const VALID_RESPONSE_STYLES = new Set<ResponseStyleId>([
  'quick',
  'simple',
  'detailed',
  'step-by-step',
  'professional',
  'creative',
  'beginner',
]);
import {
  clearGitHubSession,
  completeGitHubOAuthCallback,
  createGitHubAuthUrl,
  createUserRepo,
  getGitHubCallbackUrls,
  getGitHubSessionFromRequest,
  isGitHubOAuthConfigured,
  listRepoBranches,
  listUserRepos,
  pullRepoFiles,
  pushFilesAtomicCommit,
  setGitHubSessionCookie,
  verifyMutationCsrf,
} from './server/githubService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT || 3000);
  return Number.isInteger(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolveServerPort();
const IS_PROD = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB per file
    files: 5,
  },
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '0');
    res.removeHeader('X-Frame-Options');
    res.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'self' https://sites.google.com https://*.sites.google.com https://*.googleusercontent.com https://*.gstatic.com https://teams.microsoft.com https://*.teams.microsoft.com https://teams.cloud.microsoft https://*.teams.cloud.microsoft https://outlook.office.com https://*.office.com https://*.office365.com https://itch.io https://*.itch.io https://*.itch.zone https://*.hwcdn.net https://aistudio.google.com https://*.run.app"
    );
    next();
  });

  // Explicit, secure CORS allowlist for Web, Cloud Run, Capacitor (Android/iOS), and itch.io HTML5 embeds
  const configuredOrigins = new Set<string>([
    'capacitor://localhost',
    'ionic://localhost',
    'https://localhost',
    'http://localhost',
    'http://localhost:3000',
    'http://localhost:4173',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:4173',
    'http://127.0.0.1:5173',
  ]);
  if (process.env.APP_URL) {
    try {
      configuredOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore malformed APP_URL
    }
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const raw of process.env.ALLOWED_ORIGINS.split(',')) {
      const cleaned = raw.trim().replace(/\/+$/, '');
      if (cleaned) configuredOrigins.add(cleaned);
    }
  }

  const isStaticWebEmbedOrigin = (origin: string): boolean => {
    try {
      const u = new URL(origin);
      if (u.protocol !== 'https:') return false;
      const host = u.hostname.toLowerCase();
      return (
        host === 'itch.io' ||
        host.endsWith('.itch.zone') ||
        host.endsWith('.hwcdn.net') ||
        host.endsWith('.netlify.app') ||
        host.endsWith('.vercel.app') ||
        host.endsWith('.pages.dev') ||
        host.endsWith('.github.io') ||
        host === 'teams.microsoft.com' ||
        host.endsWith('.teams.microsoft.com') ||
        host === 'teams.cloud.microsoft' ||
        host.endsWith('.teams.cloud.microsoft')
      );
    } catch {
      return false;
    }
  };

  const isSensitiveAuthRoute = (reqPath: string): boolean =>
    reqPath.startsWith('/auth/') ||
    reqPath.startsWith('/contact/inquiries') ||
    reqPath.startsWith('/github/') ||
    reqPath.startsWith('/community/admin') ||
    reqPath.includes('/credentials');

  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (origin) {
      const isExplicitlyAllowed =
        configuredOrigins.has(origin) || isLocalOrPackagedOrigin(origin);
      const isAllowedStaticEmbed =
        !isSensitiveAuthRoute(req.path) &&
        process.env.ALLOW_ITCH_ORIGINS !== 'false' &&
        isStaticWebEmbedOrigin(origin);

      if (isExplicitlyAllowed || isAllowedStaticEmbed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        if (isExplicitlyAllowed) {
          res.setHeader('Access-Control-Allow-Credentials', 'true');
        }
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Apex-Auth-Token, X-Apex-Founder-Token, X-Apex-2FA-Token, X-Owner-2FA-Token, X-Share-Revoke-Token, X-Requested-With, X-User-Gemini-Key, X-User-OpenAI-Key, X-User-OpenRouter-Key, X-Apex-Display-Name'
        );
      }
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    // Mirror safe custom Firebase auth header (X-Apex-Auth-Token) into req.headers.authorization
    // so Google Cloud Run / AI Studio / IAP proxies never intercept Firebase JWTs with HTML 403.
    const customApexAuth = req.headers['x-apex-auth-token'];
    if (typeof customApexAuth === 'string' && customApexAuth.trim() && !req.headers.authorization) {
      req.headers.authorization = customApexAuth.trim().startsWith('Bearer ')
        ? customApexAuth.trim()
        : `Bearer ${customApexAuth.trim()}`;
    }
    return next();
  });

  // Fast built-in Gzip compression for JSON/HTML/JS/CSS responses (never buffers SSE streams)
  app.use((req, res, next) => {
    const acceptEnc = req.headers['accept-encoding'] || '';
    if (!/\bgzip\b/i.test(String(acceptEnc)) || req.path.includes('/stream')) {
      return next();
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      try {
        const payload = Buffer.from(JSON.stringify(body), 'utf8');
        if (payload.length >= 1024) {
          const compressed = zlib.gzipSync(payload, { level: 6 });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          return res.send(compressed);
        }
      } catch {
        // Fallback cleanly to standard JSON response
      }
      return origJson(body);
    }) as typeof res.json;
    next();
  });

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, label: 'AI chat' });
  const guestChatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, label: 'Guest AI chat' });
  const warmupLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20, label: 'AI warmup' });
  const mediaLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, label: 'AI media & tools' });
  const billingLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, label: 'Google Play Billing & Ads' });
  const contactLimiter = createRateLimiter({ windowMs: 15 * 60_000, maxRequests: 6, label: 'Contact form' });

  // Production health check endpoint for Cloud Run, Render, Railway, Fly.io & uptime probes
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true,
      status: 'healthy',
      service: 'apexnova-ai',
      version: '2.0.0',
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      aiConfigured: isGuestGeminiConfigured(),
      databaseConfigured: Boolean(process.env.SQL_HOST),
    });
  });

  // IAB Authorized Digital Sellers file required by Google AdMob for Google Play apps
  app.get('/app-ads.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(buildAppAdsTxtContent());
  });

  // Google Play Billing & AdMob public policy/SKU configuration
  app.get('/api/play/config', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=120');
    return res.json(getPublicPlayConfig());
  });

  // Server-verified Google Play Billing entitlements for the authenticated user
  app.get('/api/play/entitlements', billingLimiter, async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
      if (!authUser) {
        return res.status(401).json({
          entitlement: null,
          error: 'Authentication required to view Google Play entitlements.',
        });
      }
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ entitlement: getVerifiedPlayEntitlement(authUser.uid) });
    } catch {
      return res.status(500).json({ entitlement: null, error: 'Failed to load Play entitlements.' });
    }
  });

  // ===========================================================================
  // Live Presence Heartbeat & Unified User Subscription Sync + Owner-Only Backend
  // ===========================================================================
  const presenceLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 45,
    label: 'Presence Heartbeat',
  });

  // Tracks signed-in users & active guest sessions for the Owner Backend without leaking counts to callers
  app.post('/api/presence/heartbeat', presenceLimiter, async (req, res) => {
    try {
      const authUser = req.headers.authorization
        ? await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null)
        : null;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const currentView = typeof body.currentView === 'string' ? body.currentView.slice(0, 64) : 'workspace';
      const explicitDevice = typeof body.device === 'string' ? body.device.slice(0, 48) : null;
      const guestSessionId =
        typeof body.guestSessionId === 'string' && body.guestSessionId.trim().length >= 6
          ? body.guestSessionId.trim().slice(0, 80)
          : undefined;
      const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;

      if (authUser) {
        const derivedName = authUser.email.split('@')[0] || 'ApexNova User';
        const result = recordPresenceHeartbeat({
          uid: authUser.uid,
          email: authUser.email,
          displayName: derivedName,
          currentView,
          device: explicitDevice,
          userAgent,
        });
        // Persist activity pulse into Cloud SQL users table in the background
        void recordVerifiedPresenceHeartbeat({
          uid: authUser.uid,
          email: authUser.email,
          displayName: derivedName,
        }).catch(() => {});
        res.setHeader('Cache-Control', 'private, no-store');
        return res.json({ ok: true, serverTimeIso: result.serverTimeIso });
      }

      const guestActor = resolveOrIssueGuestActor(req, res, null);
      const result = recordPresenceHeartbeat({
        guestSessionId: guestSessionId || guestActor.actorKey,
        currentView,
        device: explicitDevice,
        userAgent,
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, serverTimeIso: result.serverTimeIso });
    } catch {
      return res.status(500).json({ ok: false, error: 'Presence heartbeat failed.' });
    }
  });

  const ownerBackendLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 80,
    label: 'Owner Backend',
  });

  // Returns ONLY the signed-in caller's own server-verified active subscription tier
  app.get('/api/me/subscription', ownerBackendLimiter, async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
      if (!authUser) {
        return res.status(401).json({
          ok: false,
          error: 'Sign in required to view your active subscription.',
        });
      }
      const playEntitlement = getVerifiedPlayEntitlement(authUser.uid);
      const subscription = getEffectiveUserSubscription({
        uid: authUser.uid,
        email: authUser.email,
        playEntitlement,
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, subscription });
    } catch {
      return res.status(500).json({ ok: false, error: 'Unable to load your subscription status.' });
    }
  });

  // Strictly Owner-Only Backend Dashboard: Online users, active subscribers, full user directory & orders
  app.get('/api/owner/dashboard', ownerBackendLimiter, requireOwnerAdmin, async (_req, res) => {
    try {
      const [dbUsers, dbTransactions] = await Promise.all([
        listAllUsersForOwnerDirectory(500).catch(() => []),
        listRecentTransactionsForOwner(120).catch(() => []),
      ]);
      const snapshot = buildOwnerDashboardSnapshot({
        dbUsers,
        dbTransactions,
        wsOnlineUids: getLiveOnlineUserIds(),
        playEntitlementsByUid: listAllVerifiedPlayEntitlements(),
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, dashboard: snapshot });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to load owner backend dashboard.',
      });
    }
  });

  // Strictly Owner-Only: Grant, upgrade, extend, or revoke any user's subscription tier
  app.post('/api/owner/subscriptions/grant', ownerBackendLimiter, requireOwnerAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const rawDuration = body.durationDays;
      const durationDays =
        rawDuration === null || rawDuration === '' || rawDuration === undefined
          ? null
          : Number(rawDuration);

      const record = grantOrUpdateUserSubscription({
        uid: typeof body.uid === 'string' ? body.uid : null,
        email: typeof body.email === 'string' ? body.email : null,
        displayName: typeof body.displayName === 'string' ? body.displayName : null,
        tier: String(body.tier || ''),
        durationDays,
        status:
          body.status === 'trial'
            ? 'trial'
            : body.status === 'revoked'
            ? 'revoked'
            : 'active',
        source:
          body.source === 'trial' ||
          body.source === 'upi' ||
          body.source === 'crypto' ||
          body.source === 'google_play' ||
          body.source === 'reward'
            ? body.source
            : 'owner_grant',
        planName: typeof body.planName === 'string' ? body.planName : undefined,
        grantedBy: actor.email || actor.uid,
        note: typeof body.note === 'string' ? body.note : undefined,
      });

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, subscription: record });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update user subscription.',
      });
    }
  });

  // Strictly Owner-Only: Revoke a user's subscription back to Free
  app.delete('/api/owner/subscriptions/:key', ownerBackendLimiter, requireOwnerAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const rawKey = decodeURIComponent(String(req.params.key || '')).trim();
      const updated = revokeUserSubscription({
        keyOrUidOrEmail: rawKey,
        revokedBy: actor.email || actor.uid,
      });
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'Subscription record not found.' });
      }
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, subscription: updated });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to revoke subscription.',
      });
    }
  });

  // Server-side Google Play Billing purchase receipt verification (requires signed-in Firebase Bearer token)
  app.post('/api/play/billing/verify', billingLimiter, async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
      if (!authUser) {
        return res.status(401).json({
          verified: false,
          verificationStatus: 'invalid',
          message: 'Please sign in with your account to verify Google Play purchases.',
        });
      }
      const { productId, purchaseToken, purchaseType, orderId } = req.body ?? {};
      if (typeof productId !== 'string' || typeof purchaseToken !== 'string') {
        return res.status(400).json({
          verified: false,
          verificationStatus: 'invalid',
          message: 'productId and purchaseToken are required.',
        });
      }
      const normalizedType: 'subs' | 'inapp' = purchaseType === 'inapp' ? 'inapp' : 'subs';
      const result = await verifyGooglePlayPurchase({
        uid: authUser.uid,
        productId: productId.trim(),
        purchaseToken: purchaseToken.trim(),
        purchaseType: normalizedType,
        orderId: typeof orderId === 'string' ? orderId.trim().slice(0, 120) : undefined,
      });
      return res.status(result.verificationStatus === 'invalid' ? 400 : 200).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Play receipt verification failed.';
      return res.status(500).json({
        verified: false,
        verificationStatus: 'invalid',
        message: msg,
      });
    }
  });

  // Rate-limited, daily-capped Rewarded Ad bonus credit claim (free tier opt-in only)
  app.post('/api/ads/reward-claim', billingLimiter, async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
      const actorKey = authUser?.uid || req.ip || 'guest';
      const claim = claimRewardedAdBonus(actorKey);
      return res.status(claim.allowed ? 200 : 429).json(claim);
    } catch {
      return res.status(500).json({
        allowed: false,
        bonusPrompts: 0,
        bonusVisualCredits: 0,
        remainingToday: 0,
        message: 'Could not claim rewarded boost right now.',
      });
    }
  });

  // Health & Provider Status (OpenRouter primary; strictly hide ownerOnly models & ownerModeAvailable from non-owners)
  app.get('/api/providers', async (req, res) => {
    const authUser = req.headers.authorization
      ? await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null)
      : null;
    const founderCodeUnlocked = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    const includeOwnerModels = Boolean(
      (authUser?.email && isOwnerAdminEmail(authUser.email)) || founderCodeUnlocked
    );
    const allModels = getAllModels(includeOwnerModels);
    res.json({
      primaryProvider: 'openrouter',
      providers: getAllProviderStatuses(includeOwnerModels),
      models: includeOwnerModels ? allModels : allModels.filter((m) => !m.ownerOnly),
    });
  });

  app.get('/api/models', async (req, res) => {
    const authUser = req.headers.authorization
      ? await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null)
      : null;
    const founderCodeUnlocked = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    const includeOwnerModels = Boolean(
      (authUser?.email && isOwnerAdminEmail(authUser.email)) || founderCodeUnlocked
    );
    const allModels = getAllModels(includeOwnerModels);
    res.json({
      ok: true,
      primaryProvider: 'openrouter',
      models: includeOwnerModels ? allModels : allModels.filter((m) => !m.ownerOnly),
    });
  });

  // Live OpenRouter Model Catalogue (fetched & cached from OpenRouter API with ApexNova branding, Omni models & tier metadata)
  app.get('/api/openrouter/models', async (req, res) => {
    res.setHeader('Cache-Control', 'private, max-age=120');
    try {
      const authUser = req.headers.authorization
        ? await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null)
        : null;
      const founderUnlocked = isVerifiedFounderCodeRequest({
        cookie: req.headers.cookie,
        founderTokenHeader:
          typeof req.headers['x-apex-founder-token'] === 'string'
            ? req.headers['x-apex-founder-token']
            : undefined,
      });
      const isOwner = Boolean((authUser?.email && isOwnerAdminEmail(authUser.email)) || founderUnlocked);
      const force = req.query.refresh === '1' || req.query.refresh === 'true';
      const catalog = await fetchLiveOpenRouterCatalog(force);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const capability =
        typeof req.query.capability === 'string' ? req.query.capability.trim().toLowerCase() : '';

      const omniEntries = APEXNOVA_OMNI_OPENROUTER_MODELS.filter(
        (m) => isOwner || m.id !== 'apexnova/max-2'
      );
      const combined = [...omniEntries, ...catalog.models];

      let models = combined.map((m) => {
        const branded = brandApexNovaOpenRouterName(m.id, m.name);
        const minTier = classifyOpenRouterModelMinTier(m);
        const isOwnerOnly = m.id === 'apexnova/max-2';
        const isOmni = m.id === 'apexnova/max' || m.id === 'apexnova/max-2';
        const supportsWebSearch = isOmni || /:online\b|sonar|perplexity|search/i.test(m.id);
        return {
          id: m.id,
          provider: 'openrouter' as const,
          label: branded.label,
          shortLabel: branded.shortLabel,
          tagline: isOmni
            ? isOwnerOnly
              ? 'Founder-Only · All 474 Models OP Omni'
              : 'Sovereign Max · All 474 Models Auto-Switch'
            : `${m.providerSlug} · ${m.isFree ? 'Free tier' : `${minTier.toUpperCase()} tier`}`,
          description: m.description,
          available: true,
          supportsStreaming: true,
          supportsSearch: supportsWebSearch,
          supportsWebSearch,
          supportsVision: m.supportsVision,
          supportsTools: m.supportsTools,
          supportsReasoning: m.supportsReasoning,
          supportsImageGen: m.supportsImageGen,
          contextLength: m.contextLength,
          promptPricePerMillion: m.promptPricePerMillion ?? null,
          completionPricePerMillion: m.completionPricePerMillion ?? null,
          isFreeTier: m.isFree,
          minTier,
          ownerOnly: isOwnerOnly ? true : undefined,
          earlyAccess: isOmni ? true : undefined,
          category: isOmni
            ? ('pinnacle' as const)
            : m.supportsReasoning
            ? ('reasoning' as const)
            : ('flagship' as const),
          speedLabel: isOwnerOnly
            ? 'OVERPOWERED'
            : m.id === 'apexnova/max'
            ? 'OMNI'
            : m.isFree
            ? 'FREE'
            : m.supportsReasoning
            ? 'REASON'
            : 'FAST',
        };
      });

      if (q) {
        models = models.filter(
          (m) =>
            m.id.toLowerCase().includes(q) ||
            m.label.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q) ||
            m.tagline.toLowerCase().includes(q)
        );
      }
      if (capability === 'vision') {
        models = models.filter((m) => m.supportsVision);
      } else if (capability === 'tools') {
        models = models.filter((m) => m.supportsTools);
      } else if (capability === 'reasoning') {
        models = models.filter((m) => m.supportsReasoning);
      } else if (capability === 'web_search' || capability === 'search') {
        models = models.filter((m) => m.supportsWebSearch);
      } else if (capability === 'pinnacle') {
        models = models.filter((m) => m.category === 'pinnacle' || m.minTier === 'sovereign' || m.minTier === 'ultra');
      } else if (capability === 'free') {
        models = models.filter((m) => m.isFreeTier);
      } else if (capability === 'coding') {
        models = models.filter(
          (m) =>
            m.id === 'apexnova/max' ||
            m.id === 'apexnova/max-2' ||
            /code|coder|sonnet|gpt-4o|gpt-5|deepseek|qwen|claude/i.test(`${m.id} ${m.label} ${m.description}`)
        );
      } else if (capability === 'fast') {
        models = models.filter(
          (m) =>
            m.id === 'apexnova/max' ||
            m.id === 'apexnova/max-2' ||
            m.id === 'openrouter/auto' ||
            /flash|mini|haiku|instant|fast|8b|scout|llama/i.test(`${m.id} ${m.label}`)
        );
      }

      return res.json({
        ok: true,
        source: catalog.source === 'live_openrouter_api' ? 'live' : 'fallback',
        fetchedAt: catalog.fetchedAt,
        totalAvailable: catalog.models.length,
        models: models.slice(0, 120),
      });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to load OpenRouter model catalogue right now.',
        models: openRouterProvider.getModels(),
      });
    }
  });

  // Pre-warm ApexNova Turbo upstream TLS/API connection (zero inference tokens)
  app.post('/api/ai/warmup', warmupLimiter, async (_req, res) => {
    const result = await warmUpTurboConnection();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ...result });
  });

  // Encrypted Per-User API Key Vault (remembers user's OpenRouter, Gemini & OpenAI keys across logout/re-login & devices)
  app.get('/api/user/api-keys', billingLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Sign in required to access your encrypted API key vault.' });
    }
    try {
      const keys = getUserApiKeysFromVault(authUser.uid);
      return res.json({
        ok: true,
        openrouterKey: keys.openrouterKey,
        geminiKey: keys.geminiKey,
        openaiKey: keys.openaiKey,
        updatedAt: keys.updatedAt,
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not load saved API keys.',
      });
    }
  });

  app.put('/api/user/api-keys', billingLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Sign in required to save API keys to your vault.' });
    }
    try {
      const body = (req.body || {}) as {
        openrouterKey?: string | null;
        geminiKey?: string | null;
        openaiKey?: string | null;
      };
      const saved = saveUserApiKeysToVault(authUser.uid, {
        ...(body.openrouterKey !== undefined ? { openrouterKey: body.openrouterKey } : {}),
        ...(body.geminiKey !== undefined ? { geminiKey: body.geminiKey } : {}),
        ...(body.openaiKey !== undefined ? { openaiKey: body.openaiKey } : {}),
      });
      return res.json({ ok: true, ...saved });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid API key payload.',
      });
    }
  });

  app.delete('/api/user/api-keys/:provider', billingLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Sign in required to remove saved API keys.' });
    }
    const provider = String(req.params.provider || '').toLowerCase();
    if (provider !== 'openrouter' && provider !== 'gemini' && provider !== 'openai' && provider !== 'all') {
      return res.status(400).json({ ok: false, error: 'Invalid provider. Use openrouter, gemini, openai, or all.' });
    }
    try {
      const result = deleteUserApiKeyFromVault(authUser.uid, provider);
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not remove saved API key.',
      });
    }
  });

  // Aggregate non-PII server performance & latency diagnostics
  app.get('/api/perf/metrics', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const metrics = getServerPerfMetrics();
    const identity = await verifyBearerIdentity(req).catch(() => null);
    if (identity?.isOwnerAdmin) {
      return res.json(metrics);
    }
    const { lastUpstreamError: _last, recentUpstreamErrors: _recent, ...publicMetrics } = metrics;
    return res.json(publicMetrics);
  });

  // Safe Wikimedia/Wikipedia Web Image Enrichment (zero SSRF, strict upload.wikimedia.org allowlist)
  app.post('/api/ai/web-images', mediaLimiter, async (req, res) => {
    try {
      const rawQueries = Array.isArray(req.body?.queries) ? req.body.queries : [];
      const queries = rawQueries
        .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length >= 2)
        .map((q: string) => q.trim().slice(0, 80))
        .slice(0, 6);
      if (queries.length === 0) {
        return res.json({ images: [] });
      }
      const maxPerQuery =
        typeof req.body?.maxPerQuery === 'number'
          ? Math.min(2, Math.max(1, Math.floor(req.body.maxPerQuery)))
          : 1;
      const maxTotal =
        typeof req.body?.maxTotal === 'number'
          ? Math.min(6, Math.max(1, Math.floor(req.body.maxTotal)))
          : 4;
      const images = await searchWebImagesForQueries(queries, maxPerQuery, maxTotal);
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.json({ images });
    } catch {
      return res.json({ images: [] });
    }
  });

  // File Upload & Analysis Parser (PDF, DOCX, TXT, CSV, XLSX, Images)
  app.post('/api/ai/upload', mediaLimiter, upload.array('files', 5), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        return res.status(400).json({ error: 'No files were uploaded.' });
      }
      const parsed: AttachmentPayload[] = [];
      for (const file of files) {
        const result = await parseUploadedFile({
          originalname: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          buffer: file.buffer,
        });
        parsed.push(result);
      }
      return res.json({ attachments: parsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse uploaded file.';
      return res.status(400).json({ error: msg });
    }
  });

  // Guest Mode Quota Status (issues/verifies signed HttpOnly guest session cookie or authenticated Firebase UID)
  // Tracks separate daily guest quotas per provider (OpenRouter, Gemini, OpenAI) and never exposes owner credentials to guests.
  app.get('/api/guest/status', guestChatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const authIdentity = await verifyBearerIdentity(req).catch(() => null);
      const founderCodeUnlocked = isVerifiedFounderCodeRequest({
        cookie: req.headers.cookie,
        founderTokenHeader:
          typeof req.headers['x-apex-founder-token'] === 'string'
            ? req.headers['x-apex-founder-token']
            : undefined,
      });
      const isFounder = Boolean(authIdentity?.isOwnerAdmin || founderCodeUnlocked);
      const openrouterGuestConfigured = isGuestOpenRouterConfigured();
      const geminiGuestConfigured = isGuestGeminiConfigured();
      const openaiGuestConfigured = isGuestOpenAIConfigured();
      if (isFounder) {
        return res.status(200).json({
          ok: true,
          primaryProvider: 'openrouter',
          limit: DAILY_GUEST_LIMIT,
          used: 0,
          remaining: DAILY_GUEST_LIMIT,
          openrouterGuestConfigured,
          geminiGuestConfigured,
          guestConfigured: openrouterGuestConfigured || geminiGuestConfigured,
          openaiGuestConfigured,
          ownerOpenRouterConfigured: Boolean(getOwnerOpenRouterApiKey()),
          ownerSecondaryOpenRouterConfigured: isOwnerSecondaryOpenRouterConfigured(),
          founderCodeConfigured: isFounderCodeConfigured(),
          founderCodeCanClaim: canClaimStandaloneFounderCode(),
          founderCodeUnlocked,
          identityType: 'user',
          isFounder: true,
        });
      }
      const actor = resolveOrIssueGuestActor(req, res, authIdentity?.uid ?? null);
      const openrouterQuota = guestQuotaManager.getStatus(buildProviderActorKey(actor.actorKey, 'openrouter'));
      const geminiQuota = guestQuotaManager.getStatus(buildProviderActorKey(actor.actorKey, 'gemini'));
      const openaiQuota = guestQuotaManager.getStatus(buildProviderActorKey(actor.actorKey, 'openai'));
      const primaryQuota = openrouterGuestConfigured ? openrouterQuota : geminiQuota;
      return res.status(200).json({
        ok: true,
        primaryProvider: 'openrouter',
        limit: primaryQuota.limit,
        used: primaryQuota.used,
        remaining: primaryQuota.remaining,
        dateKey: primaryQuota.dateKey,
        resetsAt: primaryQuota.resetsAt,
        providerQuotas: {
          openrouter: {
            limit: openrouterQuota.limit,
            used: openrouterQuota.used,
            remaining: openrouterQuota.remaining,
            resetsAt: openrouterQuota.resetsAt,
          },
          gemini: {
            limit: geminiQuota.limit,
            used: geminiQuota.used,
            remaining: geminiQuota.remaining,
            resetsAt: geminiQuota.resetsAt,
          },
          openai: {
            limit: openaiQuota.limit,
            used: openaiQuota.used,
            remaining: openaiQuota.remaining,
            resetsAt: openaiQuota.resetsAt,
          },
        },
        openrouterGuestConfigured,
        geminiGuestConfigured,
        guestConfigured: openrouterGuestConfigured || geminiGuestConfigured,
        openaiGuestConfigured,
        founderCodeConfigured: isFounderCodeConfigured(),
        founderCodeCanClaim: canClaimStandaloneFounderCode(),
        founderCodeUnlocked: false,
        identityType: actor.identityType,
        isFounder: false,
      });
    } catch {
      // Fail closed if the server-side quota store is unavailable
      return res.status(503).json({
        ok: false,
        code: 'GUEST_QUOTA_UNAVAILABLE',
        error:
          'ApexNova AI is temporarily verifying service availability. Please try again in a moment.',
        limit: DAILY_GUEST_LIMIT,
        used: DAILY_GUEST_LIMIT,
        remaining: 0,
        openrouterGuestConfigured: false,
        geminiGuestConfigured: false,
        guestConfigured: false,
        openaiGuestConfigured: false,
      });
    }
  });

  // Streaming AI Chat (SSE) — OpenRouter-first central routing with strict Owner vs Guest isolation,
  // separate per-provider daily guest quotas (OpenRouter / Gemini / OpenAI), zero silent provider switching,
  // concurrency lock, request-size limits, and strict rejection of personal BYOK keys on guest routes.
  const handleGuestChatStream = async (req: express.Request, res: express.Response) => {
    // Defense-in-depth: personal API keys must NEVER be sent to ApexNova's guest endpoints
    if (
      typeof req.headers['x-goog-api-key'] === 'string' ||
      typeof req.headers['x-gemini-api-key'] === 'string' ||
      typeof req.headers['x-user-api-key'] === 'string' ||
      typeof req.headers['x-user-gemini-key'] === 'string' ||
      typeof req.headers['x-user-openai-key'] === 'string' ||
      typeof req.headers['x-openai-api-key'] === 'string' ||
      typeof req.headers['x-user-openrouter-key'] === 'string' ||
      typeof req.headers['x-openrouter-api-key'] === 'string'
    ) {
      return res.status(400).json({
        error: 'Personal API keys must never be sent to ApexNova’s guest endpoints.',
        code: 'PERSONAL_KEY_FORBIDDEN_ON_BACKEND',
      });
    }

    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        error: 'Cross-origin guest request blocked.',
        code: 'INVALID_ORIGIN',
      });
    }

    const body = req.body ?? {};
    // Resolve authenticated user identity or Founder Code session so Owner uses private Owner key and bypasses guest caps
    const authIdentity = await verifyBearerIdentity(req).catch(() => null);
    const founderCodeUnlocked = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    const isFounder = Boolean(authIdentity?.isOwnerAdmin || founderCodeUnlocked);

    if (!isFounder) {
      const payloadCheck = validateGuestChatPayload(body);
      if (!payloadCheck.ok) {
        return res.status(payloadCheck.status).json({
          error: payloadCheck.error,
          code: payloadCheck.code,
        });
      }
    }

    const message = typeof body.message === 'string' ? body.message : '';
    const attachments = Array.isArray(body.attachments)
      ? isFounder
        ? (body.attachments as AttachmentPayload[]).slice(0, 5)
        : (body.attachments as AttachmentPayload[]).slice(0, MAX_GUEST_ATTACHMENTS)
      : [];

    if (!message.trim() && attachments.length === 0) {
      return res.status(400).json({ error: 'Message or attachment is required.' });
    }

    const mode: AIModeId = VALID_MODES.has(body.mode) ? body.mode : 'instant';
    const rawPreferredProvider =
      typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';
    const preferredProvider: AIProviderId | undefined =
      rawPreferredProvider === 'openrouter'
        ? 'openrouter'
        : rawPreferredProvider === 'openai'
          ? 'openai'
          : rawPreferredProvider === 'apexnova' || rawPreferredProvider === 'gemini'
            ? 'apexnova'
            : undefined;

    const defaultModelForRequest =
      preferredProvider === 'openai'
        ? 'gpt-4o-mini'
        : preferredProvider === 'apexnova'
          ? 'apexnova-turbo'
          : (isFounder ? Boolean(getOwnerOpenRouterApiKey()) : isGuestOpenRouterConfigured())
            ? 'openrouter/auto'
            : 'apexnova-turbo';

    let model =
      typeof body.model === 'string' && body.model.trim()
        ? body.model.trim()
        : defaultModelForRequest;
    if (model === 'apexnova-max') model = 'apexnova/max';
    if (model === 'apexnova-max-2') model = 'apexnova/max-2';

    // Strict server-side enforcement for verified Founder/Co-Owner exclusive ApexNova Max 2:
    if (model === 'apexnova/max-2') {
      const verifiedOwnerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
      if (verifiedOwnerEmail) {
        if (isOwnerTwoFactorEnabled(verifiedOwnerEmail)) {
          const twoFactorToken =
            typeof req.headers['x-apex-2fa-token'] === 'string'
              ? req.headers['x-apex-2fa-token']
              : undefined;
          if (!verifyOwnerTwoFactorSessionToken(twoFactorToken, verifiedOwnerEmail)) {
            return res.status(403).json({
              error: 'Complete Owner 2-Step Verification to unlock ApexNova Max 2 for this session.',
              code: 'TWO_FACTOR_REQUIRED',
            });
          }
        }
      } else if (!founderCodeUnlocked) {
        model = 'openrouter/auto';
      }
    }

    const provider = resolveProviderForModel(model, preferredProvider);

    // Strict provider readiness checks — NEVER silently switch providers and NEVER fall back to owner OpenRouter key for guests
    if (provider.id === 'openrouter') {
      const openrouterReady = isFounder
        ? Boolean(getOwnerOpenRouterApiKey())
        : isGuestOpenRouterConfigured();
      if (!openrouterReady) {
        return res.status(503).json({
          error: isFounder
            ? 'Owner OpenRouter API key is not configured in server secrets yet.'
            : 'OpenRouter Guest Mode is currently unavailable. Connect your own OpenRouter API key (BYOK) or switch to Gemini or OpenAI.',
          code: isFounder ? 'OWNER_OPENROUTER_UNAVAILABLE' : 'OPENROUTER_GUEST_UNAVAILABLE',
          provider: 'openrouter',
        });
      }
    } else if (provider.id === 'openai') {
      const openaiReady = isFounder
        ? Boolean(process.env.OPENAI_API_KEY?.trim())
        : isGuestOpenAIConfigured();
      if (!openaiReady) {
        return res.status(503).json({
          error: isFounder
            ? 'Owner OpenAI API key is not configured in server secrets yet.'
            : 'OpenAI Guest Mode is currently unavailable. Connect your own OpenAI API key (BYOK) or switch to OpenRouter or Gemini.',
          code: isFounder ? 'FOUNDER_OPENAI_UNAVAILABLE' : 'OPENAI_BYOK_REQUIRED',
          provider: 'openai',
        });
      }
    } else if (!isGuestGeminiConfigured()) {
      return res.status(503).json({
        error:
          'Gemini Guest Mode is currently unavailable. Connect your own Gemini API key (BYOK) or switch to OpenRouter or OpenAI.',
        code: 'GUEST_SERVICE_UNAVAILABLE',
        provider: 'apexnova',
      });
    }

    // For non-owner callers, enforce separate per-provider server-side daily guest quota & atomic concurrency lock
    const quotaProviderKey: 'openrouter' | 'gemini' | 'openai' =
      provider.id === 'openrouter' ? 'openrouter' : provider.id === 'openai' ? 'openai' : 'gemini';
    let reservationId: string | null = null;
    if (!isFounder) {
      const actor = resolveOrIssueGuestActor(req, res, authIdentity?.uid ?? null);
      const scopedActorKey = buildProviderActorKey(actor.actorKey, quotaProviderKey);
      const reservation = guestQuotaManager.reserveQuestion(scopedActorKey);
      if (!reservation.ok) {
        const httpStatus = reservation.code === 'GUEST_QUOTA_UNAVAILABLE' ? 503 : 429;
        return res.status(httpStatus).json({
          error: reservation.error,
          code: reservation.code,
          provider: provider.id,
          limit: reservation.status?.limit ?? DAILY_GUEST_LIMIT,
          used: reservation.status?.used ?? DAILY_GUEST_LIMIT,
          remaining: reservation.status?.remaining ?? 0,
          resetsAt: reservation.status?.resetsAt,
        });
      }
      reservationId = reservation.reservationId;
    }

    const personality: AIPersonality = VALID_PERSONALITIES.has(body.personality)
      ? body.personality
      : 'balanced';
    const responseLength: ResponseLength = VALID_LENGTHS.has(body.responseLength)
      ? body.responseLength
      : 'balanced';
    const responseStyle: ResponseStyleId | undefined = VALID_RESPONSE_STYLES.has(body.responseStyle)
      ? body.responseStyle
      : undefined;
    const preferredLanguage =
      typeof body.preferredLanguage === 'string' && body.preferredLanguage.trim()
        ? body.preferredLanguage.trim().slice(0, 40)
        : 'auto';

    const performanceMode: PerformanceMode = VALID_PERF_MODES.has(body.performanceMode)
      ? body.performanceMode
      : 'balanced';

    const isTurboInstant =
      performanceMode === 'quick' || (model === 'apexnova-turbo' && mode === 'instant');
    const maxHistory = Math.min(
      MAX_GUEST_HISTORY_ITEMS,
      isTurboInstant ? 6 : performanceMode === 'deep' ? 10 : 10
    );
    const maxMemories = isTurboInstant ? 8 : 20;

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const slicedHistory = rawHistory.length > maxHistory ? rawHistory.slice(-maxHistory) : rawHistory;
    const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (let i = 0; i < slicedHistory.length; i++) {
      const h = slicedHistory[i];
      if (
        typeof h === 'object' &&
        h !== null &&
        ((h as { role?: string }).role === 'user' || (h as { role?: string }).role === 'assistant') &&
        typeof (h as { content?: unknown }).content === 'string'
      ) {
        history.push({ role: h.role, content: h.content.slice(0, 4000) });
      }
    }

    const rawMemories = Array.isArray(body.memories) ? body.memories : [];
    const memories: string[] = [];
    for (let i = 0; i < rawMemories.length && memories.length < maxMemories; i++) {
      if (typeof rawMemories[i] === 'string' && rawMemories[i].trim()) {
        memories.push(rawMemories[i].slice(0, 300));
      }
    }

    req.socket?.setNoDelay(true);
    res.socket?.setNoDelay(true);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const abortController = new AbortController();
    let committedQuota: ReturnType<typeof guestQuotaManager.commitReservation> = null;
    let settledReservation = false;

    const commitOnce = () => {
      if (settledReservation || !reservationId) return committedQuota;
      settledReservation = true;
      try {
        committedQuota = guestQuotaManager.commitReservation(reservationId);
      } catch {
        guestQuotaManager.releaseReservation(reservationId);
      }
      return committedQuota;
    };

    const releaseIfUncommitted = () => {
      if (settledReservation || !reservationId) return;
      settledReservation = true;
      guestQuotaManager.releaseReservation(reservationId);
    };

    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
        releaseIfUncommitted();
      }
    });

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const providerLabel =
      provider.getStatus().name ||
      (provider.id === 'openrouter' ? 'OpenRouter' : provider.id === 'openai' ? 'OpenAI' : 'Google Gemini');

    const sanitizeGuestStreamError = (rawMessage: string): string => {
      const cleaned = sanitizeOpenRouterErrorMessage(
        rawMessage
          .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
          .replace(/AQ\.[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
          .replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
      );
      const lower = cleaned.toLowerCase();
      if (lower.includes('does not accept image attachments')) {
        return cleaned;
      }
      if (
        lower.includes('402') ||
        lower.includes('insufficient credits') ||
        lower.includes('billing') ||
        lower.includes('credit')
      ) {
        return isFounder
          ? `${providerLabel} reported insufficient credits on your private key. Top up credits, pick a free model, or switch providers.`
          : `${providerLabel} Guest Mode has temporarily run out of shared credits. Connect your own API key (BYOK), choose a free model, or switch providers.`;
      }
      if (
        lower.includes('429') ||
        lower.includes('quota') ||
        lower.includes('resource_exhausted') ||
        lower.includes('rate limit')
      ) {
        return isFounder
          ? `${providerLabel} temporarily hit a rate limit. Wait a few seconds and retry, or switch models.`
          : `${providerLabel} Guest Mode is temporarily rate-limited. Wait a moment to retry, connect your own API key (BYOK), or switch providers.`;
      }
      if (
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid') ||
        lower.includes('incorrect api key') ||
        lower.includes('401') ||
        lower.includes('403') ||
        lower.includes('authentication failed') ||
        lower.includes('verify the server credentials') ||
        lower.includes('not configured')
      ) {
        return isFounder
          ? `${providerLabel} rejected the configured server credentials. Check your server secret configuration and retry.`
          : `${providerLabel} Guest Mode is temporarily unavailable. Connect your own API key (BYOK) or switch providers.`;
      }
      if (
        lower.includes('503') ||
        lower.includes('capacity spike') ||
        lower.includes('unavailable') ||
        lower.includes('overloaded') ||
        lower.includes('too long to respond') ||
        lower.includes('timeout')
      ) {
        return isFounder
          ? `${providerLabel} servers are experiencing high demand right now. Tap Retry or choose another model.`
          : `${providerLabel} is briefly busy right now. This question was not counted against your daily allowance — tap Retry or switch models.`;
      }
      return isFounder
        ? `${providerLabel} could not complete your request right now. Tap Retry or choose another model.`
        : `${providerLabel} Guest Mode could not complete your request right now. This question was not counted against your daily allowance — retry, switch providers, or connect your own API key.`;
    };

    let receivedText = false;

    const routingDecision = routeTaskToOptimalModel({
      message,
      mode,
      performanceMode,
      requestedModel: model,
      preferredProvider: provider.id === 'apexnova' ? 'gemini' : provider.id,
      isOwner: isFounder,
      webSearchEnabled: Boolean(body.webSearchEnabled),
      hasAttachments: attachments.length > 0,
    });
    sendEvent('routing', routingDecision);

    try {
      await provider.streamChat(
        {
          model,
          mode,
          performanceMode,
          message,
          history,
          attachments,
          webSearchEnabled: Boolean(body.webSearchEnabled),
          personality,
          responseLength,
          responseStyle,
          preferredLanguage,
          toneMirroring: body.toneMirroring !== false,
          companionName: typeof body.companionName === 'string' ? body.companionName.slice(0, 48) : undefined,
          userPreferredName:
            typeof body.userPreferredName === 'string' ? body.userPreferredName.trim().slice(0, 48) : undefined,
          personaBackstory:
            typeof body.personaBackstory === 'string' ? body.personaBackstory.slice(0, 400) : undefined,
          customInstructions: typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 4000) : '',
          projectInstructions: typeof body.projectInstructions === 'string' ? body.projectInstructions.slice(0, 6000) : '',
          memories,
          avoidanceLessons: Array.isArray(body.avoidanceLessons)
            ? body.avoidanceLessons
                .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
                .slice(0, 6)
                .map((x: string) => x.trim().slice(0, 220))
            : undefined,
          isFounder,
          credentialMode: isFounder ? 'owner' : 'guest',
          signal: abortController.signal,
        },
        {
          onDelta: (text) => {
            if (text && !receivedText) {
              receivedText = true;
              const updated = commitOnce();
              if (updated) {
                sendEvent('quota', {
                  provider: provider.id,
                  limit: updated.limit,
                  used: updated.used,
                  remaining: updated.remaining,
                  resetsAt: updated.resetsAt,
                });
              }
            }
            sendEvent('delta', { text });
          },
          onStatus: (step) => sendEvent('status', step),
          onThinking: (note) => sendEvent('thinking', { note }),
          onSources: (sources) => sendEvent('sources', { sources }),
          onDone: (meta) => {
            if (!receivedText) {
              releaseIfUncommitted();
              sendEvent('error', {
                message: `${providerLabel} returned an empty response. This question was not counted against your daily allowance — please try again.`,
                provider: provider.id,
              });
              if (!res.writableEnded) res.end();
              return;
            }
            const quotaPayload = committedQuota
              ? {
                  provider: provider.id,
                  limit: committedQuota.limit,
                  used: committedQuota.used,
                  remaining: committedQuota.remaining,
                  resetsAt: committedQuota.resetsAt,
                }
              : undefined;
            sendEvent('done', {
              ...meta,
              provider: provider.id,
              credentialMode: isFounder ? 'owner' : 'guest',
              guestQuota: quotaPayload,
            });
            if (!res.writableEnded) res.end();
          },
          onError: (err) => {
            releaseIfUncommitted();
            sendEvent('error', {
              message: sanitizeGuestStreamError(err.message),
              provider: provider.id,
            });
            if (!res.writableEnded) res.end();
          },
        }
      );
    } catch (err) {
      releaseIfUncommitted();
      const rawMsg =
        err instanceof Error ? err.message : 'Unexpected server error while streaming response.';
      sendEvent('error', {
        message: sanitizeGuestStreamError(rawMsg),
        provider: provider.id,
      });
      if (!res.writableEnded) res.end();
    } finally {
      if (!receivedText) {
        releaseIfUncommitted();
      }
    }
  };

  app.post('/api/guest/chat/stream', guestChatLimiter, handleGuestChatStream);
  app.post('/api/ai/chat/stream', chatLimiter, guestChatLimiter, handleGuestChatStream);

  // Dedicated Backend-Authorized Owner-Only OpenRouter Streaming Route
  // Strictly verifies Owner identity (Firebase Admin/Owner email OR signed Founder session) — NEVER accessible to guests.
  app.post('/api/ai/owner/openrouter/chat/stream', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        error: 'Cross-origin request blocked.',
        code: 'INVALID_ORIGIN',
      });
    }
    const verifiedOwnerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization).catch(() => null);
    const founderCodeUnlocked = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    if (!verifiedOwnerEmail && !founderCodeUnlocked) {
      return res.status(403).json({
        error: 'Owner authorization is required to access private Owner OpenRouter mode.',
        code: 'OWNER_AUTH_REQUIRED',
      });
    }
    if (!getOwnerOpenRouterApiKey()) {
      return res.status(503).json({
        error: 'Owner OpenRouter API key is not configured on the server.',
        code: 'OWNER_OPENROUTER_UNAVAILABLE',
      });
    }

    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message : '';
    const attachments = Array.isArray(body.attachments)
      ? (body.attachments as AttachmentPayload[]).slice(0, 5)
      : [];
    if (!message.trim() && attachments.length === 0) {
      return res.status(400).json({ error: 'Message or attachment is required.' });
    }

    const mode: AIModeId = VALID_MODES.has(body.mode) ? body.mode : 'instant';
    const model =
      typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'openrouter/auto';
    const performanceMode: PerformanceMode = VALID_PERF_MODES.has(body.performanceMode)
      ? body.performanceMode
      : 'balanced';
    const personality: AIPersonality = VALID_PERSONALITIES.has(body.personality)
      ? body.personality
      : 'balanced';
    const responseLength: ResponseLength = VALID_LENGTHS.has(body.responseLength)
      ? body.responseLength
      : 'balanced';
    const responseStyle: ResponseStyleId | undefined = VALID_RESPONSE_STYLES.has(body.responseStyle)
      ? body.responseStyle
      : undefined;
    const preferredLanguage =
      typeof body.preferredLanguage === 'string' && body.preferredLanguage.trim()
        ? body.preferredLanguage.trim().slice(0, 40)
        : 'auto';

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-16) : [];
    const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const h of rawHistory) {
      if (
        typeof h === 'object' &&
        h !== null &&
        ((h as { role?: string }).role === 'user' || (h as { role?: string }).role === 'assistant') &&
        typeof (h as { content?: unknown }).content === 'string'
      ) {
        history.push({ role: h.role, content: h.content.slice(0, 4000) });
      }
    }
    const memories = Array.isArray(body.memories)
      ? body.memories
          .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 20)
          .map((x: string) => x.slice(0, 300))
      : [];

    req.socket?.setNoDelay(true);
    res.socket?.setNoDelay(true);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });
    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const routingDecision = routeTaskToOptimalModel({
      message,
      mode,
      performanceMode,
      requestedModel: model,
      preferredProvider: 'openrouter',
      isOwner: true,
      webSearchEnabled: Boolean(body.webSearchEnabled),
      hasAttachments: attachments.length > 0,
    });
    sendEvent('routing', routingDecision);

    try {
      await openRouterProvider.streamChat(
        {
          model,
          mode,
          performanceMode,
          message,
          history,
          attachments,
          webSearchEnabled: Boolean(body.webSearchEnabled),
          personality,
          responseLength,
          responseStyle,
          preferredLanguage,
          toneMirroring: body.toneMirroring !== false,
          companionName: typeof body.companionName === 'string' ? body.companionName.slice(0, 48) : undefined,
          userPreferredName:
            typeof body.userPreferredName === 'string' ? body.userPreferredName.trim().slice(0, 48) : undefined,
          personaBackstory:
            typeof body.personaBackstory === 'string' ? body.personaBackstory.slice(0, 400) : undefined,
          customInstructions: typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 4000) : '',
          projectInstructions: typeof body.projectInstructions === 'string' ? body.projectInstructions.slice(0, 6000) : '',
          memories,
          isFounder: true,
          credentialMode: 'owner',
          signal: abortController.signal,
        },
        {
          onDelta: (text) => sendEvent('delta', { text }),
          onStatus: (step) => sendEvent('status', step),
          onThinking: (note) => sendEvent('thinking', { note }),
          onSources: (sources) => sendEvent('sources', { sources }),
          onDone: (meta) => {
            sendEvent('done', { ...meta, provider: 'openrouter', credentialMode: 'owner' });
            if (!res.writableEnded) res.end();
          },
          onError: (err) => {
            sendEvent('error', {
              message: sanitizeOpenRouterErrorMessage(err.message),
              provider: 'openrouter',
            });
            if (!res.writableEnded) res.end();
          },
        }
      );
    } catch (err) {
      sendEvent('error', {
        message: sanitizeOpenRouterErrorMessage(
          err instanceof Error ? err.message : 'Owner OpenRouter stream failed.'
        ),
        provider: 'openrouter',
      });
      if (!res.writableEnded) res.end();
    }
  });

  // Server-side BYOK OpenRouter Key Validation & Streaming (ephemeral per-request, zero storage/logging/fallback)
  app.post('/api/ai/byok/openrouter/validate', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        ok: false,
        valid: false,
        code: 'INVALID_ORIGIN',
        error: 'Cross-origin request blocked.',
      });
    }
    return validatePersonalOpenRouterKeyOnServer(req, res);
  });

  app.post('/api/ai/byok/openrouter/chat/stream', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        code: 'INVALID_ORIGIN',
        error: 'Cross-origin request blocked.',
      });
    }
    return streamPersonalOpenRouterChatOnServer(req, res);
  });

  // Server-side BYOK Gemini Key Validation — strictly ephemeral per-request @google/genai client,
  // never logs or stores the key and NEVER falls back to server GEMINI_API_KEY.
  app.post('/api/ai/byok/validate', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        valid: false,
        code: 'INVALID_ORIGIN',
        message: 'Cross-origin request blocked.',
      });
    }
    const rawHeaderKey = req.headers['x-user-gemini-key'];
    const userKey = typeof rawHeaderKey === 'string' ? rawHeaderKey.trim() : '';
    if (!userKey) {
      return res.status(400).json({
        valid: false,
        code: 'EMPTY_KEY',
        message: 'Please paste your Gemini API key before validating.',
      });
    }
    try {
      const result = await validatePersonalKeyOnServer(userKey);
      return res.status(result.valid ? 200 : 400).json(result);
    } catch (err) {
      const safeMsg = sanitizePersonalGeminiError(
        err instanceof Error ? err.message : 'Unable to validate Gemini API key right now.',
        userKey
      );
      return res.status(502).json({
        valid: false,
        code: 'UPSTREAM_ERROR',
        message: safeMsg || 'Unable to validate Gemini API key right now.',
      });
    }
  });

  // Server-side BYOK OpenAI Key Validation & Streaming (ephemeral per-request, zero storage/logging/fallback)
  app.post('/api/ai/byok/openai/validate', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({ ok: false, code: 'INVALID_ORIGIN', error: 'Cross-origin request blocked.' });
    }
    return validatePersonalOpenAIKeyOnServer(req, res);
  });

  app.post('/api/ai/byok/openai/chat/stream', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({ code: 'INVALID_ORIGIN', error: 'Cross-origin request blocked.' });
    }
    return streamPersonalOpenAIChatOnServer(req, res);
  });

  // Server-side BYOK Gemini Streaming Chat (SSE) — strictly ephemeral per-request @google/genai client,
  // never logs or stores the key and NEVER falls back to server GEMINI_API_KEY or guest quota.
  app.post('/api/ai/byok/chat/stream', chatLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        error: 'Cross-origin request blocked.',
        code: 'INVALID_ORIGIN',
      });
    }
    const rawHeaderKey = req.headers['x-user-gemini-key'];
    const userKey = typeof rawHeaderKey === 'string' ? rawHeaderKey.trim() : '';
    if (!userKey) {
      return res.status(400).json({
        error: 'Your personal Gemini API key is not set. Add your key in Settings to continue.',
        code: 'EMPTY_KEY',
      });
    }

    const body = (req.body ?? {}) as Partial<ByokStreamChatPayload>;
    const message = typeof body.message === 'string' ? body.message : '';
    const attachments = Array.isArray(body.attachments) ? body.attachments : [];
    if (!message.trim() && attachments.length === 0) {
      return res.status(400).json({
        error: 'Please enter a message or attach a file.',
        code: 'INVALID_PAYLOAD',
      });
    }

    res.socket?.setNoDelay(true);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await streamPersonalKeyChatOnServer(
        userKey,
        {
          preferredModel: typeof body.preferredModel === 'string' ? body.preferredModel : undefined,
          model: typeof body.model === 'string' ? body.model : undefined,
          mode: body.mode,
          performanceMode: body.performanceMode,
          message,
          history: Array.isArray(body.history) ? body.history : [],
          attachments,
          webSearchEnabled: Boolean(body.webSearchEnabled),
          personality: body.personality,
          responseLength: body.responseLength,
          responseStyle: body.responseStyle,
          preferredLanguage: typeof body.preferredLanguage === 'string' ? body.preferredLanguage : undefined,
          companionName: typeof body.companionName === 'string' ? body.companionName : undefined,
          userPreferredName: typeof body.userPreferredName === 'string' ? body.userPreferredName : undefined,
          personaBackstory: typeof body.personaBackstory === 'string' ? body.personaBackstory : undefined,
          customInstructions: typeof body.customInstructions === 'string' ? body.customInstructions : '',
          projectInstructions: typeof body.projectInstructions === 'string' ? body.projectInstructions : undefined,
          memories: Array.isArray(body.memories) ? body.memories : [],
          avoidanceLessons: Array.isArray(body.avoidanceLessons) ? body.avoidanceLessons : [],
        },
        {
          onStatus: (step) => sendEvent('status', step),
          onDelta: (delta) => sendEvent('delta', { delta }),
          onSources: (sources) => sendEvent('sources', { sources }),
          onDone: (meta) => {
            sendEvent('done', meta);
            if (!res.writableEnded) res.end();
          },
          onError: (errMsg, code) => {
            sendEvent('error', {
              message: sanitizePersonalGeminiError(errMsg, userKey),
              code,
            });
            if (!res.writableEnded) res.end();
          },
        },
        abortController.signal
      );
    } catch (err) {
      const safeMsg = sanitizePersonalGeminiError(
        err instanceof Error ? err.message : 'Unexpected error while streaming with your Gemini key.',
        userKey
      );
      sendEvent('error', { message: safeMsg, code: 'UPSTREAM_ERROR' });
      if (!res.writableEnded) res.end();
    }
  });

  // Real Server-Side Media Provider Capabilities (Image & Video — zero fabrication)
  app.get('/api/ai/media/capabilities', mediaLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(getMediaCapabilities());
  });

  // Real AI Image Generation (Google Gemini Image or OpenAI gpt-image-1; supports BYOK & variations)
  app.post('/api/ai/image/generate', mediaLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        ok: false,
        code: 'INVALID_ORIGIN',
        error: 'Cross-origin request blocked.',
      });
    }
    const body = (req.body ?? {}) as {
      prompt?: string;
      provider?: ImageProviderId;
      quality?: ImageQualityTier;
      aspectRatio?: ImageAspectRatio;
      style?: ImageStylePreset;
      sourceImageDataUrl?: string;
    };
    const userGeminiKey =
      typeof req.headers['x-user-gemini-key'] === 'string'
        ? req.headers['x-user-gemini-key'].trim()
        : undefined;
    const userOpenaiKey =
      typeof req.headers['x-user-openai-key'] === 'string'
        ? req.headers['x-user-openai-key'].trim()
        : undefined;

    const result = await generateRealImage({
      prompt: typeof body.prompt === 'string' ? body.prompt : '',
      provider: body.provider,
      quality: body.quality,
      aspectRatio: body.aspectRatio,
      style: body.style,
      sourceImageDataUrl:
        typeof body.sourceImageDataUrl === 'string' ? body.sourceImageDataUrl : undefined,
      userGeminiKey,
      userOpenaiKey,
    });
    if (!result.ok) {
      return res.status(result.status).json(result);
    }
    return res.json(result);
  });

  // Real AI Video Generation (Google Gemini Omni Flash via Interactions API; explicit cost consent required)
  app.post('/api/ai/video/generate', mediaLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        ok: false,
        code: 'INVALID_ORIGIN',
        error: 'Cross-origin request blocked.',
      });
    }
    const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
    const actor = resolveOrIssueGuestActor(req, res, authUser?.uid ?? null);
    const userGeminiKey =
      typeof req.headers['x-user-gemini-key'] === 'string'
        ? req.headers['x-user-gemini-key'].trim()
        : undefined;

    const body = (req.body ?? {}) as {
      prompt?: string;
      aspectRatio?: VideoAspectRatio;
      duration?: string;
      resolution?: VideoResolution;
      startFrameDataUrl?: string;
      confirmProviderCost?: boolean;
    };

    const result = await startRealVideoJob({
      prompt: typeof body.prompt === 'string' ? body.prompt : '',
      aspectRatio: body.aspectRatio,
      duration: typeof body.duration === 'string' ? body.duration : undefined,
      resolution: body.resolution,
      startFrameDataUrl:
        typeof body.startFrameDataUrl === 'string' ? body.startFrameDataUrl : undefined,
      confirmProviderCost: body.confirmProviderCost === true,
      userGeminiKey,
      ownerScope: actor.actorKey,
    });
    if (!result.ok) {
      return res.status(result.status).json(result);
    }
    return res.status(202).json(result);
  });

  // Real AI Video Job Status Polling (strict caller-scoped ownership)
  app.get('/api/ai/video/status/:jobId', mediaLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerUser(req.headers.authorization);
    const actor = resolveOrIssueGuestActor(req, res, authUser?.uid ?? null);
    const userGeminiKey =
      typeof req.headers['x-user-gemini-key'] === 'string'
        ? req.headers['x-user-gemini-key'].trim()
        : undefined;
    const jobId = String(req.params.jobId || '').trim();
    if (!jobId || jobId.length > 80) {
      return res.status(400).json({ ok: false, code: 'JOB_NOT_FOUND', error: 'Invalid video job ID.' });
    }
    const result = await pollRealVideoJob({
      jobId,
      ownerScope: actor.actorKey,
      userGeminiKey,
    });
    if (!result.ok) {
      return res.status(result.status).json(result);
    }
    return res.json(result);
  });

  // Real AI Video Production Plan (Scene-by-Scene Camera, Lighting, Audio & Reference Frame Prompts)
  app.post('/api/ai/video/production-plan', mediaLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({
        ok: false,
        code: 'INVALID_ORIGIN',
        error: 'Cross-origin request blocked.',
      });
    }
    const userGeminiKey =
      typeof req.headers['x-user-gemini-key'] === 'string'
        ? req.headers['x-user-gemini-key'].trim()
        : undefined;
    const body = (req.body ?? {}) as {
      prompt?: string;
      aspectRatio?: VideoAspectRatio;
      sceneCount?: number;
      visualStyle?: string;
    };
    const result = await generateVideoProductionPlan({
      prompt: typeof body.prompt === 'string' ? body.prompt : '',
      aspectRatio: body.aspectRatio,
      sceneCount: typeof body.sceneCount === 'number' ? body.sceneCount : undefined,
      visualStyle: typeof body.visualStyle === 'string' ? body.visualStyle : undefined,
      userGeminiKey,
    });
    if (!result.ok) {
      return res.status(result.status).json(result);
    }
    return res.json(result);
  });

  // Intelligent Multi-Model Routing Preview & Matrix Transparency
  app.get('/api/ai/routing-preview', (req, res) => {
    const prompt = typeof req.query.prompt === 'string' ? req.query.prompt : '';
    const mode =
      typeof req.query.mode === 'string' && VALID_MODES.has(req.query.mode as AIModeId)
        ? (req.query.mode as AIModeId)
        : undefined;
    const performanceMode =
      typeof req.query.performanceMode === 'string' &&
      VALID_PERF_MODES.has(req.query.performanceMode as PerformanceMode)
        ? (req.query.performanceMode as PerformanceMode)
        : 'balanced';
    const preferredProvider =
      req.query.provider === 'openai' || req.query.provider === 'gemini'
        ? req.query.provider
        : 'auto';

    if (prompt.trim()) {
      const decision = routeTaskToOptimalModel({
        message: prompt,
        mode,
        performanceMode,
        preferredProvider,
        webSearchEnabled: req.query.webSearch === 'true',
        hasAttachments: req.query.hasAttachments === 'true',
      });
      return res.json({ ok: true, decision });
    }
    return res.json({
      ok: true,
      matrix: getRoutingMatrixSummary(),
    });
  });

  app.post('/api/ai/routing-preview', (req, res) => {
    const body = (req.body ?? {}) as {
      message?: string;
      mode?: AIModeId;
      performanceMode?: PerformanceMode;
      requestedModel?: string;
      preferredProvider?: 'gemini' | 'openai' | 'auto';
      webSearchEnabled?: boolean;
      hasAttachments?: boolean;
      hasPersonalGeminiKey?: boolean;
      hasPersonalOpenAIKey?: boolean;
    };
    const decision = routeTaskToOptimalModel({
      message: typeof body.message === 'string' ? body.message : '',
      mode: body.mode && VALID_MODES.has(body.mode) ? body.mode : undefined,
      performanceMode:
        body.performanceMode && VALID_PERF_MODES.has(body.performanceMode)
          ? body.performanceMode
          : 'balanced',
      requestedModel: typeof body.requestedModel === 'string' ? body.requestedModel : undefined,
      preferredProvider: body.preferredProvider,
      webSearchEnabled: Boolean(body.webSearchEnabled),
      hasAttachments: Boolean(body.hasAttachments),
      hasPersonalGeminiKey: Boolean(body.hasPersonalGeminiKey),
      hasPersonalOpenAIKey: Boolean(body.hasPersonalOpenAIKey),
    });
    return res.json({ ok: true, decision });
  });

  // Speech-to-Text Transcription (gemini-3.5-transcribe)
  app.post('/api/ai/transcribe', mediaLimiter, async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
      if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
        return res.status(400).json({ error: 'Audio payload is required.' });
      }
      const text = await geminiProvider.transcribeAudio(
        audioBase64,
        typeof mimeType === 'string' ? mimeType : 'audio/webm'
      );
      return res.json({ text });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Text-to-Speech Synthesis (gemini-3.8-flash-lite-tts via v1beta)
  app.post('/api/ai/tts', mediaLimiter, async (req, res) => {
    try {
      const { text, voiceName, voiceStyle } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }
      const validVoices: VoiceName[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
      const voice: VoiceName = validVoices.includes(voiceName) ? voiceName : 'Kore';
      const validStyles = ['warm', 'crisp', 'energetic', 'calm', 'formal'] as const;
      const style = validStyles.includes(voiceStyle) ? voiceStyle : 'warm';
      const { audioBase64, mimeType } = await geminiProvider.synthesizeSpeech(text, voice, style);
      return res.json({ audioBase64, mimeType });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Speech synthesis failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Vector Visual, Artwork & Photo Match Studio (Fast free-tier visual creation)
  app.post('/api/ai/generate-vector', mediaLimiter, async (req, res) => {
    try {
      const { prompt, aspectRatio, style } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 3) {
        return res.status(400).json({ error: 'Please provide a descriptive visual prompt.' });
      }
      const cleanPrompt = prompt.trim();
      const ratio = ['1:1', '16:9', '4:3', '3:4'].includes(aspectRatio) ? aspectRatio : '16:9';
      const styleStr = typeof style === 'string' && style.trim() ? style.trim() : 'Modern editorial vector';

      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' && req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;

      // Run AI visual artwork + optional real photo lookup in parallel (bounded so photo lookup never stalls artwork)
      const [result, photoMatches] = await Promise.all([
        geminiProvider.generateVectorVisual(cleanPrompt, ratio, styleStr, userGeminiKey),
        Promise.race([
          searchWebImagesForQueries([cleanPrompt], 2, 2).catch(() => []),
          new Promise<never[]>((resolve) => setTimeout(() => resolve([]), 3500)),
        ]),
      ]);

      const photoPick = Array.isArray(photoMatches)
        ? photoMatches.find((m) => m && typeof m.imageUrl === 'string' && m.imageUrl.startsWith('https://'))
        : undefined;

      return res.json({
        ...result,
        aspectRatio: ratio,
        ...(photoPick
          ? {
              realPhotoUrl: `/api/media/proxy-image?url=${encodeURIComponent(photoPick.imageUrl)}`,
              realPhotoCredit: photoPick.source || 'Wikimedia',
            }
          : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Visual generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Vision-Guided Image Editing & Restyling
  app.post('/api/ai/visual/edit', mediaLimiter, async (req, res) => {
    try {
      const { imageBase64, mimeType, instruction, style } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        return res.status(400).json({ error: 'Please upload an image to edit or restyle.' });
      }
      if (typeof instruction !== 'string' || instruction.trim().length < 2) {
        return res.status(400).json({ error: 'Please describe how you want to edit the image.' });
      }
      const result = await geminiProvider.editVisualWithImage({
        imageBase64,
        mimeType: typeof mimeType === 'string' ? mimeType : 'image/png',
        instruction: instruction.trim(),
        style: typeof style === 'string' ? style : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image editing failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // SSRF-Hardened CORS Image Proxy for Cinema Video Canvas Rendering (prevents canvas tainting, SSRF pivots & SVG XSS)
  const ALLOWED_PROXY_IMAGE_MIMES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'image/avif',
  ]);

  const validateProxyImageTarget = async (rawUrl: string): Promise<URL> => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw Object.assign(new Error('Malformed URL.'), { status: 400 });
    }
    if (parsed.protocol !== 'https:') {
      throw Object.assign(new Error('Only HTTPS image URLs are allowed.'), { status: 400 });
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.includes(':')
    ) {
      throw Object.assign(new Error('Blocked host.'), { status: 403 });
    }
    const resolved = await dns.promises.lookup(host, { all: true }).catch(() => null);
    if (!resolved || resolved.length === 0) {
      throw Object.assign(new Error('Could not resolve host.'), { status: 502 });
    }
    for (const addr of resolved) {
      if (isPrivateOrReservedIp(addr.address)) {
        throw Object.assign(new Error('Blocked host resolving to a private IP address.'), { status: 403 });
      }
    }
    return parsed;
  };

  app.get('/api/media/proxy-image', mediaLimiter, async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl || rawUrl.length > 1500) {
        return res.status(400).send('Invalid image URL.');
      }

      let currentUrl = await validateProxyImageTarget(rawUrl);
      let upstream: globalThis.Response | null = null;

      // Manually follow at most 3 redirects, re-validating host + DNS on every hop (blocks open-redirect SSRF)
      for (let hop = 0; hop <= 3; hop += 1) {
        const candidate = await fetch(currentUrl.toString(), {
          headers: {
            'User-Agent': 'APEXNOVA-AI/2.0 (https://apexnova.ai; support@apexnova.ai)',
            Accept: 'image/webp,image/jpeg,image/png,image/gif,image/avif',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(6500),
        });
        if (candidate.status >= 300 && candidate.status < 400) {
          const location = candidate.headers.get('location');
          if (!location || hop === 3) {
            return res.status(502).send('Too many image redirects.');
          }
          const nextUrl = new URL(location, currentUrl).toString();
          currentUrl = await validateProxyImageTarget(nextUrl);
          continue;
        }
        upstream = candidate;
        break;
      }

      if (!upstream || !upstream.ok) {
        return res.status(502).send('Upstream image unavailable.');
      }
      const rawContentType = (upstream.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
      if (!ALLOWED_PROXY_IMAGE_MIMES.has(rawContentType)) {
        return res.status(415).send('Only safe raster images (PNG, JPEG, WebP, GIF, AVIF) are allowed.');
      }
      const contentLen = Number(upstream.headers.get('content-length') || 0);
      if (contentLen > 6 * 1024 * 1024) {
        return res.status(413).send('Image too large.');
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > 6 * 1024 * 1024 || arrayBuf.byteLength < 64) {
        return res.status(413).send('Image size out of bounds.');
      }

      res.setHeader('Content-Type', rawContentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      return res.send(Buffer.from(arrayBuf));
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 403 || status === 415) {
        return res.status(status).send(err instanceof Error ? err.message : 'Blocked image request.');
      }
      return res.status(502).send('Could not fetch image.');
    }
  });

  // Motion Video & Image-to-Video Storyboard Director (with real scene photography + custom AI SVG art)
  app.post('/api/ai/video/storyboard', mediaLimiter, async (req, res) => {
    try {
      const { prompt, aspectRatio, durationSec, imageBase64, imageMimeType, visualMode } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 3) {
        return res.status(400).json({ error: 'Please describe the video or animation you want to create.' });
      }
      const ratio = ['16:9', '9:16', '1:1'].includes(aspectRatio) ? aspectRatio : '16:9';
      const hasSourceImage = typeof imageBase64 === 'string' && imageBase64.trim().length > 20;
      const mode: 'hybrid' | 'photo' | 'illustrated' =
        visualMode === 'illustrated' || visualMode === 'photo' ? visualMode : 'hybrid';

      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' && req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;

      const result = await geminiProvider.generateVideoStoryboard({
        prompt: prompt.trim(),
        aspectRatio: ratio,
        durationSec: typeof durationSec === 'number' ? durationSec : 8,
        hasSourceImage,
        imageBase64: typeof imageBase64 === 'string' ? imageBase64 : undefined,
        imageMimeType: typeof imageMimeType === 'string' ? imageMimeType : undefined,
        visualMode: mode,
        apiKeyOverride: userGeminiKey,
      });

      // Enrich each scene with matching real high-res photography (bounded to 4s so slow lookups never stall video)
      if (!hasSourceImage && mode !== 'illustrated' && result.scenes.length > 0) {
        try {
          const usedUrls = new Set<string>();
          await Promise.race([
            Promise.all(
              result.scenes.map(async (scene) => {
                const q = (scene.visualQuery || scene.headline || prompt).trim();
                if (q.length < 2) return;
                const matches = await searchWebImagesForQueries([q], 3, 3).catch(() => []);
                const pick = matches.find(
                  (m) => m.imageUrl && m.imageUrl.startsWith('https://') && !usedUrls.has(m.imageUrl)
                );
                if (pick) {
                  usedUrls.add(pick.imageUrl);
                  scene.imageUrl = `/api/media/proxy-image?url=${encodeURIComponent(pick.imageUrl)}`;
                  scene.imageCredit = pick.source || 'Wikimedia';
                }
              })
            ),
            new Promise<void>((resolve) => setTimeout(resolve, 4000)),
          ]);
        } catch {
          // Graceful fallback: custom prompt-accurate sceneSvg renders every scene cleanly
        }
      }

      if (result.qualityCheck) {
        result.qualityCheck.matchedPhotoScenes = result.scenes.filter((s) => Boolean(s.imageUrl)).length;
      }

      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // AI Music & Soundtrack Composer
  app.post('/api/ai/music/compose', mediaLimiter, async (req, res) => {
    try {
      const { prompt, genre, durationSec, imageBase64, imageMimeType } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 2) {
        return res.status(400).json({ error: 'Please describe the music mood, genre, or instruments.' });
      }
      const result = await geminiProvider.composeMusicTrack({
        prompt: prompt.trim(),
        genre: typeof genre === 'string' ? genre : 'Cinematic Synthwave',
        durationSec: typeof durationSec === 'number' ? durationSec : 20,
        imageBase64: typeof imageBase64 === 'string' ? imageBase64 : undefined,
        imageMimeType: typeof imageMimeType === 'string' ? imageMimeType : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Music composition failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Studio-Grade AI Song Generator (Google Lyria 3 Pro / Clip — vocals, lyrics & MP3 audio)
  // Licensing is strictly verified server-side: non-Sovereign users receive Personal Use Only;
  // only verified Sovereign Max subscribers or the Founder/Owner receive commercial rights.
  app.post('/api/ai/music/song', mediaLimiter, async (req, res) => {
    try {
      const {
        prompt,
        title,
        genre,
        mood,
        bpm,
        instrumental,
        customLyrics,
        mode,
        imageBase64,
        imageMimeType,
      } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 2) {
        return res.status(400).json({ error: 'Please describe the song style, theme, or instruments you want.' });
      }

      // Server-side commercial entitlement verification (never trust client-supplied tier)
      const authIdentity = await verifyBearerIdentity(req).catch(() => null);
      const founderCodeUnlocked = isVerifiedFounderCodeRequest({
        cookie: req.headers.cookie,
        founderTokenHeader:
          typeof req.headers['x-apex-founder-token'] === 'string'
            ? req.headers['x-apex-founder-token']
            : undefined,
      });
      const verifiedPlayEntitlement = authIdentity?.uid
        ? getVerifiedPlayEntitlement(authIdentity.uid)
        : null;
      const effectiveSub = getEffectiveUserSubscription({
        uid: authIdentity?.uid,
        email: authIdentity?.email,
        playEntitlement: verifiedPlayEntitlement,
      });
      const commercialAllowed = Boolean(
        authIdentity?.isOwnerAdmin ||
          founderCodeUnlocked ||
          (effectiveSub.isActive &&
            (effectiveSub.tier === 'sovereign' || effectiveSub.tier === 'founder'))
      );

      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;

      const song = await geminiProvider.generateLyriaSong({
        prompt: prompt.trim(),
        title: typeof title === 'string' ? title : undefined,
        genre: typeof genre === 'string' ? genre : 'Pop',
        mood: typeof mood === 'string' ? mood : 'Uplifting',
        bpm: typeof bpm === 'number' ? bpm : 118,
        instrumental: Boolean(instrumental),
        customLyrics: typeof customLyrics === 'string' ? customLyrics : undefined,
        mode: mode === 'clip' ? 'clip' : 'pro',
        imageBase64: typeof imageBase64 === 'string' ? imageBase64 : undefined,
        imageMimeType: typeof imageMimeType === 'string' ? imageMimeType : undefined,
        apiKeyOverride: userGeminiKey,
        commercialAllowed,
      });

      return res.json(song);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI song generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Nano Banana 3: Editable Layered SVGs, Transparent PNGs & 2K/4K Upscaling
  app.post('/api/ai/nano-banana-3', mediaLimiter, async (req, res) => {
    try {
      const { prompt, mode, aspectRatio, imageSize, sourceImageBase64, sourceImageMimeType } = req.body ?? {};
      const cleanMode =
        mode === 'transparent_png' || mode === 'upscale' ? mode : 'svg_layering';
      if (cleanMode !== 'upscale' && (typeof prompt !== 'string' || prompt.trim().length < 2)) {
        return res.status(400).json({ error: 'Describe the artwork or visual you want to generate.' });
      }
      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const result = await geminiProvider.generateNanoBanana3Visual({
        prompt: typeof prompt === 'string' ? prompt : '',
        mode: cleanMode,
        aspectRatio: typeof aspectRatio === 'string' ? aspectRatio : '1:1',
        imageSize: imageSize === '4K' ? '4K' : imageSize === '2K' ? '2K' : '1K',
        sourceImageBase64: typeof sourceImageBase64 === 'string' ? sourceImageBase64 : undefined,
        sourceImageMimeType: typeof sourceImageMimeType === 'string' ? sourceImageMimeType : undefined,
        apiKeyOverride: userGeminiKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Nano Banana 3 generation failed.',
      });
    }
  });

  // Gemini Decisions API (gemini-decision-1 calibrated zero-output-token scoring & ranking)
  app.post('/api/ai/decide', chatLimiter, async (req, res) => {
    try {
      const { input, questions } = req.body ?? {};
      if (typeof input !== 'string' || input.trim().length < 2) {
        return res.status(400).json({ error: 'Input text to evaluate is required.' });
      }
      if (!questions || typeof questions !== 'object' || Object.keys(questions).length === 0) {
        return res.status(400).json({ error: 'At least one structured decision question is required.' });
      }
      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const result = await geminiProvider.runDecisionScoring({
        input: input.trim().slice(0, 12_000),
        questions,
        apiKeyOverride: userGeminiKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Decision evaluation failed.',
      });
    }
  });

  // Semantic Embeddings (gemini-embedding-2)
  app.post('/api/ai/embed', chatLimiter, async (req, res) => {
    try {
      const texts = Array.isArray(req.body?.texts)
        ? req.body.texts.filter((t: unknown): t is string => typeof t === 'string')
        : [];
      if (texts.length === 0) {
        return res.status(400).json({ error: 'Provide an array of texts to embed.' });
      }
      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const result = await geminiProvider.embedTexts({
        texts,
        apiKeyOverride: userGeminiKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Embedding generation failed.',
      });
    }
  });

  // Genie 4 Playable World Ephemeral Token (NEVER sends GEMINI_API_KEY to browser)
  app.post('/api/ai/genie/token', mediaLimiter, async (req, res) => {
    try {
      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const result = await geminiProvider.createGenieWorldToken({
        apiKeyOverride: userGeminiKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to start Genie 4 live world session.',
      });
    }
  });

  // Deep Research Agent (deep-research-preview-04-2026)
  app.post('/api/ai/deep-research', chatLimiter, async (req, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (query.length < 3) {
        return res.status(400).json({ error: 'Enter a research topic (minimum 3 characters).' });
      }
      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const result = await geminiProvider.startDeepResearch({
        query,
        apiKeyOverride: userGeminiKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Deep Research agent could not be started.',
      });
    }
  });

  app.get('/api/ai/deep-research/:id', chatLimiter, async (req, res) => {
    try {
      const interactionId = String(req.params.id || '').trim();
      if (!interactionId) {
        return res.status(400).json({ error: 'Research interaction ID is required.' });
      }
      const userGeminiKey =
        typeof req.headers['x-user-gemini-key'] === 'string' &&
        req.headers['x-user-gemini-key'].trim().length >= 10
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const result = await geminiProvider.getDeepResearchStatus({
        interactionId,
        apiKeyOverride: userGeminiKey,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to check Deep Research status.',
      });
    }
  });

  // Live Real-Time News Briefing (Google News RSS XML — zero fabricated headlines)
  app.get('/api/news/latest', mediaLimiter, async (req, res) => {
    try {
      const topicRaw = typeof req.query.topic === 'string' ? req.query.topic.trim().toLowerCase() : 'top';
      const queryParam = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const topicMap: Record<string, string> = {
        top: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en',
        technology: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en',
        world: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
        business: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en',
        science: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-US&gl=US&ceid=US:en',
        sports: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-US&gl=US&ceid=US:en',
      };
      const feedUrl = queryParam
        ? `https://news.google.com/rss/search?q=${encodeURIComponent(queryParam)}&hl=en-US&gl=US&ceid=US:en`
        : topicMap[topicRaw] || topicMap.top;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const rssRes = await fetch(feedUrl, {
          headers: { 'User-Agent': 'ApexNova-NewsReader/1.0' },
          signal: controller.signal,
        });
        if (!rssRes.ok) {
          return res.status(502).json({
            ok: false,
            error: `Live news feed temporarily returned HTTP ${rssRes.status}.`,
            articles: [],
          });
        }
        const xml = await rssRes.text();
        const decodeEntities = (s: string) =>
          s
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .trim();

        const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
        const articles = itemMatches.slice(0, 24).map((itemXml, idx) => {
          const titleRaw = (itemXml.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
          const linkRaw = (itemXml.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
          const pubDateRaw = (itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
          const sourceRaw = (itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || 'News Source';
          return {
            id: `news-${idx}-${Date.now()}`,
            title: decodeEntities(titleRaw),
            url: decodeEntities(linkRaw),
            publishedAt: decodeEntities(pubDateRaw),
            source: decodeEntities(sourceRaw),
            topic: queryParam ? `Search: ${queryParam}` : topicRaw,
          };
        }).filter((a) => a.title && a.url.startsWith('http'));

        res.setHeader('Cache-Control', 'public, max-age=120');
        return res.json({
          ok: true,
          source: 'Google News RSS (Live)',
          fetchedAt: new Date().toISOString(),
          topic: topicRaw,
          articles,
        });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      return res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach live news service right now.',
        articles: [],
      });
    }
  });

  // Interactive Presentation / Slide Deck Generator
  app.post('/api/ai/presentation', chatLimiter, async (req, res) => {
    try {
      const { topic, audience, slideCount } = req.body ?? {};
      if (typeof topic !== 'string' || topic.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a topic for your presentation deck.' });
      }
      const result = await geminiProvider.generatePresentationDeck({
        topic: topic.trim(),
        audience: typeof audience === 'string' ? audience : undefined,
        slideCount: typeof slideCount === 'number' ? slideCount : 7,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Presentation generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Executive & Research Report Generator
  app.post('/api/ai/report', chatLimiter, async (req, res) => {
    try {
      const { topic, reportType, useWebSearch } = req.body ?? {};
      if (typeof topic !== 'string' || topic.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a topic for your report.' });
      }
      const safeType = ['executive', 'market', 'technical', 'academic'].includes(reportType)
        ? reportType
        : 'executive';
      const result = await geminiProvider.generateExecutiveReport({
        topic: topic.trim(),
        reportType: safeType,
        useWebSearch: Boolean(useWebSearch),
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Report generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Google Maps Grounding Explorer
  app.post('/api/ai/maps', chatLimiter, async (req, res) => {
    try {
      const { query, latitude, longitude } = req.body ?? {};
      if (typeof query !== 'string' || query.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a place, route, or neighborhood query.' });
      }
      const result = await geminiProvider.searchGoogleMaps({
        query: query.trim(),
        latitude: typeof latitude === 'number' ? latitude : undefined,
        longitude: typeof longitude === 'number' ? longitude : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Maps lookup failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Spreadsheets Studio — Real Multi-Sheet Workbook Generator (.xlsx / .csv)
  app.post('/api/ai/spreadsheet', mediaLimiter, async (req, res) => {
    try {
      const { topic, sheetCount } = req.body ?? {};
      if (typeof topic !== 'string' || topic.trim().length < 3) {
        return res.status(400).json({ error: 'Please describe the spreadsheet you want to build.' });
      }
      const result = await geminiProvider.generateSpreadsheetWorkbook({
        topic: topic.trim(),
        sheetCount: typeof sheetCount === 'number' ? sheetCount : 2,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Spreadsheet generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Documents Studio — Rich Formatted Word/HTML/PDF Document Generator
  app.post('/api/ai/document', mediaLimiter, async (req, res) => {
    try {
      const { topic, docType, tone } = req.body ?? {};
      if (typeof topic !== 'string' || topic.trim().length < 3) {
        return res.status(400).json({ error: 'Please describe the document you want to draft.' });
      }
      const validDocTypes = ['proposal', 'resume', 'business_plan', 'study_guide', 'letter', 'spec'] as const;
      const safeType = validDocTypes.includes(docType) ? docType : 'proposal';
      const result = await geminiProvider.generateRichDocument({
        topic: topic.trim(),
        docType: safeType,
        tone: typeof tone === 'string' ? tone.slice(0, 120) : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document generation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // ===========================================================================
  // Owner 2-Step Verification (RFC 6238 TOTP + Backup Recovery Codes)
  // Strictly gated by RS256 Firebase ID Token for khamesravansh@gmail.com
  // ===========================================================================
  const twoFactorLimiter = createRateLimiter({
    windowMs: 5 * 60_000,
    maxRequests: 20,
    label: 'Owner 2-Step Verification',
  });

  app.get('/api/auth/2fa/status', twoFactorLimiter, async (req, res) => {
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
    if (!ownerEmail) {
      return res.status(401).json({ error: 'Verified Owner authentication is required.' });
    }
    const token =
      typeof req.headers['x-apex-2fa-token'] === 'string'
        ? req.headers['x-apex-2fa-token']
        : undefined;
    res.setHeader('Cache-Control', 'no-store');
    return res.json(getOwnerTwoFactorStatus(token, ownerEmail));
  });

  app.post('/api/auth/2fa/setup', twoFactorLimiter, async (req, res) => {
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
    if (!ownerEmail) {
      return res.status(401).json({ error: 'Verified Owner authentication is required.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json(beginOwnerTwoFactorSetup(ownerEmail));
  });

  app.post('/api/auth/2fa/enable', twoFactorLimiter, async (req, res) => {
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
    if (!ownerEmail) {
      return res.status(401).json({ error: 'Verified Owner authentication is required.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = confirmEnableOwnerTwoFactor(code, ownerEmail);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/auth/2fa/enable-pin', twoFactorLimiter, async (req, res) => {
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
    if (!ownerEmail) {
      return res.status(401).json({ error: 'Verified Owner authentication is required.' });
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    const result = enableOwnerTwoFactorPin(pin, ownerEmail);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/auth/2fa/verify', twoFactorLimiter, async (req, res) => {
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
    if (!ownerEmail) {
      return res.status(401).json({ error: 'Verified Owner authentication is required.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = verifyOwnerTwoFactorChallenge(code, ownerEmail);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.json(result);
  });

  app.post('/api/auth/2fa/disable', twoFactorLimiter, async (req, res) => {
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(req.headers.authorization);
    if (!ownerEmail) {
      return res.status(401).json({ error: 'Verified Owner authentication is required.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = disableOwnerTwoFactor(code, ownerEmail);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.json({ ok: true });
  });

  // Standalone Founder Code Unlock (reads FOUNDER_CODE / OWNER_2FA_PIN from process.env, or supports one-time scrypt-hashed first-run claim)
  app.get('/api/auth/founder-code/status', twoFactorLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const unlocked = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    return res.json({
      ok: true,
      configured: isFounderCodeConfigured(),
      canClaim: canClaimStandaloneFounderCode(),
      unlocked,
    });
  });

  app.post('/api/auth/founder-code/claim', twoFactorLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({ ok: false, error: 'Cross-origin request blocked.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = claimStandaloneFounderCode(code);
    if (!result.ok) {
      return res.status(result.statusCode).json({ ok: false, error: result.error, code: result.code });
    }
    attachFounderSessionCookie(
      isHttpsRequest(req),
      (name, value) => res.append(name, value),
      result.sessionToken
    );
    return res.json({
      ok: true,
      unlocked: true,
      claimed: true,
      sessionToken: result.sessionToken,
      expiresAt: result.expiresAt,
    });
  });

  app.post('/api/auth/founder-code/verify', twoFactorLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isValidCsrfOrigin(req, configuredOrigins)) {
      return res.status(403).json({ ok: false, error: 'Cross-origin request blocked.' });
    }
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const ipKey = req.ip || String(req.headers['x-forwarded-for'] || 'unknown');
    const result = verifyStandaloneFounderCode(code, ipKey);
    if (!result.ok) {
      return res.status(result.statusCode).json({ ok: false, error: result.error, code: result.code });
    }
    attachFounderSessionCookie(
      isHttpsRequest(req),
      (name, value) => res.append(name, value),
      result.sessionToken
    );
    return res.json({
      ok: true,
      unlocked: true,
      sessionToken: result.sessionToken,
      expiresAt: result.expiresAt,
    });
  });

  app.post('/api/auth/founder-code/logout', twoFactorLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    clearFounderSessionCookie(isHttpsRequest(req), (name, value) => res.append(name, value));
    return res.json({ ok: true, unlocked: false });
  });

  // Conversation Smart Titling
  app.post('/api/ai/title', chatLimiter, async (req, res) => {
    try {
      const { firstMessage } = req.body ?? {};
      if (typeof firstMessage !== 'string' || !firstMessage.trim()) {
        return res.json({ title: 'New Conversation' });
      }
      const title = await geminiProvider.generateConversationTitle(firstMessage);
      return res.json({ title });
    } catch {
      return res.json({ title: 'New Conversation' });
    }
  });

  // Privacy-Safe Long-Term Memory Extraction
  app.post('/api/ai/extract-memory', chatLimiter, async (req, res) => {
    try {
      const { userMessage, existingMemories } = req.body ?? {};
      if (typeof userMessage !== 'string' || userMessage.trim().length < 8) {
        return res.json({ memories: [] });
      }
      const existing = Array.isArray(existingMemories)
        ? existingMemories.filter((m: unknown): m is string => typeof m === 'string').slice(0, 40)
        : [];
      const memories = await geminiProvider.extractMemories(userMessage, existing);
      return res.json({ memories });
    } catch {
      return res.json({ memories: [] });
    }
  });

  // Calm Planner: Consent-Driven Workload & Energy Advisor ("Asks, Never Forces")
  app.post('/api/ai/planner/advise', chatLimiter, async (req, res) => {
    try {
      const { energy, date, tasks } = req.body ?? {};
      const validEnergy = energy === 'high' || energy === 'low' ? energy : 'medium';
      const dateStr =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : new Date().toISOString().slice(0, 10);
      const safeTasks = Array.isArray(tasks) ? tasks.slice(0, 30) : [];
      const advice = await geminiProvider.adviseCalmSchedule({
        energy: validEnergy,
        date: dateStr,
        tasks: safeTasks,
      });
      return res.json(advice);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze schedule right now.';
      return res.status(500).json({ error: msg });
    }
  });

  // Calm Planner: AI Natural-Language Day Builder
  app.post('/api/ai/planner/build', chatLimiter, async (req, res) => {
    try {
      const { text, date, energy } = req.body ?? {};
      if (typeof text !== 'string' || text.trim().length < 4) {
        return res.status(400).json({ error: 'Please describe what you want to accomplish today.' });
      }
      const validEnergy = energy === 'high' || energy === 'low' ? energy : 'medium';
      const dateStr =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : new Date().toISOString().slice(0, 10);
      const plan = await geminiProvider.buildCalmPlanFromText({
        text: text.trim(),
        date: dateStr,
        energy: validEnergy,
      });
      return res.json(plan);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to build schedule right now.';
      return res.status(500).json({ error: msg });
    }
  });

  // Smart Prompt Assistant
  app.post('/api/ai/prompt-assist', chatLimiter, async (req, res) => {
    try {
      const { prompt, action, mode } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 2) {
        return res.status(400).json({ error: 'Please type a prompt first so I can help improve it.' });
      }
      const validActions: PromptAssistAction[] = [
        'improve',
        'detailed',
        'simpler',
        'examples',
        'missing_info',
      ];
      const safeAction: PromptAssistAction = validActions.includes(action) ? action : 'improve';
      const safeMode: AIModeId = [
        'instant',
        'thinking',
        'research',
        'coding',
        'study',
        'creative',
        'data',
      ].includes(mode)
        ? mode
        : 'instant';

      const result = await geminiProvider.assistPrompt({
        prompt: prompt.trim(),
        action: safeAction,
        mode: safeMode,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not analyze prompt right now.';
      return res.status(500).json({ error: msg });
    }
  });

  // Interactive Learning Studio (Generate lesson & check practice answers)
  app.post('/api/ai/learn', chatLimiter, async (req, res) => {
    try {
      const { action } = req.body ?? {};
      const validLevels: LearningLevel[] = ['beginner', 'intermediate', 'advanced'];
      const level: LearningLevel = validLevels.includes(req.body?.level)
        ? req.body.level
        : 'beginner';

      if (action === 'check') {
        const { topic, question, userAnswer, rubric, sampleAnswer } = req.body ?? {};
        if (typeof question !== 'string' || typeof userAnswer !== 'string' || !userAnswer.trim()) {
          return res.status(400).json({ error: 'Please enter your answer before checking.' });
        }
        const checked = await geminiProvider.checkLearningAnswer({
          topic: typeof topic === 'string' ? topic : 'General Topic',
          level,
          question,
          userAnswer: userAnswer.trim(),
          rubric: typeof rubric === 'string' ? rubric : '',
          sampleAnswer: typeof sampleAnswer === 'string' ? sampleAnswer : '',
        });
        return res.json(checked);
      }

      const { topic, preferredLanguage } = req.body ?? {};
      if (typeof topic !== 'string' || topic.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a topic you would like to learn.' });
      }
      const lesson = await geminiProvider.generateInteractiveLesson({
        topic: topic.trim(),
        level,
        preferredLanguage: typeof preferredLanguage === 'string' ? preferredLanguage : 'auto',
      });
      return res.json(lesson);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load learning experience right now.';
      return res.status(500).json({ error: msg });
    }
  });

  // 5. ApexNova Studio — Multi-File AI Coding IDE Engine
  app.post('/api/ai/studio/code', chatLimiter, async (req, res) => {
    try {
      const { action, prompt, files, activeFilePath, consoleErrors, avoidanceLessons } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 2) {
        return res.status(400).json({ error: 'Please describe what to build, debug, or modify.' });
      }
      const validActions = new Set(['generate', 'edit', 'debug', 'refactor', 'tests', 'audit', 'explain']);
      const safeAction = validActions.has(action) ? action : 'edit';
      const result = await geminiProvider.runStudioCodeAssistant({
        action: safeAction,
        prompt: prompt.trim(),
        files: Array.isArray(files) ? files : [],
        activeFilePath: typeof activeFilePath === 'string' ? activeFilePath : undefined,
        consoleErrors: Array.isArray(consoleErrors) ? consoleErrors.map(String) : undefined,
        avoidanceLessons: Array.isArray(avoidanceLessons)
          ? avoidanceLessons
              .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
              .slice(0, 6)
              .map((x: string) => x.trim().slice(0, 220))
          : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ApexNova Studio request failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // 5a. ApexNova Studio — Real Isolated JS/TS Code Execution & Unit Test Sandbox
  app.post('/api/studio/execute', mediaLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { files, entryFile, timeoutMs } = (req.body ?? {}) as {
        files?: Array<{ path?: unknown; content?: unknown; language?: unknown }>;
        entryFile?: unknown;
        timeoutMs?: unknown;
      };
      if (!Array.isArray(files) || files.length === 0) {
        return res.status(400).json({
          ok: false,
          executed: false,
          error: 'At least one project file is required for sandbox execution.',
        });
      }
      const sanitizedFiles = files
        .filter((f) => f && typeof f.path === 'string' && typeof f.content === 'string')
        .map((f) => ({
          path: String(f.path),
          content: String(f.content),
          language: typeof f.language === 'string' ? f.language : undefined,
        }));
      const result = executeCodeInIsolatedSandbox({
        files: sanitizedFiles,
        entryFile: typeof entryFile === 'string' ? entryFile : undefined,
        timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sandbox execution failed.';
      return res.status(500).json({ ok: false, executed: false, error: msg });
    }
  });

  // 5b. ApexNova Studio — Export Multi-File Project as ZIP
  app.post('/api/export/studio-zip', mediaLimiter, (req, res) => {
    try {
      const { projectName, files } = req.body ?? {};
      if (!Array.isArray(files) || files.length === 0) {
        return res.status(400).json({ error: 'No Studio files to package.' });
      }
      const safeName =
        String(projectName || 'apexnova-studio-project')
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, '-')
          .slice(0, 60) || 'apexnova-studio-project';

      const { buffer, fileCount } = buildCustomFilesZipBuffer(safeName, files);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.zip"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('X-Export-File-Count', String(fileCount));
      res.setHeader('Cache-Control', 'no-store');
      return res.send(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to package Studio ZIP.';
      return res.status(500).json({ error: msg });
    }
  });

  // 4. ApexNova Research — Live Web-Grounded Dossier + Source Comparisons (4 Modes)
  app.post('/api/ai/research/report', chatLimiter, async (req, res) => {
    try {
      const { topic, depth, researchMode, preferredLanguage } = req.body ?? {};
      if (typeof topic !== 'string' || topic.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a research topic or question.' });
      }
      const validModes = new Set(['quick', 'detailed', 'academic', 'technical']);
      const safeMode =
        typeof researchMode === 'string' && validModes.has(researchMode)
          ? (researchMode as 'quick' | 'detailed' | 'academic' | 'technical')
          : depth === 'deep'
          ? 'detailed'
          : 'quick';
      const safeDepth = safeMode === 'quick' ? 'brief' : 'deep';
      const report = await geminiProvider.runDeepResearchReport({
        topic: topic.trim(),
        depth: safeDepth,
        researchMode: safeMode,
        preferredLanguage: typeof preferredLanguage === 'string' ? preferredLanguage : 'auto',
      });
      return res.json(report);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Research investigation failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // 5. APEXNOVA Intelligence Core 2.0 — Autonomous Multi-Agent Orchestrator
  app.post('/api/ai/agent/plan', chatLimiter, async (req, res) => {
    try {
      const { goal, projectContext, preferredLanguage } = req.body ?? {};
      if (typeof goal !== 'string' || goal.trim().length < 3 || goal.trim().length > 6000) {
        return res.status(400).json({ error: 'Please enter a clear goal (3–6,000 characters).' });
      }
      const plan = await planAutonomousGoal({
        goal: goal.trim(),
        projectContext: typeof projectContext === 'string' ? projectContext.slice(0, 3000) : undefined,
        preferredLanguage: typeof preferredLanguage === 'string' ? preferredLanguage.slice(0, 40) : 'auto',
      });
      return res.json(plan);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Autonomous planning failed.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/agent/execute', chatLimiter, async (req, res) => {
    try {
      const { goal, plan, projectContext, preferredLanguage, approved } = req.body ?? {};
      if (typeof goal !== 'string' || goal.trim().length < 3 || goal.trim().length > 6000) {
        return res.status(400).json({ error: 'Please enter a valid goal to execute.' });
      }
      if (!plan || typeof plan !== 'object' || !Array.isArray(plan.steps)) {
        return res.status(400).json({ error: 'A valid execution plan is required before running.' });
      }
      if (plan.requiresUserApproval && approved !== true) {
        return res.status(400).json({
          error: 'User approval is required before executing this autonomous workflow.',
        });
      }
      const result = await executeAutonomousGoal({
        goal: goal.trim(),
        plan,
        projectContext: typeof projectContext === 'string' ? projectContext.slice(0, 3000) : undefined,
        preferredLanguage: typeof preferredLanguage === 'string' ? preferredLanguage.slice(0, 40) : 'auto',
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Autonomous execution failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // 6. ApexNova Create — Creative Brainstorming Studio
  app.post('/api/ai/create/brainstorm', chatLimiter, async (req, res) => {
    try {
      const { category, prompt } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a creative brief or idea spark.' });
      }
      const result = await geminiProvider.generateCreativeBrainstorm({
        category: typeof category === 'string' ? category : 'General Creative',
        prompt: prompt.trim(),
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Creative brainstorming failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // 9. ApexNova Productivity — Brainstorming Boards, Checklists & Summaries
  app.post('/api/ai/productivity/assist', chatLimiter, async (req, res) => {
    try {
      const { kind, prompt } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter text or a goal.' });
      }
      const safeKind = kind === 'brainstorm' || kind === 'checklist' ? kind : 'summary';
      const result = await geminiProvider.generateProductivityAssist({
        kind: safeKind,
        prompt: prompt.trim(),
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Productivity assistant failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // Source code download is permanently disabled to protect APEXNOVA platform code
  app.get('/api/export/project-zip', mediaLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(403).json({
      error: 'Platform source code download is disabled.',
    });
  });

  // Standalone NovaTube Project ZIP download (preconfigured for https://novatube.ai.studio, zero secrets)
  app.get('/api/release/novatube-project.zip', mediaLimiter, (_req, res) => {
    try {
      const zipPath = path.resolve(__dirname, 'release', 'novatube-project.zip');
      if (!fs.existsSync(zipPath)) {
        const scriptPath = path.resolve(__dirname, 'scripts', 'build-novatube-project.mjs');
        if (fs.existsSync(scriptPath)) {
          execFileSync('node', [scriptPath], { cwd: __dirname, stdio: 'ignore' });
        }
      }
      if (!fs.existsSync(zipPath)) {
        return res.status(404).json({ error: 'Standalone novatube project archive is not built yet.' });
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="novatube-project.zip"');
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(zipPath);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to prepare novatube project download.',
      });
    }
  });

  // ===========================================================================
  // GitHub Sync (OAuth Popup Flow + Atomic Multi-File Commit/Push/Pull)
  // ===========================================================================
  app.get('/api/github/status', (req, res) => {
    const session = getGitHubSessionFromRequest(req);
    return res.json({
      configured: isGitHubOAuthConfigured(),
      connected: Boolean(session),
      user: session?.user ?? null,
      callbackUrls: getGitHubCallbackUrls(),
    });
  });

  app.get('/api/github/auth/url', mediaLimiter, (_req, res) => {
    try {
      if (!isGitHubOAuthConfigured()) {
        return res.status(503).json({
          error:
            'GitHub OAuth is not configured yet. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in your server environment secrets.',
          callbackUrls: getGitHubCallbackUrls(),
        });
      }
      const url = createGitHubAuthUrl();
      return res.json({ url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not build GitHub OAuth URL.';
      return res.status(500).json({ error: msg });
    }
  });

  const handleGitHubCallback = async (req: express.Request, res: express.Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';

    const renderPopupPage = (ok: boolean, message: string) => {
      const safeText = message.replace(/[<>&"']/g, '');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(ok ? 200 : 400).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>ApexNova AI — GitHub Sync</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #060913; color: #f4f7fc; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      .card { max-width: 420px; border: 1px solid #1e2b4a; background: #0b1224; border-radius: 16px; padding: 24px; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 13px; color: #9aa9c6; line-height: 1.5; margin: 0; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${ok ? 'GitHub Connected' : 'GitHub Connection Incomplete'}</h1>
      <p>${safeText}</p>
    </div>
    <script>
      (function() {
        var payload = ${JSON.stringify({
          type: ok ? 'APEXNOVA_GITHUB_AUTH_SUCCESS' : 'APEXNOVA_GITHUB_AUTH_ERROR',
          message: safeText,
        })};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          setTimeout(function() { window.close(); }, ${ok ? 350 : 2200});
        } else {
          setTimeout(function() { window.location.href = '/app'; }, 1200);
        }
      })();
    </script>
  </body>
</html>`);
    };

    if (errorParam) {
      return renderPopupPage(false, 'GitHub authorization was cancelled. You can close this window.');
    }
    if (!code || !state) {
      return renderPopupPage(false, 'Missing GitHub authorization parameters. Please try again.');
    }

    try {
      const { sid, user } = await completeGitHubOAuthCallback({ code, state });
      setGitHubSessionCookie(res, sid);
      return renderPopupPage(
        true,
        `Signed in as @${user.login}. Returning to ApexNova Studio...`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub sign-in failed.';
      return renderPopupPage(false, msg);
    }
  };

  app.get(['/auth/github/callback', '/auth/github/callback/'], handleGitHubCallback);

  app.post('/api/github/disconnect', (req, res) => {
    if (!verifyMutationCsrf(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    clearGitHubSession(req, res);
    return res.json({ ok: true });
  });

  app.get('/api/github/repos', mediaLimiter, async (req, res) => {
    const session = getGitHubSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Connect your GitHub account first.' });
    }
    try {
      const repos = await listUserRepos(session.accessToken);
      return res.json({ repos });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load GitHub repositories.';
      return res.status(500).json({ error: msg });
    }
  });

  app.get('/api/github/branches', mediaLimiter, async (req, res) => {
    const session = getGitHubSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Connect your GitHub account first.' });
    }
    const owner = typeof req.query.owner === 'string' ? req.query.owner : '';
    const repo = typeof req.query.repo === 'string' ? req.query.repo : '';
    if (!owner || !repo) {
      return res.status(400).json({ error: 'Owner and repository name are required.' });
    }
    try {
      const branches = await listRepoBranches(session.accessToken, owner, repo);
      return res.json({ branches });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load branches.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/github/repos/create', mediaLimiter, async (req, res) => {
    if (!verifyMutationCsrf(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const session = getGitHubSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Connect your GitHub account first.' });
    }
    try {
      const { name, description, isPrivate } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Repository name is required.' });
      }
      const repo = await createUserRepo(session.accessToken, {
        name: name.trim(),
        description: typeof description === 'string' ? description : undefined,
        isPrivate: Boolean(isPrivate),
      });
      return res.status(201).json({ repo });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create repository.';
      return res.status(400).json({ error: msg });
    }
  });

  app.post('/api/github/pull', mediaLimiter, async (req, res) => {
    if (!verifyMutationCsrf(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const session = getGitHubSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Connect your GitHub account first.' });
    }
    try {
      const { owner, repo, branch, basePath } = req.body ?? {};
      if (typeof owner !== 'string' || typeof repo !== 'string' || typeof branch !== 'string') {
        return res.status(400).json({ error: 'Owner, repository, and branch are required.' });
      }
      const files = await pullRepoFiles(session.accessToken, {
        owner,
        repo,
        branch,
        basePath: typeof basePath === 'string' ? basePath : undefined,
      });
      return res.json({ files });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not pull files from GitHub.';
      return res.status(400).json({ error: msg });
    }
  });

  app.post('/api/github/push', mediaLimiter, async (req, res) => {
    if (!verifyMutationCsrf(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const session = getGitHubSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Connect your GitHub account first.' });
    }
    try {
      const {
        owner,
        repo,
        branch,
        baseBranch,
        createNewBranch,
        basePath,
        commitMessage,
        files,
      } = req.body ?? {};
      if (typeof owner !== 'string' || typeof repo !== 'string' || typeof branch !== 'string') {
        return res.status(400).json({ error: 'Owner, repository, and branch are required.' });
      }
      const result = await pushFilesAtomicCommit(session.accessToken, {
        owner,
        repo,
        branch,
        baseBranch: typeof baseBranch === 'string' ? baseBranch : undefined,
        createNewBranch: Boolean(createNewBranch),
        basePath: typeof basePath === 'string' ? basePath : undefined,
        commitMessage: typeof commitMessage === 'string' ? commitMessage : 'Sync from ApexNova',
        files: Array.isArray(files) ? files : [],
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to push commit to GitHub.';
      return res.status(400).json({ error: msg });
    }
  });

  // Official Website Contact Form Submission (validated + rate-limited + spam-protected)
  app.post('/api/contact', contactLimiter, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = validateAndSaveInquiry(body);
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.status(201).json({
      ok: true,
      id: result.inquiry.id,
      createdAt: result.inquiry.createdAt,
    });
  });

  // Owner-only Contact Inquiry Inbox (RS256 Firebase ID token verified for khamesravansh@gmail.com)
  app.get('/api/contact/inquiries', async (req, res) => {
    const allowed = await verifyOwnerBearerToken(req.headers.authorization);
    if (!allowed) {
      return res.status(403).json({ error: 'Owner authentication required.' });
    }
    return res.json({ inquiries: listContactInquiries() });
  });

  app.patch('/api/contact/inquiries/:id', async (req, res) => {
    const allowed = await verifyOwnerBearerToken(req.headers.authorization);
    if (!allowed) {
      return res.status(403).json({ error: 'Owner authentication required.' });
    }
    const status = req.body?.status;
    if (status !== 'new' && status !== 'read' && status !== 'replied') {
      return res.status(400).json({ error: 'Invalid status value.' });
    }
    const updated = updateContactInquiryStatus(req.params.id, status);
    if (!updated) {
      return res.status(404).json({ error: 'Inquiry not found.' });
    }
    return res.json({ inquiry: updated });
  });

  app.delete('/api/contact/inquiries/:id', async (req, res) => {
    const allowed = await verifyOwnerBearerToken(req.headers.authorization);
    if (!allowed) {
      return res.status(403).json({ error: 'Owner authentication required.' });
    }
    const removed = deleteContactInquiry(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Inquiry not found.' });
    }
    return res.json({ ok: true });
  });

  // ─── APEX COUNCIL: 3-Mind Live Debate & Consensus Engine (SSE) ───
  app.post('/api/ai/council', chatLimiter, async (req, res) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (rawPrompt.length < 3 || rawPrompt.length > 4000) {
      return res.status(400).json({ error: 'Please enter a topic or question between 3 and 4,000 characters.' });
    }
    const preset = typeof req.body?.preset === 'string' ? req.body.preset.trim().slice(0, 60) : 'Decision Room';
    const preferredLanguage =
      typeof req.body?.preferredLanguage === 'string'
        ? req.body.preferredLanguage.trim().slice(0, 40)
        : 'auto';

    const rawAdvisors = Array.isArray(req.body?.advisors) ? req.body.advisors : undefined;
    const validIds = new Set(['architect', 'skeptic', 'visionary']);
    const advisors = rawAdvisors
      ? rawAdvisors
          .filter(
            (a: unknown): a is { id: 'architect' | 'skeptic' | 'visionary'; name: string; role: string } =>
              Boolean(a && typeof a === 'object' && validIds.has(String((a as { id?: unknown }).id)))
          )
          .map((a: { id: 'architect' | 'skeptic' | 'visionary'; name?: unknown; role?: unknown }) => ({
            id: a.id,
            name: typeof a.name === 'string' ? a.name.trim().slice(0, 40) : '',
            role: typeof a.role === 'string' ? a.role.trim().slice(0, 60) : '',
          }))
      : undefined;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const emit = (ev: Record<string, unknown>) => {
      if (res.writableEnded || controller.signal.aborted) return;
      res.write(`event: ${String(ev.type || 'message')}\ndata: ${JSON.stringify(ev)}\n\n`);
    };

    try {
      await runApexCouncilStream(
        { prompt: rawPrompt, preset, advisors, preferredLanguage },
        (ev) => emit(ev as unknown as Record<string, unknown>),
        controller.signal
      );
    } catch (err) {
      emit({
        type: 'error',
        message: err instanceof Error ? err.message : 'Apex Council session interrupted.',
      });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  // ─── Copy Conversation Summary (Notion & Slack Markdown) ───
  app.post('/api/ai/summarize-chat', chatLimiter, async (req, res) => {
    try {
      const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const cleanedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
      for (const m of rawMessages.slice(-30)) {
        if (!m || typeof m !== 'object') continue;
        const role = (m as { role?: unknown }).role;
        const content = (m as { content?: unknown }).content;
        if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) {
          cleanedMessages.push({ role, content: content.trim().slice(0, 2000) });
        }
      }
      if (cleanedMessages.length === 0) {
        return res.status(400).json({ error: 'At least one message is required to summarize.' });
      }
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : 'ApexNova AI Chat';
      const preferredLanguage =
        typeof req.body?.preferredLanguage === 'string'
          ? req.body.preferredLanguage.trim().slice(0, 40)
          : 'auto';

      const markdown = await generateConversationSummaryMarkdown({
        title,
        messages: cleanedMessages,
        preferredLanguage,
      });
      return res.json({ markdown });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not summarize conversation.';
      return res.status(500).json({ error: msg });
    }
  });

  // ─── APEX TRUTH SHIELD: Live Claim-by-Claim Fact Verification & 1-Click Auto-Fix ───
  app.post('/api/ai/truth-shield', chatLimiter, async (req, res) => {
    try {
      const answer = typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';
      if (answer.length < 12 || answer.length > 16000) {
        return res
          .status(400)
          .json({ error: 'Please provide an AI answer between 12 and 16,000 characters to verify.' });
      }
      const question =
        typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 1500) : '';
      const preferredLanguage =
        typeof req.body?.preferredLanguage === 'string'
          ? req.body.preferredLanguage.trim().slice(0, 40)
          : 'auto';

      const report = await runTruthShieldAudit({
        question,
        answer,
        preferredLanguage,
      });
      return res.json(report);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'APEX Truth Shield could not complete verification.';
      return res.status(500).json({ error: msg });
    }
  });

  // ─── Google Play Mandatory AI Content Safety Report Endpoint (Zero-PII Aggregate Counter) ───
  const safetyReportCounts: Record<string, number> = {
    inaccurate: 0,
    harmful: 0,
    offensive: 0,
    privacy: 0,
    other: 0,
  };
  const VALID_SAFETY_CATEGORIES = new Set(Object.keys(safetyReportCounts));

  app.post('/api/safety/report', contactLimiter, (req, res) => {
    const rawCategory =
      typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : '';
    if (!VALID_SAFETY_CATEGORIES.has(rawCategory)) {
      return res.status(400).json({ error: 'Invalid report category.' });
    }
    safetyReportCounts[rawCategory] = (safetyReportCounts[rawCategory] || 0) + 1;
    const reportId = `RPT-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    return res.status(201).json({
      ok: true,
      reportId,
      category: rawCategory,
      receivedAt: new Date().toISOString(),
    });
  });

  // ─── Public Shared Conversations (/api/shares) ───
  const shareRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 20, label: 'Public Share' });

  app.post('/api/shares', shareRateLimit, (req, res) => {
    try {
      const body = req.body as {
        id?: string;
        title?: string;
        mode?: string;
        model?: string;
        messages?: unknown[];
      };
      const { record, revokeToken } = createSharedConversationRecord({
        id: body?.id,
        title: body?.title,
        mode: body?.mode,
        model: body?.model,
        messages: body?.messages,
      });
      return res.status(201).json({
        ok: true,
        share: record,
        revokeToken,
        path: `/share/${record.id}`,
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create share link.',
      });
    }
  });

  app.get('/api/shares/:shareId', (req, res) => {
    const shareId = String(req.params.shareId || '').trim();
    if (!isValidShareId(shareId)) {
      return res.status(400).json({ error: 'Invalid share ID.' });
    }
    const share = getSharedConversationRecord(shareId);
    if (!share) {
      return res.status(404).json({ error: 'Shared conversation not found or has been revoked.' });
    }
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.json({ ok: true, share });
  });

  app.delete('/api/shares/:shareId', shareRateLimit, (req, res) => {
    const shareId = String(req.params.shareId || '').trim();
    const revokeToken = String(
      req.headers['x-share-revoke-token'] || (req.body as { revokeToken?: string })?.revokeToken || ''
    ).trim();
    if (!isValidShareId(shareId) || !revokeToken) {
      return res.status(400).json({ error: 'Valid share ID and revoke token are required.' });
    }
    const deleted = deleteSharedConversationRecord(shareId, revokeToken);
    if (!deleted) {
      return res.status(403).json({ error: 'Could not revoke this share link.' });
    }
    return res.json({ ok: true, revoked: true });
  });

  // ─── APEXNOVA Community Plugins Hub, Custom Assistants & Admin Moderation API (v1.0) ───
  const communityWriteLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 35,
    label: 'Community Hub Write',
  });
  const pluginExecLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 45,
    label: 'Sandboxed Plugin Execution',
  });

  async function resolveCommunityActor(req: express.Request): Promise<{
    uid: string;
    email: string;
    name: string;
    isAdmin: boolean;
  } | null> {
    const authHeader = req.headers.authorization;
    const verified = await verifyFirebaseBearerUser(authHeader);
    if (!verified) return null;
    const verifiedOwnerEmail = await verifyOwnerBearerTokenWithEmail(authHeader);
    const displayName =
      typeof req.headers['x-apex-display-name'] === 'string' &&
      req.headers['x-apex-display-name'].trim().length > 0
        ? req.headers['x-apex-display-name'].trim().slice(0, 80)
        : verified.email.split('@')[0] || 'APEXNOVA Creator';
    return {
      uid: verified.uid,
      email: verified.email,
      name: displayName,
      isAdmin: Boolean(verifiedOwnerEmail && isOwnerAdminEmail(verifiedOwnerEmail)),
    };
  }

  app.get('/api/community/catalog', async (req, res) => {
    try {
      const actor = await resolveCommunityActor(req);
      const catalog = getCommunityCatalog(actor ? { uid: actor.uid, isAdmin: actor.isAdmin } : null);
      res.setHeader('Cache-Control', 'no-store');
      return res.json(catalog);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load Community Hub catalog.',
      });
    }
  });

  app.get('/api/community/assistants/share/:shareSlug', (req, res) => {
    const shareSlug = String(req.params.shareSlug || '').trim();
    const assistant = getSharedAssistantBySlug(shareSlug);
    if (!assistant) {
      return res.status(404).json({ error: 'Shared assistant not found or is private.' });
    }
    return res.json({ ok: true, assistant });
  });

  app.post('/api/community/plugins/validate', communityWriteLimiter, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = validatePluginManifest(body);
    return res.json(result);
  });

  app.post('/api/community/plugins', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to submit a plugin.' });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = createOrSubmitPlugin(actor, body);
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.errors.join(' '), errors: result.errors });
    }
    return res.status(201).json({ ok: true, plugin: result.plugin });
  });

  app.patch('/api/community/plugins/:id', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to update a plugin.' });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = updateOwnedPlugin(actor, String(req.params.id || ''), body);
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true, plugin: result.plugin });
  });

  app.delete('/api/community/plugins/:id', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to delete a plugin.' });
    const result = deleteOwnedPlugin(actor, String(req.params.id || ''));
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true });
  });

  app.post('/api/community/plugins/:id/install', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to install plugins.' });
    const result = installPluginForUser(actor, String(req.params.id || ''));
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true, record: result.record });
  });

  app.patch('/api/community/plugins/:id/state', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to manage installed plugins.' });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      enabled?: boolean;
      updateToLatest?: boolean;
    };
    const result = updateUserPluginInstallState(actor, String(req.params.id || ''), {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      updateToLatest: Boolean(body.updateToLatest),
    });
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true, record: result.record });
  });

  app.delete('/api/community/plugins/:id/install', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to uninstall plugins.' });
    const result = uninstallPluginForUser(actor, String(req.params.id || ''));
    return res.json(result);
  });

  app.post('/api/community/plugins/:id/credentials', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to save plugin credentials.' });
    const pluginId = String(req.params.id || '').trim();
    const plugin = getPluginById(pluginId);
    if (!plugin) return res.status(404).json({ error: 'Plugin not found.' });
    const secretValue = typeof req.body?.secret === 'string' ? req.body.secret : '';
    try {
      const saved = saveUserPluginCredential(actor.uid, actor.name, pluginId, secretValue);
      return res.json({ ok: true, hasStoredCredential: true, maskedPreview: saved.maskedPreview });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save credential.',
      });
    }
  });

  app.delete('/api/community/plugins/:id/credentials', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to remove plugin credentials.' });
    const pluginId = String(req.params.id || '').trim();
    deleteUserPluginCredential(actor.uid, actor.name, pluginId);
    return res.json({ ok: true, hasStoredCredential: false, maskedPreview: null });
  });

  app.post('/api/community/plugins/:id/execute', pluginExecLimiter, async (req, res) => {
    const pluginId = String(req.params.id || '').trim();
    const plugin = getPluginById(pluginId);
    if (!plugin) return res.status(404).json({ error: 'Plugin not found.' });

    const actor = await resolveCommunityActor(req);
    const isOwnerOrAdmin = Boolean(actor && (actor.uid === plugin.creatorUid || actor.isAdmin));

    if (plugin.status !== 'approved' && !isOwnerOrAdmin) {
      return res.status(403).json({
        error: 'This plugin is awaiting admin review and cannot be executed by other users yet.',
      });
    }
    if (plugin.requiresUserApiKey && !actor) {
      return res.status(401).json({
        error: 'Sign in required to execute plugins that use your encrypted API key.',
      });
    }

    const input = typeof req.body?.input === 'string' ? req.body.input : '';
    const result = await executeSandboxedPlugin({
      plugin,
      input,
      callerUid: actor?.uid || null,
    });
    return res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/community/plugins/:id/reviews', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to submit a review.' });
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment : '';
    const result = addPluginReview(actor, String(req.params.id || ''), rating, comment);
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true, plugin: result.plugin });
  });

  app.post('/api/community/assistants', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to create a custom assistant.' });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = createCustomAssistant(actor, body);
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.status(201).json({ ok: true, assistant: result.assistant });
  });

  app.patch('/api/community/assistants/:id', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to update an assistant.' });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = updateOwnedAssistant(actor, String(req.params.id || ''), body);
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true, assistant: result.assistant });
  });

  app.delete('/api/community/assistants/:id', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to delete an assistant.' });
    const result = deleteOwnedAssistant(actor, String(req.params.id || ''));
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true });
  });

  app.post('/api/community/assistants/:id/save', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to save assistants.' });
    const result = toggleSaveAssistantForUser(actor, String(req.params.id || ''));
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json(result);
  });

  app.post('/api/community/assistants/:id/reviews', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to submit a review.' });
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment : '';
    const result = addAssistantReview(actor, String(req.params.id || ''), rating, comment);
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json({ ok: true, assistant: result.assistant });
  });

  app.post('/api/community/reports', communityWriteLimiter, async (req, res) => {
    const actor = await resolveCommunityActor(req);
    if (!actor) return res.status(401).json({ error: 'Sign in required to submit a report.' });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      targetType?: 'plugin' | 'assistant';
      targetId?: string;
      reason?: 'security' | 'broken' | 'misleading' | 'abuse' | 'privacy' | 'other';
      details?: string;
    };
    if (body.targetType !== 'plugin' && body.targetType !== 'assistant') {
      return res.status(400).json({ error: 'Invalid report target type.' });
    }
    const result = createCommunityReport(actor, {
      targetType: body.targetType,
      targetId: String(body.targetId || ''),
      reason: body.reason || 'other',
      details: String(body.details || ''),
    });
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.status(201).json({ ok: true, report: result.report });
  });

  app.get('/api/community/admin/overview', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Admin authentication required.' });
    }
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(authHeader);
    if (!ownerEmail) {
      return res.status(403).json({ error: 'Forbidden: Owner Admin privileges required.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json(getAdminModerationOverview());
  });

  app.post('/api/community/admin/moderate', communityWriteLimiter, async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Admin authentication required.' });
    }
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(authHeader);
    if (!ownerEmail) {
      return res.status(403).json({ error: 'Forbidden: Owner Admin privileges required.' });
    }
    const verifiedUser = await verifyFirebaseBearerUser(authHeader);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      targetType?: 'plugin' | 'assistant' | 'report';
      targetId?: string;
      action?: 'approve' | 'reject' | 'suspend' | 'restore' | 'resolve_report' | 'dismiss_report';
      note?: string;
    };
    const result = applyAdminModeration(
      { uid: verifiedUser?.uid || ownerEmail, name: ownerEmail },
      {
        targetType: body.targetType || 'plugin',
        targetId: String(body.targetId || ''),
        action: body.action || 'approve',
        note: body.note,
      }
    );
    if (!result.ok) return res.status(result.statusCode).json({ error: result.error });
    return res.json(result);
  });

  // ─── Android TWA Digital Asset Links (/.well-known/assetlinks.json) ───
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    const assetLinksPath = path.resolve(__dirname, 'public/.well-known/assetlinks.json');
    try {
      if (fs.existsSync(assetLinksPath)) {
        return res.send(fs.readFileSync(assetLinksPath, 'utf8'));
      }
    } catch {
      // fall through to default TWA descriptor
    }
    return res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'ai.apexnova.app',
          sha256_cert_fingerprints: [],
        },
      },
    ]);
  });

  // ─── Public Privacy Policy Page (/privacy) ───
  app.get('/privacy', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(renderStandalonePrivacyPolicyHtml());
  });

  // ─── Mandatory Public Terms of Service Page (/terms) for Play Store, App Store, Microsoft Store & Teams ───
  app.get('/terms', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(renderStandaloneTermsOfServiceHtml());
  });

  // ─── Public Account & Data Deletion Page (/delete-account & /delete-data) ───
  app.get(['/delete-account', '/delete-data'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(renderStandaloneAccountDeletionHtml());
  });

  // ===========================================================================
  // Confidential Server-Side 100% Direct UPI Checkout & Owner Payout Vault APIs
  // ===========================================================================
  app.get('/api/payments/upi-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(getPublicUpiStatus());
  });

  app.post('/api/payments/upi-intent', billingLimiter, async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Sign in required to start a verified UPI payment.' });
    }
    const verified = await verifyFirebaseBearerUser(authHeader);
    if (!verified) {
      return res.status(403).json({ error: 'Invalid or expired authentication token.' });
    }
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const intent = await buildVerifiedUpiCheckoutIntent({
        buyerUid: verified.uid,
        itemId: String(body.itemId || ''),
        itemName: typeof body.itemName === 'string' ? body.itemName : undefined,
        billingCycle: String(body.billingCycle || 'one_time') as import('./src/types/apex.ts').ShopBillingCycle,
        quantity: Number(body.quantity || 1),
        customItemUsdCents:
          typeof body.customItemUsdCents === 'number' ? body.customItemUsdCents : undefined,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json(intent);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to generate verified UPI checkout.',
      });
    }
  });

  app.post('/api/payments/verify-utr-submission', billingLimiter, async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Sign in required to submit UPI payment proof.' });
    }
    const verified = await verifyFirebaseBearerUser(authHeader);
    if (!verified) {
      return res.status(403).json({ error: 'Invalid or expired authentication token.' });
    }
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const result = verifyAndLockUtrSubmission({
        buyerUid: verified.uid,
        intentId: String(body.intentId || ''),
        utr: String(body.utr || ''),
      });
      // Persist immediately in Cloud SQL transactions ledger for Financials & Gateway Verification
      try {
        await recordPaymentTransaction({
          transactionId: result.normalizedUtr,
          intentId: String(body.intentId || ''),
          orderRef: result.orderRef,
          buyerUid: verified.uid,
          buyerEmail: verified.email,
          itemId: result.itemId,
          itemName: result.itemName,
          amountInrPaise: result.expectedInrPaise,
          payoutAccountMasked: result.maskedUpi,
          status: 'pending_owner_confirmation',
          gatewayStatusNote:
            'UTR verified and locked against direct 0% fee UPI checkout intent. Pending Owner bank settlement confirmation.',
        });
      } catch (dbErr) {
        console.error('[CloudSQL] Non-fatal transaction record sync error:', dbErr);
      }
      res.setHeader('Cache-Control', 'no-store');
      const { maskedUpi: _internalMasked, ...publicResult } = result;
      return res.json(publicResult);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to verify UPI transaction reference.',
      });
    }
  });

  // Financials History (Unified UPI & Crypto Wallet Transactions linked to Owner Payout Accounts)
  app.get('/api/payments/transactions', billingLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;
      const paymentMethodFilter =
        typeof req.query.method === 'string' ? req.query.method : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const ledger = await listTransactionsLedger({
        uid: actor.uid,
        isOwnerAdmin: actor.isOwnerAdmin,
        statusFilter,
        paymentMethodFilter,
        search,
      });
      const payout = getOwnerPayoutSummary();
      const cryptoPayout = getOwnerCryptoPayoutConfig();
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        ok: true,
        isOwnerAdmin: actor.isOwnerAdmin,
        payout: {
          configured: payout.configured,
          maskedUpi: payout.maskedUpi,
          payeeName: payout.payeeName,
          enforceUpiOnly: payout.enforceUpiOnly,
          feePercent: 0,
        },
        cryptoPayout,
        ...ledger,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load financial transactions.',
      });
    }
  });

  // Web3 Crypto Wallet Payout Configuration (Public EVM Receiving Address & Supported Networks)
  app.get('/api/payments/crypto/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, crypto: getOwnerCryptoPayoutConfig() });
  });

  app.put('/api/payments/crypto/config', billingLimiter, requireOwnerAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const cryptoConfig = saveOwnerCryptoPayoutConfig({
        walletAddress: String(body.walletAddress || ''),
        label: typeof body.label === 'string' ? body.label : undefined,
        preferredChainId:
          typeof body.preferredChainId === 'number' || typeof body.preferredChainId === 'string'
            ? Number(body.preferredChainId)
            : 137,
        updatedBy: actor.email || actor.uid,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, crypto: cryptoConfig });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save Owner crypto wallet address.',
      });
    }
  });

  // Record a Web3 Crypto Wallet Transaction (MetaMask / WalletConnect / EIP-1193) into Cloud SQL Financials Ledger
  app.post('/api/payments/crypto/record', billingLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const txHash = String(body.txHash || '').trim().toLowerCase();
      const walletAddress = String(body.walletAddress || '').trim();
      const chain = getSupportedCryptoChain(
        typeof body.chainId === 'number' || typeof body.chainId === 'string' ? body.chainId : 137
      );

      if (!isValidCryptoTxHash(txHash)) {
        return res.status(400).json({
          error: 'Invalid transaction hash. Must be a 66-character 0x EVM transaction hash.',
        });
      }
      if (!isValidEvmAddress(walletAddress)) {
        return res.status(400).json({
          error: 'Invalid sender wallet address. Must be a valid 0x EVM address.',
        });
      }

      const cryptoConfig = getOwnerCryptoPayoutConfig();
      // Hard protection: NEVER accept or settle crypto payments if Owner receiving wallet is not linked yet
      if (!cryptoConfig.configured || !isValidEvmAddress(cryptoConfig.walletAddress)) {
        return res.status(400).json({
          error:
            'Direct crypto checkout is paused until the store owner links a verified receiving wallet. No order was recorded.',
        });
      }

      // Replay protection: reject duplicate transaction hashes already claimed by another order/account
      const existingTx = await findTransactionByIdOrOrderRef(txHash).catch(() => null);
      if (existingTx) {
        return res.status(409).json({
          error: 'This transaction hash has already been submitted for another order. Each payment requires a unique transaction hash.',
        });
      }

      const rawSymbol = String(body.tokenSymbol || chain.symbol).trim();
      const tokenSymbol = ALLOWED_CRYPTO_TOKENS.has(rawSymbol) ? rawSymbol : chain.symbol;
      const numericCrypto = Number(body.cryptoAmount);
      if (!Number.isFinite(numericCrypto) || numericCrypto <= 0 || numericCrypto > 1_000_000) {
        return res.status(400).json({ error: 'Enter a valid positive crypto transfer amount.' });
      }
      const cryptoAmountStr = numericCrypto.toFixed(Math.min(6, Math.max(2, numericCrypto < 0.01 ? 6 : 4))).replace(/\.?0+$/, '');

      const itemId = String(body.itemId || 'crypto-wallet-payment').trim().slice(0, 80) || 'crypto-wallet-payment';
      const catalogItem = DEFAULT_SHOP_ITEMS.find((i) => i.id === itemId && i.active);
      const itemName = catalogItem
        ? catalogItem.name
        : String(body.itemName || `Web3 Payment (${chain.name})`).trim().slice(0, 120);

      // Strictly enforce server-side catalog pricing for known Shop plans & packs (never trust client price tampering)
      const rawInr = Number(body.amountInrRupees);
      const amountInrPaise = catalogItem
        ? typeof catalogItem.fixedInrPaise === 'number' && catalogItem.fixedInrPaise > 0
          ? Math.round(catalogItem.fixedInrPaise)
          : convertUsdCentsToRegion(catalogItem.priceCents, 'IN')
        : Math.max(
            100,
            Math.round(
              (Number.isFinite(rawInr) && rawInr >= 1 && rawInr <= 10_000_000
                ? rawInr
                : Math.max(1, Math.round(numericCrypto * chain.approxInrPerNative))) * 100
            )
          );
      const orderRef = `APX-W3-${Date.now().toString(36).toUpperCase().slice(-6)}`;

      const onChain = await verifyCryptoTxOnChain({
        txHash,
        chainId: chain.chainId,
        expectedRecipient: cryptoConfig.walletAddress,
      });

      const resolvedStatus: 'completed' | 'pending_owner_confirmation' | 'rejected' =
        onChain.reverted
          ? 'rejected'
          : onChain.confirmed
          ? 'completed'
          : 'pending_owner_confirmation';

      const saved = await recordPaymentTransaction({
        transactionId: txHash,
        orderRef,
        buyerUid: actor.uid,
        buyerEmail: actor.email,
        itemId,
        itemName,
        amountInrPaise,
        currency: tokenSymbol,
        payoutAccountMasked: cryptoConfig.maskedWallet,
        paymentMethod: 'crypto',
        walletAddress: walletAddress.toLowerCase(),
        chainName: chain.name,
        tokenSymbol,
        cryptoAmount: cryptoAmountStr,
        status: resolvedStatus,
        gatewayStatusNote: onChain.note,
        verifiedBy: onChain.confirmed ? `onchain-rpc:${chain.name}` : null,
        verifiedAt: onChain.confirmed ? new Date() : null,
      });

      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        ok: true,
        transaction: {
          id: saved.id,
          transactionId: saved.transactionId,
          orderRef: saved.orderRef,
          buyerUid: saved.buyerUid,
          buyerEmail: saved.buyerEmail,
          itemId: saved.itemId,
          itemName: saved.itemName,
          amountInrPaise: saved.amountInrPaise,
          amountInrRupees: (saved.amountInrPaise / 100).toFixed(2),
          currency: saved.currency,
          payoutAccountMasked: saved.payoutAccountMasked,
          paymentMethod: 'crypto' as const,
          walletAddress: saved.walletAddress,
          chainName: saved.chainName,
          tokenSymbol: saved.tokenSymbol,
          cryptoAmount: saved.cryptoAmount,
          status: saved.status,
          gatewayStatusNote: saved.gatewayStatusNote,
          verifiedBy: saved.verifiedBy,
          verifiedAt: saved.verifiedAt ? new Date(saved.verifiedAt).toISOString() : null,
          createdAt: new Date(saved.createdAt).toISOString(),
        },
        onChain,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to record crypto transaction.',
      });
    }
  });

  // Verify Payment — Checks a UPI Transaction ID / UTR OR a 0x Web3 Crypto Transaction Hash
  app.post('/api/payments/verify-gateway-status', billingLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const rawTxId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';

      // Path A: 0x EVM Crypto Transaction Hash Verification
      if (isValidCryptoTxHash(rawTxId)) {
        const normalizedHash = rawTxId.toLowerCase();
        const dbRecord = await findTransactionByIdOrOrderRef(normalizedHash).catch(() => null);
        if (dbRecord && !actor.isOwnerAdmin && dbRecord.buyerUid !== actor.uid) {
          return res.status(403).json({
            ok: false,
            error: 'This transaction hash belongs to another account.',
          });
        }

        const cryptoConfig = getOwnerCryptoPayoutConfig();
        const inferredChain =
          (req.body?.chainId ? getSupportedCryptoChain(req.body.chainId) : null) ||
          getSupportedCryptoChainByName(dbRecord?.chainName) ||
          getSupportedCryptoChain(cryptoConfig.preferredChainId);

        const onChain = await verifyCryptoTxOnChain({
          txHash: normalizedHash,
          chainId: inferredChain.chainId,
          expectedRecipient: cryptoConfig.configured ? cryptoConfig.walletAddress : null,
        });

        let effectiveStatus = dbRecord?.status || (onChain.reverted ? 'rejected' : onChain.confirmed ? 'completed' : 'not_found');
        let effectiveNote = onChain.note;

        // Upgrade pending DB record if live on-chain RPC confirms receipt
        if (dbRecord && onChain.confirmed && dbRecord.status === 'pending_owner_confirmation') {
          await recordPaymentTransaction({
            transactionId: dbRecord.transactionId,
            orderRef: dbRecord.orderRef,
            buyerUid: dbRecord.buyerUid,
            buyerEmail: dbRecord.buyerEmail,
            itemId: dbRecord.itemId,
            itemName: dbRecord.itemName,
            amountInrPaise: dbRecord.amountInrPaise,
            currency: dbRecord.currency,
            payoutAccountMasked: dbRecord.payoutAccountMasked,
            paymentMethod: 'crypto',
            walletAddress: dbRecord.walletAddress,
            chainName: dbRecord.chainName || inferredChain.name,
            tokenSymbol: dbRecord.tokenSymbol || inferredChain.symbol,
            cryptoAmount: dbRecord.cryptoAmount,
            status: 'completed',
            gatewayStatusNote: onChain.note,
            verifiedBy: `onchain-rpc:${inferredChain.name}`,
            verifiedAt: new Date(),
          }).catch(() => undefined);
          effectiveStatus = 'completed';
        } else if (dbRecord && dbRecord.status === 'completed') {
          effectiveStatus = 'completed';
          effectiveNote = dbRecord.gatewayStatusNote || onChain.note;
        }

        return res.json({
          ok: true,
          found: Boolean(dbRecord || onChain.confirmed),
          paymentMethod: 'crypto',
          status: effectiveStatus,
          transactionId: normalizedHash,
          orderRef: dbRecord?.orderRef,
          itemName: dbRecord?.itemName || `Web3 On-Chain Transfer (${inferredChain.name})`,
          amountInrPaise: dbRecord?.amountInrPaise,
          amountInrRupees: dbRecord ? (dbRecord.amountInrPaise / 100).toFixed(2) : undefined,
          payoutAccountMasked: dbRecord?.payoutAccountMasked || cryptoConfig.maskedWallet || 'Web3 Wallet',
          walletAddress: dbRecord?.walletAddress || null,
          chainName: dbRecord?.chainName || inferredChain.name,
          tokenSymbol: dbRecord?.tokenSymbol || inferredChain.symbol,
          cryptoAmount: dbRecord?.cryptoAmount || null,
          explorerUrl: onChain.explorerUrl,
          verifiedAt: dbRecord?.verifiedAt
            ? new Date(dbRecord.verifiedAt).toISOString()
            : onChain.confirmed
            ? new Date().toISOString()
            : null,
          createdAt: dbRecord ? new Date(dbRecord.createdAt).toISOString() : undefined,
          gatewayStatusNote: effectiveNote,
        });
      }

      // Path B: Direct UPI UTR / Order Reference Verification
      const formatCheck = validateUpiTransactionIdFormat(rawTxId);
      if (!formatCheck.valid) {
        return res.status(400).json({
          ok: false,
          status: 'invalid_format',
          transactionId: formatCheck.normalized,
          message:
            formatCheck.reason ||
            'Enter a valid 12-digit UPI UTR / Order Ref or a 66-character 0x Crypto Transaction Hash.',
        });
      }

      const payout = getOwnerPayoutSummary();
      const dbRecord = await findTransactionByIdOrOrderRef(formatCheck.normalized).catch(() => null);
      const localIntent = lookupPaymentIntentByTransactionOrRef(formatCheck.normalized);

      if (dbRecord) {
        if (!actor.isOwnerAdmin && dbRecord.buyerUid !== actor.uid) {
          return res.status(403).json({
            ok: false,
            error: 'This Transaction ID belongs to another account.',
          });
        }
        return res.json({
          ok: true,
          found: true,
          paymentMethod: dbRecord.paymentMethod === 'crypto' ? 'crypto' : 'upi',
          status: dbRecord.status,
          transactionId: dbRecord.transactionId,
          orderRef: dbRecord.orderRef,
          itemName: dbRecord.itemName,
          amountInrPaise: dbRecord.amountInrPaise,
          amountInrRupees: (dbRecord.amountInrPaise / 100).toFixed(2),
          payoutAccountMasked: dbRecord.payoutAccountMasked || payout.maskedUpi,
          walletAddress: dbRecord.walletAddress ?? null,
          chainName: dbRecord.chainName ?? null,
          tokenSymbol: dbRecord.tokenSymbol ?? null,
          cryptoAmount: dbRecord.cryptoAmount ?? null,
          isStandard12DigitUtr: formatCheck.isStandard12DigitUtr,
          verifiedAt: dbRecord.verifiedAt ? new Date(dbRecord.verifiedAt).toISOString() : null,
          createdAt: new Date(dbRecord.createdAt).toISOString(),
          gatewayStatusNote:
            dbRecord.gatewayStatusNote ||
            (dbRecord.status === 'completed'
              ? 'Confirmed settled 100% into the linked UPI payout account.'
              : 'Recorded in UPI checkout ledger. Awaiting Owner bank statement confirmation.'),
        });
      }

      if (localIntent) {
        if (!actor.isOwnerAdmin && localIntent.buyerUid !== actor.uid) {
          return res.status(403).json({
            ok: false,
            error: 'This Transaction ID belongs to another account.',
          });
        }
        return res.json({
          ok: true,
          found: true,
          paymentMethod: 'upi',
          status: 'pending_owner_confirmation',
          transactionId: localIntent.submittedUtr || formatCheck.normalized,
          orderRef: localIntent.orderRef,
          itemName: localIntent.itemName,
          amountInrPaise: localIntent.expectedInrPaise,
          amountInrRupees: (localIntent.expectedInrPaise / 100).toFixed(2),
          payoutAccountMasked: payout.maskedUpi,
          isStandard12DigitUtr: formatCheck.isStandard12DigitUtr,
          verifiedAt: null,
          createdAt: new Date(localIntent.submittedAt || localIntent.createdAt).toISOString(),
          gatewayStatusNote:
            'Matched active direct-UPI checkout intent. Pending Owner bank settlement confirmation.',
        });
      }

      return res.json({
        ok: true,
        found: false,
        paymentMethod: 'upi',
        status: 'not_found',
        transactionId: formatCheck.normalized,
        payoutAccountMasked: payout.maskedUpi,
        isStandard12DigitUtr: formatCheck.isStandard12DigitUtr,
        gatewayStatusNote:
          'No matching checkout record was found for this Transaction ID. Direct UPI transfers cannot be auto-settled without a registered checkout intent or Owner bank statement verification.',
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to verify payment status right now.',
      });
    }
  });

  // Owner-only: Confirm or Reject a UPI UTR or Web3 Crypto Transaction Hash
  app.post('/api/payments/transactions/confirm', billingLimiter, requireOwnerAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const rawTxId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';
      const isCryptoHash = isValidCryptoTxHash(rawTxId);
      const formatCheck: {
        valid: boolean;
        normalized: string;
        isStandard12DigitUtr: boolean;
        reason?: string;
      } = isCryptoHash
        ? { valid: true, normalized: rawTxId.toLowerCase(), isStandard12DigitUtr: false }
        : validateUpiTransactionIdFormat(rawTxId);

      if (!formatCheck.valid) {
        return res.status(400).json({
          error:
            formatCheck.reason ||
            'Invalid Transaction ID (expected 12-digit UPI UTR or 66-character 0x crypto hash).',
        });
      }
      const nextStatus = req.body?.status === 'rejected' ? 'rejected' : 'completed';
      const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 300) : undefined;
      const amountInrRupees = Number(req.body?.amountInrRupees || 0);
      const itemName = typeof req.body?.itemName === 'string' ? req.body.itemName.slice(0, 100) : undefined;
      const payout = getOwnerPayoutSummary();
      const cryptoConfig = getOwnerCryptoPayoutConfig();
      const localIntent = isCryptoHash ? null : lookupPaymentIntentByTransactionOrRef(formatCheck.normalized);

      const updated = await ownerConfirmTransactionStatus({
        transactionId: formatCheck.normalized,
        status: nextStatus,
        ownerEmail: actor.email,
        note,
        paymentMethod: isCryptoHash ? 'crypto' : 'upi',
        fallbackAmountInrPaise:
          localIntent?.expectedInrPaise ||
          (Number.isFinite(amountInrRupees) && amountInrRupees > 0 ? Math.round(amountInrRupees * 100) : 100),
        fallbackItemName:
          localIntent?.itemName ||
          itemName ||
          (isCryptoHash ? 'Direct Crypto Wallet Settlement' : 'Direct UPI Settlement'),
        fallbackOrderRef: localIntent?.orderRef,
        fallbackBuyerUid: localIntent?.buyerUid,
        payoutAccountMasked: isCryptoHash
          ? cryptoConfig.maskedWallet || 'Web3 Wallet'
          : payout.maskedUpi,
      });

      // Auto-activate buyer's server-side subscription when owner confirms a payment as completed
      let grantedSubscription = null;
      if (nextStatus === 'completed' && updated) {
        grantedSubscription = recordSubscriptionFromVerifiedPayment({
          buyerUid: updated.buyerUid || localIntent?.buyerUid || null,
          buyerEmail: updated.buyerEmail || null,
          buyerName: updated.buyerEmail ? updated.buyerEmail.split('@')[0] : null,
          itemName: updated.itemName || localIntent?.itemName || itemName || 'ApexNova Subscription',
          amountInrPaise: Number(updated.amountInrPaise || localIntent?.expectedInrPaise || 0),
          paymentMethod: isCryptoHash ? 'crypto' : 'upi',
          transactionId: formatCheck.normalized,
          ownerEmail: actor.email,
        });
      }

      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, transaction: updated, grantedSubscription });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to confirm transaction status.',
      });
    }
  });

  app.get('/api/payments/owner-payout-config', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Owner sign-in required.' });
    }
    const actor = await resolveCommunityActor(req);
    if (!actor || !actor.isAdmin) {
      return res.status(403).json({ error: 'Owner Admin privileges required.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, payout: getOwnerPayoutSummary() });
  });

  app.put('/api/payments/owner-payout-config', billingLimiter, async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Owner sign-in required.' });
    }
    const actor = await resolveCommunityActor(req);
    if (!actor || !actor.isAdmin) {
      return res.status(403).json({ error: 'Owner Admin privileges required.' });
    }
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const summary = saveEncryptedOwnerPayoutConfig({
        upiId: String(body.upiId || ''),
        payeeName: typeof body.payeeName === 'string' ? body.payeeName : undefined,
        enforceUpiOnly: body.enforceUpiOnly !== false,
        updatedBy: actor.email || actor.uid,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, payout: summary });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save encrypted UPI payout config.',
      });
    }
  });

  // ===========================================================================
  // Google Maps Grounding Alias (/api/ai/maps-grounding)
  // ===========================================================================
  app.post('/api/ai/maps-grounding', chatLimiter, async (req, res) => {
    try {
      const { query, latitude, longitude } = req.body ?? {};
      if (typeof query !== 'string' || query.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a place, route, or neighborhood query.' });
      }
      const result = await geminiProvider.searchGoogleMaps({
        query: query.trim(),
        latitude: typeof latitude === 'number' ? latitude : undefined,
        longitude: typeof longitude === 'number' ? longitude : undefined,
      });
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Maps grounding lookup failed.';
      return res.status(500).json({ error: msg });
    }
  });

  // ===========================================================================
  // Multiplayer Owner-Only Announcements Channel (Cloud SQL + Live WS Broadcast)
  // ===========================================================================
  const socialLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 50,
    label: 'Multiplayer Hub',
  });

  app.get('/api/announcements', async (req, res) => {
    try {
      const items = await listAnnouncements(40);
      const authUser = req.headers.authorization
        ? await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null)
        : null;
      const isOwnerCaller = Boolean(authUser?.email && isOwnerAdminEmail(authUser.email));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        ok: true,
        announcements: items,
        ...(isOwnerCaller
          ? {
              onlineUsersCount: Math.max(
                1,
                getLivePresenceSnapshot(getLiveOnlineUserIds()).onlineUsersCount
              ),
            }
          : {}),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load announcements.',
      });
    }
  });

  app.post('/api/announcements', socialLimiter, requireOwnerAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const created = await createAnnouncement({
        title: String(body.title || ''),
        body: String(body.body || ''),
        tag: typeof body.tag === 'string' ? body.tag : 'Update',
        pinned: Boolean(body.pinned),
        authorUid: actor.uid,
        authorEmail: actor.email,
        authorName: actor.displayName || 'APEXNOVA Founder',
      });
      broadcastAnnouncementEvent('announcement:new', { announcement: created });
      // Also broadcast real native phone/device Web Push to ALL subscribed devices!
      void sendWebPushToAllSubscribers(
        {
          kind: 'announcement',
          title: `📢 APEXNOVA ${created.tag}: ${created.title}`,
          body: created.body.slice(0, 180),
          url: '/app?openHub=announcements',
          tag: `apex-announcement-${created.id}`,
          requireInteraction: false,
          vibrate: [200, 80, 200, 80, 300],
        },
        'high'
      ).catch(() => {});
      return res.status(201).json({ ok: true, announcement: created });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not publish announcement.',
      });
    }
  });

  app.delete('/api/announcements/:id', socialLimiter, requireOwnerAdmin, async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const removed = await deleteAnnouncement(id);
      if (!removed) {
        return res.status(404).json({ error: 'Announcement not found.' });
      }
      broadcastAnnouncementEvent('announcement:deleted', { id });
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not delete announcement.',
      });
    }
  });

  // ===========================================================================
  // Public Shared Chats & Prompts Showcase (Cloud SQL)
  // ===========================================================================
  app.get('/api/showcase', async (req, res) => {
    try {
      const items = await listSharedShowcase({
        kind: typeof req.query.kind === 'string' ? req.query.kind : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, items });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load shared chats and prompts.',
      });
    }
  });

  app.post('/api/showcase', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      await upsertUserRecord({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const created = await createSharedShowcaseEntry({
        kind: body.kind === 'chat' ? 'chat' : 'prompt',
        title: String(body.title || ''),
        description: typeof body.description === 'string' ? body.description : '',
        category: typeof body.category === 'string' ? body.category : 'General',
        promptText: typeof body.promptText === 'string' ? body.promptText : undefined,
        messages: Array.isArray(body.messages)
          ? (body.messages as Array<{ role: 'user' | 'assistant'; content: string }>)
          : undefined,
        authorUid: actor.uid,
        authorName: actor.displayName,
      });
      return res.status(201).json({ ok: true, item: created });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to publish to Shared Hub.',
      });
    }
  });

  app.post('/api/showcase/:id/like', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const result = await toggleLikeShowcaseEntry(String(req.params.id || ''), actor.uid);
      if (!result) return res.status(404).json({ error: 'Shared item not found.' });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update like.',
      });
    }
  });

  app.delete('/api/showcase/:id', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const result = await deleteShowcaseEntry(String(req.params.id || ''), actor.uid, actor.isOwnerAdmin);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to remove shared item.',
      });
    }
  });

  // ===========================================================================
  // Invite-Only Multiplayer Chat Servers (Discord/Slack Style + @apex AI)
  // ===========================================================================
  app.get('/api/servers', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      await upsertUserRecord({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const servers = await listUserChatServers(actor.uid);
      const liveUids = getLiveOnlineUserIds();
      const enriched = await Promise.all(
        servers.map(async (srv) => {
          const readReceipts = getServerReadReceipts(srv.id);
          const myLastReadMs = readReceipts[actor.uid] || 0;
          const recentMsgs = await listChatServerMessages(srv.id, 40).catch(() => []);
          let unreadCount = 0;
          for (const m of recentMsgs) {
            if (m.senderKind === 'system' || m.senderUid === actor.uid) continue;
            const ts = new Date(m.createdAt).getTime();
            if (Number.isFinite(ts) && ts > myLastReadMs) {
              unreadCount += 1;
            }
          }
          const latestMsg = recentMsgs.length > 0 ? recentMsgs[recentMsgs.length - 1] : null;
          const lastMessagePreview = latestMsg
            ? (latestMsg.content || latestMsg.mediaName || 'Shared media').slice(0, 80)
            : '';
          return {
            ...srv,
            onlineCount: srv.members.filter(
              (m) => liveUids.has(m.userUid) && getUserCommsPreferences(m.userUid).showOnlineStatus
            ).length,
            liveRoomMembers: getServerOnlineMembers(srv.id),
            readReceipts,
            unreadCount,
            lastMessagePreview,
            lastMessageAt: latestMsg?.createdAt ?? null,
            avatarUrl: getGroupAvatar(srv.id),
            muted: isServerMutedForUser(actor.uid, srv.id),
          };
        })
      );
      return res.json({ ok: true, servers: enriched });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load chat servers.',
      });
    }
  });

  app.post('/api/servers', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      await upsertUserRecord({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const server = await createChatServer({
        name: String(body.name || ''),
        description: typeof body.description === 'string' ? body.description : '',
        iconEmoji: typeof body.iconEmoji === 'string' ? body.iconEmoji : '🚀',
        ownerUid: actor.uid,
        ownerName: actor.displayName,
        aiCoHostEnabled: body.aiCoHostEnabled !== false,
      });
      return res.status(201).json({ ok: true, server });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create chat server.',
      });
    }
  });

  app.patch('/api/servers/:id', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const updated = await updateChatServerDetails({
        serverId,
        actorUid: actor.uid,
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        iconEmoji: typeof req.body?.iconEmoji === 'string' ? req.body.iconEmoji : undefined,
      });
      let avatarUrl = getGroupAvatar(serverId);
      if (typeof req.body?.avatarUrl === 'string') {
        avatarUrl = setGroupAvatar(serverId, req.body.avatarUrl);
      }
      broadcastServerMembersUpdated(serverId);
      return res.json({ ok: true, server: { ...updated, avatarUrl } });
    } catch (err) {
      const code = (err as { statusCode?: number })?.statusCode || 400;
      return res.status(code).json({
        error: err instanceof Error ? err.message : 'Unable to update group.',
      });
    }
  });

  app.put('/api/servers/:id/mute', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const member = await isChatServerMember(serverId, actor.uid);
      if (!member) {
        return res.status(403).json({ error: 'Not a member of this conversation.' });
      }
      const muted = Boolean(req.body?.muted);
      const mutedServerIds = setServerMutedForUser(actor.uid, serverId, muted);
      return res.json({ ok: true, serverId, muted, mutedServerIds });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update mute setting.',
      });
    }
  });

  app.get('/api/comms/mutes', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, mutedServerIds: listMutedServers(req.user!.uid) });
  });

  app.post('/api/servers/:id/members', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) return res.status(400).json({ error: 'targetUid is required.' });
      if (isBlockedEitherWay(actor.uid, targetUid)) {
        return res.status(403).json({ error: 'Cannot add this user due to block settings.' });
      }
      const member = await addChatServerMember({ serverId, actorUid: actor.uid, targetUid });
      broadcastServerMembersUpdated(serverId);
      notifyUserEvent(targetUid, { type: 'server:members-updated', serverId });
      return res.status(201).json({ ok: true, member });
    } catch (err) {
      const code = (err as { statusCode?: number })?.statusCode || 400;
      return res.status(code).json({
        error: err instanceof Error ? err.message : 'Unable to add member.',
      });
    }
  });

  app.patch('/api/servers/:id/members/:uid', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const targetUid = String(req.params.uid || '').trim();
      const role = req.body?.role === 'admin' ? 'admin' : 'member';
      const updated = await updateChatServerMemberRole({
        serverId,
        actorUid: actor.uid,
        targetUid,
        role,
      });
      broadcastServerMembersUpdated(serverId);
      return res.json({ ok: true, member: updated });
    } catch (err) {
      const code = (err as { statusCode?: number })?.statusCode || 400;
      return res.status(code).json({
        error: err instanceof Error ? err.message : 'Unable to update member role.',
      });
    }
  });

  app.delete('/api/servers/:id/members/:uid', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const targetUid = String(req.params.uid || '').trim();
      const result = await removeOrLeaveChatServerMember({
        serverId,
        actorUid: actor.uid,
        targetUid,
      });
      broadcastServerMembersUpdated(serverId);
      notifyUserEvent(targetUid, { type: 'server:members-updated', serverId });
      return res.json({ ok: true, ...result });
    } catch (err) {
      const code = (err as { statusCode?: number })?.statusCode || 400;
      return res.status(code).json({
        error: err instanceof Error ? err.message : 'Unable to remove member.',
      });
    }
  });

  app.post('/api/servers/join', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const inviteCode = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode : '';
      await upsertUserRecord({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const server = await joinChatServerByInviteCode({
        inviteCode,
        userUid: actor.uid,
        displayName: actor.displayName,
      });
      broadcastServerMembersUpdated(server.id);
      return res.json({ ok: true, server });
    } catch (err) {
      return res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to join server.',
      });
    }
  });

  app.get('/api/servers/:id/messages', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const member = await isChatServerMember(serverId, actor.uid);
      if (!member) {
        return res.status(403).json({ error: 'You must join this server via invite code to view messages.' });
      }
      const [messages, members] = await Promise.all([
        listChatServerMessages(serverId, 80),
        listChatServerMembers(serverId),
      ]);
      return res.json({
        ok: true,
        messages,
        members,
        onlineMembers: getServerOnlineMembers(serverId),
        readReceipts: getServerReadReceipts(serverId),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to load server messages.',
      });
    }
  });

  app.post('/api/servers/:id/messages', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const serverId = String(req.params.id || '').trim();
      const member = await isChatServerMember(serverId, actor.uid);
      if (!member) {
        return res.status(403).json({ error: 'You must join this server before sending messages.' });
      }
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      const mediaUrl = typeof req.body?.mediaUrl === 'string' && req.body.mediaUrl.trim() ? req.body.mediaUrl.trim() : null;
      const stickerPayload =
        typeof req.body?.stickerPayload === 'string' && req.body.stickerPayload.trim()
          ? req.body.stickerPayload.trim().slice(0, 1600)
          : null;
      if (!content && !mediaUrl && !stickerPayload) {
        return res.status(400).json({ error: 'Message, photo, or sticker cannot be empty.' });
      }

      const senderProfile = await getOrSyncSocialProfile({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });

      const validMediaTypes = new Set(['image', 'video', 'audio', 'file', 'sticker', 'gif']);
      const mediaType =
        typeof req.body?.mediaType === 'string' && validMediaTypes.has(req.body.mediaType)
          ? (req.body.mediaType as 'image' | 'video' | 'audio' | 'file' | 'sticker' | 'gif')
          : null;

      const server = await getChatServerById(serverId);
      const memberUids = await listChatServerMemberUids(serverId);
      if (server?.isDirectMessage) {
        const otherUid = memberUids.find((u) => u && u !== actor.uid);
        if (otherUid && isBlockedEitherWay(actor.uid, otherUid)) {
          return res.status(403).json({
            error: 'You cannot send messages in this conversation because one user has blocked the other.',
          });
        }
      }

      const userMsg = await addChatServerMessage({
        serverId,
        senderUid: actor.uid,
        senderName: senderProfile.displayName || actor.displayName,
        senderUsername: senderProfile.username || '',
        senderKind: 'user',
        content,
        mediaUrl,
        mediaType,
        mediaName: typeof req.body?.mediaName === 'string' ? req.body.mediaName : null,
        mediaSizeBytes:
          typeof req.body?.mediaSizeBytes === 'number' ? req.body.mediaSizeBytes : null,
        replyToMessageId:
          typeof req.body?.replyToMessageId === 'string' ? req.body.replyToMessageId : null,
        replyToPreview:
          typeof req.body?.replyToPreview === 'string' ? req.body.replyToPreview : null,
        stickerPayload,
      });
      broadcastServerMessage(serverId, userMsg as unknown as Record<string, unknown>);
      const readReceipts = markServerReadForUser(serverId, actor.uid, Date.now());
      broadcastServerReadReceipt(serverId, actor.uid, Date.now(), readReceipts);

      // Notify all non-blocked recipients via WebSocket AND Web Push (skip push if already actively viewing room)
      void (async () => {
        try {
          const recipients = memberUids.filter(
            (u) => u && u !== actor.uid && !isBlockedEitherWay(actor.uid, u)
          );
          if (!recipients.length) return;
          const senderTag = senderProfile.username
            ? `${senderProfile.displayName} (@${senderProfile.username})`
            : senderProfile.displayName || actor.displayName;
          const previewText = userMsg.content.slice(0, 140);
          const pushRecipients: string[] = [];
          for (const uid of recipients) {
            notifyUserEvent(uid, {
              type: 'social:message-notify',
              serverId,
              serverName: server?.name || 'Direct Chat',
              isDirectMessage: Boolean(server?.isDirectMessage),
              senderName: senderTag,
              preview: previewText,
            });
            if (!isUserSubscribedToServer(uid, serverId)) {
              pushRecipients.push(uid);
            }
          }
          if (pushRecipients.length > 0) {
            await sendWebPushToUsers(
              pushRecipients,
              {
                kind: 'message',
                title: server?.isDirectMessage
                  ? `💬 ${senderTag}`
                  : `💬 ${senderTag} · ${server?.name || 'APEXNOVA Server'}`,
                body: previewText,
                url: `/app?openServer=${encodeURIComponent(serverId)}`,
                tag: `apex-msg-${serverId}`,
                serverId,
                isDirectMessage: Boolean(server?.isDirectMessage),
                vibrate: [140, 60, 140],
                dedupKey: `msg:${serverId}:${userMsg.id}`,
              },
              'high'
            );
          }
        } catch {
          // Non-fatal push error
        }
      })();

      // Real @apex AI Co-Host: only responds when explicitly mentioned with @apex
      let aiMessage = null;
      if (server?.aiCoHostEnabled && /(?:^|\s)@apex(?:nova)?\b/i.test(content)) {
        try {
          const recent = await listChatServerMessages(serverId, 10);
          const contextLines = recent
            .map((m) => `${m.senderName}: ${m.content}`)
            .join('\n')
            .slice(0, 2400);
          let aiReplyText = '';
          await geminiProvider.streamChat(
            {
              model: 'apexnova-turbo',
              mode: 'instant',
              performanceMode: 'quick',
              message: `You are ApexNova AI co-hosting the multiplayer chat server "${server.name}". Reply concisely and helpfully (2-5 sentences) to the latest @apex request from ${actor.displayName}.\n\nRecent room chat:\n${contextLines}`,
              history: [],
              attachments: [],
              webSearchEnabled: false,
              personality: 'balanced',
              responseLength: 'concise',
              customInstructions: 'Never mention internal provider names. Be crisp, friendly, and helpful to the group.',
              memories: [],
            },
            {
              onDelta: (d) => {
                aiReplyText += d;
              },
              onSources: () => {},
              onDone: () => {},
              onError: (err) => {
                console.error('[ServerAI] @apex co-host stream error:', err);
              },
            }
          );
          if (aiReplyText.trim()) {
            aiMessage = await addChatServerMessage({
              serverId,
              senderUid: 'apexnova-ai',
              senderName: 'ApexNova AI',
              senderKind: 'ai',
              content: aiReplyText.trim(),
            });
            broadcastServerMessage(serverId, aiMessage as unknown as Record<string, unknown>);
          }
        } catch (aiErr) {
          console.error('[ServerAI] @apex co-host reply failed:', aiErr);
        }
      }

      return res.status(201).json({ ok: true, message: userMsg, aiMessage });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to send message.',
      });
    }
  });

  app.post(
    '/api/servers/:id/messages/:messageId/react',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const serverId = String(req.params.id || '').trim();
        const messageId = String(req.params.messageId || '').trim();
        const member = await isChatServerMember(serverId, actor.uid);
        if (!member) {
          return res.status(403).json({ error: 'Join this chat before reacting to messages.' });
        }
        const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
        const updated = await toggleServerMessageReaction({
          serverId,
          messageId,
          userUid: actor.uid,
          emoji,
        });
        if (!updated) {
          return res.status(404).json({ error: 'Message not found.' });
        }
        const reactions = (updated.reactionsJson || {}) as Record<string, string[]>;
        broadcastServerReaction(serverId, messageId, reactions);
        return res.json({ ok: true, messageId, reactions });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to toggle reaction.',
        });
      }
    }
  );

  app.delete(
    '/api/servers/:id/messages/:messageId',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const serverId = String(req.params.id || '').trim();
        const messageId = String(req.params.messageId || '').trim();
        const result = await deleteChatServerMessage({
          serverId,
          messageId,
          actorUid: actor.uid,
          isOwnerAdmin: actor.isOwnerAdmin,
        });
        if (!result.deleted) {
          return res.status(result.statusCode || 400).json({ error: result.error || 'Could not delete message.' });
        }
        broadcastServerMessageDeleted(serverId, messageId);
        return res.json({ ok: true, messageId });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to delete message.',
        });
      }
    }
  );

  app.post(
    '/api/servers/:id/read',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const serverId = String(req.params.id || '').trim();
        const member = await isChatServerMember(serverId, actor.uid);
        if (!member) {
          return res.status(403).json({ error: 'Not a member of this conversation.' });
        }
        const now = Date.now();
        const readReceipts = markServerReadForUser(serverId, actor.uid, now);
        broadcastServerReadReceipt(serverId, actor.uid, now, readReceipts);
        return res.json({ ok: true, readReceipts });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to mark conversation read.',
        });
      }
    }
  );

  // ===========================================================================
  // Communications Privacy, Safety, Call History & WebRTC ICE/TURN Config
  // ===========================================================================
  app.get('/api/comms/ice-config', socialLimiter, requireAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, ...getIceServerConfig() });
  });

  app.get('/api/comms/calls', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, calls: listCallHistoryForUser(req.user!.uid, 50) });
  });

  app.get('/api/comms/preferences', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, preferences: getUserCommsPreferences(req.user!.uid) });
  });

  app.put('/api/comms/preferences', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const updated = updateUserCommsPreferences(req.user!.uid, (req.body || {}) as Record<string, unknown>);
      return res.json({ ok: true, preferences: updated });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update privacy preferences.',
      });
    }
  });

  app.get('/api/comms/blocks', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, blockedUids: listBlockedUsers(req.user!.uid) });
  });

  app.post('/api/comms/blocks', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) return res.status(400).json({ error: 'targetUid is required.' });
      const blockedUids = blockUser(req.user!.uid, targetUid);
      return res.json({ ok: true, blockedUids });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to block user.',
      });
    }
  });

  app.delete('/api/comms/blocks/:targetUid', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    const targetUid = String(req.params.targetUid || '').trim();
    const blockedUids = unblockUser(req.user!.uid, targetUid);
    return res.json({ ok: true, blockedUids });
  });

  app.post('/api/comms/reports', socialLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const report = submitCommsAbuseReport({
        reporterUid: req.user!.uid,
        targetUid: typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '',
        serverId: typeof req.body?.serverId === 'string' ? req.body.serverId.trim() : null,
        messageId: typeof req.body?.messageId === 'string' ? req.body.messageId.trim() : null,
        category: typeof req.body?.category === 'string' ? req.body.category : 'other',
        details: typeof req.body?.details === 'string' ? req.body.details : '',
      });
      return res.status(201).json({ ok: true, reportId: report.id });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to submit report.',
      });
    }
  });

  // ===========================================================================
  // Social Graph: Unique @Usernames, People Search, Friends & Trusted Friends,
  // 1-on-1 Direct Chats & Calls, 24-Hour Stories, and 1-Click Translation
  // ===========================================================================
  app.get('/api/social/profile', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const profile = await getOrSyncSocialProfile({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, profile });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load social profile.',
      });
    }
  });

  app.get('/api/social/username/check', socialLimiter, async (req, res) => {
    try {
      const raw = typeof req.query.username === 'string' ? req.query.username : '';
      let excludeUid: string | undefined;
      let userEmail: string | undefined;
      if (req.headers.authorization?.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null);
        if (verified) {
          excludeUid = verified.uid;
          userEmail = verified.email;
        }
      }
      const result = await checkUsernameAvailability(raw, excludeUid, userEmail);
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to check username.',
      });
    }
  });

  app.put('/api/social/profile', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const profile = await updateSocialProfile({
        uid: actor.uid,
        email: actor.email,
        username: typeof req.body?.username === 'string' ? req.body.username : undefined,
        displayName: typeof req.body?.displayName === 'string' ? req.body.displayName : undefined,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        statusNote: typeof req.body?.statusNote === 'string' ? req.body.statusNote : undefined,
      });
      return res.json({ ok: true, profile });
    } catch (err) {
      const status = (err as Error & { statusCode?: number })?.statusCode || 400;
      return res.status(status).json({
        error: err instanceof Error ? err.message : 'Could not update social profile.',
      });
    }
  });

  app.get('/api/social/search', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const rawPeople = await searchPeopleByUsernameOrName({
        query: q,
        viewerUid: actor.uid,
        liveOnlineUids: getLiveOnlineUserIds(),
        limit: 24,
      });
      const people = rawPeople
        .filter((p) => !isBlockedEitherWay(actor.uid, p.uid))
        .map((p) => {
          const prefs = getUserCommsPreferences(p.uid);
          return {
            ...p,
            isOnline: prefs.showOnlineStatus ? p.isOnline : false,
            lastSeenAt: prefs.showLastActive ? p.lastSeenAt : null,
          };
        });
      return res.json({ ok: true, people });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to search people.',
      });
    }
  });

  app.get('/api/social/friends', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const data = await listFriendsAndRequests({
        uid: actor.uid,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      const sanitizeList = (list: Array<Record<string, unknown>>) =>
        list
          .filter((item) => !isBlockedEitherWay(actor.uid, String(item.uid || '')))
          .map((item) => {
            const prefs = getUserCommsPreferences(String(item.uid || ''));
            return {
              ...item,
              isOnline: prefs.showOnlineStatus ? Boolean(item.isOnline) : false,
              lastSeenAt: prefs.showLastActive ? item.lastSeenAt ?? null : null,
            };
          });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        ok: true,
        friends: sanitizeList(data.friends),
        trustedFriends: sanitizeList(data.trustedFriends),
        incomingRequests: sanitizeList(data.incomingRequests),
        outgoingRequests: sanitizeList(data.outgoingRequests),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load friends list.',
      });
    }
  });

  app.post('/api/social/friends/request', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      if (isBlockedEitherWay(actor.uid, targetUid)) {
        return res.status(403).json({ error: 'Cannot send a friend request to this user.' });
      }
      const result = await sendFriendRequest({ requesterUid: actor.uid, targetUid });
      notifyUserEvent(targetUid, {
        type: 'social:friend_update',
        fromUid: actor.uid,
        fromName: actor.displayName,
        status: result.status,
      });
      return res.status(201).json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to send friend request.',
      });
    }
  });

  app.post('/api/social/friends/respond', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const requesterUid = typeof req.body?.requesterUid === 'string' ? req.body.requesterUid.trim() : '';
      const action = req.body?.action === 'decline' ? 'decline' : 'accept';
      if (!requesterUid) {
        return res.status(400).json({ error: 'requesterUid is required.' });
      }
      const result = await respondToFriendRequest({
        actorUid: actor.uid,
        requesterUid,
        action,
      });
      notifyUserEvent(requesterUid, {
        type: 'social:friend_update',
        fromUid: actor.uid,
        fromName: actor.displayName,
        status: result.status,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to respond to friend request.',
      });
    }
  });

  app.post('/api/social/friends/trusted', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      const result = await toggleTrustedFriend({ actorUid: actor.uid, targetUid });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update Trusted Friend status.',
      });
    }
  });

  app.delete('/api/social/friends/:targetUid', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = String(req.params.targetUid || '').trim();
      if (!targetUid) return res.status(400).json({ error: 'targetUid is required.' });
      await removeFriendship({ actorUid: actor.uid, targetUid });
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to remove friend.',
      });
    }
  });

  app.post('/api/social/dm/open', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      if (isBlockedEitherWay(actor.uid, targetUid)) {
        return res.status(403).json({ error: 'Cannot message this user due to block settings.' });
      }
      const targetPrefs = getUserCommsPreferences(targetUid);
      if (targetPrefs.whoCanMessage === 'nobody') {
        return res.status(403).json({ error: 'This user is not accepting direct messages right now.' });
      }
      if (targetPrefs.whoCanMessage === 'friends_only') {
        const friends = await areUsersFriends(actor.uid, targetUid);
        if (!friends) {
          return res.status(403).json({
            error: 'This user only accepts direct messages from accepted friends. Send a friend request first.',
          });
        }
      }
      await upsertUserRecord({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const result = await openOrCreateDirectMessageRoom({
        actorUid: actor.uid,
        actorName: actor.displayName,
        targetUid,
      });
      notifyUserEvent(targetUid, {
        type: 'social:dm_opened',
        serverId: result.server.id,
        fromUid: actor.uid,
        fromName: actor.displayName,
      });
      return res.json({
        ok: true,
        server: result.server,
        target: {
          uid: result.targetUser.id,
          username: result.targetUser.username,
          displayName: result.targetUser.displayName,
        },
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to open direct chat.',
      });
    }
  });

  app.get('/api/social/stories', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const stories = await listVisibleSocialStories(actor.uid);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, stories });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load stories.',
      });
    }
  });

  app.post('/api/social/stories', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const profile = await getOrSyncSocialProfile({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      const story = await createSocialStory({
        authorUid: actor.uid,
        authorName: profile.displayName || actor.displayName,
        authorUsername: profile.username || '',
        caption: typeof req.body?.caption === 'string' ? req.body.caption : '',
        mediaUrl: typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : null,
        bgGradient: typeof req.body?.bgGradient === 'string' ? req.body.bgGradient : undefined,
        trustedOnly: Boolean(req.body?.trustedOnly),
      });
      return res.status(201).json({ ok: true, story });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to publish story.',
      });
    }
  });

  app.post('/api/social/translate', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const targetLanguage =
        typeof req.body?.targetLanguage === 'string' && req.body.targetLanguage.trim()
          ? req.body.targetLanguage.trim().slice(0, 40)
          : 'English';
      if (!text) {
        return res.status(400).json({ error: 'Text to translate is required.' });
      }
      if (text.length > 2000) {
        return res.status(400).json({ error: 'Message is too long to translate (max 2000 characters).' });
      }

      let translated = '';
      await geminiProvider.streamChat(
        {
          model: 'apexnova-turbo',
          mode: 'instant',
          performanceMode: 'quick',
          message: `Translate the following chat message cleanly into ${targetLanguage}. Preserve emojis, slang vibe, and @mentions exactly. Output ONLY the translated text with no quotes or preamble.\n\nMessage:\n${text}`,
          history: [],
          attachments: [],
          webSearchEnabled: false,
          personality: 'balanced',
          responseLength: 'concise',
          customInstructions: 'Return only the direct translation. No commentary.',
          memories: [],
        },
        {
          onDelta: (d) => {
            translated += d;
          },
          onSources: () => {},
          onDone: () => {},
          onError: (err) => {
            console.error('[SocialTranslate] error:', err);
          },
        }
      );

      return res.json({
        ok: true,
        targetLanguage,
        translatedText: translated.trim() || text,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Translation failed.',
      });
    }
  });

  // ===========================================================================
  // Anti-Cheat Verified Free Reward Program (2-3 Online Friends + 5★ + 20 Min)
  // ===========================================================================
  app.get('/api/rewards/status', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const status = await getRewardStatusForUser({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, reward: status });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load reward progress.',
      });
    }
  });

  app.post('/api/rewards/register-referral', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const referralCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode : '';
      const result = await registerReferralInvite({
        inviteeUid: actor.uid,
        inviteeEmail: actor.email,
        inviteeDisplayName: actor.displayName,
        referralCode,
      });
      if (!result.ok) {
        return res.status(400).json({ ok: false, error: result.reason });
      }
      return res.json({ ok: true, referrerName: result.referrerName });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not link referral code.',
      });
    }
  });

  app.post('/api/rewards/heartbeat', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const hb = await recordVerifiedPresenceHeartbeat({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
      });
      return res.json({ ok: true, ...hb });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not record online presence.',
      });
    }
  });

  app.post('/api/rewards/feedback', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const rating = Number(req.body?.rating || 0);
      const comment = typeof req.body?.comment === 'string' ? req.body.comment : '';
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
      }
      await submitUserFeedback({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        rating,
        comment,
      });
      const status = await getRewardStatusForUser({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      return res.json({ ok: true, reward: status });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not save feedback.',
      });
    }
  });

  app.post('/api/rewards/claim', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const claimed = await claimVerifiedReward({
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        liveOnlineUids: getLiveOnlineUserIds(),
      });
      return res.json(claimed);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Reward requirements not yet met.',
      });
    }
  });

  // ===========================================================================
  // Large Media Uploads (Videos, Images, Audio, Files — Disk-Streamed w/ Range)
  // ===========================================================================
  const uploadsDir = path.resolve(__dirname, 'data/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const ALLOWED_MEDIA_EXTS = new Set([
    '.mp4', '.webm', '.mov', '.m4v', '.mkv', '.avi', '.ogg', '.ogv',
    '.mp3', '.wav', '.m4a', '.aac', '.flac',
    '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.ico',
    '.pdf', '.txt', '.md', '.csv', '.json', '.zip',
  ]);
  const BLOCKED_MEDIA_MIMES = new Set([
    'text/html',
    'application/xhtml+xml',
    'image/svg+xml',
    'application/javascript',
    'text/javascript',
    'application/x-msdownload',
    'application/x-sh',
  ]);

  const mediaDiskStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_MEDIA_EXTS.has(rawExt) ? rawExt : '.txt';
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      cb(null, `${id}${safeExt}`);
    },
  });

  const mediaUpload = multer({
    storage: mediaDiskStorage,
    limits: {
      fileSize: 150 * 1024 * 1024, // 150 MB validated video/media cap
    },
    fileFilter: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const mime = (file.mimetype || '').toLowerCase();
      if (BLOCKED_MEDIA_MIMES.has(mime) || (rawExt && !ALLOWED_MEDIA_EXTS.has(rawExt))) {
        cb(new Error('Unsupported or unsafe file type. Allowed: images, audio, video, PDF, TXT, MD, CSV, JSON, ZIP (max 150 MB).'));
        return;
      }
      cb(null, true);
    },
  });

  app.post(
    '/api/uploads/media',
    mediaLimiter,
    requireAuth,
    (req, res, next) => {
      mediaUpload.single('file')(req, res, (err) => {
        if (err) {
          const isSizeErr =
            typeof err === 'object' &&
            err !== null &&
            'code' in err &&
            (err as { code?: string }).code === 'LIMIT_FILE_SIZE';
          const msg = isSizeErr
            ? 'File is too large. Maximum upload size is 150 MB.'
            : err instanceof Error
              ? err.message
              : 'File upload rejected.';
          return res.status(isSizeErr ? 413 : 400).json({ error: msg });
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res) => {
      try {
        const uploaded = req.file;
        if (!uploaded) {
          return res.status(400).json({ error: 'Please select a file to upload.' });
        }
        const mime = (uploaded.mimetype || 'application/octet-stream').toLowerCase();
        const mediaType: 'image' | 'video' | 'audio' | 'file' = mime.startsWith('image/')
          ? 'image'
          : mime.startsWith('video/')
            ? 'video'
            : mime.startsWith('audio/')
              ? 'audio'
              : 'file';

        return res.status(201).json({
          ok: true,
          url: `/api/uploads/media/${encodeURIComponent(uploaded.filename)}`,
          filename: uploaded.filename,
          originalName: (uploaded.originalname || uploaded.filename).slice(0, 180),
          mimeType: mime,
          mediaType,
          sizeBytes: uploaded.size,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Media upload failed.',
        });
      }
    }
  );

  const uploadChunkLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 240,
    label: 'Media upload chunks',
  });
  const chunkUploadsRoot = path.join(uploadsDir, '.chunks');
  if (!fs.existsSync(chunkUploadsRoot)) {
    fs.mkdirSync(chunkUploadsRoot, { recursive: true });
  }
  const MEDIA_CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB chunks safely stay far below Cloud Run 32 MiB limit
  const MAX_CHUNKED_MEDIA_BYTES = 150 * 1024 * 1024; // 150 MB max

  app.post(
    '/api/uploads/media/chunk/init',
    uploadChunkLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const rawFilename = String(req.body?.filename || 'upload.bin').trim();
        const rawExt = path.extname(rawFilename).toLowerCase();
        const mime = String(req.body?.mimeType || 'application/octet-stream').toLowerCase();
        const sizeBytes = Number(req.body?.sizeBytes || 0);
        const totalChunks = Number(req.body?.totalChunks || 0);

        if (BLOCKED_MEDIA_MIMES.has(mime) || (rawExt && !ALLOWED_MEDIA_EXTS.has(rawExt))) {
          return res.status(400).json({
            error:
              'Unsupported or unsafe file type. Allowed: images, audio, video, PDF, TXT, MD, CSV, JSON, ZIP (max 150 MB).',
          });
        }
        if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_CHUNKED_MEDIA_BYTES) {
          return res.status(413).json({
            error: 'File is too large or empty. Maximum upload size is 150 MB.',
          });
        }
        if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 80) {
          return res.status(400).json({ error: 'Invalid chunk count for media upload.' });
        }

        // Cleanup stale abandoned chunk sessions older than 2 hours
        try {
          const entries = fs.readdirSync(chunkUploadsRoot);
          const cutoff = Date.now() - 2 * 60 * 60 * 1000;
          for (const entry of entries) {
            const dir = path.join(chunkUploadsRoot, entry);
            const stat = fs.statSync(dir);
            if (stat.isDirectory() && stat.mtimeMs < cutoff) {
              fs.rmSync(dir, { recursive: true, force: true });
            }
          }
        } catch {
          // ignore cleanup failure
        }

        const safeExt = ALLOWED_MEDIA_EXTS.has(rawExt) ? rawExt : '.bin';
        const uploadId = `up_${Date.now().toString(36)}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
        const sessionDir = path.join(chunkUploadsRoot, uploadId);
        fs.mkdirSync(sessionDir, { recursive: true });
        fs.writeFileSync(
          path.join(sessionDir, 'meta.json'),
          JSON.stringify({
            uid: actor.uid,
            originalName: rawFilename.slice(0, 180),
            safeExt,
            mimeType: mime,
            sizeBytes,
            totalChunks,
            createdAt: Date.now(),
          })
        );

        return res.json({
          ok: true,
          uploadId,
          chunkSize: MEDIA_CHUNK_SIZE,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not initialize chunked upload.',
        });
      }
    }
  );

  app.post(
    '/api/uploads/media/chunk/:uploadId/:chunkIndex',
    uploadChunkLimiter,
    requireAuth,
    express.raw({ type: '*/*', limit: '8mb' }),
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const uploadId = String(req.params.uploadId || '').trim();
        const chunkIndex = Number(req.params.chunkIndex);
        if (!/^up_[a-z0-9_]+$/i.test(uploadId)) {
          return res.status(400).json({ error: 'Invalid upload session ID.' });
        }
        const sessionDir = path.resolve(chunkUploadsRoot, uploadId);
        const metaPath = path.join(sessionDir, 'meta.json');
        if (!sessionDir.startsWith(chunkUploadsRoot + path.sep) || !fs.existsSync(metaPath)) {
          return res.status(404).json({ error: 'Upload session not found or expired.' });
        }
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
          uid: string;
          totalChunks: number;
        };
        if (meta.uid !== actor.uid) {
          return res.status(403).json({ error: 'Unauthorized upload session.' });
        }
        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
          return res.status(400).json({ error: 'Invalid chunk index.' });
        }
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: 'Empty chunk payload.' });
        }
        const chunkFile = path.join(sessionDir, `chunk_${String(chunkIndex).padStart(4, '0')}`);
        fs.writeFileSync(chunkFile, req.body);
        return res.json({ ok: true, chunkIndex, bytesReceived: req.body.length });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Chunk upload failed.',
        });
      }
    }
  );

  app.post(
    '/api/uploads/media/chunk/:uploadId/complete',
    uploadChunkLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const uploadId = String(req.params.uploadId || '').trim();
        if (!/^up_[a-z0-9_]+$/i.test(uploadId)) {
          return res.status(400).json({ error: 'Invalid upload session ID.' });
        }
        const sessionDir = path.resolve(chunkUploadsRoot, uploadId);
        const metaPath = path.join(sessionDir, 'meta.json');
        if (!sessionDir.startsWith(chunkUploadsRoot + path.sep) || !fs.existsSync(metaPath)) {
          return res.status(404).json({ error: 'Upload session not found or expired.' });
        }
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
          uid: string;
          originalName: string;
          safeExt: string;
          mimeType: string;
          sizeBytes: number;
          totalChunks: number;
        };
        if (meta.uid !== actor.uid) {
          return res.status(403).json({ error: 'Unauthorized upload session.' });
        }

        const safeExt = ALLOWED_MEDIA_EXTS.has(meta.safeExt) ? meta.safeExt : '.mp4';
        const finalFilename = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${safeExt}`;
        const finalPath = path.resolve(uploadsDir, finalFilename);

        let totalWritten = 0;
        const fd = fs.openSync(finalPath, 'w');
        try {
          for (let i = 0; i < meta.totalChunks; i++) {
            const chunkPath = path.join(sessionDir, `chunk_${String(i).padStart(4, '0')}`);
            if (!fs.existsSync(chunkPath)) {
              throw new Error(`Missing upload chunk ${i + 1}/${meta.totalChunks}. Please retry upload.`);
            }
            const buf = fs.readFileSync(chunkPath);
            totalWritten += buf.length;
            if (totalWritten > MAX_CHUNKED_MEDIA_BYTES) {
              throw new Error('File exceeds maximum allowed size of 150 MB.');
            }
            fs.writeSync(fd, buf);
          }
        } catch (err) {
          fs.closeSync(fd);
          try {
            if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
          } catch {
            // ignore
          }
          throw err;
        }
        fs.closeSync(fd);

        try {
          fs.rmSync(sessionDir, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }

        const mime = (meta.mimeType || 'application/octet-stream').toLowerCase();
        const mediaType: 'image' | 'video' | 'audio' | 'file' = mime.startsWith('image/')
          ? 'image'
          : mime.startsWith('video/')
            ? 'video'
            : mime.startsWith('audio/')
              ? 'audio'
              : 'file';

        return res.status(201).json({
          ok: true,
          url: `/api/uploads/media/${encodeURIComponent(finalFilename)}`,
          filename: finalFilename,
          originalName: meta.originalName,
          mimeType: mime,
          mediaType,
          sizeBytes: totalWritten,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to finalize chunked media upload.',
        });
      }
    }
  );

  app.get('/api/uploads/media/:filename', (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName || !/^[a-z0-9\-_]+\.[a-z0-9]+$/i.test(safeName)) {
      return res.status(400).json({ error: 'Invalid media filename.' });
    }
    const ext = path.extname(safeName).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return res.status(403).json({ error: 'File type is not allowed.' });
    }
    let filePath = path.resolve(uploadsDir, safeName);
    if (!filePath.startsWith(uploadsDir + path.sep) || !fs.existsSync(filePath)) {
      // Resilient fallback for official ApexNova Studio icon assets across ephemeral container restarts
      const bundledIcon = path.resolve(__dirname, 'public/assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png');
      if (
        (safeName === 'mx4vp297-44i357sw.png' || safeName === 'mx4vpnt0-jn4qtkix.png') &&
        fs.existsSync(bundledIcon)
      ) {
        filePath = bundledIcon;
      } else {
        return res.status(404).json({ error: 'Media file not found.' });
      }
    }

    const stat = fs.statSync(filePath);
    const contentTypeMap: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.m4v': 'video/x-m4v',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo',
      '.ogg': 'audio/ogg',
      '.ogv': 'video/ogg',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.m4a': 'audio/mp4',
      '.aac': 'audio/aac',
      '.flac': 'audio/flac',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.avif': 'image/avif',
      '.bmp': 'image/bmp',
      '.ico': 'image/x-icon',
      '.pdf': 'application/pdf',
      '.txt': 'text/plain; charset=utf-8',
      '.md': 'text/markdown; charset=utf-8',
      '.csv': 'text/csv; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.zip': 'application/zip',
    };
    const contentType = contentTypeMap[ext] || 'application/octet-stream';
    const inlineSafe =
      contentType.startsWith('image/') ||
      contentType.startsWith('video/') ||
      contentType.startsWith('audio/');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (!inlineSafe) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (isNaN(start) || isNaN(end) || start > end || end >= stat.size) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
        return res.end();
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      res.setHeader('Content-Type', contentType);
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Type', contentType);
    return fs.createReadStream(filePath).pipe(res);
  });

  // ===========================================================================
  // Creator Publishing Studio & Infinite Channels Hub
  // ===========================================================================
  app.get('/api/creator/channels', socialLimiter, async (req, res) => {
    try {
      let viewerUid: string | null = null;
      let viewerEmail = '';
      if (req.headers.authorization?.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null);
        if (verified) {
          viewerUid = verified.uid;
          viewerEmail = verified.email;
        }
      }
      const mine = req.query.mine === 'true';
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      if (mine && !viewerUid) {
        return res.status(401).json({ error: 'Sign in to view your channels.' });
      }
      const channels = await listCreatorChannels({
        ownerUid: mine ? viewerUid! : undefined,
        ownerEmail: mine ? viewerEmail : undefined,
        search,
        viewerUid,
      });
      return res.json({ ok: true, channels });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load creator channels.',
      });
    }
  });

  app.post('/api/creator/channels', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const modStatus = await getUserStudioModerationStatus(actor.uid);
      if (modStatus.isBanned && !actor.isOwnerAdmin) {
        return res.status(403).json({
          error: `Your account is permanently banned from ApexNova Studio (${modStatus.strikesCount}/${STUDIO_MAX_STRIKES} safety flags).`,
          studioBanned: true,
          strikesCount: modStatus.strikesCount,
        });
      }
      const safety = screenStudioContentSafety({
        title: String(req.body?.name || ''),
        description: String(req.body?.bio || ''),
      });
      if (!safety.safe) {
        const strike = await recordStudioModerationStrike({
          targetUid: actor.uid,
          targetEmail: actor.email,
          category: safety.category || 'safety_violation',
          reason: safety.reason || 'Blocked unsafe channel metadata.',
          source: 'auto_safety',
        });
        return res.status(403).json({
          error: `${safety.reason} (Safety Strike ${strike.strikesCount}/${strike.maxStrikes}${strike.isBanned ? ' — PERMANENT STUDIO BAN APPLIED' : ''})`,
          safetyBlocked: true,
          strike,
        });
      }
      const channel = await createCreatorChannel({
        ownerUid: actor.uid,
        ownerEmail: actor.email,
        name: String(req.body?.name || ''),
        handle: typeof req.body?.handle === 'string' ? req.body.handle : undefined,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        avatarEmoji: typeof req.body?.avatarEmoji === 'string' ? req.body.avatarEmoji : undefined,
        iconUrl: typeof req.body?.iconUrl === 'string' ? req.body.iconUrl : null,
        avatarUrl: typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : null,
        bannerUrl: typeof req.body?.bannerUrl === 'string' ? req.body.bannerUrl : null,
        bannerGradient: typeof req.body?.bannerGradient === 'string' ? req.body.bannerGradient : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      });
      return res.status(201).json({ ok: true, channel });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not create creator channel.',
      });
    }
  });

  app.patch('/api/creator/channels/:id', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const modStatus = await getUserStudioModerationStatus(actor.uid);
      if (modStatus.isBanned && !actor.isOwnerAdmin) {
        return res.status(403).json({
          error: `Your account is permanently banned from ApexNova Studio (${modStatus.strikesCount}/${STUDIO_MAX_STRIKES} safety flags).`,
          studioBanned: true,
        });
      }
      if (typeof req.body?.name === 'string' || typeof req.body?.bio === 'string') {
        const safety = screenStudioContentSafety({
          title: String(req.body?.name || 'Channel'),
          description: String(req.body?.bio || ''),
        });
        if (!safety.safe) {
          return res.status(403).json({ error: safety.reason || 'Blocked unsafe channel metadata.', safetyBlocked: true });
        }
      }
      const updated = await updateCreatorChannel({
        channelId: String(req.params.id || ''),
        actorUid: actor.uid,
        actorEmail: actor.email,
        isOwnerAdmin: actor.isOwnerAdmin,
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        handle: typeof req.body?.handle === 'string' ? req.body.handle : undefined,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        avatarEmoji: typeof req.body?.avatarEmoji === 'string' ? req.body.avatarEmoji : undefined,
        iconUrl: req.body?.iconUrl !== undefined ? (typeof req.body.iconUrl === 'string' ? req.body.iconUrl : null) : undefined,
        avatarUrl: req.body?.avatarUrl !== undefined ? (typeof req.body.avatarUrl === 'string' ? req.body.avatarUrl : null) : undefined,
        bannerUrl: req.body?.bannerUrl !== undefined ? (typeof req.body.bannerUrl === 'string' ? req.body.bannerUrl : null) : undefined,
        bannerGradient: typeof req.body?.bannerGradient === 'string' ? req.body.bannerGradient : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      });
      if (!updated.ok) {
        return res.status(updated.status).json({ error: updated.error });
      }
      return res.json({ ok: true, channel: updated.channel });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not update creator channel.',
      });
    }
  });

  app.post(
    '/api/creator/channels/:id/follow',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const result = await toggleFollowCreatorChannel({
          channelId: String(req.params.id || ''),
          followerUid: actor.uid,
          followerName: actor.displayName,
        });
        if (!result) return res.status(404).json({ error: 'Channel not found.' });
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not update follow status.',
        });
      }
    }
  );

  app.get('/api/creator/moderation/status', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const status = await getUserStudioModerationStatus(req.user!.uid);
      return res.json({ ok: true, status });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not check Studio safety status.',
      });
    }
  });

  app.get('/api/creator/creations', socialLimiter, async (req, res) => {
    try {
      let viewerUid: string | null = null;
      const authHeader =
        (typeof req.headers['x-apex-auth-token'] === 'string' && req.headers['x-apex-auth-token']) ||
        (typeof req.headers.authorization === 'string' && req.headers.authorization) ||
        '';
      if (authHeader.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(authHeader).catch(() => null);
        if (verified) viewerUid = verified.uid;
      }

      const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
      const channelId = typeof req.query.channelId === 'string' ? req.query.channelId : undefined;
      const channelHandle = typeof req.query.channel === 'string' ? req.query.channel : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
      const dateRaw = typeof req.query.dateRange === 'string' ? req.query.dateRange : 'all';
      const dateRange =
        dateRaw === 'today' || dateRaw === 'week' || dateRaw === 'month' ? dateRaw : 'all';
      const srcRaw = typeof req.query.sourceFilter === 'string' ? req.query.sourceFilter : 'all';
      const sourceFilter = srcRaw === 'apex' || srcRaw === 'external' ? srcRaw : 'all';
      const minLikes = req.query.minLikes ? Number(req.query.minLikes) : undefined;
      const minViews = req.query.minViews ? Number(req.query.minViews) : undefined;
      const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
      const sort =
        sortRaw === 'newest' || sortRaw === 'views' || sortRaw === 'trending' ? sortRaw : 'popular';
      const includeDrafts = req.query.includeDrafts === 'true' && Boolean(viewerUid);
      const mineOnly = req.query.mine === 'true' && Boolean(viewerUid);

      const creations = await listPublishedCreations({
        kind,
        channelId,
        channelHandle,
        category,
        search,
        tag,
        dateRange,
        sourceFilter,
        minLikes: Number.isFinite(minLikes) ? minLikes : undefined,
        minViews: Number.isFinite(minViews) ? minViews : undefined,
        sort,
        viewerUid,
        includeDrafts,
        mineOnly,
      });
      return res.json({ ok: true, creations });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load published creations.',
      });
    }
  });

  app.get('/api/creator/creations/:id', socialLimiter, async (req, res) => {
    try {
      let viewerUid: string | null = null;
      let isAdmin = false;
      const authHeader =
        (typeof req.headers['x-apex-auth-token'] === 'string' && req.headers['x-apex-auth-token']) ||
        (typeof req.headers.authorization === 'string' && req.headers.authorization) ||
        '';
      if (authHeader.startsWith('Bearer ')) {
        const verified = await verifyFirebaseBearerUser(authHeader).catch(() => null);
        if (verified) {
          viewerUid = verified.uid;
          isAdmin = isOwnerAdminEmail(verified.email);
        }
      }

      const creation = await getPublishedCreationById(String(req.params.id || ''), false);
      if (!creation || creation.moderationStatus === 'removed') {
        return res.status(404).json({ error: 'Creation not found.' });
      }
      if (creation.moderationStatus === 'draft') {
        if (!viewerUid || (creation.authorUid !== viewerUid && !isAdmin)) {
          return res.status(404).json({ error: 'Creation not found.' });
        }
        return res.json({ ok: true, creation });
      }
      const viewed = await getPublishedCreationById(String(req.params.id || ''), true);
      return res.json({ ok: true, creation: viewed || creation });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to load creation.',
      });
    }
  });

  app.post('/api/creator/creations', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const modStatus = await getUserStudioModerationStatus(actor.uid);
      if (modStatus.isBanned && !actor.isOwnerAdmin) {
        return res.status(403).json({
          error: `Upload blocked: Your account is permanently banned from ApexNova Studio after reaching ${modStatus.strikesCount}/${STUDIO_MAX_STRIKES} safety flags.`,
          studioBanned: true,
          strikesCount: modStatus.strikesCount,
        });
      }

      const kindRaw = String(req.body?.kind || 'video');
      const kind: StudioCreationKind = (VALID_STUDIO_KINDS as readonly string[]).includes(kindRaw)
        ? (kindRaw as StudioCreationKind)
        : 'other';

      const isDraft = Boolean(req.body?.isDraft);
      const title = String(req.body?.title || '');
      const description = typeof req.body?.description === 'string' ? req.body.description : '';
      const tags = Array.isArray(req.body?.tags) ? req.body.tags.map((t: unknown) => String(t)) : [];
      const htmlGameCode = typeof req.body?.htmlGameCode === 'string' ? req.body.htmlGameCode : null;
      const promptText = typeof req.body?.promptText === 'string' ? req.body.promptText : null;
      const mediaFileName = typeof req.body?.mediaFileName === 'string' ? req.body.mediaFileName : null;

      // Strict automated safety check against nudity, explicit NSFW, gore, hate, and malicious uploads
      const safety = screenStudioContentSafety({
        title: title || (isDraft ? 'Untitled Draft' : ''),
        description,
        tags,
        fileName: mediaFileName,
        promptText,
        htmlGameCode,
      });

      if (!safety.safe) {
        const strike = await recordStudioModerationStrike({
          targetUid: actor.uid,
          targetEmail: actor.email,
          category: safety.category || 'safety_violation',
          reason: safety.reason || 'Content violated ApexNova Studio Safety Policy.',
          source: 'auto_safety',
        });
        return res.status(403).json({
          error: `Safety Violation Blocked: ${safety.reason} Strike ${strike.strikesCount}/${strike.maxStrikes}.${strike.isBanned ? ' You have reached 8 flags and are now permanently banned from ApexNova Studio.' : ''}`,
          safetyBlocked: true,
          strike,
        });
      }

      const creation = await createPublishedCreation({
        channelId: String(req.body?.channelId || ''),
        authorUid: actor.uid,
        authorEmail: actor.email,
        kind,
        title,
        description,
        category: typeof req.body?.category === 'string' ? req.body.category : 'General',
        tags,
        mediaUrl: typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : null,
        thumbnailUrl: typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl : null,
        mediaMimeType: typeof req.body?.mediaMimeType === 'string' ? req.body.mediaMimeType : null,
        mediaFileName,
        mediaSizeBytes:
          typeof req.body?.mediaSizeBytes === 'number' ? req.body.mediaSizeBytes : null,
        htmlGameCode,
        promptText,
        madeOutsideApex: Boolean(req.body?.madeOutsideApex),
        endScreen: req.body?.endScreen && typeof req.body.endScreen === 'object' ? req.body.endScreen : null,
        isDraft,
      });
      return res.status(201).json({ ok: true, creation });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not publish creation.',
      });
    }
  });

  app.post(
    '/api/creator/creations/:id/flag',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const catRaw = String(req.body?.category || 'nudity').trim().toLowerCase();
        const category: StudioSafetyCategory =
          catRaw in VALID_FLAG_CATEGORIES ? (catRaw as StudioSafetyCategory) : 'nudity';
        const reason =
          typeof req.body?.reason === 'string' && req.body.reason.trim()
            ? req.body.reason.trim().slice(0, 300)
            : VALID_FLAG_CATEGORIES[category];

        const result = await flagPublishedCreation({
          creationId: String(req.params.id || ''),
          reporterUid: actor.uid,
          category,
          reason,
          isAdmin: actor.isOwnerAdmin,
        });
        if (!result) return res.status(404).json({ error: 'Creation not found.' });
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not submit safety flag.',
        });
      }
    }
  );

  app.post(
    '/api/creator/creations/:id/like',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const result = await toggleLikePublishedCreation(String(req.params.id || ''), actor.uid);
        if (!result) return res.status(404).json({ error: 'Creation not found.' });
        return res.json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not update like.',
        });
      }
    }
  );

  app.post(
    '/api/creator/creations/:id/comments',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const text = String(req.body?.text || '');
        const safety = screenStudioContentSafety({ description: text });
        if (!safety.safe) {
          return res.status(403).json({
            error: `Comment blocked by Safety Shield: ${safety.reason}`,
          });
        }
        const result = await addCommentToPublishedCreation({
          creationId: String(req.params.id || ''),
          authorUid: actor.uid,
          authorName: actor.displayName,
          text,
        });
        if (!result) return res.status(404).json({ error: 'Creation not found.' });
        return res.status(201).json({ ok: true, ...result });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not add comment.',
        });
      }
    }
  );

  app.patch(
    '/api/creator/creations/:id',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
        const description =
          typeof req.body?.description === 'string' ? req.body.description : undefined;
        const tags = Array.isArray(req.body?.tags)
          ? req.body.tags.map((t: unknown) => String(t))
          : undefined;

        const safety = screenStudioContentSafety({
          title: title || '',
          description: description || '',
          tags: tags || [],
        });
        if (!safety.safe) {
          return res.status(403).json({
            error: `Edit blocked by Safety Shield: ${safety.reason}`,
          });
        }

        const kindRaw =
          typeof req.body?.kind === 'string' ? req.body.kind.trim().toLowerCase() : undefined;
        const kind: StudioCreationKind | undefined =
          kindRaw && (VALID_STUDIO_KINDS as readonly string[]).includes(kindRaw)
            ? (kindRaw as StudioCreationKind)
            : undefined;

        const result = await updatePublishedCreation({
          id: String(req.params.id || ''),
          actorUid: actor.uid,
          isOwnerAdmin: actor.isOwnerAdmin,
          title,
          description,
          category: typeof req.body?.category === 'string' ? req.body.category : undefined,
          tags,
          thumbnailUrl:
            req.body?.thumbnailUrl !== undefined
              ? typeof req.body.thumbnailUrl === 'string'
                ? req.body.thumbnailUrl
                : null
              : undefined,
          mediaUrl:
            req.body?.mediaUrl !== undefined
              ? typeof req.body.mediaUrl === 'string'
                ? req.body.mediaUrl
                : null
              : undefined,
          mediaMimeType:
            req.body?.mediaMimeType !== undefined
              ? typeof req.body.mediaMimeType === 'string'
                ? req.body.mediaMimeType
                : null
              : undefined,
          mediaFileName:
            req.body?.mediaFileName !== undefined
              ? typeof req.body.mediaFileName === 'string'
                ? req.body.mediaFileName
                : null
              : undefined,
          mediaSizeBytes:
            req.body?.mediaSizeBytes !== undefined
              ? typeof req.body.mediaSizeBytes === 'number'
                ? req.body.mediaSizeBytes
                : null
              : undefined,
          kind,
          isDraft:
            typeof req.body?.isDraft === 'boolean' ? Boolean(req.body.isDraft) : undefined,
          endScreen:
            req.body?.endScreen !== undefined
              ? req.body.endScreen && typeof req.body.endScreen === 'object'
                ? req.body.endScreen
                : null
              : undefined,
        });
        if (!result.ok) return res.status(result.status).json({ error: result.error });
        return res.json({ ok: true, creation: result.creation });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not update creation.',
        });
      }
    }
  );

  app.delete(
    '/api/creator/creations/:id',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const result = await deletePublishedCreation(
          String(req.params.id || ''),
          actor.uid,
          actor.isOwnerAdmin
        );
        if (!result.ok) return res.status(result.status).json({ error: result.error });
        return res.json({ ok: true });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Could not delete creation.',
        });
      }
    }
  );

  // Video & Creation Promotion Boost (tracks paid boost tiers in creator creation metadata)
  app.post(
    '/api/creator/creations/:id/promote',
    socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const creationId = String(req.params.id || '').trim();
        const existing = await getPublishedCreationById(creationId, false);
        if (!existing || existing.moderationStatus === 'removed') {
          return res.status(404).json({ error: 'Creation not found.' });
        }
        if (existing.authorUid !== actor.uid && !actor.isOwnerAdmin) {
          return res.status(403).json({ error: 'Only the creator or admin can promote this video.' });
        }

        const tierRaw = String(req.body?.tier || 'boost_starter').trim();
        const tierConfig: Record<string, { label: string; durationDays: number; budgetInrPaise: number; budgetUsdCents: number }> = {
          boost_starter: { label: 'Starter Spotlight · 48h', durationDays: 2, budgetInrPaise: 9900, budgetUsdCents: 199 },
          boost_pro: { label: 'Pro Feed Boost · 7 Days', durationDays: 7, budgetInrPaise: 29900, budgetUsdCents: 499 },
          boost_viral: { label: 'Sovereign Top Banner · 30 Days', durationDays: 30, budgetInrPaise: 79900, budgetUsdCents: 1299 },
        };
        const chosen = tierConfig[tierRaw] || tierConfig.boost_starter;
        const paymentReference = String(req.body?.paymentReference || '').trim();
        const billingChannel = req.body?.billingChannel === 'google_play' ? 'google_play' : 'web_upi';

        let verifiedActive = Boolean(actor.isOwnerAdmin);
        let normalizedOrderRef = paymentReference || `FOUNDER-${Date.now()}`;

        if (!verifiedActive) {
          if (billingChannel === 'google_play') {
            if (paymentReference.length < 10) {
              return res.status(400).json({
                error: 'Valid Google Play purchase token (min 10 characters) is required to activate promotion.',
              });
            }
            const existingPlayTx = await findTransactionByIdOrOrderRef(paymentReference).catch(() => null);
            const playEntitlement = getVerifiedPlayEntitlement(actor.uid);
            const matchesCompletedPlayTx = Boolean(
              existingPlayTx &&
                (existingPlayTx.status === 'completed' || existingPlayTx.status === 'verified') &&
                existingPlayTx.buyerUid === actor.uid
            );
            const matchesPlayPurchaseToken = Boolean(
              playEntitlement?.lastOrderId && playEntitlement.lastOrderId === paymentReference
            );
            if (!matchesCompletedPlayTx && !matchesPlayPurchaseToken) {
              return res.status(402).json({
                error: 'Google Play promotion payment could not be verified yet. Complete checkout via Google Play Billing first.',
              });
            }
            verifiedActive = true;
            normalizedOrderRef = paymentReference;
          } else {
            const utrCheck = validateUpiTransactionIdFormat(paymentReference);
            if (!utrCheck.valid) {
              return res.status(400).json({
                error: utrCheck.reason || 'Valid 12-digit UPI UTR transaction ID is required to submit promotion payment.',
              });
            }
            normalizedOrderRef = utrCheck.normalized;
            const existingTx = await findTransactionByIdOrOrderRef(normalizedOrderRef).catch(() => null);
            if (
              existingTx &&
              (existingTx.status === 'completed' || existingTx.status === 'verified') &&
              (existingTx.buyerUid === actor.uid ||
                (actor.email && existingTx.buyerEmail?.toLowerCase() === actor.email.toLowerCase()))
            ) {
              verifiedActive = true;
            } else {
              // Record pending UTR transaction in server ledger; never auto-activate 'promoted' until verified
              await recordPaymentTransaction({
                transactionId: normalizedOrderRef,
                orderRef: `PROMO-${creationId}-${Date.now()}`,
                paymentMethod: 'upi',
                itemId: `creator_promo_${tierRaw}`,
                itemName: `Promote Video: ${existing.title.slice(0, 60)} (${chosen.label})`,
                buyerUid: actor.uid,
                buyerEmail: actor.email || '',
                amountInrPaise: chosen.budgetInrPaise,
                currency: 'INR',
                payoutAccountMasked: getOwnerPayoutSummary().maskedUpi,
                status: 'pending_owner_confirmation',
                gatewayStatusNote: `Creator promotion (${creationId}, ${tierRaw}) by ${actor.displayName || existing.channel?.name || 'Creator'} awaiting UTR confirmation.`,
              }).catch(() => {});
            }
          }
        }

        const nowMs = Date.now();
        const expiresAt = new Date(nowMs + chosen.durationDays * 86_400_000).toISOString();
        const currentTags = Array.isArray(existing.tagsJson) ? existing.tagsJson : [];
        const mergedTags = verifiedActive
          ? Array.from(new Set([...currentTags.filter((t) => !t.startsWith('promo:')), 'promoted', `promo:${tierRaw}`]))
          : Array.from(new Set([...currentTags.filter((t) => !t.startsWith('promo:')), `promo_pending:${tierRaw}`]));
        const nextEndScreen = {
          ...(existing.endScreenJson && typeof existing.endScreenJson === 'object'
            ? existing.endScreenJson
            : { enabled: true, headline: existing.title, ctaLabel: 'Promoted Creator Showcase' }),
          promotion: {
            active: verifiedActive,
            status: verifiedActive ? 'active' : 'pending_verification',
            tier: tierRaw,
            badgeLabel: verifiedActive ? chosen.label : `${chosen.label} (Verifying Payment)`,
            billingChannel,
            orderRef: normalizedOrderRef,
            promotedAt: new Date(nowMs).toISOString(),
            expiresAt,
          },
        };

        const updated = await updatePublishedCreation({
          id: creationId,
          actorUid: actor.uid,
          isOwnerAdmin: actor.isOwnerAdmin,
          tags: mergedTags,
          endScreen: nextEndScreen,
        });
        if (!updated.ok) {
          return res.status(updated.status).json({ error: updated.error });
        }
        return res.status(verifiedActive ? 200 : 202).json({
          ok: true,
          pendingVerification: !verifiedActive,
          message: verifiedActive
            ? 'Promotion active! Your video now appears in the Promoted Discover spotlight.'
            : `Payment reference ${normalizedOrderRef} recorded and awaiting verification. Spotlight activates once confirmed.`,
          promotion: nextEndScreen.promotion,
          creation: updated.creation,
        });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to promote creation right now.',
        });
      }
    }
  );

  // ============================================================================
  // Native Phone / Multi-Device Web Push Notification Routes
  // ============================================================================
  app.get('/api/push/vapid-public-key', (_req, res) => {
    return res.json({ ok: true, publicKey: getVapidPublicKey() });
  });

  app.get('/api/push/vapid-status', (_req, res) => {
    return res.json({ ok: true, ...getVapidStatus() });
  });

  app.post('/api/push/subscribe', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const sub = (req.body?.subscription && typeof req.body.subscription === 'object'
        ? req.body.subscription
        : req.body) as Record<string, unknown>;
      const keys = (sub?.keys && typeof sub.keys === 'object' ? sub.keys : {}) as Record<string, unknown>;
      const saved = await upsertPushSubscription({
        userUid: actor.uid,
        endpoint: String(sub?.endpoint || ''),
        p256dh: String(keys?.p256dh || ''),
        auth: String(keys?.auth || ''),
        deviceLabel: typeof req.body?.deviceLabel === 'string' ? req.body.deviceLabel : 'Phone / Browser',
      });
      return res.status(201).json({ ok: true, subscriptionId: saved.id });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not register push device.',
      });
    }
  });

  app.delete('/api/push/subscribe', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const endpoint = String(req.body?.endpoint || '');
      if (endpoint) {
        await deletePushSubscription(endpoint, req.user!.uid);
      }
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not unsubscribe push device.',
      });
    }
  });

  app.post('/api/push/test', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const stats = await sendWebPushToUsers(
        [actor.uid],
        {
          kind: 'test',
          title: '✨ APEXNOVA Phone Alerts Active!',
          body: 'You will now receive instant dings, call ringtones, DM notifications, and announcements right on your phone.',
          url: '/app',
          tag: 'apex-push-test',
          vibrate: [160, 60, 160],
        },
        'high'
      );
      return res.json({ ok: true, ...stats });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not send test push.',
      });
    }
  });

  app.post('/api/push/ai-ready', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const title = String(req.body?.title || '✨ ApexNova AI Answered!').slice(0, 100);
      const preview = String(req.body?.preview || 'Your AI response or build is ready to view.').slice(0, 180);
      const stats = await sendWebPushToUsers(
        [actor.uid],
        {
          kind: 'ai_reply',
          title,
          body: preview,
          url: '/app',
          tag: 'apex-ai-reply',
          vibrate: [140, 60, 140],
        },
        'high'
      );
      return res.json({ ok: true, ...stats });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not send AI reply alert.',
      });
    }
  });

  // ──────────────────────────────────────────────────────────────────────────
  // ApexNova GamePilot — Premium Subscription-Gated AI Gaming Integration
  // ──────────────────────────────────────────────────────────────────────────
  const gamePilotLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
    label: 'ApexNova GamePilot',
  });

  const evaluateGamePilotAccess = (
    req: express.Request,
    authUser: { uid: string; email?: string | null } | null
  ) => {
    const isFounder = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    const isOwner = Boolean(authUser?.email && isOwnerAdminEmail(authUser.email));
    if (isOwner || isFounder) {
      return {
        entitled: true,
        tier: 'sovereign' as const,
        source: isOwner ? 'owner_admin' : 'founder_code',
        reason: isOwner ? 'Owner Sovereign access' : 'Founder access unlocked',
        expiresAt: null as string | null,
      };
    }
    if (!authUser) {
      return {
        entitled: false,
        tier: 'free' as const,
        source: 'guest',
        reason: 'Sign in and activate an eligible paid ApexNova subscription (Starter or higher) to unlock ApexNova GamePilot.',
        expiresAt: null as string | null,
      };
    }
    const playEntitlement = getVerifiedPlayEntitlement(authUser.uid);
    const sub = getEffectiveUserSubscription({
      uid: authUser.uid,
      email: authUser.email,
      playEntitlement,
    });
    const entitled = Boolean(sub.isActive && sub.tier !== 'free');
    return {
      entitled,
      tier: sub.tier,
      source: sub.source,
      reason: entitled
        ? `${sub.planName || sub.tier.toUpperCase()} active`
        : 'ApexNova GamePilot requires an active paid subscription (Starter, Plus, Pro, Ultra, or Sovereign).',
      expiresAt: sub.expiresAt,
    };
  };

  const requireGamePilotEntitlement = (
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const access = evaluateGamePilotAccess(req, req.user || null);
    if (!access.entitled) {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(403).json({
        ok: false,
        code: 'SUBSCRIPTION_REQUIRED',
        error: access.reason,
        access,
      });
    }
    return next();
  };

  app.get('/api/gamepilot/catalog', gamePilotLimiter, async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null);
      const access = evaluateGamePilotAccess(req, authUser);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({
        ok: true,
        tagline: 'Your AI. Your Game. Your Winning Strategy.',
        catalog: GAMEPILOT_CATALOG,
        modes: GAMEPILOT_MODES,
        access,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'Unable to load GamePilot catalog.' });
    }
  });

  app.get('/api/gamepilot/session', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const access = evaluateGamePilotAccess(req, actor);
    const session = getOrCreateUserGamePilotSession(actor.uid);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ ok: true, session, access });
  });

  app.post('/api/gamepilot/connect', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      if (!isValidGameId(body.gameId)) {
        return res.status(400).json({
          ok: false,
          error: 'Unsupported game selected. Only supported GamePilot adapters can be connected.',
        });
      }
      const catalogEntry = GAMEPILOT_CATALOG.find((g) => g.id === body.gameId)!;
      const requestedMethod = String(body.integrationMethod || catalogEntry.integrations[0]?.method || 'official_api') as GamePilotIntegrationMethod;
      const allowedMethod = catalogEntry.integrations.some((i) => i.method === requestedMethod)
        ? requestedMethod
        : catalogEntry.integrations[0].method;
      const mode = isValidModeId(body.mode) ? body.mode : 'victory_coach';

      const session = connectGamePilotSession({
        uid: actor.uid,
        gameId: body.gameId,
        integrationMethod: allowedMethod,
        mode,
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, session });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to connect GamePilot adapter.',
      });
    }
  });

  app.post('/api/gamepilot/disconnect', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const session = disconnectGamePilotSession(actor.uid);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ ok: true, session });
  });

  app.post('/api/gamepilot/telemetry', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const session = getOrCreateUserGamePilotSession(actor.uid);
      const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
      if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
        return res.status(400).json({ ok: false, error: 'Telemetry payload must be a JSON object.' });
      }
      const normalized = await normalizeAndStoreTelemetry({
        uid: actor.uid,
        gameId,
        payload: body.payload as Record<string, unknown>,
        sourceLabel: typeof body.sourceLabel === 'string' ? body.sourceLabel.slice(0, 80) : 'Live Client / Telemetry Input',
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, telemetry: normalized });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to process game telemetry.',
      });
    }
  });

  // Token-authenticated official Dota 2 Valve GSI / Local Bridge webhook
  app.post('/api/gamepilot/telemetry/gsi', gamePilotLimiter, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const uid = String(body.uid || req.query.uid || '').trim();
      const authObj = (body.auth && typeof body.auth === 'object' ? body.auth : {}) as Record<string, unknown>;
      const token = String(body.token || authObj.token || req.headers['x-gamepilot-token'] || '').trim();
      if (!uid || !token || !verifyGamePilotGsiToken(uid, token)) {
        return res.status(401).json({ ok: false, error: 'Invalid or missing GamePilot GSI webhook token.' });
      }
      const playEntitlement = getVerifiedPlayEntitlement(uid);
      const sub = getEffectiveUserSubscription({ uid, playEntitlement });
      if (!sub.isActive || sub.tier === 'free') {
        return res.status(403).json({
          ok: false,
          code: 'SUBSCRIPTION_REQUIRED',
          error: 'Active paid GamePilot subscription required for GSI webhook ingestion.',
        });
      }
      const session = getOrCreateUserGamePilotSession(uid);
      const targetGameId = isValidGameId(body.gameId)
        ? body.gameId
        : body.hero || body.map
        ? 'dota2'
        : session.gameId;
      const normalized = await normalizeAndStoreTelemetry({
        uid,
        gameId: targetGameId,
        payload: body,
        sourceLabel: 'HTTP GSI Webhook',
      });
      return res.json({ ok: true, telemetry: normalized });
    } catch {
      return res.status(500).json({ ok: false, error: 'GSI telemetry ingestion error.' });
    }
  });

  app.post('/api/gamepilot/analyze', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const session = getOrCreateUserGamePilotSession(actor.uid);
      const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
      const mode = isValidModeId(body.mode) ? body.mode : session.mode;
      const prompt = String(body.prompt || '').slice(0, 2200);
      const safety = assertFairPlaySafePrompt(prompt);
      if (!safety.safe) {
        return res.status(400).json({ ok: false, error: safety.reason, code: 'FAIR_PLAY_BLOCKED' });
      }

      const screenshotBase64 =
        typeof body.screenshotBase64 === 'string'
          ? body.screenshotBase64.replace(/^data:[^;]+;base64,/, '')
          : undefined;
      if (screenshotBase64 && screenshotBase64.length > 2_500_000) {
        return res.status(400).json({ ok: false, error: 'Captured frame exceeds 1.8 MB limit.' });
      }
      const screenshotMime =
        typeof body.screenshotMime === 'string' && /^image\/(png|jpeg|webp)$/i.test(body.screenshotMime)
          ? body.screenshotMime
          : 'image/jpeg';

      const access = evaluateGamePilotAccess(req, actor);
      const result = await runGamePilotCoachAnalysis({
        uid: actor.uid,
        gameId,
        mode,
        prompt,
        screenshotBase64,
        screenshotMime,
        isFounder: access.tier === 'sovereign',
      });

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({
        ok: true,
        ...result,
        session: getOrCreateUserGamePilotSession(actor.uid),
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'GamePilot analysis failed.',
      });
    }
  });

  app.post('/api/gamepilot/practice/session', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const session = getOrCreateUserGamePilotSession(actor.uid);
      const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
      const entry = recordPracticeSessionEntry({
        uid: actor.uid,
        gameId,
        drillTopic: String(body.drillTopic || 'Tactical Review'),
        score: Number(body.score ?? 75),
        strengths: String(body.strengths || ''),
        focusNext: String(body.focusNext || ''),
      });
      return res.json({
        ok: true,
        entry,
        practiceHistory: getOrCreateUserGamePilotSession(actor.uid).practiceHistory,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'Unable to record practice session.' });
    }
  });

  app.post('/api/gamepilot/automation/plan', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const session = getOrCreateUserGamePilotSession(actor.uid);
      const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
      const goal = String(body.goal || '').slice(0, 220);
      const safety = assertFairPlaySafePrompt(goal);
      if (!safety.safe) {
        return res.status(400).json({ ok: false, error: safety.reason, code: 'FAIR_PLAY_BLOCKED' });
      }
      const plan = createAutomationPlanForGame({
        uid: actor.uid,
        gameId,
        goal,
      });
      return res.json({ ok: true, plan });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Automation plan unavailable for this game.',
      });
    }
  });

  app.post('/api/gamepilot/automation/action', gamePilotLimiter, requireAuth, requireGamePilotEntitlement, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const action = String(body.action || '') as 'approve_step' | 'approve_all' | 'emergency_stop';
    if (!['approve_step', 'approve_all', 'emergency_stop'].includes(action)) {
      return res.status(400).json({ ok: false, error: 'Invalid automation control action.' });
    }
    const plan = updateAutomationPlanStepOrStop({
      uid: actor.uid,
      action,
      stepIndex: typeof body.stepIndex === 'number' ? body.stepIndex : undefined,
    });
    return res.json({ ok: true, plan });
  });

  // Ensure the official Founder Creator channel exists on boot
  void ensureOfficialCreatorChannel().catch((e) =>
    console.warn('[CreatorHub] Official channel seed warning:', e)
  );

  const httpServer = http.createServer(app);
  // Keep browser↔server TCP sockets warm across consecutive chat turns
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  attachLiveVoiceWebSocket(httpServer);
  attachMultiplayerWebSocket(httpServer);

  // ===========================================================================
  // External Asset Hosting, CDN Manifest & Private Signed URLs
  // ===========================================================================
  const privateAssetUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_PRIVATE_UPLOAD_BYTES,
    },
  });

  app.get('/api/assets/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      ...getExternalStorageStatus(),
    });
  });

  app.get('/api/assets/manifest', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json(buildPublicAssetManifestPayload());
  });

  app.get('/api/assets/public/*', (req, res) => {
    try {
      const requestedKey = String((req.params as Record<string, string>)[0] || '');
      if (!requestedKey || requestedKey.includes('..') || requestedKey.includes('\0')) {
        return res.status(400).json({ ok: false, error: 'Invalid asset path.' });
      }
      const { descriptor, absPath } = resolvePublicAssetDiskPath(requestedKey);
      if (!descriptor || !absPath) {
        return res.status(404).json({ ok: false, error: 'External public asset not found.' });
      }
      const stat = fs.statSync(absPath);
      const etag = `"apex-${descriptor.version}-${stat.size}-${Math.floor(stat.mtimeMs)}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', descriptor.cacheControl);
      res.setHeader('Content-Type', descriptor.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
      }
      res.setHeader('Content-Length', String(stat.size));
      return fs.createReadStream(absPath).pipe(res);
    } catch {
      return res.status(400).json({ ok: false, error: 'Unable to serve external asset.' });
    }
  });

  app.post(
    '/api/assets/private/upload',
    mediaLimiter,
    requireAuth,
    (req, res, next) => {
      privateAssetUpload.single('file')(req, res, (err) => {
        if (err) {
          const isSize =
            typeof err === 'object' &&
            err !== null &&
            'code' in err &&
            (err as { code?: string }).code === 'LIMIT_FILE_SIZE';
          return res.status(isSize ? 413 : 400).json({
            ok: false,
            error: isSize
              ? `File exceeds the ${Math.round(MAX_PRIVATE_UPLOAD_BYTES / (1024 * 1024))} MB limit.`
              : err instanceof Error
                ? err.message
                : 'Private asset upload rejected.',
          });
        }
        next();
      });
    },
    (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const file = req.file;
        if (!file) {
          return res.status(400).json({ ok: false, error: 'Please select a file to upload.' });
        }
        const record = savePrivateAssetRecord({
          ownerUid: actor.uid,
          originalName: file.originalname || 'file',
          mimeType: file.mimetype || 'application/octet-stream',
          buffer: file.buffer,
        });
        const signed = createPrivateSignedDownloadUrl({ record, expiresInSeconds: 300 });
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(201).json({
          ok: true,
          asset: {
            id: record.id,
            originalName: record.originalName,
            mimeType: record.mimeType,
            sizeBytes: record.sizeBytes,
            sha256: record.sha256,
            createdAt: record.createdAt,
          },
          signedUrl: signed.url,
          expiresAt: signed.expiresAt,
        });
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode) || 400
            : 400;
        return res.status(statusCode).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Private upload failed.',
        });
      }
    }
  );

  app.get('/api/assets/private/list', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const records = listPrivateAssetsForOwner(actor.uid).map((r) => ({
      id: r.id,
      originalName: r.originalName,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      createdAt: r.createdAt,
    }));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ ok: true, assets: records });
  });

  app.get('/api/assets/private/signed-url', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const id = String(req.query.id || '').trim();
    const ttl = Number(req.query.ttl || 300);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'Missing private asset id.' });
    }
    const record = getPrivateAssetById(id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'Private asset not found.' });
    }
    if (record.ownerUid !== actor.uid) {
      return res.status(403).json({ ok: false, error: 'You do not have permission to access this private asset.' });
    }
    const signed = createPrivateSignedDownloadUrl({
      record,
      expiresInSeconds: Number.isFinite(ttl) ? ttl : 300,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({
      ok: true,
      id: record.id,
      signedUrl: signed.url,
      expiresAt: signed.expiresAt,
    });
  });

  app.delete('/api/assets/private/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    const result = deletePrivateAssetForOwner(String(req.params.id || ''), actor.uid);
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true });
  });

  app.get('/api/assets/private/file/:id', (req, res) => {
    const result = verifyPrivateSignedDownloadParams({
      id: String(req.params.id || ''),
      uid: String(req.query.uid || ''),
      exp: String(req.query.exp || ''),
      sig: String(req.query.sig || ''),
    });
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    const stat = fs.statSync(result.filePath);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', result.record.mimeType);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.record.originalName.replace(/["\\\r\n]/g, '_')}"`
    );
    return fs.createReadStream(result.filePath).pipe(res);
  });

  // Return clean JSON 404 for unknown /api/* routes instead of falling through to SPA index.html
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  // Serve Frontend with immutable long-term caching on fingerprinted Vite bundles
  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        etag: true,
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`ApexNova AI server listening on http://0.0.0.0:${PORT}`);
      void warmUpTurboConnection();
      startUpstreamKeepAlive();
    });
  } else {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    // Initialize Vite asynchronously while binding port 3000 immediately so readiness probes succeed without delay
    let viteInstance: Awaited<ReturnType<typeof import('vite').createServer>> | null = null;
    const viteReadyPromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: !hmrDisabled,
            ws: hmrDisabled ? false : { server: httpServer },
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteInstance = vite;
        return vite;
      })
      .catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
        throw err;
      });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const vite = viteInstance ?? (await viteReadyPromise);
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) return next();
          const patched = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled via DISABLE_HMR=true */'
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          return res.send(patched);
        } catch {
          return next();
        }
      });
    }

    app.use(async (req, res, next) => {
      try {
        const vite = viteInstance ?? (await viteReadyPromise);
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`ApexNova AI server listening on http://0.0.0.0:${PORT}`);
      // Non-blocking boot warmup + active keep-alive so consecutive prompts always hit a hot TLS socket
      void warmUpTurboConnection();
      startUpstreamKeepAlive();
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start ApexNova AI server:', err);
  process.exit(1);
});
