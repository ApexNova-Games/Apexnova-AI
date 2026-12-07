import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { VerifiedPlayEntitlement } from './playBillingService.ts';

export type SubscriptionTierId =
  | 'free'
  | 'starter'
  | 'plus'
  | 'pro'
  | 'ultra'
  | 'sovereign'
  | 'founder';

export type SubscriptionSource =
  | 'owner_grant'
  | 'upi'
  | 'crypto'
  | 'google_play'
  | 'trial'
  | 'reward'
  | 'none';

export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'revoked';

export const ALLOWED_SUBSCRIPTION_TIERS: readonly SubscriptionTierId[] = [
  'free',
  'starter',
  'plus',
  'pro',
  'ultra',
  'sovereign',
  'founder',
];

const TIER_RANK: Record<SubscriptionTierId, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  pro: 3,
  ultra: 4,
  sovereign: 5,
  founder: 6,
};

export interface ServerSubscriptionRecord {
  id: string;
  key: string;
  uid: string | null;
  email: string | null;
  displayName: string | null;
  tier: SubscriptionTierId;
  status: SubscriptionStatus;
  source: SubscriptionSource;
  planName: string;
  grantedBy: string;
  note: string;
  startedAt: string;
  expiresAt: string | null;
  updatedAt: string;
}

export interface KnownUserDirectoryRecord {
  uid: string;
  email: string | null;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  device: string;
  lastView: string;
  firstSeenAt: string;
  lastSeenAt: string;
  totalHeartbeats: number;
}

export interface LiveOnlineUser {
  uid: string;
  email: string | null;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  currentView: string;
  device: string;
  connectedAt: string;
  lastSeenAt: string;
  isWebSocketConnected: boolean;
}

export interface LiveOnlineGuest {
  sessionId: string;
  currentView: string;
  device: string;
  connectedAt: string;
  lastSeenAt: string;
}

interface PersistedOwnerBackendStore {
  version: number;
  subscriptions: Record<string, ServerSubscriptionRecord>;
  knownUsers: Record<string, KnownUserDirectoryRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'owner-backend-store.json');
const ONLINE_TTL_MS = 120_000; // 2 minutes active presence window

let persistedCache: PersistedOwnerBackendStore | null = null;
const onlineUsersMap = new Map<string, LiveOnlineUser>();
const onlineGuestsMap = new Map<string, LiveOnlineGuest>();

function normalizeEmail(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || clean.length > 254 || !clean.includes('@')) return null;
  return clean;
}

function normalizeUid(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().slice(0, 128);
  return clean.length > 0 ? clean : null;
}

function canonicalSubscriptionKey(uid?: string | null, email?: string | null): string | null {
  const cleanUid = normalizeUid(uid);
  if (cleanUid) return `uid:${cleanUid}`;
  const cleanEmail = normalizeEmail(email);
  if (cleanEmail) return `email:${cleanEmail}`;
  return null;
}

function ensureStoreLoaded(): PersistedOwnerBackendStore {
  if (persistedCache) return persistedCache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedOwnerBackendStore>;
      persistedCache = {
        version: 1,
        subscriptions:
          parsed.subscriptions && typeof parsed.subscriptions === 'object'
            ? parsed.subscriptions
            : {},
        knownUsers:
          parsed.knownUsers && typeof parsed.knownUsers === 'object' ? parsed.knownUsers : {},
      };
      return persistedCache;
    }
  } catch {
    // Initialize fresh store if unreadable or corrupted
  }
  persistedCache = { version: 1, subscriptions: {}, knownUsers: {} };
  return persistedCache;
}

function persistStore(store: PersistedOwnerBackendStore): void {
  persistedCache = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Non-fatal in read-only filesystem environments; in-memory state remains active
  }
}

function pruneStalePresence(nowMs = Date.now()): void {
  for (const [uid, entry] of onlineUsersMap.entries()) {
    const lastMs = Date.parse(entry.lastSeenAt);
    if (!Number.isFinite(lastMs) || nowMs - lastMs > ONLINE_TTL_MS) {
      onlineUsersMap.delete(uid);
    }
  }
  for (const [sid, entry] of onlineGuestsMap.entries()) {
    const lastMs = Date.parse(entry.lastSeenAt);
    if (!Number.isFinite(lastMs) || nowMs - lastMs > ONLINE_TTL_MS) {
      onlineGuestsMap.delete(sid);
    }
  }
}

