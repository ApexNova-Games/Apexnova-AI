import type { EntitlementTier, ShopCurrency } from '../types/apex';

export type RegionCode =
  | 'IN'
  | 'US'
  | 'GB'
  | 'EU'
  | 'CA'
  | 'AU'
  | 'JP'
  | 'AE'
  | 'SG'
  | 'BR'
  | 'INTL';

export type RegionalCurrencyCode =
  | 'INR'
  | 'USD'
  | 'GBP'
  | 'EUR'
  | 'CAD'
  | 'AUD'
  | 'JPY'
  | 'AED'
  | 'SGD'
  | 'BRL';

export interface RegionPricingProfile {
  code: RegionCode;
  name: string;
  currency: RegionalCurrencyCode;
  /** Closest Firestore-compatible base currency for order records */
  orderCurrency: ShopCurrency;
  symbol: string;
  /** Zero-decimal currency like JPY */
  zeroDecimal?: boolean;
  /** Purchasing-power adjusted multiplier relative to USD cents */
  priceMultiplier: number;
  /** Regional auto-pay mandate method label (PCI-compliant tokenized mandate) */
  primaryMandateLabel: string;
  secondaryMandateLabel: string;
  taxNote: string;
}

export const YEARLY_DISCOUNT_PERCENT = 14;
export const FREE_TRIAL_DAYS = 30;

export const REGION_PROFILES: Record<RegionCode, RegionPricingProfile> = {
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    orderCurrency: 'INR',
    symbol: '₹',
    zeroDecimal: true,
    // Fair India PPP pricing (approx ₹43-₹50 per $1 instead of raw forex)
    priceMultiplier: 48,
    primaryMandateLabel: 'UPI AutoPay e-Mandate (GPay / PhonePe / Paytm)',
    secondaryMandateLabel: 'RuPay / Visa / Mastercard Mandate (RBI Tokenized)',
    taxNote: 'Localized India pricing in INR (₹) · GST-inclusive invoice',
  },
  US: {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    orderCurrency: 'USD',
    symbol: '$',
    priceMultiplier: 1,
    primaryMandateLabel: 'Card / Apple Pay / Google Pay Auto-Mandate',
    secondaryMandateLabel: 'ACH Direct Bank Mandate (Tokenized)',
    taxNote: 'United States pricing in USD ($)',
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    orderCurrency: 'GBP',
    symbol: '£',
    priceMultiplier: 0.79,
    primaryMandateLabel: 'Card / Apple Pay Auto-Mandate',
    secondaryMandateLabel: 'UK BACS Direct Debit Mandate',
    taxNote: 'United Kingdom pricing in GBP (£)',
  },
  EU: {
    code: 'EU',
    name: 'European Union',
    currency: 'EUR',
    orderCurrency: 'EUR',
    symbol: '€',
    priceMultiplier: 0.92,
    primaryMandateLabel: 'SEPA Direct Debit Mandate',
    secondaryMandateLabel: 'Card / Apple Pay Auto-Mandate',
    taxNote: 'European Union pricing in EUR (€)',
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    orderCurrency: 'USD',
    symbol: 'CA$',
    priceMultiplier: 1.36,
    primaryMandateLabel: 'Card / Apple Pay Auto-Mandate',
    secondaryMandateLabel: 'Canadian EFT Bank Mandate',
    taxNote: 'Canada pricing in CAD (CA$)',
  },
  AU: {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    orderCurrency: 'USD',
    symbol: 'A$',
    priceMultiplier: 1.52,
    primaryMandateLabel: 'Card / Apple Pay Auto-Mandate',
    secondaryMandateLabel: 'BECS Direct Debit Mandate',
    taxNote: 'Australia pricing in AUD (A$)',
  },
  JP: {
    code: 'JP',
    name: 'Japan',
    currency: 'JPY',
    orderCurrency: 'USD',
    symbol: '¥',
    zeroDecimal: true,
    priceMultiplier: 148,
    primaryMandateLabel: 'Card / Apple Pay Auto-Mandate',
    secondaryMandateLabel: 'Konbini / Bank Auto-Debit Mandate',
    taxNote: 'Japan pricing in JPY (¥)',
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    orderCurrency: 'USD',
    symbol: 'AED ',
    zeroDecimal: true,
    priceMultiplier: 3.65,
    primaryMandateLabel: 'Card / Apple Pay Auto-Mandate',
    secondaryMandateLabel: 'UAE Direct Debit Mandate',
    taxNote: 'UAE pricing in AED',
  },
  SG: {
    code: 'SG',
    name: 'Singapore',
    currency: 'SGD',
    orderCurrency: 'USD',
    symbol: 'S$',
    priceMultiplier: 1.34,
    primaryMandateLabel: 'PayNow / Card Auto-Mandate',
    secondaryMandateLabel: 'GIRO Bank Auto-Mandate',
    taxNote: 'Singapore pricing in SGD (S$)',
  },
  BR: {
    code: 'BR',
    name: 'Brazil',
    currency: 'BRL',
    orderCurrency: 'USD',
    symbol: 'R$',
    priceMultiplier: 3.8,
    primaryMandateLabel: 'Pix Automático Mandate',
    secondaryMandateLabel: 'Card Auto-Mandate',
    taxNote: 'Localized Brazil pricing in BRL (R$)',
  },
  INTL: {
    code: 'INTL',
    name: 'Global / Other Region',
    currency: 'USD',
    orderCurrency: 'USD',
    symbol: '$',
    priceMultiplier: 1,
    primaryMandateLabel: 'International Card / Wallet Auto-Mandate',
    secondaryMandateLabel: 'Global Bank / PayPal Billing Agreement',
    taxNote: 'International pricing in USD ($)',
  },
};

