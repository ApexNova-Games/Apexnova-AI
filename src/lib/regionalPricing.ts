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
    feature: 'Unlocked ApexNova AI Engines',
    category: 'Core Intelligence',
    values: {
      free: 'ApexNova Auto + Free Core + All :free Models',
      starter: '+ Pulse Mini, Titan 70B, CodeSmith 32B & Coder Pro',
      plus: '+ Flash 2.5 (1M Vision), Forge V3 & Data Quant',
      pro: '+ DeepThink R1, Logic Mini & ApexNova 4 Deep',
      ultra: '+ Architect 4, Pro 2.5, Pulse Omni & Horizon Labs',
      sovereign: 'ApexNova Max (All 474 Models Auto-Switch) + Opus',
    },
  },
  {
    feature: 'Dedicated Reasoning Depth',
    category: 'Core Intelligence',
    values: {
      free: 'Flash Fast (MINIMAL/LOW)',
      starter: 'Flagship (MEDIUM)',
      plus: 'Flagship (MEDIUM + Charts)',
      pro: 'Flagship (HIGH Deep)',
      ultra: 'Flagship (HIGH Labs)',
      sovereign: 'HIGH/XHIGH + Paid Key Pinnacle',
    },
  },
  {
    feature: 'Conversation Context Memory',
    category: 'Core Intelligence',
    values: {
      free: '4–8 turns',
      starter: '12 turns',
      plus: '14 turns',
      pro: '16 turns',
      ultra: '20 turns',
      sovereign: '20–24 turns',
    },
  },
  {
    feature: 'Live Web Search & Citations',
    category: 'Core Intelligence',
    values: {
      free: 'Deep Research Engine',
      starter: 'Deep Research Engine',
      plus: 'Deep Research Engine',
      pro: 'Deep Research Engine',
      ultra: 'Deep Research Engine',
      sovereign: 'Auto Always-On in Omega',
    },
  },
  {
    feature: 'Split-Screen Code IDE & Live Preview',
    category: 'Builder & Dev',
    values: {
      free: 'WebForge & Game Studio',
      starter: '+ Coder Pro Specialist',
      plus: '+ Coder Pro & Quant',
      pro: '+ ApexNova 4 Audits',
      ultra: '+ Horizon Labs Prototypes',
      sovereign: 'All Builder & Labs Engines',
    },
  },
  {
    feature: 'GitHub Sync, Projects & Memory',
    category: 'Builder & Dev',
    values: {
      free: 'Local Workspace',
      starter: 'Cloud Sync + Projects',
      plus: 'Cloud Sync + Projects',
      pro: 'Cloud Sync + Projects',
      ultra: 'Cloud Sync + Projects',
      sovereign: 'Cloud Sync + Projects',
    },
  },
  {
    feature: 'Interactive Charts, Decks & Reports',
    category: 'Multimodal & Voice',
    values: {
      free: 'Basic Mode',
      starter: 'Scholar + Decks + Reports',
      plus: 'Data Quant Live Charts',
      pro: '+ Council Multi-Mind',
      ultra: '+ Interactive Prototypes',
      sovereign: 'Full Executive Suite',
    },
  },
  {
    feature: 'Vector Art, Storyboards, Music Synth & TTS',
    category: 'Multimodal & Voice',
    values: {
      free: 'Included (Live)',
      starter: 'Included (Live)',
      plus: 'Included (Live)',
      pro: 'Included (Live)',
      ultra: 'Included (Live)',
      sovereign: 'Included (Live)',
    },
  },
  {
    feature: 'Photorealistic AI Images & MP4 Videos',
    category: 'Multimodal & Voice',
    values: {
      free: 'Paid API Key Required',
      starter: 'Paid API Key Required',
      plus: 'Paid API Key Required',
      pro: 'Paid API Key Required',
      ultra: 'Paid API Key Required',
      sovereign: 'Paid API Key unlocks max quality',
    },
  },
  {
    feature: '100% Ad-Free (Web & Android)',
    category: 'Governance & Billing',
    values: {
      free: 'Standard Free',
      starter: '100% Ad-Free',
      plus: '100% Ad-Free',
      pro: '100% Ad-Free',
      ultra: '100% Ad-Free',
      sovereign: '100% Ad-Free',
    },
  },
  {
    feature: '30-Day Free Trial (Monthly) & 14% Off Yearly',
    category: 'Governance & Billing',
    values: {
      free: 'Always Free',
      starter: '30-Day Monthly Trial · 14% Off Yearly (No Trial)',
      plus: '30-Day Monthly Trial · 14% Off Yearly (No Trial)',
      pro: '30-Day Monthly Trial · 14% Off Yearly (No Trial)',
      ultra: '30-Day Monthly Trial · 14% Off Yearly (No Trial)',
      sovereign: '30-Day Monthly Trial · 14% Off Yearly (No Trial)',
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