export function detectDeviceLabel(userAgent?: string | null, explicitDevice?: string | null): string {
  if (explicitDevice && typeof explicitDevice === 'string' && explicitDevice.trim().length > 0) {
    return explicitDevice.trim().slice(0, 48);
  }
  const ua = (userAgent || '').toLowerCase();
  if (!ua) return 'Web';
  if (ua.includes('android')) return 'Android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ios')) return 'iOS';
  if (ua.includes('windows')) return 'Windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS';
  if (ua.includes('linux')) return 'Linux';
  return 'Web';
}

export function recordPresenceHeartbeat(params: {
  uid?: string | null;
  email?: string | null;
  displayName?: string | null;
  username?: string | null;
  photoUrl?: string | null;
  guestSessionId?: string | null;
  currentView?: string | null;
  device?: string | null;
  userAgent?: string | null;
}): { trackedAs: 'user' | 'guest'; serverTimeIso: string } {
  const nowIso = new Date().toISOString();
  pruneStalePresence(Date.now());

  const cleanUid = normalizeUid(params.uid);
  const cleanEmail = normalizeEmail(params.email);
  const cleanView = (params.currentView || 'workspace').toString().trim().slice(0, 64) || 'workspace';
  const device = detectDeviceLabel(params.userAgent, params.device);

  if (cleanUid) {
    const existing = onlineUsersMap.get(cleanUid);
    const displayName =
      (params.displayName || existing?.displayName || cleanEmail?.split('@')[0] || 'ApexNova User')
        .toString()
        .trim()
        .slice(0, 80);

    onlineUsersMap.set(cleanUid, {
      uid: cleanUid,
      email: cleanEmail || existing?.email || null,
      displayName,
      username: params.username?.trim().slice(0, 40) || existing?.username || null,
      photoUrl: params.photoUrl ?? existing?.photoUrl ?? null,
      currentView: cleanView,
      device,
      connectedAt: existing?.connectedAt || nowIso,
      lastSeenAt: nowIso,
      isWebSocketConnected: existing?.isWebSocketConnected || false,
    });

    // Also persist to local knownUsers mirror so owner always sees user info even without DB
    const store = ensureStoreLoaded();
    const prevKnown = store.knownUsers[cleanUid];
    store.knownUsers[cleanUid] = {
      uid: cleanUid,
      email: cleanEmail || prevKnown?.email || null,
      displayName,
      username: params.username?.trim().slice(0, 40) || prevKnown?.username || null,
      photoUrl: params.photoUrl ?? prevKnown?.photoUrl ?? null,
      device,
      lastView: cleanView,
      firstSeenAt: prevKnown?.firstSeenAt || nowIso,
      lastSeenAt: nowIso,
      totalHeartbeats: (prevKnown?.totalHeartbeats || 0) + 1,
    };

    // If an email-keyed subscription was pre-granted before the user first signed in, link their UID automatically!
    if (cleanEmail) {
      const emailKey = `email:${cleanEmail}`;
      const uidKey = `uid:${cleanUid}`;
      const emailSub = store.subscriptions[emailKey];
      if (emailSub && !store.subscriptions[uidKey]) {
        store.subscriptions[uidKey] = {
          ...emailSub,
          key: uidKey,
          uid: cleanUid,
          displayName: emailSub.displayName || displayName,
          updatedAt: nowIso,
        };
        delete store.subscriptions[emailKey];
      }
    }

    persistStore(store);
    return { trackedAs: 'user', serverTimeIso: nowIso };
  }

  const cleanGuestId =
    (params.guestSessionId || '').toString().trim().slice(0, 80) ||
    `guest_${crypto.randomBytes(6).toString('hex')}`;
  const prevGuest = onlineGuestsMap.get(cleanGuestId);
  onlineGuestsMap.set(cleanGuestId, {
    sessionId: cleanGuestId,
    currentView: cleanView,
    device,
    connectedAt: prevGuest?.connectedAt || nowIso,
    lastSeenAt: nowIso,
  });

  // Cap in-memory guest table to avoid unbounded growth under spam
  if (onlineGuestsMap.size > 5000) {
    const oldestKey = onlineGuestsMap.keys().next().value;
    if (oldestKey) onlineGuestsMap.delete(oldestKey);
  }

  return { trackedAs: 'guest', serverTimeIso: nowIso };
}

