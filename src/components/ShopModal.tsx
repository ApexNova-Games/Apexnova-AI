import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Globe,
  Lock,
  LogIn,
  Mail,
  Package,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Scale,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Ticket,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_SHOP_CONFIG,
  DEFAULT_SHOP_ITEMS,
  OWNER_ADMIN_EMAIL,
  formatMoney,
  type EntitlementTier,
  type RegionalCode,
  type ShopBillingCycle,
  type ShopCategory,
  type ShopConfig,
  type ShopCurrency,
  type ShopGrantTier,
  type ShopItem,
  type ShopOrder,
  type ShopOrderStatus,
  type ShopPaymentMethod,
  type UserEntitlement,
  type UserTrialRecord,
} from '../types/apex';
import { createSafeId } from '../lib/storage';
import {
  FREE_TRIAL_DAYS,
  PLAN_COMPARISON_ROWS,
  REGION_LIST,
  REGION_PROFILES,
  YEARLY_DISCOUNT_PERCENT,
  computeYearlyPriceWith14Off,
  convertShopItemPriceToRegion,
  formatRegionalMoney,
} from '../lib/regionalPricing';
import {
  getCachedNativePlayCatalog,
  isGooglePlayBillingEnvironment,
  launchNativeGooglePlayPurchase,
  openManageGooglePlaySubscriptions,
  queryNativePlayProducts,
  requestRestorePlayPurchases,
  resolveLivePlayPrice,
  resolvePlaySkuForShopItem,
  subscribePlayBillingEvents,
  verifyPlayPurchaseReceiptOnServer,
  type PlayBillingEventPayload,
  type PlayCatalogProduct,
  type VerifiedPlayEntitlement,
} from '../lib/playBillingAndAds';
import { RewardedBoostStrip } from './RewardedBoostStrip';
import {
  createVerifiedUpiIntent,
  fetchOwnerPayoutConfig,
  fetchPublicUpiStatus,
  saveOwnerPayoutConfig,
  verifyUtrSubmission,
  type OwnerPayoutSummaryResponse,
  type PublicUpiStatusResponse,
  type VerifiedUpiIntentResponse,
} from '../lib/aiClient';

interface ShopModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  isOwnerAdmin: boolean;
  onSignIn: () => void;
  shopConfig: ShopConfig;
  shopItems: ShopItem[];
  hasCloudCatalog: boolean;
  orders: ShopOrder[];
  userEntitlement: UserEntitlement | null;
  allEntitlements: UserEntitlement[];
  regionCode: RegionalCode;
  onChangeRegion: (code: RegionalCode) => void;
  userTrial: UserTrialRecord | null;
  onStartFreeTrial: (trial: UserTrialRecord) => void;
  onCancelTrialAutoRenew: () => void;
  initialTab?: 'store' | 'compare' | 'plan';
  onSubmitOrder: (params: {
    item: ShopItem;
    billingOption: ShopBillingCycle;
    quantity: number;
    amountCents: number;
    currency: ShopCurrency;
    paymentMethod: ShopPaymentMethod;
    paymentReference: string;
    buyerNote: string;
  }) => Promise<string>;
  onCancelPendingOrder: (orderId: string) => Promise<void>;
  onUpdateOrderStatus: (
    order: ShopOrder,
    patch: { status: ShopOrderStatus; ownerNote: string }
  ) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onSaveConfig: (config: ShopConfig) => Promise<void>;
  onSaveItem: (item: ShopItem) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onSeedDefaultCatalog: () => Promise<void>;
  activityCount?: number;
  hasApexMaxUnlock?: boolean;
  playEntitlement?: VerifiedPlayEntitlement | null;
  onPlayEntitlementUpdated?: (entitlement: VerifiedPlayEntitlement) => void;
  onOpenPrivacyCenter?: () => void;
  onNotify?: (msg: string) => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | ShopCategory; label: string }> = [
  { id: 'all', label: 'All Offerings' },
  { id: 'subscription', label: 'Subscriptions' },
  { id: 'pass', label: 'Passes' },
  { id: 'pack', label: 'Add-on Packs' },
];

const PAYMENT_METHOD_LABELS: Record<ShopPaymentMethod, string> = {
  upi: 'UPI Instant Pay',
  paypal: 'PayPal Direct',
  payment_link: 'Card / Payment Link',
  bank_transfer: 'Bank / Wise / Zelle',
  other: 'Other Direct Transfer',
};