export const REGION_LIST: RegionPricingProfile[] = Object.values(REGION_PROFILES);

export function detectDefaultRegion(): RegionCode {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toUpperCase();
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || lang.endsWith('-IN')) return 'IN';
    if (tz.includes('London') || lang.endsWith('-GB')) return 'GB';
    if (tz.startsWith('Europe/')) return 'EU';
    if (tz.includes('Toronto') || tz.includes('Vancouver') || lang.endsWith('-CA')) return 'CA';
    if (tz.startsWith('Australia/') || lang.endsWith('-AU')) return 'AU';
    if (tz.includes('Tokyo') || lang.endsWith('-JP')) return 'JP';
    if (tz.includes('Dubai') || lang.endsWith('-AE')) return 'AE';
    if (tz.includes('Singapore') || lang.endsWith('-SG')) return 'SG';
    if (tz.includes('Sao_Paulo') || lang.endsWith('-BR')) return 'BR';
    if (tz.startsWith('America/') || lang.endsWith('-US')) return 'US';
  } catch {
    // ignore environment differences
  }
  return 'US';
}

/**
 * Converts a base USD price (in cents) into clean regional pricing (in minor units / cents).
 * Rounds zero-decimal currencies like INR/JPY to crisp retail endings (e.g., ₹299, ₹1,499).
 */
export function convertUsdCentsToRegion(usdCents: number, regionCode: RegionCode): number {
  if (usdCents <= 0) return 0;
  const profile = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;
  if (regionCode === 'US' || regionCode === 'INTL') return usdCents;

  const rawMajor = (usdCents / 100) * profile.priceMultiplier;
  if (profile.zeroDecimal) {
    if (profile.currency === 'INR') {
      // Clean Indian retail price points (nearest 50 minus 1 for >= 150, else nearest 10)
      if (rawMajor >= 150) {
        const rounded = Math.max(99, Math.round(rawMajor / 50) * 50 - 1);
        return rounded * 100;
      }
      return Math.max(49, Math.round(rawMajor / 10) * 10 - 1) * 100;
    }
    if (profile.currency === 'JPY') {
      const rounded = Math.max(100, Math.round(rawMajor / 100) * 100);
      return rounded * 100;
    }
    return Math.max(5, Math.round(rawMajor)) * 100;
  }

  // Round to clean whole currency units for subscriptions/packs
  const whole = Math.max(1, Math.round(rawMajor));
  return whole * 100;
}