export function getLivePresenceSnapshot(wsOnlineUids?: Set<string>): {
  onlineUsersCount: number;
  onlineSignedInCount: number;
  onlineGuestsCount: number;
  onlineUsers: LiveOnlineUser[];
  activeGuests: LiveOnlineGuest[];
} {
  const nowIso = new Date().toISOString();
  pruneStalePresence(Date.now());
  const store = ensureStoreLoaded();

  const mergedUsers = new Map<string, LiveOnlineUser>();
  for (const [uid, entry] of onlineUsersMap.entries()) {
    mergedUsers.set(uid, {
      ...entry,
      isWebSocketConnected: Boolean(wsOnlineUids?.has(uid)) || entry.isWebSocketConnected,
    });
  }

  if (wsOnlineUids) {
    for (const uid of wsOnlineUids) {
      if (!mergedUsers.has(uid)) {
        const known = store.knownUsers[uid];
        mergedUsers.set(uid, {
          uid,
          email: known?.email || null,
          displayName: known?.displayName || 'Live User',
          username: known?.username || null,
          photoUrl: known?.photoUrl || null,
          currentView: known?.lastView || 'workspace',
          device: known?.device || 'Web',
          connectedAt: known?.lastSeenAt || nowIso,
          lastSeenAt: nowIso,
          isWebSocketConnected: true,
        });
      }
    }
  }

  const onlineUsers = Array.from(mergedUsers.values()).sort(
    (a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt)
  );
  const activeGuests = Array.from(onlineGuestsMap.values()).sort(
    (a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt)
  );

  return {
    onlineUsersCount: onlineUsers.length + activeGuests.length,
    onlineSignedInCount: onlineUsers.length,
    onlineGuestsCount: activeGuests.length,
    onlineUsers,
    activeGuests,
  };
}

function isSubscriptionExpired(record: ServerSubscriptionRecord, nowMs = Date.now()): boolean {
  if (!record.expiresAt) return false;
  const expMs = Date.parse(record.expiresAt);
  return Number.isFinite(expMs) && expMs <= nowMs;
}

export function grantOrUpdateUserSubscription(params: {
  uid?: string | null;
  email?: string | null;
  displayName?: string | null;
  tier: string;
  durationDays?: number | null;
  status?: SubscriptionStatus;
  source?: SubscriptionSource;
  planName?: string;
  grantedBy: string;
  note?: string;
}): ServerSubscriptionRecord {
  const cleanTier = String(params.tier || '').trim().toLowerCase() as SubscriptionTierId;
  if (!ALLOWED_SUBSCRIPTION_TIERS.includes(cleanTier)) {
    throw new Error(
      `Invalid subscription tier. Allowed tiers: ${ALLOWED_SUBSCRIPTION_TIERS.join(', ')}.`
    );
  }

  const cleanUid = normalizeUid(params.uid);
  const cleanEmail = normalizeEmail(params.email);
  if (!cleanUid && !cleanEmail) {
    throw new Error('Provide either a user email or user UID to update their subscription.');
  }

  const store = ensureStoreLoaded();
  const now = new Date();
  const nowIso = now.toISOString();

  // Resolve UID from knownUsers if owner provided only an email
  let resolvedUid = cleanUid;
  let resolvedEmail = cleanEmail;
  let resolvedName = params.displayName?.trim().slice(0, 80) || null;

  if (!resolvedUid && resolvedEmail) {
    const matchedKnown = Object.values(store.knownUsers).find(
      (u) => u.email && u.email.toLowerCase() === resolvedEmail
    );
    if (matchedKnown) {
      resolvedUid = matchedKnown.uid;
      resolvedName = resolvedName || matchedKnown.displayName;
    }
  } else if (resolvedUid && !resolvedEmail) {
    const matchedKnown = store.knownUsers[resolvedUid];
    if (matchedKnown) {
      resolvedEmail = matchedKnown.email;
      resolvedName = resolvedName || matchedKnown.displayName;
    }
  }

  const key = canonicalSubscriptionKey(resolvedUid, resolvedEmail);
  if (!key) {
    throw new Error('Unable to resolve canonical subscription identifier.');
  }

  // Clean up duplicate email-keyed entry if we now have a UID key
  if (resolvedUid && resolvedEmail) {
    const staleEmailKey = `email:${resolvedEmail}`;
    if (staleEmailKey !== key && store.subscriptions[staleEmailKey]) {
      delete store.subscriptions[staleEmailKey];
    }
  }

  const existing = store.subscriptions[key];
  let expiresAt: string | null = null;
  if (cleanTier !== 'free' && params.durationDays !== null && params.durationDays !== undefined) {
    const days = Math.round(Number(params.durationDays));
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      throw new Error('durationDays must be between 1 and 3650 days (or null for lifetime).');
    }
    expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
  }

  const resolvedStatus: SubscriptionStatus =
    cleanTier === 'free'
      ? 'revoked'
      : params.status === 'trial'
      ? 'trial'
      : params.status === 'revoked'
      ? 'revoked'
      : 'active';

  const defaultPlanName =
    cleanTier === 'free'
      ? 'Free Plan'
      : `ApexNova ${cleanTier.charAt(0).toUpperCase() + cleanTier.slice(1)}`;

  const record: ServerSubscriptionRecord = {
    id: existing?.id || `sub_${crypto.randomBytes(6).toString('hex')}`,
    key,
    uid: resolvedUid,
    email: resolvedEmail || existing?.email || null,
    displayName: resolvedName || existing?.displayName || null,
    tier: cleanTier,
    status: resolvedStatus,
    source: params.source || (cleanTier === 'free' ? 'none' : 'owner_grant'),
    planName: (params.planName || defaultPlanName).trim().slice(0, 80),
    grantedBy: params.grantedBy.trim().slice(0, 120),
    note: (params.note || '').trim().slice(0, 240),
    startedAt: existing?.startedAt || nowIso,
    expiresAt: resolvedStatus === 'revoked' ? nowIso : expiresAt,
    updatedAt: nowIso,
  };

  store.subscriptions[key] = record;
  persistStore(store);
  return record;
}

