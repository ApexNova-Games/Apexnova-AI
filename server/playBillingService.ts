import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { EntitlementTier } from '../src/types/apex.ts';

export interface PlaySkuDefinition {
  productId: string;
  productType: 'subs' | 'inapp';
  consumable?: boolean;
  permanentUnlock?: boolean;
  title: string;
  grantTier: EntitlementTier;
  basePlans?: { monthly: string; yearly: string };
  freeTrialDays?: number;
  adFree: boolean;
  grantVisualCredits: number;
  grantResearchCredits: number;
  grantPassDays?: number;
}

export interface VerifiedPlayEntitlement {
  uid: string;
  tier: EntitlementTier;
  adFree: boolean;
  activePassName: string;
  passExpiresAt: number | null;
  visualCredits: number;
  researchCredits: number;
  unlockedSkus: string[];
  activeSubscriptionSku?: string | null;
  lastOrderId?: string;
  updatedAt: number;
}

export const PLAY_PACKAGE_NAME =
  process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim() || 'ai.apexnova.app';

const TIER_RANK: Record<EntitlementTier, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  pro: 3,
  ultra: 4,
  sovereign: 5,
  founder: 6,
};

export const PLAY_SKU_CATALOG: Record<string, PlaySkuDefinition> = {
  apexnova_mini_50_sub: {
    productId: 'apexnova_mini_50_sub',
    productType: 'subs',
    title: 'ApexNova Mini ₹50',
    grantTier: 'starter',
    basePlans: { monthly: 'mini50-monthly', yearly: 'mini50-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_lite_99_sub: {
    productId: 'apexnova_lite_99_sub',
    productType: 'subs',
    title: 'ApexNova Lite ₹99',
    grantTier: 'plus',
    basePlans: { monthly: 'lite99-monthly', yearly: 'lite99-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_starter_sub: {
    productId: 'apexnova_starter_sub',
    productType: 'subs',
    title: 'ApexNova Starter',
    grantTier: 'starter',
    basePlans: { monthly: 'starter-monthly', yearly: 'starter-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_plus_sub: {
    productId: 'apexnova_plus_sub',
    productType: 'subs',
    title: 'ApexNova Plus',
    grantTier: 'plus',
    basePlans: { monthly: 'plus-monthly', yearly: 'plus-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_pro_sub: {
    productId: 'apexnova_pro_sub',
    productType: 'subs',
    title: 'ApexNova Pro',
    grantTier: 'pro',
    basePlans: { monthly: 'pro-monthly', yearly: 'pro-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_ultra_sub: {
    productId: 'apexnova_ultra_sub',
    productType: 'subs',
    title: 'ApexNova Ultra',
    grantTier: 'ultra',
    basePlans: { monthly: 'ultra-monthly', yearly: 'ultra-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_sovereign_sub: {
    productId: 'apexnova_sovereign_sub',
    productType: 'subs',
    title: 'ApexNova Sovereign Max',
    grantTier: 'sovereign',
    basePlans: { monthly: 'sovereign-monthly', yearly: 'sovereign-yearly' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_founder_annual: {
    productId: 'apexnova_founder_annual',
    productType: 'subs',
    title: 'Founder Supporter Annual VIP (365 Days)',
    grantTier: 'founder',
    basePlans: { monthly: 'founder-annual', yearly: 'founder-annual' },
    freeTrialDays: 30,
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 365,
  },
  apexnova_studio_pro_unlock: {
    productId: 'apexnova_studio_pro_unlock',
    productType: 'inapp',
    consumable: false,
    permanentUnlock: true,
    title: 'Studio Pro Permanent Unlock (Lifetime Ad-Free)',
    grantTier: 'pro',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
  },
  apexnova_pass_24h: {
    productId: 'apexnova_pass_24h',
    productType: 'inapp',
    consumable: false,
    title: '24-Hour Pro Sprint Pass',
    grantTier: 'pro',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 1,
  },
  apexnova_pass_7d: {
    productId: 'apexnova_pass_7d',
    productType: 'inapp',
    consumable: false,
    title: '7-Day Pro Sprint Pass',
    grantTier: 'pro',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 7,
  },
  apexnova_pass_semester_120d: {
    productId: 'apexnova_pass_semester_120d',
    productType: 'inapp',
    consumable: false,
    title: 'Student Semester Pass (120 Days Plus)',
    grantTier: 'plus',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 120,
  },
  apexnova_pack_plus_30d: {
    productId: 'apexnova_pack_plus_30d',
    productType: 'inapp',
    consumable: false,
    title: '30-Day Plus Builder Access Pack',
    grantTier: 'plus',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 30,
  },
  apexnova_pack_pro_30d: {
    productId: 'apexnova_pack_pro_30d',
    productType: 'inapp',
    consumable: false,
    title: '30-Day Pro Power Access Pack',
    grantTier: 'pro',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 30,
  },
  apexnova_pack_sovereign_30d: {
    productId: 'apexnova_pack_sovereign_30d',
    productType: 'inapp',
    consumable: false,
    title: '30-Day Sovereign Max Access Pack',
    grantTier: 'sovereign',
    adFree: true,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    grantPassDays: 30,
  },
};

interface GoogleServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface PersistedPlayBillingStore {
  seenTokens: Record<string, { uid: string; productId: string; verifiedAt: number; orderId?: string }>;
  entitlementsByUid: Record<string, VerifiedPlayEntitlement>;
}

const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(STORE_DIR, 'play-billing-store.json');

let storeCache: PersistedPlayBillingStore | null = null;

function loadBillingStore(): PersistedPlayBillingStore {
  if (storeCache) return storeCache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedPlayBillingStore>;
      storeCache = {
        seenTokens: parsed.seenTokens && typeof parsed.seenTokens === 'object' ? parsed.seenTokens : {},
        entitlementsByUid:
          parsed.entitlementsByUid && typeof parsed.entitlementsByUid === 'object'
            ? parsed.entitlementsByUid
            : {},
      };
      return storeCache;
    }
  } catch {
    // Initialize fresh store on parse/read errors
  }
  storeCache = { seenTokens: {}, entitlementsByUid: {} };
  return storeCache;
}

function saveBillingStore(store: PersistedPlayBillingStore): void {
  storeCache = store;
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Non-fatal in read-only ephemeral runtimes; in-memory store stays authoritative
  }
}

export function getVerifiedPlayEntitlement(uid: string): VerifiedPlayEntitlement | null {
  if (!uid || !uid.trim()) return null;
  const store = loadBillingStore();
  const record = store.entitlementsByUid[uid];
  if (!record) return null;

  // Check if time-limited subscription/pass expired while preserving permanent unlocks
  const now = Date.now();
  const hasPermanentProUnlock = record.unlockedSkus.includes('apexnova_studio_pro_unlock');
  if (record.passExpiresAt !== null && record.passExpiresAt <= now) {
    return {
      ...record,
      tier: hasPermanentProUnlock ? 'pro' : 'free',
      adFree: hasPermanentProUnlock,
      activePassName: hasPermanentProUnlock ? 'Studio Pro Permanent Unlock' : '',
      passExpiresAt: null,
      activeSubscriptionSku: null,
    };
  }
  return record;
}

function applyVerifiedPurchaseToEntitlement(params: {
  uid: string;
  sku: PlaySkuDefinition;
  alreadyAppliedToken: boolean;
  expiresAtMs?: number;
  orderId?: string;
}): VerifiedPlayEntitlement {
  const store = loadBillingStore();
  const prev = store.entitlementsByUid[params.uid] || {
    uid: params.uid,
    tier: 'free' as EntitlementTier,
    adFree: false,
    activePassName: '',
    passExpiresAt: null,
    visualCredits: 0,
    researchCredits: 0,
    unlockedSkus: [],
    activeSubscriptionSku: null,
    updatedAt: Date.now(),
  };

  const unlockedSet = new Set<string>(prev.unlockedSkus || []);
  if (params.sku.productType === 'inapp' && !params.sku.consumable) {
    unlockedSet.add(params.sku.productId);
  }

  const nextTier =
    TIER_RANK[params.sku.grantTier] > TIER_RANK[prev.tier] ? params.sku.grantTier : prev.tier;

  // Only add credits the first time this purchase token is verified (prevents credit inflation on restore)
  const addVisual = params.alreadyAppliedToken ? 0 : params.sku.grantVisualCredits;
  const addResearch = params.alreadyAppliedToken ? 0 : params.sku.grantResearchCredits;

  let nextExpiresAt = prev.passExpiresAt;
  if (params.sku.permanentUnlock) {
    nextExpiresAt = null; // Permanent unlock never expires
  } else if (typeof params.expiresAtMs === 'number' && Number.isFinite(params.expiresAtMs)) {
    nextExpiresAt =
      nextExpiresAt === null && unlockedSet.has('apexnova_studio_pro_unlock')
        ? null
        : Math.max(nextExpiresAt || 0, params.expiresAtMs);
  }

  const nextRecord: VerifiedPlayEntitlement = {
    uid: params.uid,
    tier: nextTier,
    adFree: prev.adFree || params.sku.adFree || nextTier !== 'free',
    activePassName: params.sku.title || prev.activePassName,
    passExpiresAt: nextExpiresAt,
    visualCredits: prev.visualCredits + addVisual,
    researchCredits: prev.researchCredits + addResearch,
    unlockedSkus: Array.from(unlockedSet),
    activeSubscriptionSku:
      params.sku.productType === 'subs' ? params.sku.productId : prev.activeSubscriptionSku || null,
    lastOrderId: params.orderId || prev.lastOrderId,
    updatedAt: Date.now(),
  };

  store.entitlementsByUid[params.uid] = nextRecord;
  saveBillingStore(store);
  return nextRecord;
}

function getServiceAccount(): GoogleServiceAccount | null {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoogleServiceAccount>;
    if (
      typeof parsed.client_email === 'string' &&
      parsed.client_email.includes('@') &&
      typeof parsed.private_key === 'string' &&
      parsed.private_key.includes('BEGIN')
    ) {
      return {
        client_email: parsed.client_email,
        private_key: parsed.private_key,
        token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function isPlayDeveloperApiConfigured(): boolean {
  return Boolean(getServiceAccount());
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

let cachedPlayToken: { token: string; expiresAt: number } | null = null;

async function getGooglePlayAccessToken(sa: GoogleServiceAccount): Promise<string> {
  if (cachedPlayToken && cachedPlayToken.expiresAt > Date.now() + 60_000) {
    return cachedPlayToken.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );
  const unsigned = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error('Could not authenticate with Google Play Developer API.');
  }
  const data = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Google Play Developer API did not return an access token.');
  }
  cachedPlayToken = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(300, Number(data.expires_in || 3600)) * 1000,
  };
  return data.access_token;
}

export interface PlayVerificationResult {
  verified: boolean;
  verificationStatus: 'verified' | 'pending_service_account' | 'invalid';
  message: string;
  productId: string;
  grantTier?: EntitlementTier;
  adFree?: boolean;
  grantVisualCredits?: number;
  grantResearchCredits?: number;
  expiresAtMs?: number;
  orderId?: string;
  entitlement?: VerifiedPlayEntitlement;
}

export async function verifyGooglePlayPurchase(params: {
  uid: string;
  productId: string;
  purchaseToken: string;
  purchaseType: 'subs' | 'inapp';
  orderId?: string;
}): Promise<PlayVerificationResult> {
  const sku = PLAY_SKU_CATALOG[params.productId];
  if (!sku) {
    return {
      verified: false,
      verificationStatus: 'invalid',
      message: 'Unknown Google Play product ID.',
      productId: params.productId,
    };
  }

  const token = params.purchaseToken.trim();
  if (token.length < 16 || token.length > 1024 || !/^[A-Za-z0-9._\-:]+$/.test(token)) {
    return {
      verified: false,
      verificationStatus: 'invalid',
      message: 'Malformed Google Play purchase token.',
      productId: params.productId,
    };
  }

  const store = loadBillingStore();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const existing = store.seenTokens[tokenHash];
  if (existing && existing.uid !== params.uid) {
    return {
      verified: false,
      verificationStatus: 'invalid',
      message: 'This Google Play purchase token is already linked to another account.',
      productId: params.productId,
    };
  }

  const serviceAccount = getServiceAccount();
  if (!serviceAccount) {
    return {
      verified: false,
      verificationStatus: 'pending_service_account',
      message:
        'Google Play receipt received. Add GOOGLE_PLAY_SERVICE_ACCOUNT_JSON to server environment secrets to enable live Android Publisher v3 receipt verification.',
      productId: sku.productId,
    };
  }

  const accessToken = await getGooglePlayAccessToken(serviceAccount);
  const encodedPkg = encodeURIComponent(PLAY_PACKAGE_NAME);
  const encodedToken = encodeURIComponent(token);

  if (sku.productType === 'subs') {
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodedPkg}/purchases/subscriptionsv2/tokens/${encodedToken}`;
    const apiRes = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!apiRes.ok) {
      return {
        verified: false,
        verificationStatus: 'invalid',
        message: 'Google Play could not verify this subscription receipt.',
        productId: sku.productId,
      };
    }
    const subData = (await apiRes.json()) as {
      subscriptionState?: string;
      latestOrderId?: string;
      lineItems?: Array<{ productId?: string; expiryTime?: string }>;
    };
    const isActive =
      subData.subscriptionState === 'SUBSCRIPTION_STATE_ACTIVE' ||
      subData.subscriptionState === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD';
    const matchedLine = (subData.lineItems || []).find((li) => li.productId === sku.productId);
    if (!isActive || !matchedLine) {
      return {
        verified: false,
        verificationStatus: 'invalid',
        message: 'Subscription is not active on Google Play.',
        productId: sku.productId,
      };
    }
    const expiresAtMs = matchedLine.expiryTime ? Date.parse(matchedLine.expiryTime) : undefined;
    const alreadyApplied = Boolean(existing);
    const resolvedOrderId = subData.latestOrderId || params.orderId;
    store.seenTokens[tokenHash] = {
      uid: params.uid,
      productId: sku.productId,
      verifiedAt: Date.now(),
      orderId: resolvedOrderId,
    };
    const entitlement = applyVerifiedPurchaseToEntitlement({
      uid: params.uid,
      sku,
      alreadyAppliedToken: alreadyApplied,
      expiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : undefined,
      orderId: resolvedOrderId,
    });
    return {
      verified: true,
      verificationStatus: 'verified',
      message: `${sku.title} verified via Google Play Billing.`,
      productId: sku.productId,
      grantTier: sku.grantTier,
      adFree: sku.adFree,
      grantVisualCredits: sku.grantVisualCredits,
      grantResearchCredits: sku.grantResearchCredits,
      expiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : undefined,
      orderId: resolvedOrderId,
      entitlement,
    };
  }

  // One-time INAPP verification (permanent unlock, sprint pass, or consumable credits pack)
  const encodedSku = encodeURIComponent(sku.productId);
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodedPkg}/purchases/products/${encodedSku}/tokens/${encodedToken}`;
  const apiRes = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!apiRes.ok) {
    return {
      verified: false,
      verificationStatus: 'invalid',
      message: 'Google Play could not verify this one-time purchase.',
      productId: sku.productId,
    };
  }
  const prodData = (await apiRes.json()) as { purchaseState?: number; orderId?: string };
  if (prodData.purchaseState !== 0) {
    return {
      verified: false,
      verificationStatus: 'invalid',
      message: 'Purchase is not in a completed state on Google Play.',
      productId: sku.productId,
    };
  }

  const alreadyApplied = Boolean(existing);
  const resolvedOrderId = prodData.orderId || params.orderId;
  const expiresAtMs = sku.grantPassDays ? Date.now() + sku.grantPassDays * 86_400_000 : undefined;
  store.seenTokens[tokenHash] = {
    uid: params.uid,
    productId: sku.productId,
    verifiedAt: Date.now(),
    orderId: resolvedOrderId,
  };
  const entitlement = applyVerifiedPurchaseToEntitlement({
    uid: params.uid,
    sku,
    alreadyAppliedToken: alreadyApplied,
    expiresAtMs,
    orderId: resolvedOrderId,
  });

  return {
    verified: true,
    verificationStatus: 'verified',
    message: `${sku.title} verified via Google Play Billing.`,
    productId: sku.productId,
    grantTier: sku.grantTier,
    adFree: sku.adFree,
    grantVisualCredits: sku.grantVisualCredits,
    grantResearchCredits: sku.grantResearchCredits,
    expiresAtMs,
    orderId: resolvedOrderId,
    entitlement,
  };
}

// Server-enforced Rewarded Ad bonus cap (max 5 boosts per 24h per user/IP, 45s cooldown)
const rewardClaimTracker = new Map<string, { dayKey: string; count: number; lastAt: number }>();
const MAX_DAILY_REWARD_BOOSTS = 5;
const REWARD_COOLDOWN_MS = 45_000;

export function claimRewardedAdBonus(actorKey: string): {
  allowed: boolean;
  bonusPrompts: number;
  bonusVisualCredits: number;
  remainingToday: number;
  message: string;
} {
  const now = Date.now();
  const dayKey = new Date(now).toISOString().slice(0, 10);
  const prev = rewardClaimTracker.get(actorKey);
  const record =
    prev && prev.dayKey === dayKey ? prev : { dayKey, count: 0, lastAt: 0 };

  if (record.count >= MAX_DAILY_REWARD_BOOSTS) {
    return {
      allowed: false,
      bonusPrompts: 0,
      bonusVisualCredits: 0,
      remainingToday: 0,
      message: 'Daily rewarded ad boost limit reached (5/5). Resets at midnight UTC.',
    };
  }

  if (record.lastAt > 0 && now - record.lastAt < REWARD_COOLDOWN_MS) {
    const waitSec = Math.ceil((REWARD_COOLDOWN_MS - (now - record.lastAt)) / 1000);
    return {
      allowed: false,
      bonusPrompts: 0,
      bonusVisualCredits: 0,
      remainingToday: MAX_DAILY_REWARD_BOOSTS - record.count,
      message: `Please wait ${waitSec}s before claiming your next rewarded boost.`,
    };
  }

  record.count += 1;
  record.lastAt = now;
  rewardClaimTracker.set(actorKey, record);

  return {
    allowed: true,
    bonusPrompts: 5,
    bonusVisualCredits: 2,
    remainingToday: MAX_DAILY_REWARD_BOOSTS - record.count,
    message: '+5 Bonus Pro Prompts and +2 Visual Credits unlocked!',
  };
}

export function getPublicPlayConfig() {
  const pubId = process.env.ADMOB_PUBLISHER_ID?.trim() || '';
  return {
    packageName: PLAY_PACKAGE_NAME,
    manageSubscriptionsUrl: `https://play.google.com/store/account/subscriptions?package=${encodeURIComponent(PLAY_PACKAGE_NAME)}`,
    billingLibraryVersion: '7.1.1',
    adMobSdkVersion: '23.6.0',
    umpConsentSdkVersion: '3.1.0',
    serverVerificationArmed: isPlayDeveloperApiConfigured(),
    adMobPublisherConfigured: /^pub-\d{10,20}$/.test(pubId),
    skus: Object.values(PLAY_SKU_CATALOG),
    adsPolicy: {
      adFreeForPaidTiers: true,
      adFreeForOwners: true,
      umpConsentRequiredInEea: true,
      bannerAutoHidesOnKeyboard: true,
      maxRewardedBoostsPerDay: MAX_DAILY_REWARD_BOOSTS,
    },
  };
}

export function buildAppAdsTxtContent(): string {
  const pubId = process.env.ADMOB_PUBLISHER_ID?.trim();
  if (pubId && /^pub-\d{10,20}$/.test(pubId)) {
    return `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
  }
  return `# ApexNova AI — Authorized Digital Sellers (IAB app-ads.txt)\n# Set ADMOB_PUBLISHER_ID=pub-XXXXXXXXXXXXXXXX in server environment secrets to publish your live AdMob seller line\ngoogle.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n`;
}

export function listAllVerifiedPlayEntitlements(): Record<string, VerifiedPlayEntitlement> {
  const store = loadBillingStore();
  return { ...store.entitlementsByUid };
}