const ORDER_STATUS_LABELS: Record<ShopOrderStatus, string> = {
  pending: 'Pending Verification',
  active: 'Active & Verified',
  rejected: 'Rejected',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

const TIER_DISPLAY: Record<string, string> = {
  free: 'Free',
  starter: '1. ApexNova Starter',
  plus: '2. ApexNova Plus (Recommended)',
  pro: '3. ApexNova Pro',
  ultra: '4. ApexNova Ultra',
  sovereign: '5. ApexNova Sovereign Max (Recommended)',
  founder: 'Founder Supporter Annual VIP',
};

function sanitizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildPaypalUrl(baseUrl: string, amountCents: number, currency: ShopCurrency): string {
  const clean = sanitizeExternalUrl(baseUrl).replace(/\/+$/, '');
  if (!clean) return '';
  const amount = (amountCents / 100).toFixed(2);
  if (/paypal\.me\/[^/]+$/i.test(clean)) {
    return `${clean}/${amount}${currency}`;
  }
  return clean;
}

function buildUpiUri(upiId: string, ownerName: string, amountCents: number, itemName: string): string {
  const pa = encodeURIComponent(upiId.trim());
  const pn = encodeURIComponent(ownerName.trim() || 'APEXNOVA Creator');
  const am = (amountCents / 100).toFixed(2);
  const tn = encodeURIComponent(`APEXNOVA ${itemName}`.slice(0, 60));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

function createBlankItem(sortOrder: number): ShopItem {
  return {
    id: createSafeId('item'),
    name: '',
    tagline: '',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 900,
    annualPriceCents: 0,
    description: '',
    features: ['Direct creator activation', 'Priority access'],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 7,
    grantVisualCredits: 30,
    grantResearchCredits: 30,
    featured: false,
    active: true,
    sortOrder,
  };
}

export const ShopModal: React.FC<ShopModalProps> = ({
  open,
  onClose,
  user,
  isOwnerAdmin,
  onSignIn,
  shopConfig,
  shopItems,
  hasCloudCatalog,
  orders,
  userEntitlement,
  allEntitlements,
  regionCode,
  onChangeRegion,
  userTrial,
  onStartFreeTrial,
  onCancelTrialAutoRenew,
  initialTab = 'store',
  onSubmitOrder,
  onCancelPendingOrder,
  onUpdateOrderStatus,
  onDeleteOrder,
  onSaveConfig,
  onSaveItem,
  onDeleteItem,
  onSeedDefaultCatalog,
  activityCount = 0,
  hasApexMaxUnlock = false,
  playEntitlement = null,
  onPlayEntitlementUpdated,
  onOpenPrivacyCenter,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'store' | 'compare' | 'plan' | 'revenue' | 'manage'>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ShopCategory>('all');
  const [billingToggle, setBillingToggle] = useState<'monthly' | 'yearly'>('monthly');
  const [playBillingBusySku, setPlayBillingBusySku] = useState<string | null>(null);
  const [playBillingNotice, setPlayBillingNotice] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null);
  const [restoringPlay, setRestoringPlay] = useState(false);
  const [playCatalogMap, setPlayCatalogMap] = useState<Record<string, PlayCatalogProduct>>({});

  const isAndroidPlayApp = isGooglePlayBillingEnvironment();
  const isAdFreeUser =
    isOwnerAdmin ||
    Boolean(playEntitlement?.adFree) ||
    Boolean(userEntitlement?.tier && userEntitlement.tier !== 'free') ||
    Boolean(userTrial && userTrial.trialEndsAt > Date.now());

  // Checkout state
  const [checkoutItem, setCheckoutItem] = useState<ShopItem | null>(null);
  const [checkoutBilling, setCheckoutBilling] = useState<ShopBillingCycle>('monthly');
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<ShopPaymentMethod>('payment_link');
  const [paymentReference, setPaymentReference] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderSuccessId, setOrderSuccessId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // 30-Day Free Trial Tokenized Mandate State (Zero raw card/bank numbers collected)
  const [trialItem, setTrialItem] = useState<ShopItem | null>(null);
  const [trialBilling, setTrialBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [mandateMethod, setMandateMethod] = useState<UserTrialRecord['mandateMethod']>('upi_autopay');
  const [mandateHolderName, setMandateHolderName] = useState('');
  const [mandateHandle, setMandateHandle] = useState('');
  const [mandateConsent, setMandateConsent] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);
  const [trialActivatedSuccess, setTrialActivatedSuccess] = useState<UserTrialRecord | null>(null);

  // Owner Orders state
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | ShopOrderStatus>('all');
  const [ownerNotesDraft, setOwnerNotesDraft] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);

  // Owner Payout Config form state
  const [configDraft, setConfigDraft] = useState<ShopConfig>(shopConfig);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSavedNotice, setConfigSavedNotice] = useState(false);

  // Confidential Server-Verified 100% Direct UPI state
  const [serverUpiStatus, setServerUpiStatus] = useState<PublicUpiStatusResponse | null>(null);
  const [verifiedUpiIntent, setVerifiedUpiIntent] = useState<VerifiedUpiIntentResponse | null>(null);
  const [loadingUpiIntent, setLoadingUpiIntent] = useState(false);
  const [upiIntentError, setUpiIntentError] = useState<string | null>(null);
  const [upiIntentNonce, setUpiIntentNonce] = useState(0);

  // Owner-only Encrypted UPI Payout Vault state
  const [ownerVaultSummary, setOwnerVaultSummary] = useState<OwnerPayoutSummaryResponse | null>(null);
  const [vaultUpiInput, setVaultUpiInput] = useState('');
  const [vaultPayeeInput, setVaultPayeeInput] = useState('ApexNova AI');
  const [vaultEnforceUpiOnly, setVaultEnforceUpiOnly] = useState(true);
  const [savingVault, setSavingVault] = useState(false);
  const [vaultStatusMsg, setVaultStatusMsg] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Owner Catalog Editor state
  const [editingItem, setEditingItem] = useState<ShopItem | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [priceInput, setPriceInput] = useState('9.00');
  const [annualPriceInput, setAnnualPriceInput] = useState('0');
  const [savingItem, setSavingItem] = useState(false);
  const [seedingCatalog, setSeedingCatalog] = useState(false);

  const regionProfile = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;

  useEffect(() => {
    setConfigDraft(shopConfig);
  }, [shopConfig]);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setCheckoutError(null);
    setOrderSuccessId(null);
    setTrialError(null);
    setTrialActivatedSuccess(null);
    setPlayBillingNotice(null);
    setPlayBillingBusySku(null);
    setRestoringPlay(false);
    setVaultStatusMsg(null);

    let cancelled = false;
    fetchPublicUpiStatus()
      .then((status) => {
        if (!cancelled) setServerUpiStatus(status);
      })
      .catch(() => {
        // Ignore transient status fetch failure; checkout retry handles it
      });

    if (isOwnerAdmin && user) {
      user
        .getIdToken()
        .then((idToken) => fetchOwnerPayoutConfig(idToken))
        .then((summary) => {
          if (!cancelled) {
            setOwnerVaultSummary(summary);
            if (summary.payeeName) setVaultPayeeInput(summary.payeeName);
            setVaultEnforceUpiOnly(summary.enforceUpiOnly);
          }
        })
        .catch(() => {
          // Owner can retry inside Payouts tab
        });
    }

    return () => {
      cancelled = true;
    };
  }, [open, initialTab, isOwnerAdmin, user]);

  // Generate server-verified confidential UPI intent & local QR code for authenticated checkout
  useEffect(() => {
    if (!open || !checkoutItem || !serverUpiStatus?.upiConfigured) {
      setVerifiedUpiIntent(null);
      setUpiIntentError(null);
      setLoadingUpiIntent(false);
      return;
    }

    setPaymentMethod('upi');

    if (!user) {
      setVerifiedUpiIntent(null);
      setUpiIntentError(null);
      setLoadingUpiIntent(false);
      return;
    }

    let cancelled = false;
    setLoadingUpiIntent(true);
    setUpiIntentError(null);

    user
      .getIdToken()
      .then((idToken) =>
        createVerifiedUpiIntent({
          idToken,
          itemId: checkoutItem.id,
          itemName: checkoutItem.name,
          billingCycle: checkoutBilling,
          quantity: checkoutQty,
          customItemUsdCents: checkoutItem.priceCents,
        })
      )
      .then((intent) => {
        if (!cancelled) {
          setVerifiedUpiIntent(intent);
          setUpiIntentError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setVerifiedUpiIntent(null);
          setUpiIntentError(
            err instanceof Error ? err.message : 'Unable to generate verified UPI QR right now.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUpiIntent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, checkoutItem, checkoutBilling, checkoutQty, serverUpiStatus?.upiConfigured, user, upiIntentNonce]);

  // Listen to native Google Play Billing Library v7.1.1 events, load live localized prices & verify receipts server-side
  useEffect(() => {
    if (!open) return;

    if (isAndroidPlayApp) {
      const cached = getCachedNativePlayCatalog();
      if (cached.length > 0) {
        setPlayCatalogMap((prev) => {
          const next = { ...prev };
          for (const prod of cached) {
            if (prod?.productId) next[prod.productId] = prod;
          }
          return next;
        });
      }
      queryNativePlayProducts();
    }

    return subscribePlayBillingEvents((evt: PlayBillingEventPayload) => {
      if (evt.type === 'catalog_loaded' && Array.isArray(evt.products)) {
        setPlayCatalogMap((prev) => {
          const next = { ...prev };
          for (const prod of evt.products || []) {
            if (prod?.productId) next[prod.productId] = prod;
          }
          return next;
        });
        return;
      }

      if (evt.type === 'purchase_connecting') {
        setPlayBillingNotice({
          tone: 'info',
          text: evt.message || 'Connecting to Google Play Billing…',
        });
        return;
      }

      if (evt.type === 'purchase_acknowledged' || evt.type === 'purchase_consumed') {
        setPlayBillingBusySku(null);
        return;
      }

      if (evt.type === 'purchase_completed' || evt.type === 'purchase_restored') {
        setPlayBillingBusySku(null);
        setRestoringPlay(false);
        const productId = evt.productId || '';
        const purchaseToken = evt.purchaseToken || '';
        const purchaseType = evt.purchaseType === 'inapp' ? 'inapp' : 'subs';

        if (!user) {
          const msg =
            'Google Play purchase detected. Sign in with your account so we can verify and sync your entitlement across devices.';
          setPlayBillingNotice({ tone: 'info', text: msg });
          onNotify?.(msg);
          return;
        }

        if (productId && purchaseToken) {
          setPlayBillingNotice({
            tone: 'info',
            text: 'Verifying Google Play receipt securely on server…',
          });
          user
            .getIdToken()
            .then((authToken) =>
              verifyPlayPurchaseReceiptOnServer({
                authToken,
                productId,
                purchaseToken,
                purchaseType,
                orderId: evt.orderId,
              })
            )
            .then((res) => {
              if (res.verified) {
                if (res.entitlement) {
                  onPlayEntitlementUpdated?.(res.entitlement);
                }
                setPlayBillingNotice({ tone: 'success', text: res.message });
                onNotify?.(res.message);
              } else {
                setPlayBillingNotice({
                  tone: res.verificationStatus === 'pending_service_account' ? 'info' : 'error',
                  text: res.message,
                });
                onNotify?.(res.message);
              }
            })
            .catch(() => {
              setPlayBillingNotice({
                tone: 'error',
                text: 'Could not reach receipt verification server. Tap Restore Purchases in a moment.',
              });
            });
        }
      } else if (evt.type === 'purchase_pending') {
        setPlayBillingBusySku(null);
        setPlayBillingNotice({
          tone: 'info',
          text: evt.message || 'Purchase is pending confirmation from Google Play.',
        });
      } else if (evt.type === 'purchase_cancelled') {
        setPlayBillingBusySku(null);
        setPlayBillingNotice({ tone: 'info', text: 'Google Play checkout was cancelled.' });
      } else if (evt.type === 'purchase_error' || evt.type === 'billing_unavailable') {
        setPlayBillingBusySku(null);
        setRestoringPlay(false);
        setPlayBillingNotice({
          tone: 'error',
          text: evt.message || 'Google Play Billing is currently unavailable on this device.',
        });
      } else if (evt.type === 'restore_complete') {
        setRestoringPlay(false);
        setPlayBillingNotice({
          tone: 'success',
          text: evt.message || 'Google Play purchase restore check finished.',
        });
      }
    });
  }, [open, isAndroidPlayApp, user, onNotify, onPlayEntitlementUpdated]);

  useEffect(() => {
    if (regionCode === 'IN') {
      setMandateMethod('upi_autopay');
    } else if (regionCode === 'EU') {
      setMandateMethod('sepa_mandate');
    } else if (regionCode === 'US') {
      setMandateMethod('card_token');
    } else {
      setMandateMethod('card_token');
    }
  }, [regionCode]);

  const effectiveCatalog = useMemo(() => {
    // Filter out legacy manual service_* items and merge balanced defaults
    const applyPriceFloors = (items: ShopItem[]) =>
      items.map((item) => {
        if (item.id === 'sub_sovereign') {
          return {
            ...item,
            priceCents: Math.max(item.priceCents, 12500),
            annualPriceCents: Math.max(item.annualPriceCents || 0, 129000),
          };
        }
        return item;
      });
    if (shopItems.length === 0) return applyPriceFloors(DEFAULT_SHOP_ITEMS);
    const cleaned = applyPriceFloors(
      shopItems.filter(
        (i) => i.category !== 'service' && i.id !== 'service_custom_setup' && i.id !== 'service_app_deploy'
      )
    );
    const existingIds = new Set(cleaned.map((i) => i.id));
    const missingDefaults = DEFAULT_SHOP_ITEMS.filter((d) => !existingIds.has(d.id));
    return [...cleaned, ...missingDefaults].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [shopItems]);

  const visibleStoreItems = useMemo(() => {
    return effectiveCatalog.filter((item) => {
      if (!item.active && !isOwnerAdmin) return false;
      if (!item.active && activeTab === 'store') return false;
      if (categoryFilter === 'all') return true;
      return item.category === categoryFilter;
    });
  }, [effectiveCatalog, categoryFilter, isOwnerAdmin, activeTab]);

  const myOrders = useMemo(() => {
    if (!user) return [];
    return orders.filter((o) => o.buyerUid === user.uid);
  }, [orders, user]);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const revenueStats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status === 'active');
    const pendingOrders = orders.filter((o) => o.status === 'pending');
    const confirmedCents = activeOrders.reduce((sum, o) => sum + o.amountCents, 0);
    const pendingCents = pendingOrders.reduce((sum, o) => sum + o.amountCents, 0);
    const paidMembers = allEntitlements.filter((e) => e.tier !== 'free').length;
    return {
      confirmedCents,
      pendingCents,
      activeCount: activeOrders.length,
      pendingCount: pendingOrders.length,
      paidMembers,
    };
  }, [orders, allEntitlements]);

  const filteredOwnerOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderStatusFilter);
  }, [orders, orderStatusFilter]);

  if (!open) return null;

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handlePlayPurchaseClick = (item: ShopItem, cycleOverride?: 'monthly' | 'yearly' | 'one_time') => {
    const sku = resolvePlaySkuForShopItem(item);
    if (sku.permanentUnlock && playEntitlement?.unlockedSkus?.includes(sku.productId)) {
      setPlayBillingNotice({
        tone: 'success',
        text: `${item.name} is already permanently unlocked on your account.`,
      });
      return;
    }
    const cycle: 'monthly' | 'yearly' | 'one_time' =
      cycleOverride ??
      (item.category === 'subscription' ? (billingToggle === 'yearly' ? 'yearly' : 'monthly') : 'one_time');
    setPlayBillingBusySku(sku.productId);
    setPlayBillingNotice({
      tone: 'info',
      text: `Opening Google Play Billing for ${item.name}…`,
    });
    const launched = launchNativeGooglePlayPurchase(sku.productId, cycle, user?.uid ?? null);
    if (!launched) {
      setPlayBillingBusySku(null);
      setPlayBillingNotice({
        tone: 'error',
        text: 'Google Play Billing is only available inside the installed Android app.',
      });
    }
  };

  const handleRestorePlayClick = () => {
    setRestoringPlay(true);
    setPlayBillingNotice({ tone: 'info', text: 'Checking Google Play for existing subscriptions & passes…' });
    const triggered = requestRestorePlayPurchases();
    if (!triggered) {
      setRestoringPlay(false);
      setPlayBillingNotice({
        tone: 'info',
        text: 'Sign in with the Google account you used on Google Play to sync verified plans across web and Android.',
      });
    }
  };

  const openCheckout = (item: ShopItem) => {
    // Google Play Payments Policy: digital goods inside the Android Play app MUST use Google Play Billing
    if (isAndroidPlayApp) {
      handlePlayPurchaseClick(item);
      return;
    }
    setTrialItem(null);
    setTrialActivatedSuccess(null);
    const chosenCycle: ShopBillingCycle =
      item.category === 'subscription'
        ? billingToggle === 'yearly'
          ? 'yearly'
          : 'monthly'
        : item.billingCycle;

    setCheckoutItem(item);
    setCheckoutBilling(chosenCycle);
    setCheckoutQty(1);
    setPaymentReference('');
    setBuyerNote('');
    setCheckoutError(null);
    setOrderSuccessId(null);

    if (serverUpiStatus?.upiConfigured) {
      setPaymentMethod('upi');
    } else if (regionCode === 'IN' && shopConfig.upiId) {
      setPaymentMethod('upi');
    } else if (item.paymentUrl || shopConfig.stripePaymentLink) {
      setPaymentMethod('payment_link');
    } else if (shopConfig.upiId) {
      setPaymentMethod('upi');
    } else if (shopConfig.paypalMeUrl) {
      setPaymentMethod('paypal');
    } else if (shopConfig.bankTransferNote) {
      setPaymentMethod('bank_transfer');
    } else {
      setPaymentMethod('other');
    }
  };

  const openTrialFlow = (item: ShopItem) => {
    // Inside Android Play Store app, free trial offers are fulfilled natively via Play Console monthly subscription offers
    if (isAndroidPlayApp) {
      handlePlayPurchaseClick(item, 'monthly');
      return;
    }
    setCheckoutItem(null);
    setOrderSuccessId(null);
    setActiveTab('store');
    setTrialItem(item);
    // 30-day free trial is strictly Monthly-only; Yearly plans are billed upfront for 12 months at 14% off with no trial
    setTrialBilling('monthly');
    setMandateHolderName(user?.displayName || '');
    setMandateHandle('');
    setMandateConsent(false);
    setTrialError(null);
    setTrialActivatedSuccess(null);
  };

  const getRegionalMinorCents = (item: ShopItem, cycle: ShopBillingCycle): number => {
    const monthlyLocal = convertShopItemPriceToRegion(item, regionCode);
    if (item.category === 'subscription' && cycle === 'yearly') {
      return computeYearlyPriceWith14Off(monthlyLocal, regionCode);
    }
    return monthlyLocal;
  };

  const getFirestoreOrderCents = (item: ShopItem, cycle: ShopBillingCycle): { cents: number; currency: ShopCurrency } => {
    const orderCurrency = regionProfile.orderCurrency;
    const baseRegionCode: RegionalCode =
      orderCurrency === 'INR' ? 'IN' : orderCurrency === 'EUR' ? 'EU' : orderCurrency === 'GBP' ? 'GB' : 'US';
    const monthlyOrder = convertShopItemPriceToRegion(item, baseRegionCode);
    const cents =
      item.category === 'subscription' && cycle === 'yearly'
        ? computeYearlyPriceWith14Off(monthlyOrder, baseRegionCode)
        : monthlyOrder;
    return { cents, currency: orderCurrency };
  };

  const checkoutTotalLocalCents = checkoutItem
    ? getRegionalMinorCents(checkoutItem, checkoutBilling) * checkoutQty
    : 0;
  const checkoutFirestoreTotals = checkoutItem
    ? getFirestoreOrderCents(checkoutItem, checkoutBilling)
    : { cents: 0, currency: 'USD' as ShopCurrency };
  const checkoutTotalCents = checkoutFirestoreTotals.cents * checkoutQty;

  const directPaymentUrl = checkoutItem
    ? sanitizeExternalUrl(checkoutItem.paymentUrl || shopConfig.stripePaymentLink)
    : '';
  const paypalUrl = checkoutItem
    ? buildPaypalUrl(shopConfig.paypalMeUrl, checkoutTotalCents, checkoutFirestoreTotals.currency)
    : '';
  const upiUri =
    checkoutItem && shopConfig.upiId
      ? buildUpiUri(
          shopConfig.upiId,
          shopConfig.payoutOwnerName,
          (checkoutBilling === 'yearly'
            ? computeYearlyPriceWith14Off(convertShopItemPriceToRegion(checkoutItem, 'IN'), 'IN')
            : convertShopItemPriceToRegion(checkoutItem, 'IN')) * checkoutQty,
          checkoutItem.name
        )
      : '';

  const hasAnyDirectChannel = Boolean(
    serverUpiStatus?.upiConfigured ||
      directPaymentUrl ||
      paypalUrl ||
      shopConfig.upiId.trim() ||
      shopConfig.bankTransferNote.trim()
  );

  const handleStartTrialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trialItem) return;
    const holder = mandateHolderName.trim();
    if (holder.length < 2) {
      setTrialError('Please enter the billing holder name for your trial mandate.');
      return;
    }
    if (mandateMethod === 'upi_autopay' && mandateHandle.trim() && !mandateHandle.includes('@')) {
      setTrialError('Enter a valid UPI ID (for example: yourname@upi or yourname@okicici), or leave blank for hosted redirect.');
      return;
    }
    // Security safeguard: explicitly block accidentally typed raw 13-19 digit card/account numbers
    const digitRuns = mandateHandle.replace(/[\s-]/g, '');
    if (/\d{10,}/.test(digitRuns)) {
      setTrialError(
        'For your security, never enter raw card or bank account numbers here. Use only a UPI handle (name@upi) or choose Hosted Tokenized Mandate.'
      );
      return;
    }
    if (!mandateConsent) {
      setTrialError('Please confirm the 30-day free trial & auto-renewal disclosure to activate.');
      return;
    }

    const now = Date.now();
    const trialEndsAt = now + FREE_TRIAL_DAYS * 86400000;
    const renewalLocalCents = getRegionalMinorCents(trialItem, trialBilling);
    const tier: EntitlementTier =
      trialItem.grantTier === 'none' ? 'starter' : (trialItem.grantTier as EntitlementTier);

    const maskedRef = mandateHandle.trim()
      ? mandateHandle.trim().replace(/^(.{2})[^@]*(@.*)$/, '$1•••$2')
      : mandateMethod === 'upi_autopay'
      ? 'UPI AutoPay · Hosted e-Mandate'
      : mandateMethod === 'sepa_mandate'
      ? 'SEPA Direct Debit · Tokenized'
      : mandateMethod === 'ach_mandate'
      ? 'ACH Bank Mandate · Tokenized'
      : 'Card Mandate · Tokenized';

    const record: UserTrialRecord = {
      id: createSafeId('trial'),
      tier,
      planName: trialItem.name,
      billingCycle: trialBilling,
      regionCode,
      currency: regionProfile.currency,
      renewalAmountCents: renewalLocalCents,
      mandateMethod,
      mandateHolderName: holder.slice(0, 80),
      mandateReferenceMasked: maskedRef.slice(0, 80),
      startedAt: now,
      trialEndsAt,
      nextBillingAt: trialEndsAt,
      autoRenew: true,
      status: 'trialing',
    };

    onStartFreeTrial(record);
    setTrialActivatedSuccess(record);
    setTrialError(null);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItem || !user) return;
    if (!hasAnyDirectChannel) {
      setCheckoutError(
        'Direct checkout is paused until the store owner links a verified payout account (UPI, Stripe, PayPal, or Bank). No money has been charged.'
      );
      return;
    }
    if (!paymentReference.trim()) {
      setCheckoutError('Enter your transaction ID, 12-digit UTR, or receipt reference so the owner can verify your payment.');
      return;
    }

    setSubmittingOrder(true);
    setCheckoutError(null);
    try {
      let finalAmountCents = checkoutTotalCents;
      let finalCurrency: ShopCurrency = checkoutFirestoreTotals.currency;
      let finalReference = paymentReference.trim();
      let finalNotePrefix =
        regionProfile.currency !== checkoutFirestoreTotals.currency
          ? `[Region: ${regionProfile.name} · Displayed ${formatRegionalMoney(checkoutTotalLocalCents, regionCode)}] `
          : `[Region: ${regionProfile.name}] `;

      // Anti-scam server validation & duplicate UTR replay lock for 100% Direct UPI
      if (paymentMethod === 'upi' && serverUpiStatus?.upiConfigured) {
        if (!verifiedUpiIntent) {
          throw new Error('Verified UPI checkout session is not ready yet. Tap Refresh QR and try again.');
        }
        const idToken = await user.getIdToken();
        const verifiedUtr = await verifyUtrSubmission({
          idToken,
          intentId: verifiedUpiIntent.intentId,
          utr: paymentReference.trim(),
        });
        finalAmountCents = verifiedUtr.expectedInrPaise;
        finalCurrency = 'INR';
        finalReference = `${verifiedUtr.normalizedUtr} (Ref: ${verifiedUtr.orderRef})`;
        finalNotePrefix = `[100% Direct UPI · ${verifiedUtr.formattedInr} · Ref ${verifiedUtr.orderRef}] `;
      }

      const orderId = await onSubmitOrder({
        item: checkoutItem,
        billingOption: checkoutBilling,
        quantity: checkoutQty,
        amountCents: finalAmountCents,
        currency: finalCurrency,
        paymentMethod,
        paymentReference: finalReference,
        buyerNote: `${finalNotePrefix}${buyerNote.trim()}`.trim().slice(0, 600),
      });
      setOrderSuccessId(orderId);
      setPaymentReference('');
      setBuyerNote('');
      setUpiIntentNonce((n) => n + 1);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to submit order. Please try again.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleOwnerSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSavedNotice(false);
    try {
      // Confidentiality safeguard: never store personal UPI ID in public Firestore shop_config/default
      await onSaveConfig({
        ...DEFAULT_SHOP_CONFIG,
        ...configDraft,
        upiId: '',
        id: 'default',
      });
      setConfigSavedNotice(true);
      setTimeout(() => setConfigSavedNotice(false), 2600);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveOwnerVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOwnerAdmin) return;
    if (!vaultUpiInput.trim()) {
      setVaultStatusMsg({
        tone: 'error',
        text: 'Enter the UPI ID you want to encrypt and link for 100% direct payouts.',
      });
      return;
    }
    setSavingVault(true);
    setVaultStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const updated = await saveOwnerPayoutConfig({
        idToken,
        upiId: vaultUpiInput.trim(),
        payeeName: vaultPayeeInput.trim() || 'ApexNova AI',
        enforceUpiOnly: vaultEnforceUpiOnly,
      });
      setOwnerVaultSummary(updated);
      setVaultUpiInput('');
      setVaultStatusMsg({
        tone: 'success',
        text: `Encrypted & saved (${updated.maskedUpi}). 100% of direct payments now route here with 0% fee.`,
      });
      const freshPublic = await fetchPublicUpiStatus();
      setServerUpiStatus(freshPublic);
    } catch (err) {
      setVaultStatusMsg({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not save encrypted UPI payout vault.',
      });
    } finally {
      setSavingVault(false);
    }
  };

  const startEditItem = (item: ShopItem) => {
    setEditingItem(item);
    setFeaturesText(item.features.join('\n'));
    setPriceInput((item.priceCents / 100).toFixed(2));
    setAnnualPriceInput((item.annualPriceCents / 100).toFixed(2));
  };

  const handleOwnerSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    setSavingItem(true);
    try {
      const parsedPrice = Math.max(0, Math.round((parseFloat(priceInput) || 0) * 100));
      const parsedAnnual = Math.max(0, Math.round((parseFloat(annualPriceInput) || 0) * 100));
      const features = featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 10);

      await onSaveItem({
        ...editingItem,
        priceCents: parsedPrice,
        annualPriceCents: parsedAnnual,
        features,
      });
      setEditingItem(null);
    } finally {
      setSavingItem(false);
    }
  };

  const handleOrderDecision = async (order: ShopOrder, status: ShopOrderStatus) => {
    setSavingOrderId(order.id);
    try {
      const note = ownerNotesDraft[order.id] ?? order.ownerNote ?? '';
      await onUpdateOrderStatus(order, { status, ownerNote: note });
    } finally {
      setSavingOrderId(null);
    }
  };

  const recipientEmail = shopConfig.payoutEmail || OWNER_ADMIN_EMAIL;
  const fallbackMailtoHref = checkoutItem
    ? `mailto:${recipientEmail}?subject=${encodeURIComponent(
        `[APEXNOVA Shop] Direct Order: ${checkoutItem.name} (${formatMoney(checkoutTotalCents, shopConfig.currency)})`
      )}&body=${encodeURIComponent(
        `Hi ${shopConfig.payoutOwnerName},\n\nI would like to purchase:\n- Item: ${checkoutItem.name}\n- Option: ${checkoutBilling}\n- Quantity: ${checkoutQty}\n- Total: ${formatMoney(checkoutTotalCents, shopConfig.currency)}\n\nPlease share your preferred payment link or confirmation.\n\nAccount: ${user?.email || 'Guest'}`
      )}`
    : `mailto:${recipientEmail}`;

  const activeTierLabel = TIER_DISPLAY[userEntitlement?.tier || 'free'] || 'Free';
  const passActive =
    Boolean(userEntitlement?.passExpiresAt && userEntitlement.passExpiresAt > Date.now());

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-5xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-[#1D2A4A] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#192440] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white truncate">
                {shopConfig.brandTitle || 'APEXNOVA Shop'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] truncate">
                {isAndroidPlayApp
                  ? 'Google Play Billing · 100% ad-free plans, passes & packs'
                  : `Passes, subscriptions & packs · 100% ad-free · Direct to ${shopConfig.payoutOwnerName}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close shop"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200/80 dark:border-[#192440] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('store');
                setCheckoutItem(null);
                setTrialItem(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'store'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#9AA9C7] hover:bg-slate-100 dark:hover:bg-[#131D35]'
              }`}
            >
              <Crown className="w-4 h-4" />
              <span>Storefront</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('compare');
                setCheckoutItem(null);
                setTrialItem(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'compare'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#9AA9C7] hover:bg-slate-100 dark:hover:bg-[#131D35]'
              }`}
            >
              <Scale className="w-4 h-4" />
              <span>Compare Plans</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('plan');
                setCheckoutItem(null);
                setTrialItem(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'plan'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#9AA9C7] hover:bg-slate-100 dark:hover:bg-[#131D35]'
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span>My Plan &amp; Orders</span>
              {myOrders.length > 0 && (
                <span className="text-[11px] opacity-85 tabular-nums">({myOrders.length})</span>
              )}
            </button>

            {isOwnerAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('revenue');
                    setCheckoutItem(null);
                    setTrialItem(null);
                  }}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    activeTab === 'revenue'
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-600 dark:text-[#9AA9C7] hover:bg-slate-100 dark:hover:bg-[#131D35]'
                  }`}
                >
                  <Wallet className="w-4 h-4" />
                  <span>Owner Revenue</span>
                  {pendingOrdersCount > 0 && (
                    <span className="text-[11px] font-semibold tabular-nums">
                      ({pendingOrdersCount} pending)
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('manage');
                    setCheckoutItem(null);
                    setTrialItem(null);
                  }}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    activeTab === 'manage'
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-600 dark:text-[#9AA9C7] hover:bg-slate-100 dark:hover:bg-[#131D35]'
                  }`}
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Payouts &amp; Catalog</span>
                </button>
              </>
            )}
          </div>

          {/* Regional Currency Selector */}
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1426] px-2.5 h-9 text-xs text-slate-700 dark:text-[#C5D2E8] shrink-0">
            <Globe className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
            <select
              value={regionCode}
              onChange={(e) => onChangeRegion(e.target.value as RegionalCode)}
              aria-label="Select pricing region"
              className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer pr-1"
            >
              {REGION_LIST.map((r) => (
                <option key={r.code} value={r.code} className="bg-white dark:bg-[#0B1224] text-slate-900 dark:text-white">
                  {r.name} ({r.currency} {r.symbol})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 pb-safe">
          {/* ===================== TAB 1: STOREFRONT & CHECKOUT ===================== */}
          {activeTab === 'store' && !checkoutItem && !trialItem && (
            <div className="space-y-6">
              {/* Play Billing Live Notice Banner */}
              {playBillingNotice && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
                    playBillingNotice.tone === 'success'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : playBillingNotice.tone === 'error'
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'border-[#2E7BFF]/35 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#8AB8FF]'
                  }`}
                >
                  <span>{playBillingNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setPlayBillingNotice(null)}
                    className="p-1 opacity-75 hover:opacity-100"
                    aria-label="Dismiss billing notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Optional Policy-Compliant Rewarded Ad Boost Strip (Free tier only — hidden for paid & owner accounts) */}
              <RewardedBoostStrip
                isAdFree={isAdFreeUser}
                scopeKey={user?.uid || 'guest'}
                getAuthToken={async () => (user ? user.getIdToken() : null)}
                onOpenUpgrade={() => setActiveTab('compare')}
                onOpenPrivacyCenter={() => onOpenPrivacyCenter?.()}
                onNotify={(msg) => onNotify?.(msg)}
              />

              {/* 30-Day Free Trial & Ad-Free Value Strip */}
              <div className="rounded-2xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                    <span>
                      {isAndroidPlayApp
                        ? `Google Play Subscriptions · 100% Ad-Free · ${regionProfile.name} (${regionProfile.currency})`
                        : `30-Day Free Trial · 100% Ad-Free · Regional Pricing for ${regionProfile.name} (${regionProfile.currency})`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                    Every paid plan removes all ads immediately and unlocks higher intelligence limits. Switch to Yearly to save{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">{YEARLY_DISCOUNT_PERCENT}%</strong>. Cancel anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('compare')}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#2E7BFF]/40 bg-white dark:bg-[#0D162C] text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-[#2E7BFF] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Compare All 6 Plans
                </button>
              </div>

              {/* APEXNOVA MAX LEGEND UNLOCK SHOWCASE BANNER */}
              {(() => {
                const activeCatalogItems = effectiveCatalog.filter((i) => i.active);
                const ownedItemIds = new Set(
                  myOrders.filter((o) => o.status === 'active').map((o) => o.itemId)
                );
                const ownedCount = isOwnerAdmin ? activeCatalogItems.length : ownedItemIds.size;
                const totalItems = Math.max(1, activeCatalogItems.length);
                const requiredPrompts = 50;
                const activePrompts = isOwnerAdmin ? requiredPrompts : Math.min(requiredPrompts, activityCount);
                return (
                  <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-[#0C1530] via-[#131F44] to-[#1A1339] text-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5 max-w-2xl">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        <Crown className="w-3.5 h-3.5" />
                        <span>Secret Pinnacle Model Reward · ApexNova Max</span>
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-white">
                        Own Everything in the Shop &amp; Stay Top-Active to Unlock <span className="text-amber-300">ApexNova Max</span>
                      </h3>
                      <p className="text-xs text-[#C4D3EE] leading-relaxed">
                        Members who collect every item in the APEXNOVA Shop and rank among our most active creators ({requiredPrompts}+ prompts) automatically unlock the exclusive <strong>ApexNova Max</strong> pinnacle reasoning &amp; builder model!
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 shrink-0 min-w-[230px]">
                      <div className="rounded-xl bg-white/8 border border-white/12 px-3 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-[#9EB2D8]">Shop Collection</div>
                        <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                          {ownedCount} / {totalItems} owned
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/8 border border-white/12 px-3 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-[#9EB2D8]">Creator Activity</div>
                        <div className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                          {hasApexMaxUnlock ? 'UNLOCKED' : `${activePrompts} / ${requiredPrompts} prompts`}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Top Storefront Controls Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {CATEGORY_TABS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        categoryFilter === cat.id
                          ? 'bg-slate-900 dark:bg-[#1A2746] text-white'
                          : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131C33]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Billing Cadence Toggle */}
                {(categoryFilter === 'all' || categoryFilter === 'subscription') && (
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0E162B] border border-slate-200 dark:border-[#1E2B4A] self-start md:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setBillingToggle('monthly')}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        billingToggle === 'monthly'
                          ? 'bg-white dark:bg-[#192647] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-[#8E9FBE]'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingToggle('yearly')}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        billingToggle === 'yearly'
                          ? 'bg-white dark:bg-[#192647] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-[#8E9FBE]'
                      }`}
                    >
                      Yearly · Save {YEARLY_DISCOUNT_PERCENT}%
                    </button>
                  </div>
                )}
              </div>

              {/* Owner Quick Setup Banner (visible only to owner when payout links aren't set yet) */}
              {isOwnerAdmin && !hasAnyDirectChannel && (
                <div className="p-4 rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Connect your direct payout links so 100% of payments land in your account
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#9EB0CE] mt-0.5">
                      Add your UPI ID, PayPal.me link, Stripe/Razorpay Payment Link, or bank details in Payouts &amp; Catalog.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('manage')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Set Up Payouts
                  </button>
                </div>
              )}

              {/* Catalog Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleStoreItems.map((item) => {
                  const isSub = item.category === 'subscription';
                  const showingAnnual = isSub && billingToggle === 'yearly';
                  const displayPriceLocal = getRegionalMinorCents(
                    item,
                    showingAnnual ? 'yearly' : item.billingCycle
                  );
                  const monthlyLocal = convertShopItemPriceToRegion(item, regionCode);
                  const fullYearLocal = monthlyLocal * 12;
                  const cadenceLabel =
                    showingAnnual
                      ? '/ year'
                      : item.billingCycle === 'monthly'
                      ? '/ month'
                      : item.billingCycle === 'yearly'
                      ? '/ year'
                      : item.billingCycle === 'lifetime'
                      ? 'lifetime'
                      : 'one-time';

                  const categoryLabel =
                    item.category === 'subscription'
                      ? 'Subscription'
                      : item.category === 'pass'
                      ? 'Access Pass'
                      : 'Digital Add-on Pack';

                  const recommendedLabel =
                    item.id === 'sub_plus'
                      ? 'Recommended · Best Value'
                      : item.id === 'sub_sovereign'
                      ? 'Recommended · Max Power'
                      : item.featured
                      ? 'Recommended'
                      : '';

                  const playSku = resolvePlaySkuForShopItem(item);
                  const playCycle: 'monthly' | 'yearly' | 'one_time' = isSub
                    ? billingToggle === 'yearly'
                      ? 'yearly'
                      : 'monthly'
                    : 'one_time';
                  const livePlayPrice = isAndroidPlayApp
                    ? resolveLivePlayPrice(playCatalogMap, playSku.productId, playCycle)
                    : null;
                  const isPermanentUnlockOwned =
                    playSku.permanentUnlock &&
                    Boolean(playEntitlement?.unlockedSkus?.includes(playSku.productId));

                  const isCurrentTier =
                    isPermanentUnlockOwned ||
                    (userEntitlement &&
                      item.grantTier !== 'none' &&
                      userEntitlement.tier === item.grantTier) ||
                    (userTrial?.status === 'trialing' &&
                      userTrial.trialEndsAt > Date.now() &&
                      userTrial.tier === item.grantTier);

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between rounded-2xl border p-5 transition-all ${
                        item.featured
                          ? 'border-[#2E7BFF]/60 bg-slate-50/70 dark:bg-[#0F1830]'
                          : 'border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426]'
                      }`}
                    >
                      <div className="space-y-3.5">
                        {/* Unboxed Metadata Line */}
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#7E90B0]">
                          <span>
                            {item.billingCycle === 'lifetime' ? 'One-Time Unlock' : categoryLabel}
                            {recommendedLabel && (
                              <span className="text-[#1D64E8] dark:text-[#68A2FF] font-semibold">
                                {' '}
                                · {recommendedLabel}
                              </span>
                            )}
                          </span>
                          {isCurrentTier && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              {isPermanentUnlockOwned ? 'Unlocked' : 'Current Tier'}
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-lg font-bold font-display text-slate-950 dark:text-white leading-snug">
                            {item.name}
                          </h3>
                          {item.tagline && (
                            <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                              {item.tagline}
                            </p>
                          )}
                        </div>

                        {/* Live Google Play / Regional Price Baseline */}
                        <div className="pt-1 space-y-1">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-2xl font-bold font-display text-slate-950 dark:text-white tabular-nums">
                              {livePlayPrice
                                ? livePlayPrice.formattedPrice
                                : formatRegionalMoney(displayPriceLocal, regionCode)}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
                              {cadenceLabel}
                            </span>
                            {showingAnnual && (
                              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                                Save {YEARLY_DISCOUNT_PERCENT}%
                              </span>
                            )}
                          </div>
                          {showingAnnual && !livePlayPrice && (
                            <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                              <span className="line-through opacity-75">
                                {formatRegionalMoney(fullYearLocal, regionCode)}
                              </span>{' '}
                              · Full 12 months paid upfront ({YEARLY_DISCOUNT_PERCENT}% off)
                            </div>
                          )}
                          {isSub && (
                            <div className="text-[11px] font-medium text-[#1D64E8] dark:text-[#7EB0FF]">
                              {livePlayPrice
                                ? showingAnnual
                                  ? 'Full 12-month upfront plan via Google Play · No free trial on yearly'
                                  : livePlayPrice.hasFreeTrial
                                  ? 'Includes Google Play Free Trial · Cancel anytime in Play'
                                  : 'Billed securely via Google Play · Cancel anytime'
                                : showingAnnual
                                ? `Full 12 months billed upfront (Save ${YEARLY_DISCOUNT_PERCENT}%) · No free trial on yearly`
                                : `30-day free trial (${formatRegionalMoney(0, regionCode)} today) · Monthly plans only`}
                            </div>
                          )}
                        </div>

                        <p className="text-xs sm:text-[13px] text-slate-600 dark:text-[#B5C3DC] leading-relaxed">
                          {item.description}
                        </p>

                        {/* Features */}
                        {item.features.length > 0 && (
                          <ul className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-[#1A2540]">
                            {item.features.map((feat, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2 text-xs text-slate-700 dark:text-[#CFD9EC]"
                              >
                                <Check className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0 mt-0.5" />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="pt-5 mt-2 space-y-2">
                        {isOwnerAdmin ? (
                          <div className="space-y-2">
                            <div className="w-full min-h-[44px] px-4 rounded-xl border border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Unlocked · ∞ Infinite Usage (Owner)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openCheckout(item)}
                              className="w-full min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#243358] hover:border-[#2E7BFF] text-[11px] font-medium text-slate-600 dark:text-[#9EB0CE] inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <span>Preview Buyer Checkout ({formatRegionalMoney(displayPriceLocal, regionCode)})</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </div>
                        ) : isAndroidPlayApp ? (
                          <button
                            type="button"
                            disabled={
                              isPermanentUnlockOwned ||
                              playBillingBusySku === playSku.productId
                            }
                            onClick={() => handlePlayPurchaseClick(item)}
                            className={`w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                              isPermanentUnlockOwned
                                ? 'bg-emerald-600 text-white'
                                : item.featured
                                ? 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                                : 'bg-slate-900 dark:bg-[#2E7BFF] hover:bg-slate-800 dark:hover:bg-[#1E6BFF] text-white'
                            }`}
                          >
                            {isPermanentUnlockOwned ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Smartphone className="w-4 h-4" />
                            )}
                            <span>
                              {isPermanentUnlockOwned
                                ? 'Unlocked · Owned on Play'
                                : playBillingBusySku === playSku.productId
                                ? 'Opening Google Play…'
                                : isSub
                                ? 'Subscribe via Google Play'
                                : playSku.permanentUnlock
                                ? 'Unlock Forever via Play'
                                : item.category === 'pass'
                                ? 'Get Pass via Google Play'
                                : 'Buy Pack via Google Play'}
                            </span>
                          </button>
                        ) : isSub ? (
                          showingAnnual ? (
                            <button
                              type="button"
                              onClick={() => openCheckout(item)}
                              className={`w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                                item.featured
                                  ? 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                                  : 'bg-slate-900 dark:bg-[#2E7BFF] hover:bg-slate-800 dark:hover:bg-[#1E6BFF] text-white'
                              }`}
                            >
                              <span>
                                Subscribe Yearly ({formatRegionalMoney(displayPriceLocal, regionCode)}/yr)
                              </span>
                              <ArrowUpRight className="w-4 h-4" />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openTrialFlow(item)}
                                className={`w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                                  item.featured
                                    ? 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                                    : 'bg-slate-900 dark:bg-[#2E7BFF] hover:bg-slate-800 dark:hover:bg-[#1E6BFF] text-white'
                                }`}
                              >
                                <CalendarClock className="w-4 h-4" />
                                <span>Start 30-Day Free Trial</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openCheckout(item)}
                                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#243358] hover:border-[#2E7BFF] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <span>Pay Directly Now ({formatRegionalMoney(displayPriceLocal, regionCode)})</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCheckout(item)}
                            className={`w-full min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                              item.featured
                                ? 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                                : 'bg-slate-900 dark:bg-[#182544] hover:bg-slate-800 dark:hover:bg-[#22345E] text-white'
                            }`}
                          >
                            <span>
                              {item.category === 'pass' ? 'Get Pass' : 'Buy Access Pack'}
                            </span>
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Honest Transparency Strip: Best Working with Paid Google AI Studio API Key */}
              <div className="p-3.5 rounded-2xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 text-xs text-slate-700 dark:text-[#C9D7F0] flex items-start gap-2.5 leading-relaxed">
                <Sparkles className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-950 dark:text-white">
                    For Best Working &amp; Maximum Power:
                  </span>{' '}
                  Every subscription, pass, and access pack unlocks its exact listed model tier, context depth, and 100% Ad-Free workspace immediately upon activation. For maximum speed, pinnacle Sovereign frontier models, and full real AI Image &amp; Video generation without shared quota limits, a{' '}
                  <strong className="text-slate-950 dark:text-white">Paid Google AI Studio API Key</strong> is recommended (configurable on the server or under Settings → API Keys).
                </div>
              </div>

              {/* Google Play Billing Auto-Renewal Disclosure + Restore / Manage Controls */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-[#192440] space-y-2.5 text-xs text-slate-500 dark:text-[#7E90B0]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                    <span>
                      {isAndroidPlayApp
                        ? 'Google Play Billing: Subscriptions auto-renew unless cancelled at least 24 hours before renewal in Google Play → Payments & subscriptions. All paid tiers are 100% ad-free.'
                        : `${shopConfig.checkoutNotice || DEFAULT_SHOP_CONFIG.checkoutNotice} All paid tiers are 100% ad-free.`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={restoringPlay}
                      onClick={handleRestorePlayClick}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-[#223254] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${restoringPlay ? 'animate-spin' : ''}`} />
                      <span>Restore Purchases</span>
                    </button>
                    <button
                      type="button"
                      onClick={openManageGooglePlaySubscriptions}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-[#223254] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Manage on Play</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================== 30-DAY FREE TRIAL MANDATE CHECKOUT ===================== */}
          {activeTab === 'store' && trialItem && (
            <div className="max-w-3xl mx-auto space-y-5">
              <button
                type="button"
                onClick={() => {
                  setTrialItem(null);
                  setTrialActivatedSuccess(null);
                  setTrialError(null);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:text-slate-950 dark:hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Storefront</span>
              </button>

              {trialActivatedSuccess ? (
                <div className="p-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/8 space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                        30-Day Free Trial Activated — {trialActivatedSuccess.planName}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B5C3DC] leading-relaxed">
                        You owe <strong>{formatRegionalMoney(0, regionCode)} today</strong>. All features in{' '}
                        <strong>{trialActivatedSuccess.planName}</strong> are unlocked immediately until{' '}
                        <strong className="tabular-nums">
                          {new Date(trialActivatedSuccess.trialEndsAt).toLocaleDateString()}
                        </strong>
                        , after which your authorized mandate ({trialActivatedSuccess.mandateReferenceMasked}) renews at{' '}
                        <strong className="tabular-nums">
                          {formatRegionalMoney(trialActivatedSuccess.renewalAmountCents, regionCode)}
                        </strong>
                        /{trialActivatedSuccess.billingCycle === 'yearly' ? 'year (14% off)' : 'month'}. Cancel auto-renewal in 1 click anytime inside My Plan &amp; Orders.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTrialItem(null);
                        setActiveTab('plan');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold"
                    >
                      View My Active Trial &amp; Mandate
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-[#243358] text-xs sm:text-sm font-medium text-slate-700 dark:text-[#D3DEF2]"
                    >
                      Start Using {trialActivatedSuccess.planName}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
                  <form
                    onSubmit={handleStartTrialSubmit}
                    className="lg:col-span-3 p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426] space-y-4"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#2E7BFF]">
                        30-Day Free Trial · Tokenized Auto-Renewal Mandate
                      </div>
                      <h3 className="text-base font-bold font-display text-slate-950 dark:text-white mt-0.5">
                        Pay {formatRegionalMoney(0, regionCode)} Today — Auto-Renews After 30 Days
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1 leading-relaxed">
                        Authorize a compliant recurring mandate for Month 2 on Monthly billing (free trials apply to Monthly subscriptions only; Yearly plans bill all 12 months upfront at {YEARLY_DISCOUNT_PERCENT}% off with no trial). For PCI-DSS &amp; platform security, APEXNOVA never asks for or stores raw card numbers, CVVs, or bank account numbers.
                      </p>
                    </div>

                    {/* Monthly-Only Trial Billing Summary */}
                    <div className="p-3.5 rounded-xl border border-[#2E7BFF] bg-[#2E7BFF]/10 text-slate-950 dark:text-white flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">Monthly Plan After 30-Day Free Trial</div>
                        <div className="text-[11px] text-slate-600 dark:text-[#9BB0D4] mt-0.5">
                          Free trials apply to Monthly subscriptions only · Cancel anytime before renewal
                        </div>
                      </div>
                      <div className="text-base font-bold font-display tabular-nums">
                        {formatRegionalMoney(getRegionalMinorCents(trialItem, 'monthly'), regionCode)}/mo
                      </div>
                    </div>

                    {/* Regional Compliant Mandate Method */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8]">
                        Recurring Mandate Method ({regionProfile.name})
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            {
                              id: 'upi_autopay' as const,
                              label: 'UPI AutoPay e-Mandate',
                              sub: 'Recommended for India (NPCI / RBI compliant)',
                            },
                            {
                              id: 'card_token' as const,
                              label: 'Card Tokenized Mandate',
                              sub: 'Hosted Stripe / Razorpay card token',
                            },
                            {
                              id: 'sepa_mandate' as const,
                              label: 'SEPA / Bank Direct Debit',
                              sub: 'Tokenized recurring bank mandate',
                            },
                            {
                              id: 'hosted_link' as const,
                              label: 'Hosted Provider Checkout',
                              sub: 'Authorize directly via creator payout link',
                            },
                          ]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMandateMethod(opt.id)}
                            className={`p-2.5 rounded-xl border text-left transition-colors ${
                              mandateMethod === opt.id
                                ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                                : 'border-slate-200 dark:border-[#1E2B4A]'
                            }`}
                          >
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              {opt.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                              {opt.sub}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="trial-holder-name"
                          className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1"
                        >
                          Account Holder Name *
                        </label>
                        <input
                          id="trial-holder-name"
                          type="text"
                          required
                          maxLength={80}
                          value={mandateHolderName}
                          onChange={(e) => setMandateHolderName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="trial-mandate-ref"
                          className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1"
                        >
                          {mandateMethod === 'upi_autopay'
                            ? 'UPI ID for AutoPay (optional)'
                            : 'Billing Email / Provider Ref (optional)'}
                        </label>
                        <input
                          id="trial-mandate-ref"
                          type="text"
                          maxLength={80}
                          value={mandateHandle}
                          onChange={(e) => setMandateHandle(e.target.value)}
                          placeholder={
                            mandateMethod === 'upi_autopay'
                              ? 'yourname@upi'
                              : user?.email || 'billing@example.com'
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0A1124] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mandateConsent}
                        onChange={(e) => setMandateConsent(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded accent-[#2E7BFF] shrink-0"
                      />
                      <span className="text-xs text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
                        I authorize a <strong>{FREE_TRIAL_DAYS}-day free trial</strong> starting today at{' '}
                        <strong>{formatRegionalMoney(0, regionCode)}</strong>. Unless I cancel in 1 click before{' '}
                        <strong className="tabular-nums">
                          {new Date(Date.now() + FREE_TRIAL_DAYS * 86400000).toLocaleDateString()}
                        </strong>
                        , my plan will automatically renew at{' '}
                        <strong className="tabular-nums">
                          {formatRegionalMoney(getRegionalMinorCents(trialItem, trialBilling), regionCode)}
                        </strong>
                        /{trialBilling === 'yearly' ? 'year' : 'month'} via tokenized mandate.
                      </span>
                    </label>

                    {trialError && (
                      <p className="text-xs text-red-600 dark:text-red-400">{trialError}</p>
                    )}

                    <button
                      type="submit"
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        Activate 30-Day Free Trial ({formatRegionalMoney(0, regionCode)} Due Today)
                      </span>
                    </button>
                  </form>

                  {/* Right Summary */}
                  <div className="lg:col-span-2 p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] space-y-4">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Trial Timeline</div>
                      <h4 className="text-base font-bold font-display text-slate-950 dark:text-white mt-0.5">
                        {trialItem.name}
                      </h4>
                    </div>

                    <div className="space-y-2.5 text-xs border-t border-slate-200 dark:border-[#1A2540] pt-3">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 dark:text-[#7E90B0]">Today (Day 1–30)</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatRegionalMoney(0, regionCode)} FREE
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 dark:text-[#7E90B0]">
                          Auto-Renewal ({new Date(Date.now() + FREE_TRIAL_DAYS * 86400000).toLocaleDateString()})
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                          {formatRegionalMoney(getRegionalMinorCents(trialItem, trialBilling), regionCode)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 dark:text-[#7E90B0]">Effective Offer</span>
                        <span className="font-medium text-[#1D64E8] dark:text-[#7EB0FF]">
                          30-Day Monthly Trial · Cancel anytime
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] p-3 text-[11px] text-slate-600 dark:text-[#9EB0CE] space-y-1.5 leading-relaxed">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Platform-Safe &amp; Transparent</span>
                      </div>
                      <p>• Zero raw bank account numbers, routing numbers, or card CVVs are ever requested or stored.</p>
                      <p>• Cancel auto-renewal in 1 click anytime inside My Plan &amp; Orders.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 2: COMPARE PLANS MATRIX ===================== */}
          {activeTab === 'compare' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold font-display text-slate-950 dark:text-white">
                    Compare All APEXNOVA Plans ({regionProfile.name} · {regionProfile.currency})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                    Side-by-side breakdown across Free and all 5 paid tiers. Monthly plans include a 30-day free trial; Yearly plans bill all 12 months upfront at {YEARLY_DISCOUNT_PERCENT}% off (no free trial).
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0E162B] border border-slate-200 dark:border-[#1E2B4A] self-start shrink-0">
                  <button
                    type="button"
                    onClick={() => setBillingToggle('monthly')}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      billingToggle === 'monthly'
                        ? 'bg-white dark:bg-[#192647] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#8E9FBE]'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingToggle('yearly')}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      billingToggle === 'yearly'
                        ? 'bg-white dark:bg-[#192647] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#8E9FBE]'
                    }`}
                  >
                    Yearly · Save {YEARLY_DISCOUNT_PERCENT}%
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#1D2A4A] overflow-x-auto bg-white dark:bg-[#0D1426]">
                <table className="w-full min-w-[780px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1A2540] bg-slate-50 dark:bg-[#090F1E]">
                      <th className="px-4 py-3.5 font-semibold text-slate-700 dark:text-[#C5D2E8] w-48">
                        Feature / Capability
                      </th>
                      {(
                        [
                          { tier: 'free' as const, label: 'Free', itemId: '' },
                          { tier: 'starter' as const, label: 'Starter', itemId: 'sub_starter' },
                          { tier: 'plus' as const, label: 'Plus', itemId: 'sub_plus' },
                          { tier: 'pro' as const, label: 'Pro', itemId: 'sub_pro' },
                          { tier: 'ultra' as const, label: 'Ultra', itemId: 'sub_ultra' },
                          { tier: 'sovereign' as const, label: 'Sovereign', itemId: 'sub_sovereign' },
                        ] as const
                      ).map((col) => {
                        const subItem = effectiveCatalog.find((i) => i.id === col.itemId);
                        const isMine =
                          (userEntitlement?.tier || 'free') === col.tier ||
                          (userTrial?.status === 'trialing' &&
                            userTrial.trialEndsAt > Date.now() &&
                            userTrial.tier === col.tier);
                        const priceLocal = subItem
                          ? getRegionalMinorCents(subItem, billingToggle)
                          : 0;
                        return (
                          <th
                            key={col.tier}
                            className={`px-3 py-3.5 align-top ${
                              col.tier === 'pro' || col.tier === 'sovereign'
                                ? 'bg-[#2E7BFF]/6'
                                : ''
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-display font-bold text-sm text-slate-950 dark:text-white">
                                  {col.label}
                                </span>
                                {isMine && (
                                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="font-display font-bold text-base text-slate-900 dark:text-white tabular-nums">
                                {(() => {
                                  if (!subItem) return formatRegionalMoney(0, regionCode);
                                  const live = isAndroidPlayApp
                                    ? resolveLivePlayPrice(
                                        playCatalogMap,
                                        resolvePlaySkuForShopItem(subItem).productId,
                                        billingToggle
                                      )
                                    : null;
                                  return live ? live.formattedPrice : formatRegionalMoney(priceLocal, regionCode);
                                })()}
                                <span className="text-[11px] font-normal text-slate-500 dark:text-[#7E90B0]">
                                  {subItem ? (billingToggle === 'yearly' ? '/yr' : '/mo') : ''}
                                </span>
                              </div>
                              {subItem && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    billingToggle === 'yearly'
                                      ? isAndroidPlayApp
                                        ? handlePlayPurchaseClick(subItem, 'yearly')
                                        : openCheckout(subItem)
                                      : openTrialFlow(subItem)
                                  }
                                  className="w-full min-h-[30px] px-2 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                                >
                                  {isAndroidPlayApp
                                    ? 'Subscribe via Play'
                                    : billingToggle === 'yearly'
                                    ? `Subscribe Yearly (-${YEARLY_DISCOUNT_PERCENT}%)`
                                    : '30-Day Free Trial'}
                                </button>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {PLAN_COMPARISON_ROWS.map((row) => (
                      <tr
                        key={row.feature}
                        className="border-t border-slate-100 dark:border-[#16213D] hover:bg-slate-50/70 dark:hover:bg-[#0F1830]"
                      >
                        <td className="px-4 py-3 font-medium text-slate-800 dark:text-[#E2EAF7]">
                          {row.feature}
                        </td>
                        {(['free', 'starter', 'plus', 'pro', 'ultra', 'sovereign'] as const).map((tierKey) => (
                          <td
                            key={tierKey}
                            className={`px-3 py-3 text-slate-600 dark:text-[#B5C3DC] tabular-nums ${
                              tierKey === 'pro' || tierKey === 'sovereign'
                                ? 'bg-[#2E7BFF]/4 font-medium text-slate-900 dark:text-[#E8EEF9]'
                                : ''
                            }`}
                          >
                            {row.values[tierKey]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================== DIRECT CHECKOUT VIEW ===================== */}
          {activeTab === 'store' && checkoutItem && (
            <div className="max-w-3xl mx-auto space-y-5">
              <button
                type="button"
                onClick={() => {
                  setCheckoutItem(null);
                  setOrderSuccessId(null);
                  setCheckoutError(null);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:text-slate-950 dark:hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Storefront</span>
              </button>

              {orderSuccessId ? (
                <div className="p-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/8 space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                        Direct Order Submitted — Waiting for Creator Verification
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B5C3DC]">
                        Order <span className="font-mono font-semibold">{orderSuccessId}</span> has been sent directly to{' '}
                        <span className="font-medium text-slate-900 dark:text-white">
                          {shopConfig.payoutOwnerName}
                        </span>
                        . Once your payment reference is confirmed, your plan or credits activate immediately on your account.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutItem(null);
                        setActiveTab('plan');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-medium"
                    >
                      Track My Order &amp; Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutItem(null);
                        setOrderSuccessId(null);
                      }}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-[#243358] text-xs sm:text-sm font-medium text-slate-700 dark:text-[#D3DEF2]"
                    >
                      Continue Browsing
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
                  {/* Left: Step 1 — Pay Owner Directly */}
                  <div className="lg:col-span-3 space-y-4">
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] space-y-4">
                      <div>
                        <div className="text-xs font-medium text-[#2E7BFF]">Step 1 of 2</div>
                        <h3 className="text-base font-bold font-display text-slate-950 dark:text-white mt-0.5">
                          {serverUpiStatus?.upiConfigured
                            ? `Pay ${verifiedUpiIntent?.formattedInr || formatRegionalMoney(checkoutTotalLocalCents, regionCode)} via Verified Direct UPI (100% Direct)`
                            : `Send ${formatRegionalMoney(checkoutTotalLocalCents, regionCode)} Directly to ${shopConfig.payoutOwnerName}`}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">
                          {serverUpiStatus?.upiConfigured
                            ? 'Scan the QR or open any UPI app (GPay, PhonePe, Paytm, BHIM, Axis Pay). Exact server-verified amount, 0% platform fee.'
                            : 'Choose any direct payment channel below. Every cent goes directly to the creator with zero platform cut.'}
                        </p>
                      </div>

                      <div className="space-y-3">
                        {serverUpiStatus?.upiConfigured && (
                          <div className="p-4 rounded-xl border border-emerald-500/35 bg-white dark:bg-[#0A1020] space-y-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                                  <QrCode className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                    <span>Verified 100% Direct UPI</span>
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                      0% Fee
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                                    {verifiedUpiIntent
                                      ? `${verifiedUpiIntent.payeeName} · ${verifiedUpiIntent.maskedUpi}`
                                      : `${serverUpiStatus.payeeDisplayName} · Confidential Encrypted Payout`}
                                  </div>
                                </div>
                              </div>
                              {user && (
                                <button
                                  type="button"
                                  onClick={() => setUpiIntentNonce((n) => n + 1)}
                                  disabled={loadingUpiIntent}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243358] text-[11px] font-medium text-slate-700 dark:text-[#D3DEF2] inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#131F3A] disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-3.5 h-3.5 ${loadingUpiIntent ? 'animate-spin' : ''}`} />
                                  <span>Refresh QR</span>
                                </button>
                              )}
                            </div>

                            {!user ? (
                              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0D162B] border border-slate-200 dark:border-[#1E2C4D] space-y-2.5">
                                <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                                  Sign in to unlock your personalized, server-verified UPI QR code and unique order reference.
                                </p>
                                <button
                                  type="button"
                                  onClick={onSignIn}
                                  className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-2"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  <span>Sign In to Generate Verified UPI QR</span>
                                </button>
                              </div>
                            ) : loadingUpiIntent ? (
                              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
                                <RefreshCw className="w-5 h-5 animate-spin text-[#2E7BFF]" />
                                <span>Generating server-verified UPI QR code…</span>
                              </div>
                            ) : upiIntentError ? (
                              <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/8 space-y-2">
                                <p className="text-xs text-red-700 dark:text-red-300">{upiIntentError}</p>
                                <button
                                  type="button"
                                  onClick={() => setUpiIntentNonce((n) => n + 1)}
                                  className="min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-[#1B2A4A] text-white text-xs font-medium"
                                >
                                  Try Again
                                </button>
                              </div>
                            ) : verifiedUpiIntent ? (
                              <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center">
                                <div className="mx-auto sm:mx-0 p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                                  <img
                                    src={verifiedUpiIntent.qrDataUrl}
                                    alt="Verified Direct UPI QR Code"
                                    className="w-44 h-44 block rounded-md"
                                  />
                                </div>
                                <div className="space-y-2.5 min-w-0">
                                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0D162B] border border-slate-200 dark:border-[#1E2C4D] space-y-1">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <span className="text-slate-500 dark:text-[#8E9FBE]">Exact Amount</span>
                                      <span className="font-bold text-slate-950 dark:text-white text-sm">
                                        {verifiedUpiIntent.formattedInr}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <span className="text-slate-500 dark:text-[#8E9FBE]">Order Ref</span>
                                      <span className="font-mono font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                                        {verifiedUpiIntent.orderRef}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <span className="text-slate-500 dark:text-[#8E9FBE]">Recipient</span>
                                      <span className="font-medium text-slate-800 dark:text-[#D3DEF2] truncate">
                                        {verifiedUpiIntent.payeeName}
                                      </span>
                                    </div>
                                  </div>

                                  <a
                                    href={verifiedUpiIntent.upiUri}
                                    onClick={() => setPaymentMethod('upi')}
                                    className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                                  >
                                    <span>Open UPI App &amp; Pay {verifiedUpiIntent.formattedInr}</span>
                                    <ArrowUpRight className="w-4 h-4" />
                                  </a>

                                  <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                                    Works with GPay, PhonePe, Paytm, BHIM, CRED &amp; any UPI bank app. After paying, copy your 12-digit UTR / UPI Ref No. into Step 2 below.
                                  </p>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        )}

                        {!serverUpiStatus?.enforceUpiOnly && directPaymentUrl && (
                          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1F2D50] bg-white dark:bg-[#0A1020] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <CreditCard className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                                <span>Direct Card / Checkout Link</span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate mt-0.5">
                                {directPaymentUrl}
                              </p>
                            </div>
                            <a
                              href={directPaymentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setPaymentMethod('payment_link')}
                              className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <span>Pay Now</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}

                        {!serverUpiStatus?.upiConfigured && shopConfig.upiId.trim() && (
                          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1F2D50] bg-white dark:bg-[#0A1020] space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                  UPI Instant Transfer (0% Fee)
                                </div>
                                <div className="text-xs font-mono text-[#1D64E8] dark:text-[#68A2FF] mt-0.5 break-all">
                                  {shopConfig.upiId}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  copyValue('upi', shopConfig.upiId);
                                  setPaymentMethod('upi');
                                }}
                                className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#D3DEF2] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                              >
                                {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedKey === 'upi' ? 'Copied' : 'Copy UPI'}</span>
                              </button>
                            </div>
                            {upiUri && (
                              <a
                                href={upiUri}
                                onClick={() => setPaymentMethod('upi')}
                                className="w-full min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-[#182544] hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                              >
                                <span>Open UPI App to Pay {formatRegionalMoney(checkoutTotalLocalCents, regionCode)}</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        )}

                        {!serverUpiStatus?.enforceUpiOnly && paypalUrl && (
                          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1F2D50] bg-white dark:bg-[#0A1020] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                PayPal Direct
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate mt-0.5">
                                {paypalUrl}
                              </p>
                            </div>
                            <a
                              href={paypalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setPaymentMethod('paypal')}
                              className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-[#182544] hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <span>Pay with PayPal</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}

                        {!serverUpiStatus?.enforceUpiOnly && shopConfig.bankTransferNote.trim() && (
                          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1F2D50] bg-white dark:bg-[#0A1020] space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                Bank Transfer / Zelle / Wise Details
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  copyValue('bank', shopConfig.bankTransferNote);
                                  setPaymentMethod('bank_transfer');
                                }}
                                className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-[#243358] text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                {copiedKey === 'bank' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                <span>{copiedKey === 'bank' ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-[#A5B4CF] whitespace-pre-wrap leading-relaxed">
                              {shopConfig.bankTransferNote}
                            </p>
                          </div>
                        )}

                        {!hasAnyDirectChannel && (
                          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/8 space-y-2.5">
                            <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                              Direct instant payment links have not been configured yet. You can request a direct payment link via email to{' '}
                              <span className="font-semibold">{recipientEmail}</span> and submit your reference below once paid.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={fallbackMailtoHref}
                                className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-[#1B2A4A] text-white text-xs font-medium inline-flex items-center gap-1.5"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>Request Direct Payment Link</span>
                              </a>
                              {isOwnerAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCheckoutItem(null);
                                    setActiveTab('manage');
                                  }}
                                  className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] text-white text-xs font-medium"
                                >
                                  Configure Confidential UPI Vault
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Step 2 — Submit Proof & Activate */}
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426] space-y-4">
                      <div>
                        <div className="text-xs font-medium text-[#2E7BFF]">Step 2 of 2</div>
                        <h3 className="text-base font-bold font-display text-slate-950 dark:text-white mt-0.5">
                          Submit Payment Reference for Activation
                        </h3>
                      </div>

                      {!user ? (
                        <div className="space-y-3">
                          <p className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                            Continue with ApexNova AI so your subscription, pass, or credits can be linked directly to your APEXNOVA account.
                          </p>
                          <div className="flex flex-wrap gap-2.5">
                            <button
                              type="button"
                              onClick={onSignIn}
                              className="min-h-[44px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2"
                            >
                              <LogIn className="w-4 h-4" />
                              <span>Continue with ApexNova AI</span>
                            </button>
                            <a
                              href={fallbackMailtoHref}
                              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#243358] text-xs sm:text-sm font-medium text-slate-700 dark:text-[#D3DEF2] inline-flex items-center gap-2"
                            >
                              <Mail className="w-4 h-4" />
                              <span>Email Creator Directly</span>
                            </a>
                          </div>
                        </div>
                      ) : (
                        <form onSubmit={handleCheckoutSubmit} className="space-y-3.5">
                          {serverUpiStatus?.upiConfigured && serverUpiStatus.enforceUpiOnly ? (
                            <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/8 flex items-start gap-2.5">
                              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <div className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                                <span className="font-semibold">Scam-Protected Direct UPI Verification:</span> Enter your real 12-digit UPI UTR / Transaction Reference ID. Fake or duplicate UTRs are automatically blocked, and your plan activates once the owner confirms the exact bank credit.
                              </div>
                            </div>
                          ) : (
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1.5">
                                Payment Method Used
                              </label>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {(Object.keys(PAYMENT_METHOD_LABELS) as ShopPaymentMethod[]).map((m) => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() => setPaymentMethod(m)}
                                    className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium transition-colors text-left truncate ${
                                      paymentMethod === m
                                        ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF]'
                                        : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                                    }`}
                                  >
                                    {PAYMENT_METHOD_LABELS[m]}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="shop-tx-ref"
                              className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1.5"
                            >
                              {paymentMethod === 'upi'
                                ? '12-Digit UPI UTR / Transaction Reference ID *'
                                : 'Transaction ID / UTR / Receipt Reference *'}
                            </label>
                            <input
                              id="shop-tx-ref"
                              type="text"
                              required
                              maxLength={200}
                              value={paymentReference}
                              onChange={(e) => setPaymentReference(e.target.value)}
                              placeholder={
                                paymentMethod === 'upi'
                                  ? 'e.g. 431298765432 (12-digit UPI UTR from GPay / PhonePe / Paytm)'
                                  : 'e.g. UPI UTR 4312..., PayPal ID, or Stripe receipt #'
                              }
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="shop-buyer-note"
                              className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1.5"
                            >
                              Optional Note for Creator
                            </label>
                            <textarea
                              id="shop-buyer-note"
                              rows={2}
                              maxLength={600}
                              value={buyerNote}
                              onChange={(e) => setBuyerNote(e.target.value)}
                              placeholder="Any scheduling note, invoice request, or custom details..."
                              className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF] resize-none"
                            />
                          </div>

                          {checkoutError && (
                            <p className="text-xs text-red-600 dark:text-red-400">{checkoutError}</p>
                          )}

                          <button
                            type="submit"
                            disabled={
                              !hasAnyDirectChannel ||
                              submittingOrder ||
                              (paymentMethod === 'upi' &&
                                Boolean(serverUpiStatus?.upiConfigured) &&
                                !verifiedUpiIntent)
                            }
                            className="w-full min-h-[46px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {!hasAnyDirectChannel
                                ? 'Checkout Paused — Owner Payout Account Setup Required'
                                : submittingOrder
                                ? 'Verifying & Submitting Order...'
                                : paymentMethod === 'upi' && verifiedUpiIntent
                                  ? `Submit Verified UPI Proof (${verifiedUpiIntent.formattedInr})`
                                  : `Submit Payment Proof (${formatRegionalMoney(checkoutTotalLocalCents, regionCode)})`}
                            </span>
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  {/* Right: Order Summary Card */}
                  <div className="lg:col-span-2 p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] space-y-4">
                    <div className="space-y-1">
                      <span className="text-xs text-slate-500 dark:text-[#7E90B0]">Order Summary</span>
                      <h4 className="text-base font-bold font-display text-slate-950 dark:text-white">
                        {checkoutItem.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        {checkoutItem.tagline}
                      </p>
                    </div>

                    {checkoutItem.category === 'subscription' && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCheckoutBilling('monthly')}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium tabular-nums ${
                            checkoutBilling === 'monthly'
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF]'
                              : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                          }`}
                        >
                          Monthly ({formatRegionalMoney(getRegionalMinorCents(checkoutItem, 'monthly'), regionCode)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCheckoutBilling('yearly')}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium tabular-nums ${
                            checkoutBilling === 'yearly'
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF]'
                              : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                          }`}
                        >
                          Yearly -{YEARLY_DISCOUNT_PERCENT}% ({formatRegionalMoney(getRegionalMinorCents(checkoutItem, 'yearly'), regionCode)})
                        </button>
                      </div>
                    )}

                    {checkoutItem.category === 'pack' && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-600 dark:text-[#A5B4CF]">Quantity</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCheckoutQty((q) => Math.max(1, q - 1))}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#243358] text-sm font-semibold"
                          >
                            -
                          </button>
                          <span className="w-6 text-center text-sm font-semibold tabular-nums">
                            {checkoutQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCheckoutQty((q) => Math.min(20, q + 1))}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#243358] text-sm font-semibold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-200 dark:border-[#1A2540] space-y-2 text-xs">
                      {checkoutItem.grantTier !== 'none' && (
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-[#7E90B0]">Unlocks Tier</span>
                          <span className="font-medium text-slate-900 dark:text-white capitalize">
                            {TIER_DISPLAY[checkoutItem.grantTier] || checkoutItem.grantTier}
                          </span>
                        </div>
                      )}
                      {checkoutItem.grantPassDays > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-[#7E90B0]">Duration</span>
                          <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                            {checkoutBilling === 'lifetime'
                              ? 'Lifetime'
                              : checkoutBilling === 'yearly'
                              ? '365 days'
                              : `${checkoutItem.grantPassDays * checkoutQty} day(s)`}
                          </span>
                        </div>
                      )}
                      {checkoutItem.grantVisualCredits > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-[#7E90B0]">Visual Credits</span>
                          <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                            +{checkoutItem.grantVisualCredits * checkoutQty}
                          </span>
                        </div>
                      )}
                      {checkoutItem.grantResearchCredits > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-500 dark:text-[#7E90B0]">Research Credits</span>
                          <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                            +{checkoutItem.grantResearchCredits * checkoutQty}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-[#1A2540] flex items-baseline justify-between">
                      <span className="text-xs font-medium text-slate-600 dark:text-[#A5B4CF]">
                        Total Due ({regionProfile.currency})
                      </span>
                      <span className="text-xl font-bold font-display text-slate-950 dark:text-white tabular-nums">
                        {formatRegionalMoney(checkoutTotalLocalCents, regionCode)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: MY PLAN & ORDERS ===================== */}
          {activeTab === 'plan' && (
            <div className="space-y-6 max-w-4xl mx-auto">
              {/* Active 30-Day Free Trial Banner (works for signed-in or guest trial) */}
              {userTrial && userTrial.trialEndsAt > Date.now() && (
                <div className="p-4 sm:p-5 rounded-2xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] flex items-center gap-1.5">
                      <CalendarClock className="w-4 h-4" />
                      <span>
                        30-Day Free Trial ·{' '}
                        {Math.max(1, Math.ceil((userTrial.trialEndsAt - Date.now()) / 86400000))} day(s) remaining
                      </span>
                    </div>
                    <div className="text-base font-bold font-display text-slate-950 dark:text-white">
                      {userTrial.planName} ({userTrial.billingCycle === 'yearly' ? `Yearly · Save ${YEARLY_DISCOUNT_PERCENT}%` : 'Monthly'})
                    </div>
                    <div className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      Mandate: <strong>{userTrial.mandateHolderName}</strong> ({userTrial.mandateReferenceMasked}) ·{' '}
                      {userTrial.autoRenew ? (
                        <>
                          Auto-renews on{' '}
                          <strong className="tabular-nums">
                            {new Date(userTrial.nextBillingAt).toLocaleDateString()}
                          </strong>{' '}
                          at{' '}
                          <strong className="tabular-nums">
                            {formatRegionalMoney(userTrial.renewalAmountCents, userTrial.regionCode)}
                          </strong>
                        </>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          Auto-renewal cancelled — access remains free until{' '}
                          {new Date(userTrial.trialEndsAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {userTrial.autoRenew && (
                    <button
                      type="button"
                      onClick={onCancelTrialAutoRenew}
                      className="min-h-[40px] px-4 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      Cancel Auto-Renewal
                    </button>
                  )}
                </div>
              )}

              {!user ? (
                <div className="p-8 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] text-center space-y-3">
                  <Crown className="w-8 h-8 text-[#2E7BFF] mx-auto" />
                  <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                    Sign in to sync your plan, passes &amp; credits across devices
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                    Your verified subscriptions, passes, and credit packs sync automatically with your Google account.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-medium inline-flex items-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Continue with ApexNova AI</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Active Entitlement Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                      <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Active Tier</div>
                      <div className="text-xl font-bold font-display text-slate-950 dark:text-white mt-1">
                        {activeTierLabel}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">
                        {userEntitlement?.tier === 'founder'
                          ? 'Permanent Founder Sovereign Access · Day-0 Early Access'
                          : userEntitlement?.tier === 'sovereign' &&
                            userEntitlement?.passExpiresAt &&
                            userEntitlement.passExpiresAt > Date.now() + 365 * 86400000
                          ? 'Tier 5 Max Everything · Day-0 Early Access to New Models'
                          : passActive && userEntitlement?.passExpiresAt
                          ? `Active through ${new Date(userEntitlement.passExpiresAt).toLocaleDateString()}`
                          : userTrial?.status === 'trialing' && userTrial.trialEndsAt > Date.now()
                          ? `30-Day Trial · ${userTrial.planName}`
                          : userEntitlement?.activePassName || 'Standard free workspace'}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                      <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Model &amp; Studio Access</div>
                      <div className="text-xl font-bold font-display text-slate-950 dark:text-white mt-1">
                        {isOwnerAdmin
                          ? '∞ Unlimited'
                          : userEntitlement?.tier === 'sovereign' || userEntitlement?.tier === 'founder'
                          ? 'All 14 Engines'
                          : userEntitlement?.tier === 'ultra'
                          ? 'Ultra + Labs'
                          : userEntitlement?.tier === 'pro'
                          ? 'Pro Reasoning'
                          : userEntitlement?.tier === 'plus'
                          ? 'Plus + Quant'
                          : userEntitlement?.tier === 'starter'
                          ? 'Coder & Scholar'
                          : 'Free Fast Core'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">
                        {isOwnerAdmin
                          ? 'All Shop Subscriptions, Passes & Access Packs Unlocked (Owner)'
                          : 'Enforced directly by your active ApexNova AI tier'}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                      <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Ad-Free &amp; Priority Status</div>
                      <div className="text-xl font-bold font-display text-slate-950 dark:text-white mt-1">
                        {isOwnerAdmin
                          ? '∞ Owner Max'
                          : isAdFreeUser
                          ? '100% Ad-Free'
                          : 'Free Standard'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">
                        {isOwnerAdmin
                          ? 'Permanent Founder Sovereign · Zero Expiry'
                          : isAdFreeUser
                          ? 'All ads disabled across Web & Android'
                          : 'Upgrade to ₹99 Lite or any Pass for Ad-Free access'}
                      </div>
                    </div>
                  </div>

                  {/* Google Play Subscription Management & Restore Strip */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-[#2E7BFF]" />
                        <span>Google Play Billing &amp; Ad-Free Status</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        {isAdFreeUser
                          ? 'Your account is 100% ad-free across Android and Web. Restore or manage Google Play subscriptions anytime.'
                          : 'Free tier includes optional Rewarded Boosts. Upgrade via Google Play anytime for a 100% ad-free workspace.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={restoringPlay}
                        onClick={handleRestorePlayClick}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-semibold text-slate-800 dark:text-[#D3DEF2] hover:border-[#2E7BFF] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${restoringPlay ? 'animate-spin' : ''}`} />
                        <span>Restore Play Purchases</span>
                      </button>
                      <button
                        type="button"
                        onClick={openManageGooglePlaySubscriptions}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>Manage on Google Play</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Buyer Order History */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                        Your Orders &amp; Passes
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('store')}
                        className="text-xs font-medium text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                      >
                        Browse Shop
                      </button>
                    </div>

                    {myOrders.length === 0 ? (
                      <div className="p-6 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] text-center text-xs sm:text-sm text-slate-500 dark:text-[#7E90B0]">
                        No orders yet. Explore subscriptions, passes, and credit packs in the Storefront.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {myOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#7E90B0]">
                                <span className="font-mono">{ord.id}</span>
                                <span aria-hidden="true">·</span>
                                <span>{new Date(ord.createdAt).toLocaleDateString()}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    ord.status === 'active'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : ord.status === 'pending'
                                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                      : 'text-slate-500 font-medium'
                                  }
                                >
                                  {ORDER_STATUS_LABELS[ord.status]}
                                </span>
                              </div>
                              <div className="text-sm font-semibold text-slate-950 dark:text-white">
                                {ord.itemName}
                                {ord.quantity > 1 ? ` × ${ord.quantity}` : ''} ·{' '}
                                <span className="tabular-nums">
                                  {formatMoney(ord.amountCents, ord.currency)}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                                {PAYMENT_METHOD_LABELS[ord.paymentMethod]} · Ref: {ord.paymentReference}
                              </div>
                              {ord.ownerNote && (
                                <p className="text-xs text-[#1D64E8] dark:text-[#7EB0FF] pt-1">
                                  Creator note: {ord.ownerNote}
                                </p>
                              )}
                            </div>

                            {ord.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => onCancelPendingOrder(ord.id)}
                                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:text-red-500 whitespace-nowrap shrink-0 self-start sm:self-center"
                              >
                                Cancel Request
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ===================== TAB 3: OWNER REVENUE & ORDERS ===================== */}
          {activeTab === 'revenue' && isOwnerAdmin && (
            <div className="space-y-6">
              {/* 4-Metric Direct Revenue KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                  <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Verified Direct Revenue</div>
                  <div className="text-2xl font-bold font-display text-slate-950 dark:text-white mt-1 tabular-nums">
                    {formatMoney(revenueStats.confirmedCents, shopConfig.currency)}
                  </div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                    100% direct to you
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                  <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Pending Verification</div>
                  <div className="text-2xl font-bold font-display text-slate-950 dark:text-white mt-1 tabular-nums">
                    {formatMoney(revenueStats.pendingCents, shopConfig.currency)}
                  </div>
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                    {revenueStats.pendingCount} order{revenueStats.pendingCount === 1 ? '' : 's'} waiting
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                  <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Activated Orders</div>
                  <div className="text-2xl font-bold font-display text-slate-950 dark:text-white mt-1 tabular-nums">
                    {revenueStats.activeCount}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5">
                    Confirmed purchases
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426]">
                  <div className="text-xs text-slate-500 dark:text-[#7E90B0]">Active Paid Members</div>
                  <div className="text-2xl font-bold font-display text-slate-950 dark:text-white mt-1 tabular-nums">
                    {revenueStats.paidMembers}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5">
                    Pro, Ultra &amp; Founder
                  </div>
                </div>
              </div>

              {/* Filter Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['all', 'pending', 'active', 'rejected', 'refunded', 'cancelled'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                        orderStatusFilter === st
                          ? 'bg-slate-900 dark:bg-[#1A2746] text-white'
                          : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131C33]'
                      }`}
                    >
                      {st === 'all' ? `All (${orders.length})` : st}
                    </button>
                  )
                )}
              </div>

              {/* Orders Queue */}
              {filteredOwnerOrders.length === 0 ? (
                <div className="p-8 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] text-center space-y-2">
                  <Clock className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-700 dark:text-[#C5D2E8]">
                    No orders in this filter yet.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    When customers purchase a pass or subscription and submit their payment reference, it appears here in real time.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOwnerOrders.map((ord) => {
                    const noteDraft = ownerNotesDraft[ord.id] ?? ord.ownerNote ?? '';
                    const busy = savingOrderId === ord.id;
                    return (
                      <div
                        key={ord.id}
                        className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426] space-y-3.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#7E90B0]">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {ord.buyerName}
                              </span>
                              <span>·</span>
                              <span className="truncate">{ord.buyerEmail}</span>
                              <span>·</span>
                              <span>{new Date(ord.createdAt).toLocaleString()}</span>
                            </div>

                            <div className="text-sm sm:text-base font-bold font-display text-slate-950 dark:text-white">
                              {ord.itemName}
                              {ord.quantity > 1 ? ` × ${ord.quantity}` : ''} —{' '}
                              <span className="text-[#1D64E8] dark:text-[#68A2FF] tabular-nums">
                                {formatMoney(ord.amountCents, ord.currency)}
                              </span>
                            </div>

                            <div className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                              {PAYMENT_METHOD_LABELS[ord.paymentMethod]} · Reference:{' '}
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {ord.paymentReference}
                              </span>
                            </div>

                            {ord.buyerNote && (
                              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] italic">
                                Buyer note: &ldquo;{ord.buyerNote}&rdquo;
                              </p>
                            )}
                          </div>

                          <div className="text-xs font-semibold shrink-0">
                            <span
                              className={
                                ord.status === 'active'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : ord.status === 'pending'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500'
                              }
                            >
                              {ORDER_STATUS_LABELS[ord.status]}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            maxLength={600}
                            value={noteDraft}
                            onChange={(e) =>
                              setOwnerNotesDraft((prev) => ({ ...prev, [ord.id]: e.target.value }))
                            }
                            placeholder="Optional note shown to buyer (e.g. Payment verified, welcome to Pro!)"
                            className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {ord.status !== 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleOrderDecision(ord, 'active')}
                              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{busy ? 'Activating...' : 'Verify Payment & Activate'}</span>
                            </button>
                          )}

                          {ord.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleOrderDecision(ord, 'rejected')}
                              className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] hover:border-red-500/50 hover:text-red-500"
                            >
                              Reject
                            </button>
                          )}

                          {ord.status === 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleOrderDecision(ord, 'refunded')}
                              className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#C5D2E8]"
                            >
                              Mark Refunded
                            </button>
                          )}

                          {ord.buyerEmail && (
                            <a
                              href={`mailto:${ord.buyerEmail}?subject=${encodeURIComponent(
                                `APEXNOVA Order ${ord.id} (${ord.itemName})`
                              )}`}
                              className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>Email Buyer</span>
                            </a>
                          )}

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onDeleteOrder(ord.id)}
                            className="min-h-[38px] px-3 rounded-xl text-xs text-slate-400 hover:text-red-500 inline-flex items-center gap-1 ml-auto"
                            aria-label="Delete order"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 4: OWNER PAYOUTS & CATALOG MANAGER ===================== */}
          {activeTab === 'manage' && isOwnerAdmin && (
            <div className="space-y-8 max-w-4xl mx-auto">
              {/* Step-by-Step Direct-to-Bank Guide */}
              <div className="p-5 rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold font-display text-slate-950 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                  <span>How to Link Your Bank Account So Money Goes Directly to You</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                  Never store your raw bank password or debit card CVV inside any web app. Instead, connect your bank account through any of these official zero-risk payout rails below and paste your public link/handle into the fields underneath — 100% of customer payments settle straight to your bank:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0A1122] p-3.5 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      1. India — Instant Bank Settlement (0% Fee via UPI)
                    </div>
                    <p className="text-slate-600 dark:text-[#9EB0CE] leading-relaxed">
                      Open Google Pay, PhonePe, Paytm, or BHIM linked to your bank account, copy your UPI ID (e.g. <span className="font-mono">yourname@okicici</span>), and paste it into <strong>UPI ID</strong> below. Money lands directly in your bank account instantly.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0A1122] p-3.5 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      2. India Cards &amp; AutoPay Subscriptions (Razorpay)
                    </div>
                    <p className="text-slate-600 dark:text-[#9EB0CE] leading-relaxed">
                      Create a free <strong>Razorpay</strong> account, link your bank account + KYC, create a Payment Link or Subscription Link (<span className="font-mono">https://rzp.io/...</span>), and paste it into <strong>Default Payment Link</strong> (or per plan). Funds settle automatically to your bank (T+2 days).
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0A1122] p-3.5 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      3. International Cards &amp; Auto-Renew (Stripe)
                    </div>
                    <p className="text-slate-600 dark:text-[#9EB0CE] leading-relaxed">
                      Sign up on <strong>Stripe</strong>, add your bank account under Settings → Payouts, create Stripe Payment Links (<span className="font-mono">https://buy.stripe.com/...</span>), and paste them below. Stripe handles cards, Apple Pay, Google Pay, and 30-day free trials automatically.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0A1122] p-3.5 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      4. Global Direct Transfer (PayPal.me / Bank Note)
                    </div>
                    <p className="text-slate-600 dark:text-[#9EB0CE] leading-relaxed">
                      Link your bank inside <strong>PayPal</strong>, activate <span className="font-mono">paypal.me/yourusername</span>, and paste it below — or put your public IFSC/IBAN/Wise tag in Bank Transfer Instructions.
                    </p>
                  </div>
                </div>
              </div>

              {/* Direct Payout Destinations Form */}
              <form
                onSubmit={handleOwnerSaveConfig}
                className="p-5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                      Direct Payout Destinations (100% To You)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                      Every payment button in checkout routes directly to the accounts you configure here.
                    </p>
                  </div>
                  {configSavedNotice && (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Saved live to storefront
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      Shop Title
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={configDraft.brandTitle}
                      onChange={(e) => setConfigDraft({ ...configDraft, brandTitle: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      Store Currency
                    </label>
                    <select
                      value={configDraft.currency}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, currency: e.target.value as ShopCurrency })
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="INR">INR (₹)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      Payout Recipient Name
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={configDraft.payoutOwnerName}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, payoutOwnerName: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      Payout / Receipt Email
                    </label>
                    <input
                      type="email"
                      maxLength={200}
                      value={configDraft.payoutEmail}
                      onChange={(e) => setConfigDraft({ ...configDraft, payoutEmail: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      UPI ID (Confidential Server Vault)
                    </label>
                    <div className="min-h-[40px] px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {ownerVaultSummary?.configured
                          ? `Encrypted in private server vault (${ownerVaultSummary.maskedUpi}). Never stored in public Firestore.`
                          : 'Managed in the Confidential Encrypted UPI Vault below.'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      PayPal.me Direct Link
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={configDraft.paypalMeUrl}
                      onChange={(e) => setConfigDraft({ ...configDraft, paypalMeUrl: e.target.value })}
                      placeholder="https://paypal.me/yourusername"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                    Default Stripe / Razorpay / Gumroad Direct Payment Link
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={configDraft.stripePaymentLink}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, stripePaymentLink: e.target.value })
                    }
                    placeholder="https://buy.stripe.com/... or https://rzp.io/..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-1">
                    You can also paste a unique Stripe or Razorpay payment link on each individual pass or subscription below.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                    Bank Transfer / Zelle / Wise Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={configDraft.bankTransferNote}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, bankTransferNote: e.target.value })
                    }
                    placeholder="Optional bank details, Zelle email, or Wise tag..."
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF] resize-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs sm:text-sm font-medium"
                  >
                    {savingConfig ? 'Saving Payout Settings...' : 'Save Direct Payout Settings'}
                  </button>
                </div>
              </form>

              {/* Confidential Owner-Only Encrypted UPI Payout Vault */}
              <form
                onSubmit={handleSaveOwnerVault}
                className="p-5 rounded-2xl border border-emerald-500/35 bg-emerald-500/5 dark:bg-[#0B1626] space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                        Confidential 100% Direct UPI Payout Vault
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#9AB0D0] leading-relaxed">
                      Encrypted with AES-256-GCM on your server only. Never written to public Firestore, never shipped in browser bundles, and never sent to third-party QR services.
                    </p>
                  </div>
                  {ownerVaultSummary?.configured && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                      Active · {ownerVaultSummary.maskedUpi}
                    </span>
                  )}
                </div>

                {ownerVaultSummary?.configured && (
                  <div className="p-3 rounded-xl border border-emerald-500/25 bg-white/80 dark:bg-[#091222] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Masked UPI</div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                        {ownerVaultSummary.maskedUpi}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Payee Display</div>
                      <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                        {ownerVaultSummary.payeeName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Storage Source</div>
                      <div className="font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
                        {ownerVaultSummary.source === 'env'
                          ? 'Server Environment Secret'
                          : 'Encrypted Server Vault'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      {ownerVaultSummary?.configured
                        ? 'Rotate / Update Confidential UPI ID'
                        : 'Set Confidential UPI ID'}
                    </label>
                    <input
                      type="password"
                      autoComplete="off"
                      maxLength={120}
                      value={vaultUpiInput}
                      onChange={(e) => setVaultUpiInput(e.target.value)}
                      placeholder="Enter UPI handle (stored encrypted only)"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#C5D2E8] mb-1">
                      Merchant / Payee Display Name
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={vaultPayeeInput}
                      onChange={(e) => setVaultPayeeInput(e.target.value)}
                      placeholder="ApexNova AI"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-[#C5D2E8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vaultEnforceUpiOnly}
                    onChange={(e) => setVaultEnforceUpiOnly(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  <span>Route 100% of direct web checkouts through Verified Direct UPI (0% fee)</span>
                </label>

                {vaultStatusMsg && (
                  <p
                    className={`text-xs font-medium ${
                      vaultStatusMsg.tone === 'success'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {vaultStatusMsg.text}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingVault}
                    className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{savingVault ? 'Encrypting & Saving...' : 'Encrypt & Save Confidential UPI'}</span>
                  </button>
                </div>
              </form>

              {/* Catalog Manager */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                      Passes, Subscriptions &amp; Packs Catalog
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                      Customize prices, perks, pass durations, credits, or add your own direct checkout links.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={seedingCatalog}
                      onClick={async () => {
                        setSeedingCatalog(true);
                        try {
                          await onSeedDefaultCatalog();
                        } finally {
                          setSeedingCatalog(false);
                        }
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#D3DEF2] hover:border-[#2E7BFF]"
                    >
                      {seedingCatalog
                        ? 'Syncing Balanced Catalog...'
                        : hasCloudCatalog
                        ? 'Sync Balanced Catalog to Cloud'
                        : 'Publish Balanced Catalog to Cloud'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditItem(createBlankItem((effectiveCatalog.length + 1) * 10))}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Offering</span>
                    </button>
                  </div>
                </div>

                {/* Inline Item Editor */}
                {editingItem && (
                  <form
                    onSubmit={handleOwnerSaveItem}
                    className="p-5 rounded-2xl border border-[#2E7BFF]/50 bg-slate-50 dark:bg-[#0F1830] space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold font-display text-slate-950 dark:text-white">
                        {editingItem.name ? `Edit: ${editingItem.name}` : 'New Shop Offering'}
                      </h4>
                      <button
                        type="button"
                        onClick={() => setEditingItem(null)}
                        className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium mb-1">Name *</label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={editingItem.name}
                          onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                          placeholder="e.g. Weekend Pro Pass"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Short Tagline</label>
                        <input
                          type="text"
                          maxLength={180}
                          value={editingItem.tagline}
                          onChange={(e) => setEditingItem({ ...editingItem, tagline: e.target.value })}
                          placeholder="One-line value summary"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Category</label>
                        <select
                          value={editingItem.category}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              category: e.target.value as ShopCategory,
                            })
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm"
                        >
                          <option value="subscription">Subscription</option>
                          <option value="pass">Access Pass</option>
                          <option value="pack">Digital Add-on Pack</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Billing Cycle</label>
                        <select
                          value={editingItem.billingCycle}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              billingCycle: e.target.value as ShopBillingCycle,
                            })
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm"
                        >
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                          <option value="one_time">One-Time</option>
                          <option value="lifetime">Lifetime</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Price ({shopConfig.currency})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={priceInput}
                          onChange={(e) => setPriceInput(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Yearly Price (Optional, {shopConfig.currency})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={annualPriceInput}
                          onChange={(e) => setAnnualPriceInput(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Tier Granted</label>
                        <select
                          value={editingItem.grantTier}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              grantTier: e.target.value as ShopGrantTier,
                            })
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm"
                        >
                          <option value="none">None (Add-on Pack Only)</option>
                          <option value="starter">1. Starter</option>
                          <option value="plus">2. Plus (Recommended)</option>
                          <option value="pro">3. Pro</option>
                          <option value="ultra">4. Ultra</option>
                          <option value="sovereign">5. Sovereign Max (Recommended + Day-0)</option>
                          <option value="founder">Founder Supporter Annual VIP</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Pass / Plan Days</label>
                        <input
                          type="number"
                          min="0"
                          max="3650"
                          value={editingItem.grantPassDays}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              grantPassDays: Math.max(0, parseInt(e.target.value || '0', 10)),
                            })
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Visual Credits Included</label>
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          value={editingItem.grantVisualCredits}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              grantVisualCredits: Math.max(0, parseInt(e.target.value || '0', 10)),
                            })
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium mb-1">Research Credits Included</label>
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          value={editingItem.grantResearchCredits}
                          onChange={(e) =>
                            setEditingItem({
                              ...editingItem,
                              grantResearchCredits: Math.max(0, parseInt(e.target.value || '0', 10)),
                            })
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Direct Item Payment URL (Optional — overrides default Stripe/Razorpay link)
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={editingItem.paymentUrl}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, paymentUrl: e.target.value })
                        }
                        placeholder="https://buy.stripe.com/..."
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">Description *</label>
                      <textarea
                        rows={2}
                        required
                        maxLength={1000}
                        value={editingItem.description}
                        onChange={(e) =>
                          setEditingItem({ ...editingItem, description: e.target.value })
                        }
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-sm resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Included Features (one per line, up to 10)
                      </label>
                      <textarea
                        rows={4}
                        value={featuresText}
                        onChange={(e) => setFeaturesText(e.target.value)}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs resize-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-4 text-xs">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingItem.featured}
                            onChange={(e) =>
                              setEditingItem({ ...editingItem, featured: e.target.checked })
                            }
                          />
                          <span>Recommended</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingItem.active}
                            onChange={(e) =>
                              setEditingItem({ ...editingItem, active: e.target.checked })
                            }
                          />
                          <span>Visible in Store</span>
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={savingItem}
                        className="min-h-[40px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-medium"
                      >
                        {savingItem ? 'Saving...' : 'Save Offering'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Existing Items List */}
                <div className="space-y-2">
                  {effectiveCatalog.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
                          {item.category === 'pass' ? (
                            <Ticket className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                          ) : item.category === 'pack' ? (
                            <Package className="w-4 h-4 text-[#7C5CFF] shrink-0" />
                          ) : (
                            <Crown className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                          )}
                          <span className="truncate">{item.name}</span>
                          {!item.active && (
                            <span className="text-xs font-normal text-slate-400">· Hidden</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#7E90B0] mt-0.5 tabular-nums">
                          {formatMoney(item.priceCents, shopConfig.currency)} · {item.category} ·{' '}
                          {item.paymentUrl ? 'Custom checkout link set' : 'Uses global payout channels'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditItem(item)}
                          className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {hasCloudCatalog && (
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            className="min-h-[36px] px-2.5 rounded-xl text-slate-400 hover:text-red-500"
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