export function revokeUserSubscription(params: {
  keyOrUidOrEmail: string;
  revokedBy: string;
}): ServerSubscriptionRecord | null {
  const store = ensureStoreLoaded();
  const raw = params.keyOrUidOrEmail.trim();
  if (!raw) return null;

  let targetKey: string | null = null;
  if (store.subscriptions[raw]) {
    targetKey = raw;
  } else if (store.subscriptions[`uid:${raw}`]) {
    targetKey = `uid:${raw}`;
  } else if (store.subscriptions[`email:${raw.toLowerCase()}`]) {
    targetKey = `email:${raw.toLowerCase()}`;
  } else {
    const found = Object.values(store.subscriptions).find(
      (s) =>
        s.id === raw ||
        s.uid === raw ||
        (s.email && s.email.toLowerCase() === raw.toLowerCase())
    );
    if (found) targetKey = found.key;
  }

  if (!targetKey) return null;
  const existing = store.subscriptions[targetKey];
  const nowIso = new Date().toISOString();
  const updated: ServerSubscriptionRecord = {
    ...existing,
    tier: 'free',
    status: 'revoked',
    source: 'none',
    planName: 'Free Plan',
    grantedBy: params.revokedBy.trim().slice(0, 120),
    note: 'Revoked by Owner',
    expiresAt: nowIso,
    updatedAt: nowIso,
  };
  store.subscriptions[targetKey] = updated;
  persistStore(store);
  return updated;
}

export function inferSubscriptionFromItemName(
  itemName: string,
  amountInrPaise: number
): { tier: SubscriptionTierId; durationDays: number } {
  const lower = (itemName || '').toLowerCase();
  let tier: SubscriptionTierId = 'starter';
  if (lower.includes('founder')) tier = 'founder';
  else if (lower.includes('sovereign')) tier = 'sovereign';
  else if (lower.includes('ultra')) tier = 'ultra';
  else if (lower.includes('pro') || lower.includes('studio') || lower.includes('team')) tier = 'pro';
  else if (lower.includes('plus') || lower.includes('99') || lower.includes('lite') || lower.includes('semester'))
    tier = 'plus';
  else if (amountInrPaise >= 299900) tier = 'sovereign';
  else if (amountInrPaise >= 149900) tier = 'ultra';
  else if (amountInrPaise >= 49900) tier = 'pro';
  else if (amountInrPaise >= 9900) tier = 'plus';

  let durationDays = 30;
  if (lower.includes('annual') || lower.includes('year') || lower.includes('founder')) {
    durationDays = 365;
  } else if (lower.includes('semester') || lower.includes('120')) {
    durationDays = 120;
  } else if (lower.includes('7d') || lower.includes('7-day') || lower.includes('weekly')) {
    durationDays = 7;
  } else if (lower.includes('24h') || lower.includes('1-day') || lower.includes('day pass')) {
    durationDays = 1;
  }

  return { tier, durationDays };
}

