import type { EntitlementTier, ShopItem } from '../types/apex';
import { apiFetch } from './apiBase';
import { isNativeAndroidShell } from './androidBackBridge';

export interface PlayCatalogOffer {
  basePlanId: string;
  offerId: string;
  offerToken: string;
  formattedPrice?: string;
  currencyCode?: string;
  billingPeriod?: string;
  hasFreeTrial?: boolean;
  trialPeriod?: string;
}

export interface PlayCatalogProduct {
  productId: string;
  productType: string;
  title: string;
  description: string;
  consumable?: boolean;
  formattedPrice?: string;
  currencyCode?: string;
  offers?: PlayCatalogOffer[];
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

export interface PlayBillingEventPayload {
  type:
    | 'catalog_loaded'
    | 'billing_unavailable'
    | 'purchase_connecting'
    | 'purchase_completed'
    | 'purchase_restored'
    | 'purchase_acknowledged'
    | 'purchase_consumed'
    | 'purchase_pending'
    | 'purchase_cancelled'
    | 'purchase_error'
    | 'restore_complete';
  productId?: string;
  productType?: 'subs' | 'inapp';
  purchaseType?: 'subs' | 'inapp';
  purchaseToken?: string;
  orderId?: string;
  purchaseTime?: number;
  acknowledged?: boolean;
  autoRenewing?: boolean;
  message?: string;
  products?: PlayCatalogProduct[];
}

export interface AdMobEventPayload {
  type:
    | 'consent_ready'
    | 'privacy_form_updated'
    | 'privacy_form_error'
    | 'ad_free_active'
    | 'banner_loaded'
    | 'rewarded_ready'
    | 'reward_earned'
    | 'reward_skipped_ad_free'
    | 'rewarded_unavailable'
    | 'rewarded_error';
  slot?: string;
  amount?: number;
  rewardType?: string;
  message?: string;
}

export interface RewardBoostBalance {
  dayKey: string;
  bonusPrompts: number;
  bonusVisualCredits: number;
  boostsClaimedToday: number;
}

export interface PlayBillingVerificationResponse {
  verified: boolean;
  verificationStatus: 'verified' | 'pending_service_account' | 'invalid';
  message: string;
  productId?: string;
  grantTier?: EntitlementTier;
  adFree?: boolean;
  grantVisualCredits?: number;
  grantResearchCredits?: number;
  expiresAtMs?: number;
  orderId?: string;
  entitlement?: VerifiedPlayEntitlement;
}

export const GOOGLE_PLAY_PACKAGE_NAME = 'ai.apexnova.app';
export const GOOGLE_PLAY_SUBSCRIPTIONS_URL =
  `https://play.google.com/store/account/subscriptions?package=${GOOGLE_PLAY_PACKAGE_NAME}`;

export const PLAY_SKU_BY_TIER: Record<string, { productId: string; productType: 'subs' | 'inapp' }> = {
  starter: { productId: 'apexnova_starter_sub', productType: 'subs' },
  plus: { productId: 'apexnova_plus_sub', productType: 'subs' },
  pro: { productId: 'apexnova_pro_sub', productType: 'subs' },
  ultra: { productId: 'apexnova_ultra_sub', productType: 'subs' },
  sovereign: { productId: 'apexnova_sovereign_sub', productType: 'subs' },
  founder: { productId: 'apexnova_founder_annual', productType: 'subs' },
};

export function resolvePlaySkuForShopItem(item: ShopItem): {
  productId: string;
  productType: 'subs' | 'inapp';
  consumable: boolean;
  permanentUnlock: boolean;
} {
  if (item.id === 'sub_mini_50') {
    return {
      productId: 'apexnova_mini_50_sub',
      productType: 'subs',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'sub_value_99') {
    return {
      productId: 'apexnova_lite_99_sub',
      productType: 'subs',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'unlock_studio_pro' || item.billingCycle === 'lifetime') {
    return {
      productId: 'apexnova_studio_pro_unlock',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: true,
    };
  }
  if (item.id === 'pass_24h') {
    return {
      productId: 'apexnova_pass_24h',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'pass_7d') {
    return {
      productId: 'apexnova_pass_7d',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'pass_student_semester') {
    return {
      productId: 'apexnova_pass_semester_120d',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'pass_founder' || item.grantTier === 'founder') {
    return {
      productId: 'apexnova_founder_annual',
      productType: 'subs',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'pack_studio_templates') {
    return {
      productId: 'apexnova_pack_plus_30d',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'pack_team_5') {
    return {
      productId: 'apexnova_pack_pro_30d',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.id === 'pack_sovereign_30d') {
    return {
      productId: 'apexnova_pack_sovereign_30d',
      productType: 'inapp',
      consumable: false,
      permanentUnlock: false,
    };
  }
  if (item.grantTier && PLAY_SKU_BY_TIER[item.grantTier]) {
    return {
      ...PLAY_SKU_BY_TIER[item.grantTier],
      consumable: false,
      permanentUnlock: false,
    };
  }
  return {
    productId: 'apexnova_plus_sub',
    productType: 'subs',
    consumable: false,
    permanentUnlock: false,
  };
}

export function resolveLivePlayPrice(
  catalogMap: Record<string, PlayCatalogProduct>,
  productId: string,
  cycle: 'monthly' | 'yearly' | 'one_time'
): { formattedPrice: string; hasFreeTrial: boolean } | null {
  const prod = catalogMap[productId];
  if (!prod) return null;

  if (prod.offers && prod.offers.length > 0) {
    const wantYearly = cycle === 'yearly';
    let bestMatch: PlayCatalogOffer | undefined;
    for (const offer of prod.offers) {
      const bp = (offer.basePlanId || '').toLowerCase();
      const matches = wantYearly
        ? bp.includes('year') || bp.includes('annual')
        : bp.includes('month');
      if (matches) {
        if (offer.hasFreeTrial || offer.offerId) {
          bestMatch = offer;
          break;
        }
        if (!bestMatch) bestMatch = offer;
      }
    }
    const chosen = bestMatch ?? prod.offers[0];
    if (chosen?.formattedPrice) {
      return {
        formattedPrice: chosen.formattedPrice,
        hasFreeTrial: Boolean(chosen.hasFreeTrial),
      };
    }
  }

  if (prod.formattedPrice) {
    return { formattedPrice: prod.formattedPrice, hasFreeTrial: false };
  }
  return null;
}

type NativeBillingBridge = {
  isNativeAndroid?: () => boolean;
  isPlayBillingAvailable?: () => boolean;
  queryPlayProducts?: () => void;
  getCachedPlayCatalogJson?: () => string;
  launchPlayPurchase?: (productId: string, billingCycle: string) => void;
  launchPlayPurchaseForAccount?: (
    productId: string,
    billingCycle: string,
    accountId: string
  ) => void;
  restorePlayPurchases?: () => void;
  openPlaySubscriptions?: () => void;
  setAdFreeStatus?: (adFree: boolean) => void;
  isRewardedAdReady?: () => boolean;
  showRewardedAd?: (rewardSlot: string) => void;
  showPrivacyOptionsForm?: () => void;
  notifyNaturalBreak?: () => void;
};

function getNativeBridge(): NativeBillingBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { ApexNovaAndroid?: NativeBillingBridge };
  return win.ApexNovaAndroid ?? null;
}

export function isGooglePlayBillingEnvironment(): boolean {
  if (isNativeAndroidShell()) return true;
  if (typeof navigator !== 'undefined' && /ApexNovaAndroid\//i.test(navigator.userAgent)) {
    return true;
  }
  return false;
}

const playBillingListeners = new Set<(evt: PlayBillingEventPayload) => void>();
const adMobListeners = new Set<(evt: AdMobEventPayload) => void>();

function ensureGlobalBridgeListeners() {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    __apexPlayBillingEvent?: (evt: PlayBillingEventPayload) => void;
    __apexAdMobEvent?: (evt: AdMobEventPayload) => void;
  };
  if (!win.__apexPlayBillingEvent) {
    win.__apexPlayBillingEvent = (evt: PlayBillingEventPayload) => {
      playBillingListeners.forEach((cb) => {
        try {
          cb(evt);
        } catch {
          // Isolate listener errors
        }
      });
    };
  }
  if (!win.__apexAdMobEvent) {
    win.__apexAdMobEvent = (evt: AdMobEventPayload) => {
      adMobListeners.forEach((cb) => {
        try {
          cb(evt);
        } catch {
          // Isolate listener errors
        }
      });
    };
  }
}

export function subscribePlayBillingEvents(
  listener: (evt: PlayBillingEventPayload) => void
): () => void {
  ensureGlobalBridgeListeners();
  playBillingListeners.add(listener);
  return () => {
    playBillingListeners.delete(listener);
  };
}

export function subscribeAdMobEvents(listener: (evt: AdMobEventPayload) => void): () => void {
  ensureGlobalBridgeListeners();
  adMobListeners.add(listener);
  return () => {
    adMobListeners.delete(listener);
  };
}

export function syncAndroidAdFreeStatus(isAdFree: boolean): void {
  const bridge = getNativeBridge();
  try {
    bridge?.setAdFreeStatus?.(Boolean(isAdFree));
  } catch {
    // Ignore on web browsers
  }
}

export function queryNativePlayProducts(): boolean {
  const bridge = getNativeBridge();
  if (bridge?.queryPlayProducts) {
    try {
      bridge.queryPlayProducts();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function getCachedNativePlayCatalog(): PlayCatalogProduct[] {
  const bridge = getNativeBridge();
  if (bridge?.getCachedPlayCatalogJson) {
    try {
      const raw = bridge.getCachedPlayCatalogJson();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PlayCatalogProduct[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function openManageGooglePlaySubscriptions(): void {
  const bridge = getNativeBridge();
  if (bridge?.openPlaySubscriptions) {
    try {
      bridge.openPlaySubscriptions();
      return;
    } catch {
      // Fall back to HTTPS link
    }
  }
  if (typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = GOOGLE_PLAY_SUBSCRIPTIONS_URL;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

export function openAdPrivacyChoices(): boolean {
  const bridge = getNativeBridge();
  if (bridge?.showPrivacyOptionsForm) {
    try {
      bridge.showPrivacyOptionsForm();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function requestRestorePlayPurchases(): boolean {
  const bridge = getNativeBridge();
  if (bridge?.restorePlayPurchases) {
    try {
      bridge.restorePlayPurchases();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function launchNativeGooglePlayPurchase(
  productId: string,
  billingCycle: 'monthly' | 'yearly' | 'one_time',
  accountId?: string | null
): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  try {
    if (accountId && bridge.launchPlayPurchaseForAccount) {
      bridge.launchPlayPurchaseForAccount(productId, billingCycle, accountId);
      return true;
    }
    if (bridge.launchPlayPurchase) {
      bridge.launchPlayPurchase(productId, billingCycle);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function triggerNativeRewardedAd(rewardSlot = 'pro_boost'): boolean {
  const bridge = getNativeBridge();
  if (bridge?.showRewardedAd) {
    try {
      bridge.showRewardedAd(rewardSlot);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function verifyPlayPurchaseReceiptOnServer(params: {
  authToken: string;
  productId: string;
  purchaseToken: string;
  purchaseType: 'subs' | 'inapp';
  orderId?: string;
}): Promise<PlayBillingVerificationResponse> {
  const res = await apiFetch('/api/play/billing/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.authToken}`,
    },
    body: JSON.stringify({
      productId: params.productId,
      purchaseToken: params.purchaseToken,
      purchaseType: params.purchaseType,
      orderId: params.orderId,
    }),
  });
  const data = (await res.json()) as PlayBillingVerificationResponse;
  return data;
}

export async function fetchVerifiedPlayEntitlement(
  authToken: string
): Promise<VerifiedPlayEntitlement | null> {
  try {
    const res = await apiFetch('/api/play/entitlements', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { entitlement?: VerifiedPlayEntitlement | null };
    return data.entitlement ?? null;
  } catch {
    return null;
  }
}

export async function claimRewardedAdBoostOnServer(authToken?: string | null): Promise<{
  allowed: boolean;
  bonusPrompts: number;
  bonusVisualCredits: number;
  remainingToday: number;
  message: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await apiFetch('/api/ads/reward-claim', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return (await res.json()) as {
    allowed: boolean;
    bonusPrompts: number;
    bonusVisualCredits: number;
    remainingToday: number;
    message: string;
  };
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function boostStorageKey(scopeKey: string): string {
  return `apexnova_reward_boost_v1_${scopeKey || 'guest'}`;
}

export function loadRewardBoostBalance(scopeKey: string): RewardBoostBalance {
  const today = getTodayKey();
  const empty: RewardBoostBalance = {
    dayKey: today,
    bonusPrompts: 0,
    bonusVisualCredits: 0,
    boostsClaimedToday: 0,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(boostStorageKey(scopeKey));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<RewardBoostBalance>;
    if (parsed.dayKey !== today) return empty;
    return {
      dayKey: today,
      bonusPrompts: Math.max(0, Number(parsed.bonusPrompts || 0)),
      bonusVisualCredits: Math.max(0, Number(parsed.bonusVisualCredits || 0)),
      boostsClaimedToday: Math.max(0, Number(parsed.boostsClaimedToday || 0)),
    };
  } catch {
    return empty;
  }
}

export function addRewardBoostCredits(
  scopeKey: string,
  deltaPrompts: number,
  deltaVisualCredits: number
): RewardBoostBalance {
  const current = loadRewardBoostBalance(scopeKey);
  const next: RewardBoostBalance = {
    dayKey: getTodayKey(),
    bonusPrompts: current.bonusPrompts + Math.max(0, deltaPrompts),
    bonusVisualCredits: current.bonusVisualCredits + Math.max(0, deltaVisualCredits),
    boostsClaimedToday: current.boostsClaimedToday + 1,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(boostStorageKey(scopeKey), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
