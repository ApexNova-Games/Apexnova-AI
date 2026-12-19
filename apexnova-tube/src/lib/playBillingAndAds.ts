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
export const GOOGLE_PLAY_BILLING_PAYMENT_METHOD = 'https://play.google.com/billing';
export const GOOGLE_PLAY_STORE_LISTING_URL =
  `https://play.google.com/store/apps/details?id=${GOOGLE_PLAY_PACKAGE_NAME}`;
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

type DigitalGoodsItemDetails = {
  itemId: string;
  title?: string;
  description?: string;
  price?: { currency?: string; value?: string };
  type?: 'product' | 'subscription';
};

type DigitalGoodsPurchaseDetails = {
  itemId: string;
  purchaseToken: string;
};

type DigitalGoodsService = {
  getDetails: (itemIds: string[]) => Promise<DigitalGoodsItemDetails[]>;
  listPurchases?: () => Promise<DigitalGoodsPurchaseDetails[]>;
  consume?: (purchaseToken: string) => Promise<void>;
};

export function isDigitalGoodsPlayBillingAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as { getDigitalGoodsService?: unknown }).getDigitalGoodsService === 'function';
}

async function getPlayDigitalGoodsService(): Promise<DigitalGoodsService | null> {
  if (!isDigitalGoodsPlayBillingAvailable()) return null;
  try {
    const fn = (
      window as unknown as {
        getDigitalGoodsService: (method: string) => Promise<DigitalGoodsService | null>;
      }
    ).getDigitalGoodsService;
    return await fn(GOOGLE_PLAY_BILLING_PAYMENT_METHOD);
  } catch {
    return null;
  }
}

export function isGooglePlayBillingEnvironment(): boolean {
  if (isNativeAndroidShell()) return true;
  if (isDigitalGoodsPlayBillingAvailable()) return true;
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

function emitLocalPlayBillingEvent(evt: PlayBillingEventPayload) {
  ensureGlobalBridgeListeners();
  playBillingListeners.forEach((cb) => {
    try {
      cb(evt);
    } catch {
      // Isolate listener errors
    }
  });
}

const ALL_PLAY_CATALOG_SKUS = [
  'apexnova_mini_50_sub',
  'apexnova_lite_99_sub',
  'apexnova_starter_sub',
  'apexnova_plus_sub',
  'apexnova_pro_sub',
  'apexnova_ultra_sub',
  'apexnova_sovereign_sub',
  'apexnova_founder_annual',
  'apexnova_studio_pro_unlock',
  'apexnova_pass_24h',
  'apexnova_pass_7d',
  'apexnova_pass_semester_120d',
  'apexnova_pack_plus_30d',
  'apexnova_pack_pro_30d',
  'apexnova_pack_sovereign_30d',
];

export async function queryDigitalGoodsPlayCatalog(): Promise<boolean> {
  const service = await getPlayDigitalGoodsService();
  if (!service) return false;
  try {
    const details = await service.getDetails(ALL_PLAY_CATALOG_SKUS);
    if (Array.isArray(details) && details.length > 0) {
      const mapped: PlayCatalogProduct[] = details.map((d) => ({
        productId: d.itemId,
        productType: d.type === 'subscription' ? 'subs' : 'inapp',
        title: d.title || d.itemId,
        description: d.description || '',
        formattedPrice:
          d.price?.value && d.price?.currency
            ? `${d.price.currency} ${d.price.value}`
            : d.price?.value || undefined,
        currencyCode: d.price?.currency,
      }));
      emitLocalPlayBillingEvent({ type: 'catalog_loaded', products: mapped });
      return true;
    }
  } catch {
    // Ignore when outside Play TWA container
  }
  return false;
}

export async function restoreDigitalGoodsPlayPurchases(): Promise<boolean> {
  const service = await getPlayDigitalGoodsService();
  if (!service?.listPurchases) return false;
  try {
    const purchases = await service.listPurchases();
    for (const p of purchases || []) {
      if (p?.itemId && p?.purchaseToken) {
        emitLocalPlayBillingEvent({
          type: 'purchase_restored',
          productId: p.itemId,
          purchaseToken: p.purchaseToken,
          purchaseType: p.itemId.includes('_sub') || p.itemId.includes('_annual') ? 'subs' : 'inapp',
        });
      }
    }
    emitLocalPlayBillingEvent({
      type: 'restore_complete',
      message:
        purchases && purchases.length > 0
          ? `Found ${purchases.length} active Google Play purchase(s) — verifying with server.`
          : 'No active Google Play purchases found on this Google account.',
    });
    return true;
  } catch {
    return false;
  }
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
  if (isDigitalGoodsPlayBillingAvailable()) {
    void restoreDigitalGoodsPlayPurchases();
    return true;
  }
  return false;
}

async function launchDigitalGoodsPlayPurchase(
  productId: string,
  productType: 'subs' | 'inapp'
): Promise<void> {
  try {
    const service = await getPlayDigitalGoodsService();
    if (!service || typeof window.PaymentRequest !== 'function') {
      emitLocalPlayBillingEvent({
        type: 'billing_unavailable',
        productId,
        message: 'Google Play Digital Goods API is only active when installed from Google Play.',
      });
      return;
    }
    emitLocalPlayBillingEvent({
      type: 'purchase_connecting',
      productId,
      message: 'Opening Google Play Billing sheet…',
    });
    const request = new PaymentRequest(
      [
        {
          supportedMethods: GOOGLE_PLAY_BILLING_PAYMENT_METHOD,
          data: { sku: productId },
        },
      ],
      {
        total: {
          label: 'ApexNova AI (Google Play)',
          amount: { currency: 'USD', value: '0.00' },
        },
      }
    );
    const response = await request.show();
    const details = (response.details ?? {}) as { token?: string; purchaseToken?: string; orderId?: string };
    const purchaseToken = details.purchaseToken || details.token || '';
    await response.complete('success');
    if (purchaseToken) {
      emitLocalPlayBillingEvent({
        type: 'purchase_completed',
        productId,
        productType,
        purchaseType: productType,
        purchaseToken,
        orderId: details.orderId,
      });
    } else {
      emitLocalPlayBillingEvent({
        type: 'purchase_pending',
        productId,
        message: 'Google Play confirmed checkout. Tap Restore Purchases if access does not appear within 10 seconds.',
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/abort|cancel/i.test(msg)) {
      emitLocalPlayBillingEvent({ type: 'purchase_cancelled', productId });
    } else {
      emitLocalPlayBillingEvent({
        type: 'purchase_error',
        productId,
        message: msg || 'Google Play Billing checkout could not be started on this browser.',
      });
    }
  }
}

export function launchNativeGooglePlayPurchase(
  productId: string,
  billingCycle: 'monthly' | 'yearly' | 'one_time',
  accountId?: string | null
): boolean {
  const bridge = getNativeBridge();
  if (bridge) {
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
  }
  if (isDigitalGoodsPlayBillingAvailable()) {
    const productType: 'subs' | 'inapp' =
      productId.includes('_sub') || productId.includes('_annual') ? 'subs' : 'inapp';
    void launchDigitalGoodsPlayPurchase(productId, productType);
    return true;
  }
  return false;
}

export function openGooglePlayStoreListing(): void {
  if (typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = GOOGLE_PLAY_STORE_LISTING_URL;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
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