export function recordSubscriptionFromVerifiedPayment(params: {
  buyerUid?: string | null;
  buyerEmail?: string | null;
  buyerName?: string | null;
  itemName: string;
  amountInrPaise: number;
  paymentMethod: 'upi' | 'crypto';
  transactionId: string;
  ownerEmail: string;
}): ServerSubscriptionRecord | null {
  if (!params.buyerUid && !params.buyerEmail) return null;
  const { tier, durationDays } = inferSubscriptionFromItemName(
    params.itemName,
    params.amountInrPaise
  );
  return grantOrUpdateUserSubscription({
    uid: params.buyerUid,
    email: params.buyerEmail,
    displayName: params.buyerName,
    tier,
    durationDays,
    status: 'active',
    source: params.paymentMethod,
    planName: params.itemName.slice(0, 80),
    grantedBy: params.ownerEmail,
    note: `Auto-activated from verified ${params.paymentMethod.toUpperCase()} payment ${params.transactionId}`,
  });
}

export interface EffectiveUserSubscription {
  tier: SubscriptionTierId;
  isActive: boolean;
  status: SubscriptionStatus;
  source: SubscriptionSource;
  planName: string;
  expiresAt: string | null;
  updatedAt: string | null;
}

export function getEffectiveUserSubscription(params: {
  uid?: string | null;
  email?: string | null;
  playEntitlement?: VerifiedPlayEntitlement | null;
}): EffectiveUserSubscription {
  const store = ensureStoreLoaded();
  const cleanUid = normalizeUid(params.uid);
  const cleanEmail = normalizeEmail(params.email);
  const nowMs = Date.now();

  let best: EffectiveUserSubscription = {
    tier: 'free',
    isActive: false,
    status: 'expired',
    source: 'none',
    planName: 'Free Plan',
    expiresAt: null,
    updatedAt: null,
  };

  // Check persisted subscriptions by UID and by Email
  const candidates: ServerSubscriptionRecord[] = [];
  if (cleanUid && store.subscriptions[`uid:${cleanUid}`]) {
    candidates.push(store.subscriptions[`uid:${cleanUid}`]);
  }
  if (cleanEmail && store.subscriptions[`email:${cleanEmail}`]) {
    candidates.push(store.subscriptions[`email:${cleanEmail}`]);
  }
  if (cleanEmail) {
    for (const rec of Object.values(store.subscriptions)) {
      if (rec.email && rec.email.toLowerCase() === cleanEmail && !candidates.includes(rec)) {
        candidates.push(rec);
      }
    }
  }

  for (const rec of candidates) {
    if (rec.status === 'revoked' || rec.tier === 'free') continue;
    if (isSubscriptionExpired(rec, nowMs)) continue;
    if (TIER_RANK[rec.tier] > TIER_RANK[best.tier]) {
      best = {
        tier: rec.tier,
        isActive: true,
        status: rec.status,
        source: rec.source,
        planName: rec.planName,
        expiresAt: rec.expiresAt,
        updatedAt: rec.updatedAt,
      };
    }
  }

  // Merge Google Play verified entitlement if higher tier and active
  const play = params.playEntitlement;
  if (play && play.tier && play.tier !== 'free') {
    const playExpired =
      typeof play.passExpiresAt === 'number' && play.passExpiresAt > 0 && play.passExpiresAt <= nowMs;
    const playTier = play.tier as SubscriptionTierId;
    if (!playExpired && ALLOWED_SUBSCRIPTION_TIERS.includes(playTier)) {
      if (TIER_RANK[playTier] > TIER_RANK[best.tier]) {
        best = {
          tier: playTier,
          isActive: true,
          status: 'active',
          source: 'google_play',
          planName:
            play.activePassName ||
            `Google Play · ${play.activeSubscriptionSku || playTier}`,
          expiresAt:
            play.passExpiresAt && play.passExpiresAt > 0
              ? new Date(play.passExpiresAt).toISOString()
              : null,
          updatedAt: play.updatedAt ? new Date(play.updatedAt).toISOString() : null,
        };
      }
    }
  }

  return best;
}