/**
 * Resolves a ShopItem's monthly regional price, honoring exact INR overrides (e.g. ₹50 = 5000 paise).
 */
export function convertShopItemPriceToRegion(
  item: { priceCents: number; fixedInrPaise?: number },
  regionCode: RegionCode
): number {
  if (regionCode === 'IN' && typeof item.fixedInrPaise === 'number' && item.fixedInrPaise > 0) {
    return Math.round(item.fixedInrPaise);
  }
  return convertUsdCentsToRegion(item.priceCents, regionCode);
}

/**
 * Computes exact Yearly price with 14% savings off 12 monthly billing periods.
 */
export function computeYearlyPriceWith14Off(monthlyRegionalCents: number, regionCode: RegionCode): number {
  const fullYear = monthlyRegionalCents * 12;
  const discounted = Math.round(fullYear * (1 - YEARLY_DISCOUNT_PERCENT / 100));
  const profile = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;
  if (profile.zeroDecimal) {
    return Math.round(discounted / 100) * 100;
  }
  return Math.round(discounted / 100) * 100;
}

export function formatRegionalMoney(regionalCents: number, regionCode: RegionCode): string {
  const profile = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;
  const major = regionalCents / 100;
  const locale = regionCode === 'IN' ? 'en-IN' : 'en-US';
  if (profile.zeroDecimal || Number.isInteger(major)) {
    return `${profile.symbol}${Math.round(major).toLocaleString(locale)}`;
  }
  return `${profile.symbol}${major.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateAgeFromBirthday(birthDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  if (age < 5 || age > 120) return null;
  return age;
}

export interface PlanComparisonRow {
  feature: string;
  category: 'Core Intelligence' | 'Builder & Dev' | 'Multimodal & Voice' | 'Governance & Billing';
  values: Record<'free' | 'starter' | 'plus' | 'pro' | 'ultra' | 'sovereign', string>;
}

export const PLAN_COMPARISON_ROWS: PlanComparisonRow[] = [
  {
    feature: 'AI Engines & Models',
    category: 'Core Intelligence',
    values: {
      free: '3 Core Engines',
      starter: '6 Core + Builder',
      plus: '10 Specialized',
      pro: '13 Flagship',
      ultra: '15 + OpenAI',
      sovereign: 'All 17 + Day-0 Early',
    },
  },
  {
    feature: 'Smart Model Auto-Router',
    category: 'Core Intelligence',
    values: {
      free: 'Standard',
      starter: 'Fast Routing',
      plus: 'Multi-Domain',
      pro: 'Reasoning Priority',
      ultra: 'Multi-Provider',
      sovereign: 'Frontier Priority',
    },
  },
  {
    feature: 'Hybrid RAG Document Search & Citations',
    category: 'Core Intelligence',
    values: {
      free: '3 docs / session',
      starter: '25 docs',
      plus: '100 docs',
      pro: '500 docs',
      ultra: '2,000 docs',
      sovereign: 'Unlimited Vault',
    },
  },
  {
    feature: 'Deep Research Web Reports / mo',
    category: 'Core Intelligence',
    values: {
      free: '5 reports',
      starter: '50 reports',
      plus: '150 reports',
      pro: '400 reports',
      ultra: '1,000 reports',
      sovereign: '10,000 (Max)',
    },
  },
  {
    feature: 'Split-Screen App Builder & Live Preview',
    category: 'Builder & Dev',
    values: {
      free: 'Basic Preview',
      starter: 'Full IDE + HTML/ZIP',
      plus: 'Full + Checkpoints',
      pro: 'Priority Copilot',
      ultra: 'Multi-App Projects',
      sovereign: 'Unlimited + Day-0',
    },
  },
  {
    feature: 'GitHub Sync (Push, Pull & Branches)',
    category: 'Builder & Dev',
    values: {
      free: 'Public repos',
      starter: 'Public + Private',
      plus: 'Multi-branch',
      pro: 'Atomic PR Commits',
      ultra: 'Team Repo Sync',
      sovereign: 'Unlimited Enterprise',
    },
  },
  {
    feature: 'Code Execution Sandbox & Auto-Fix',
    category: 'Builder & Dev',
    values: {
      free: '10 runs / day',
      starter: '50 runs / day',
      plus: '200 runs / day',
      pro: 'Unlimited runs',
      ultra: 'Priority sandbox',
      sovereign: 'Dedicated max speed',
    },
  },
  {
    feature: 'Generative UI Widgets & Interactive Charts',
    category: 'Multimodal & Voice',
    values: {
      free: 'Included',
      starter: 'Included',
      plus: 'Full Suite',
      pro: 'Full Suite',
      ultra: 'Full Suite',
      sovereign: 'Full + Beta Widgets',
    },
  },
  {
    feature: 'AI Videos & Image Animation / mo',
    category: 'Multimodal & Voice',
    values: {
      free: '2 videos',
      starter: '8 videos',
      plus: '20 videos',
      pro: '50 videos',
      ultra: '150 videos',
      sovereign: '500 videos (Max)',
    },
  },
  {
    feature: 'AI Music Tracks & WAV Export / mo',
    category: 'Multimodal & Voice',
    values: {
      free: '3 tracks',
      starter: '15 tracks',
      plus: '40 tracks',
      pro: '100 tracks',
      ultra: '300 tracks',
      sovereign: '1,000 tracks (Max)',
    },
  },
  {
    feature: 'Presentations & Executive Reports / mo',
    category: 'Multimodal & Voice',
    values: {
      free: '2 decks · 3 reports',
      starter: '10 decks · 20 reports',
      plus: '30 decks · 60 reports',
      pro: '80 decks · 150 reports',
      ultra: '250 decks · 400 reports',
      sovereign: '1,000 decks · 1,500 reports',
    },
  },
  {
    feature: 'Google Maps Grounding & 3D Game Studio',
    category: 'Multimodal & Voice',
    values: {
      free: '15 Maps · 3D Studio',
      starter: '80 Maps · 3D Studio',
      plus: '250 Maps · Full 3D',
      pro: '600 Maps · Full 3D',
      ultra: '2,000 Maps · Full 3D',
      sovereign: '5,000 Maps · Max 3D',
    },
  },
  {
    feature: 'Real-Time Live Voice & Audio Transcription',
    category: 'Multimodal & Voice',
    values: {
      free: '10 audio files · Live Voice',
      starter: '60 files · HD Live',
      plus: '200 files · HD Live',
      pro: '500 files · Priority',
      ultra: '1,500 files · Priority',
      sovereign: '5,000 files · Max',
    },
  },
  {
    feature: 'PII Privacy Shield & HITL Approval Gates',
    category: 'Governance & Billing',
    values: {
      free: 'Core Shield',
      starter: 'Full Shield + HITL',
      plus: 'Full Shield + HITL',
      pro: 'Full + Audit Export',
      ultra: 'RBAC + Audit Log',
      sovereign: 'Enterprise + VIP SLA',
    },
  },
  {
    feature: '30-Day Free Trial (2 Months for Price of 1)',
    category: 'Governance & Billing',
    values: {
      free: 'Always Free',
      starter: '30 Days Free',
      plus: '30 Days Free',
      pro: '30 Days Free',
      ultra: '30 Days Free',
      sovereign: '30 Days Free',
    },
  },
];

export function getTierDisplayRank(tier: EntitlementTier): number {
  const map: Record<EntitlementTier, number> = {
    free: 0,
    starter: 1,
    plus: 2,
    pro: 3,
    ultra: 4,
    sovereign: 5,
    founder: 6,
  };
  return map[tier] ?? 0;
}