export interface OwnerDashboardDbUserRow {
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  photoUrl?: string | null;
  totalOnlineSeconds?: number | null;
  lastSeenAt?: Date | string | null;
  createdAt?: Date | string | null;
  rewardClaimed?: boolean | null;
  rewardPassExpiresAt?: Date | string | null;
}

export interface OwnerDashboardDbTxRow {
  id: string;
  transactionId: string;
  buyerUid?: string | null;
  buyerName?: string | null;
  buyerEmail?: string | null;
  itemName: string;
  amountInrPaise: number;
  paymentMethod?: string | null;
  status: string;
  createdAt?: Date | string | null;
}

export interface OwnerDirectoryUserView {
  uid: string;
  email: string | null;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  isOnline: boolean;
  device: string;
  currentView: string;
  joinedAt: string | null;
  lastSeenAt: string | null;
  totalOnlineSeconds: number;
  subscriptionTier: SubscriptionTierId;
  subscriptionStatus: SubscriptionStatus;
  subscriptionSource: SubscriptionSource;
  subscriptionPlanName: string;
  subscriptionExpiresAt: string | null;
  subscriptionKey: string;
  transactionsCount: number;
  totalSpentInrPaise: number;
}

export interface OwnerDashboardSnapshot {
  overview: {
    totalUsers: number;
    onlineUsersCount: number;
    onlineSignedInCount: number;
    onlineGuestsCount: number;
    activeSubscribersCount: number;
    activeTrialsCount: number;
    pendingTransactionsCount: number;
    completedTransactionsCount: number;
    confirmedRevenueInrPaise: number;
    confirmedRevenueInrFormatted: string;
    serverTimeIso: string;
  };
  onlineUsers: Array<
    LiveOnlineUser & {
      subscriptionTier: SubscriptionTierId;
      subscriptionStatus: SubscriptionStatus;
    }
  >;
  activeGuests: LiveOnlineGuest[];
  subscribers: ServerSubscriptionRecord[];
  users: OwnerDirectoryUserView[];
  recentTransactions: Array<{
    id: string;
    transactionId: string;
    buyerUid: string | null;
    buyerName: string | null;
    itemName: string;
    amountInrPaise: number;
    amountInrFormatted: string;
    paymentMethod: string;
    status: string;
    createdAt: string | null;
  }>;
}

function toIsoOrNull(val?: Date | string | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  const parsed = Date.parse(val);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function buildOwnerDashboardSnapshot(params: {
  dbUsers: OwnerDashboardDbUserRow[];
  dbTransactions: OwnerDashboardDbTxRow[];
  wsOnlineUids?: Set<string>;
  playEntitlementsByUid?: Record<string, VerifiedPlayEntitlement>;
}): OwnerDashboardSnapshot {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const store = ensureStoreLoaded();
  const presence = getLivePresenceSnapshot(params.wsOnlineUids);
  const onlineByUid = new Map(presence.onlineUsers.map((u) => [u.uid, u]));
  const playMap = params.playEntitlementsByUid || {};

  // Aggregate transactions by buyerUid
  const txStatsByUid = new Map<string, { count: number; spentPaise: number }>();
  let pendingTransactionsCount = 0;
  let completedTransactionsCount = 0;
  let confirmedRevenueInrPaise = 0;

  for (const tx of params.dbTransactions) {
    if (tx.status === 'completed') {
      completedTransactionsCount += 1;
      confirmedRevenueInrPaise += Number(tx.amountInrPaise || 0);
    } else if (tx.status === 'pending_owner_confirmation') {
      pendingTransactionsCount += 1;
    }
    if (tx.buyerUid) {
      const prev = txStatsByUid.get(tx.buyerUid) || { count: 0, spentPaise: 0 };
      prev.count += 1;
      if (tx.status === 'completed') {
        prev.spentPaise += Number(tx.amountInrPaise || 0);
      }
      txStatsByUid.set(tx.buyerUid, prev);
    }
  }

  // Merge all users from Cloud SQL + knownUsers cache + live online users + email-only subscribers
  const mergedDirectory = new Map<string, OwnerDirectoryUserView>();

  const upsertDirectoryEntry = (input: {
    key: string;
    uid: string;
    email: string | null;
    displayName: string;
    username?: string | null;
    photoUrl?: string | null;
    joinedAt?: string | null;
    lastSeenAt?: string | null;
    totalOnlineSeconds?: number;
    device?: string;
    currentView?: string;
  }) => {
    const live = onlineByUid.get(input.uid);
    const effective = getEffectiveUserSubscription({
      uid: input.uid.startsWith('email:') ? null : input.uid,
      email: input.email,
      playEntitlement: playMap[input.uid] || null,
    });
    const txStat = txStatsByUid.get(input.uid) || { count: 0, spentPaise: 0 };
    const prev = mergedDirectory.get(input.key);

    mergedDirectory.set(input.key, {
      uid: input.uid,
      email: input.email || prev?.email || null,
      displayName: input.displayName || prev?.displayName || 'ApexNova User',
      username: input.username ?? prev?.username ?? null,
      photoUrl: input.photoUrl ?? prev?.photoUrl ?? null,
      isOnline: Boolean(live),
      device: live?.device || input.device || prev?.device || 'Web',
      currentView: live?.currentView || input.currentView || prev?.currentView || 'workspace',
      joinedAt: input.joinedAt || prev?.joinedAt || null,
      lastSeenAt: live?.lastSeenAt || input.lastSeenAt || prev?.lastSeenAt || null,
      totalOnlineSeconds: Math.max(input.totalOnlineSeconds || 0, prev?.totalOnlineSeconds || 0),
      subscriptionTier: effective.tier,
      subscriptionStatus: effective.isActive ? effective.status : 'expired',
      subscriptionSource: effective.source,
      subscriptionPlanName: effective.planName,
      subscriptionExpiresAt: effective.expiresAt,
      subscriptionKey: input.uid.startsWith('email:')
        ? input.uid
        : `uid:${input.uid}`,
      transactionsCount: txStat.count,
      totalSpentInrPaise: txStat.spentPaise,
    });
  };

  for (const row of params.dbUsers) {
    upsertDirectoryEntry({
      key: row.id,
      uid: row.id,
      email: normalizeEmail(row.email),
      displayName: row.displayName || row.email.split('@')[0] || 'ApexNova User',
      username: row.username || null,
      photoUrl: row.photoUrl || null,
      joinedAt: toIsoOrNull(row.createdAt),
      lastSeenAt: toIsoOrNull(row.lastSeenAt),
      totalOnlineSeconds: Number(row.totalOnlineSeconds || 0),
    });
  }

  for (const known of Object.values(store.knownUsers)) {
    upsertDirectoryEntry({
      key: known.uid,
      uid: known.uid,
      email: known.email,
      displayName: known.displayName,
      username: known.username,
      photoUrl: known.photoUrl,
      joinedAt: known.firstSeenAt,
      lastSeenAt: known.lastSeenAt,
      device: known.device,
      currentView: known.lastView,
    });
  }

  for (const live of presence.onlineUsers) {
    upsertDirectoryEntry({
      key: live.uid,
      uid: live.uid,
      email: live.email,
      displayName: live.displayName,
      username: live.username,
      photoUrl: live.photoUrl,
      lastSeenAt: live.lastSeenAt,
      device: live.device,
      currentView: live.currentView,
    });
  }

  // Include pre-granted email-only subscribers even before they sign in
  for (const sub of Object.values(store.subscriptions)) {
    if (!sub.uid && sub.email) {
      const emailKey = `email:${sub.email}`;
      const alreadyHasEmail = Array.from(mergedDirectory.values()).some(
        (u) => u.email && u.email.toLowerCase() === sub.email!.toLowerCase()
      );
      if (!alreadyHasEmail) {
        upsertDirectoryEntry({
          key: emailKey,
          uid: emailKey,
          email: sub.email,
          displayName: sub.displayName || sub.email.split('@')[0] || 'Invited Subscriber',
          joinedAt: sub.startedAt,
          lastSeenAt: sub.updatedAt,
        });
      }
    }
  }

  const users = Array.from(mergedDirectory.values()).sort((a, b) => {
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    if (TIER_RANK[b.subscriptionTier] !== TIER_RANK[a.subscriptionTier]) {
      return TIER_RANK[b.subscriptionTier] - TIER_RANK[a.subscriptionTier];
    }
    const bTime = b.lastSeenAt ? Date.parse(b.lastSeenAt) : 0;
    const aTime = a.lastSeenAt ? Date.parse(a.lastSeenAt) : 0;
    return bTime - aTime;
  });

  // Build active subscribers list (persisted + Google Play)
  const subscribersList: ServerSubscriptionRecord[] = [];
  const seenSubKeys = new Set<string>();

  for (const sub of Object.values(store.subscriptions)) {
    const expired = isSubscriptionExpired(sub, nowMs);
    const normalizedRecord: ServerSubscriptionRecord = expired && sub.status === 'active'
      ? { ...sub, status: 'expired' }
      : sub;
    if (normalizedRecord.tier !== 'free' && normalizedRecord.status !== 'revoked') {
      subscribersList.push(normalizedRecord);
      seenSubKeys.add(normalizedRecord.key);
    }
  }

  for (const [uid, play] of Object.entries(playMap)) {
    if (!play || !play.tier || play.tier === 'free') continue;
    const key = `uid:${uid}`;
    if (seenSubKeys.has(key)) continue;
    const dirUser = mergedDirectory.get(uid);
    const expired =
      typeof play.passExpiresAt === 'number' && play.passExpiresAt > 0 && play.passExpiresAt <= nowMs;
    subscribersList.push({
      id: `play_${uid}`,
      key,
      uid,
      email: dirUser?.email || null,
      displayName: dirUser?.displayName || 'Play Subscriber',
      tier: play.tier as SubscriptionTierId,
      status: expired ? 'expired' : 'active',
      source: 'google_play',
      planName:
        play.activePassName || `Google Play · ${play.activeSubscriptionSku || play.tier}`,
      grantedBy: 'Google Play Billing',
      note: 'Verified Google Play purchase',
      startedAt: play.updatedAt ? new Date(play.updatedAt).toISOString() : nowIso,
      expiresAt:
        play.passExpiresAt && play.passExpiresAt > 0
          ? new Date(play.passExpiresAt).toISOString()
          : null,
      updatedAt: play.updatedAt ? new Date(play.updatedAt).toISOString() : nowIso,
    });
  }

  subscribersList.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const activeSubscribersCount = subscribersList.filter(
    (s) => s.status === 'active' || s.status === 'trial'
  ).length;
  const activeTrialsCount = subscribersList.filter((s) => s.status === 'trial').length;

  const onlineUsersEnriched = presence.onlineUsers.map((u) => {
    const eff = getEffectiveUserSubscription({
      uid: u.uid,
      email: u.email,
      playEntitlement: playMap[u.uid] || null,
    });
    return {
      ...u,
      subscriptionTier: eff.tier,
      subscriptionStatus: eff.isActive ? eff.status : 'expired',
    };
  });

  const recentTransactions = params.dbTransactions.slice(0, 40).map((tx) => ({
    id: tx.id,
    transactionId: tx.transactionId,
    buyerUid: tx.buyerUid || null,
    buyerName: tx.buyerName || tx.buyerEmail || null,
    itemName: tx.itemName,
    amountInrPaise: Number(tx.amountInrPaise || 0),
    amountInrFormatted: (Number(tx.amountInrPaise || 0) / 100).toFixed(2),
    paymentMethod: tx.paymentMethod || 'upi',
    status: tx.status,
    createdAt: toIsoOrNull(tx.createdAt),
  }));

  return {
    overview: {
      totalUsers: users.length,
      onlineUsersCount: presence.onlineUsersCount,
      onlineSignedInCount: presence.onlineSignedInCount,
      onlineGuestsCount: presence.onlineGuestsCount,
      activeSubscribersCount,
      activeTrialsCount,
      pendingTransactionsCount,
      completedTransactionsCount,
      confirmedRevenueInrPaise,
      confirmedRevenueInrFormatted: (confirmedRevenueInrPaise / 100).toFixed(2),
      serverTimeIso: nowIso,
    },
    onlineUsers: onlineUsersEnriched,
    activeGuests: presence.activeGuests,
    subscribers: subscribersList,
    users,
    recentTransactions,
  };
}

// Test-only helper to clear in-memory presence between unit tests
export function __resetPresenceForTests(): void {
  onlineUsersMap.clear();
  onlineGuestsMap.clear();
}
