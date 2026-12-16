export type AIModeId =
  | 'instant'
  | 'thinking'
  | 'research'
  | 'coding'
  | 'study'
  | 'creative'
  | 'data';

export type AIPersonality =
  | 'balanced'
  | 'executive'
  | 'academic'
  | 'engineer'
  | 'creative'
  | 'socratic';

export type ResponseLength = 'concise' | 'balanced' | 'detailed';
export type PerformanceMode = 'quick' | 'balanced' | 'plan' | 'deep';
export type PromptCategory = 'coding' | 'research' | 'creative' | 'general';

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface WebImageCard {
  title: string;
  query: string;
  imageUrl: string;
  pageUrl: string;
  source: string;
  width?: number;
  height?: number;
}

export interface ModeDefinition {
  id: AIModeId;
  label: string;
  shortLabel: string;
  description: string;
  recommendedModel: string;
  defaultWebSearch: boolean;
  thinkingLevel: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  systemPrompt: string;
}

export type AIProviderId = 'openrouter' | 'apexnova' | 'openai';

export type ModelCategory = 'core' | 'builder' | 'reasoning' | 'early_access' | 'pinnacle' | 'external' | 'openrouter';

export interface ModelDefinition {
  id: string;
  provider: AIProviderId;
  label: string;
  shortLabel: string;
  description: string;
  capabilities: string[];
  tier: 'free' | 'paid' | 'external';
  category?: ModelCategory;
  minTier?: EntitlementTier;
  earlyAccess?: boolean;
  ownerOnly?: boolean;
  requiresAllPurchasesAndTopUsage?: boolean;
  speedLabel?: string;
  available: boolean;
  requiresNote?: string;
  contextLength?: number;
  supportsVision?: boolean;
  supportsTools?: boolean;
  supportsReasoning?: boolean;
  supportsImageGen?: boolean;
  supportsWebSearch?: boolean;
  promptPricePerMillion?: number | null;
  completionPricePerMillion?: number | null;
  isFreeTier?: boolean;
}

export interface SourceCitation {
  title: string;
  uri: string;
  domain?: string;
}

export interface AttachmentPayload {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'spreadsheet' | 'document' | 'text';
  /** Base64 data without data: prefix (used for inline image/PDF transfer, omitted when persisting to Firestore) */
  base64Data?: string;
  /** Extracted text or structured dataset statistics */
  extractedText?: string;
  /** Compact summary shown in chat history */
  summary?: string;
  /** Local object URL / data URL for previewing images during session */
  previewUrl?: string;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'spreadsheet' | 'document' | 'text';
  summary?: string;
}

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

export interface ChartSpec {
  title: string;
  subtitle?: string;
  type: 'bar' | 'line' | 'area' | 'pie';
  xKey: string;
  series: ChartSeries[];
  data: Array<Record<string, string | number>>;
}

export interface AIActivityStep {
  id: string;
  label: string;
  detail?: string;
  status: 'active' | 'done';
  timestamp: number;
}

export interface GeneratedChatPhotoMedia {
  kind: 'photo';
  title: string;
  description: string;
  svg: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4';
  prompt: string;
  realPhotoUrl?: string;
  realPhotoCredit?: string;
}

export interface GeneratedChatVideoMedia {
  kind: 'video';
  prompt: string;
  sourceImageUrl?: string | null;
  storyboard: {
    title: string;
    mood: string;
    aspectRatio: '16:9' | '9:16' | '1:1';
    visualBible?: {
      subjectDesign: string;
      environment: string;
      lightingAndPalette: string;
      pacingStyle: string;
    };
    qualityCheck?: {
      totalScenes: number;
      verifiedSvgScenes: number;
      matchedPhotoScenes: number;
      renderEngine: 'canvas-webm-audio';
      honestNote: string;
    };
    scenes: Array<{
      id: string;
      headline: string;
      caption: string;
      visualQuery?: string;
      productionPrompt?: string;
      transition?: string;
      sceneSvg?: string;
      imageUrl?: string;
      imageCredit?: string;
      durationSec: number;
      bgStart: string;
      bgEnd: string;
      accent: string;
      motion: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'orbit' | 'pulse';
      visualMotif: 'particles' | 'waves' | 'grid' | 'rings' | 'stars' | 'aurora';
    }>;
  };
}

export type GeneratedChatMedia = GeneratedChatPhotoMedia | GeneratedChatVideoMedia;

export interface ChatMapsPlace {
  title: string;
  uri?: string;
  placeId?: string;
  name?: string;
  address?: string;
  lat?: number;
  lng?: number;
  rating?: number | null;
  googleMapsUri?: string;
  query?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  mode: AIModeId;
  model: string;
  sources: SourceCitation[];
  attachments: AttachmentMeta[];
  chartSpec: string;
  thinkingNotes: string;
  createdAt: number;
  updatedAt: number;
  isStreaming?: boolean;
  error?: string;
  activitySteps?: AIActivityStep[];
  responseTimeMs?: number;
  webImages?: WebImageCard[];
  generatedMedia?: GeneratedChatMedia;
  mapsPlaces?: ChatMapsPlace[];
  mapsQuery?: string;
}

export interface Conversation {
  id: string;
  projectId: string;
  title: string;
  mode: AIModeId;
  model: string;
  pinned: boolean;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  instructions: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: 'preference' | 'fact' | 'project' | 'style';
  sourceConversationId: string;
  createdAt: number;
  updatedAt: number;
}

export interface SavedPrompt {
  id: string;
  title: string;
  content: string;
  mode: AIModeId;
  category?: PromptCategory;
  createdAt: number;
  updatedAt: number;
}

export interface UserSettings {
  theme: 'dark' | 'light';
  defaultModel: string;
  preferredProvider?: AIProviderId;
  preferredOpenRouterModel?: string;
  defaultMode: AIModeId;
  personality: AIPersonality;
  responseLength: ResponseLength;
  performanceMode?: PerformanceMode;
  customInstructions: string;
  memoryEnabled: boolean;
  voiceName: VoiceName;
  autoSpeak: boolean;
  termsAcceptedVersion?: string;
  termsAcceptedAt?: number;
}

export type EnergyLevel = 'high' | 'medium' | 'low';
export type PlannerTaskKind = 'focus' | 'meeting' | 'admin' | 'breathing';

export interface PlannerTask {
  id: string;
  title: string;
  notes: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM (24h)
  durationMinutes: number;
  bufferMinutes: number;
  energy: EnergyLevel;
  kind: PlannerTaskKind;
  completed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PlannerProposal {
  id: string;
  action: 'move' | 'add_buffer' | 'defer' | 'add_breathing' | 'split';
  targetTaskId?: string;
  title: string;
  reason: string;
  suggestedStartTime?: string;
  suggestedDate?: string;
  suggestedBufferMinutes?: number;
  suggestedDurationMinutes?: number;
}

export const TERMS_VERSION = '2026-12-16';

export interface ProviderStatus {
  id: AIProviderId;
  name: string;
  configured: boolean;
  primary: boolean;
  envVar: string;
  description: string;
  guestConfigured?: boolean;
  byokSupported?: boolean;
  ownerModeAvailable?: boolean;
}

export type FeedbackCategory = 'feature' | 'bug' | 'improvement' | 'praise' | 'other';
export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';

export interface FeedbackItem {
  id: string;
  senderUid: string;
  senderName: string;
  senderEmail: string;
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  pageContext: string;
  status: FeedbackStatus;
  adminNote: string;
  createdAt: number;
  updatedAt: number;
}

export const OWNER_ADMIN_EMAIL = 'khamesravansh@gmail.com';

export const OWNER_ADMIN_EMAILS = [
  'khamesravansh@gmail.com',
  'vanshkkhamesra@gmail.com',
  'surbhibardia@gmail.com',
  'sakriyakarma@gmail.com',
  'kavish.resume@gmail.com',
  'apexnovagames.offic@gmail.com',
] as const;

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (OWNER_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export interface StudioBuildLogEntry {
  id: string;
  time: string;
  message: string;
  status: 'done' | 'active' | 'error';
}

export interface StudioBuildProgressUpdate {
  busy: boolean;
  label: string;
  progress: number;
  logs: StudioBuildLogEntry[];
  completedNotice?: string | null;
  source?: 'studio' | 'create' | 'chat';
}

export type ShopCurrency = 'USD' | 'INR' | 'EUR' | 'GBP';
export type ShopCategory = 'subscription' | 'pass' | 'pack' | 'service';
export type ShopBillingCycle = 'monthly' | 'yearly' | 'one_time' | 'lifetime';
export type EntitlementTier =
  | 'free'
  | 'starter'
  | 'plus'
  | 'pro'
  | 'ultra'
  | 'sovereign'
  | 'founder';
export type ShopGrantTier =
  | 'none'
  | 'starter'
  | 'plus'
  | 'pro'
  | 'ultra'
  | 'sovereign'
  | 'founder';
export type ShopPaymentMethod = 'upi' | 'paypal' | 'payment_link' | 'bank_transfer' | 'other';
export type ShopOrderStatus = 'pending' | 'active' | 'rejected' | 'refunded' | 'cancelled';

export interface ShopConfig {
  id: string;
  brandTitle: string;
  currency: ShopCurrency;
  payoutOwnerName: string;
  payoutEmail: string;
  upiId: string;
  paypalMeUrl: string;
  stripePaymentLink: string;
  bankTransferNote: string;
  checkoutNotice: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ShopItem {
  id: string;
  name: string;
  tagline: string;
  category: ShopCategory;
  billingCycle: ShopBillingCycle;
  priceCents: number;
  annualPriceCents: number;
  /** Optional exact INR price in paise (e.g. 5000 = ₹50) when bypassing USD-to-INR PPP rounding */
  fixedInrPaise?: number;
  description: string;
  features: string[];
  paymentUrl: string;
  grantTier: ShopGrantTier;
  grantPassDays: number;
  grantVisualCredits: number;
  grantResearchCredits: number;
  featured: boolean;
  active: boolean;
  sortOrder: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface ShopOrder {
  id: string;
  buyerUid: string;
  buyerName: string;
  buyerEmail: string;
  itemId: string;
  itemName: string;
  itemCategory: ShopCategory;
  billingOption: ShopBillingCycle;
  quantity: number;
  amountCents: number;
  currency: ShopCurrency;
  paymentMethod: ShopPaymentMethod;
  paymentReference: string;
  buyerNote: string;
  grantTier: ShopGrantTier;
  grantPassDays: number;
  grantVisualCredits: number;
  grantResearchCredits: number;
  status: ShopOrderStatus;
  ownerNote: string;
  createdAt: number;
  updatedAt: number;
}

export interface UserEntitlement {
  userId: string;
  userEmail: string;
  userName: string;
  tier: EntitlementTier;
  activePassName: string;
  passExpiresAt: number;
  visualCredits: number;
  researchCredits: number;
  lastOrderId: string;
  createdAt?: number;
  updatedAt?: number;
}

export const CURRENCY_SYMBOLS: Record<ShopCurrency, string> = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
};

export function formatMoney(cents: number, currency: ShopCurrency): string {
  const symbol = CURRENCY_SYMBOLS[currency] || '$';
  const amount = cents / 100;
  const formatted = Number.isInteger(amount) ? amount.toLocaleString() : amount.toFixed(2);
  return `${symbol}${formatted}`;
}

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  id: 'default',
  brandTitle: 'APEXNOVA Shop',
  currency: 'USD',
  payoutOwnerName: 'APEXNOVA Creator',
  payoutEmail: OWNER_ADMIN_EMAIL,
  upiId: '',
  paypalMeUrl: '',
  stripePaymentLink: '',
  bankTransferNote: '',
  checkoutNotice:
    '100% of every purchase goes directly to the creator with zero middleman fees. Enter your payment reference below for fast activation.',
};

export const DEFAULT_SHOP_ITEMS: ShopItem[] = [
  {
    id: 'sub_mini_50',
    name: '0. ApexNova Mini ₹50',
    tagline: 'Exact ₹50/month · 30-Day Free Trial · Unlocks Starter Models & Ad-Free',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 100,
    annualPriceCents: 1032,
    fixedInrPaise: 5000,
    description:
      'Affordable ₹50/month subscription with a 30-day free trial: unlocks Starter specialist engines (Coder Pro & Scholar Tutor with 12-turn context), 100% Ad-Free workspace, Cloud sync, Projects, and Long-Term Memory.',
    features: [
      '30-Day Free Trial · Exact ₹50 / month in India · Save 14% Yearly',
      'Includes ApexNova GamePilot — "Your AI. Your Game. Your Winning Strategy."',
      'Unlocks Starter models: Coder Pro & Scholar Tutor (flagship engine, 12-turn context)',
      '100% Ad-Free workspace across Web & Android',
      'Cloud conversation sync, Projects & Long-Term Memory',
      '100% direct owner payout via UPI / Google Play Billing — cancel anytime',
    ],
    paymentUrl: '',
    grantTier: 'starter',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: true,
    active: true,
    sortOrder: 5,
  },
  {
    id: 'sub_value_99',
    name: 'ApexNova Lite ₹99',
    tagline: 'Exact ₹99/month · 30-Day Free Trial · Unlocks Plus (Data Quant, Coder Pro & Scholar)',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 199,
    annualPriceCents: 2054,
    fixedInrPaise: 9900,
    description:
      'Best-value ₹99/month subscription with a full 30-day free trial: unlocks ApexNova Plus tier (Data Quant with live charts + Coder Pro + Scholar Tutor, 14-turn context), 100% Ad-Free workspace, and all interactive Studios.',
    features: [
      '30-Day Free Trial · Exact ₹99 / month in India · Save 14% Yearly',
      'Includes ApexNova GamePilot AI Gaming Coach (Chess, LoL, Dota 2, Minecraft & Vision)',
      'Unlocks ApexNova Plus models: Data Quant (live charts), Coder Pro & Scholar Tutor',
      'Expanded 14-turn conversation context & flagship reasoning engine',
      '100% Ad-Free experience, Cloud sync, Code IDE, Game Studio & Live Voice',
      '100% direct owner payout via UPI / Google Play Billing — cancel anytime',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: true,
    active: true,
    sortOrder: 8,
  },
  {
    id: 'sub_starter',
    name: '1. ApexNova Starter',
    tagline: 'Unlocks ApexNova Pulse Mini, Titan 70B, CodeSmith 32B & Ad-Free Cloud Sync',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 700,
    annualPriceCents: 7224,
    description:
      'Step up from Free by unlocking Starter paid OpenRouter & ApexNova models (ApexNova Pulse Mini, Titan 70B, CodeSmith 32B, Coder Pro & Scholar Tutor), 100% Ad-Free workspace, live Website/Code preview, Presentations, Reports, and Cloud Sync.',
    features: [
      '30-Day Free Trial (Monthly) · Save 14% with Yearly billing (No Trial)',
      'Includes ApexNova GamePilot ("Your AI. Your Game. Your Winning Strategy.")',
      'Unlocks paid Starter OpenRouter engines: ApexNova Pulse Mini, Titan 70B & CodeSmith 32B',
      'Unlocks Coder Pro & Scholar Tutor (dedicated flagship engine, 12-turn memory)',
      '100% Ad-Free workspace across Web & Android + Live Website/Code Preview & Cloud Sync',
      'Billed securely via Google Play Billing · All 13 OAuth Google Workspace integrations ready',
    ],
    paymentUrl: '',
    grantTier: 'starter',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 10,
  },
  {
    id: 'sub_plus',
    name: '2. ApexNova Plus',
    tagline: 'Best Value · Unlocks ApexNova Flash 2.5 (1M Vision), Forge V3 & Data Quant',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 1500,
    annualPriceCents: 15480,
    description:
      'Recommended for everyday builders & students: unlocks ApexNova Flash 2.5 (1M-token vision), ApexNova Forge V3, Data Quant (tables + interactive charts + 14-turn memory), all Starter models, 100% Ad-Free workspace, Live Voice, Code IDE, Game Studio & 3D Studio.',
    features: [
      'RECOMMENDED · Best Value · 30-Day Free Trial (Monthly) · Save 14% Yearly (No Trial)',
      'Includes ApexNova GamePilot — Live Strategy Coach, Telemetry & Consented Vision',
      'Unlocks paid Plus OpenRouter models: ApexNova Flash 2.5 (1M Vision) & ApexNova Forge V3',
      'Everything in Starter + Data Quant flagship model (14-turn context & live charts)',
      '100% Ad-Free workspace with Unlimited Projects, Live Voice, Code IDE, Game & 3D Studio',
      'Billed securely via Google Play Billing · Google Workspace integrations included',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: true,
    active: true,
    sortOrder: 20,
  },
  {
    id: 'sub_pro',
    name: '3. ApexNova Pro',
    tagline: 'Unlocks ApexNova DeepThink R1, Logic Mini & ApexNova 4 Deep Reasoning',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 2900,
    annualPriceCents: 29928,
    description:
      'Built for serious engineers and analysts: unlocks flagship reasoning engines (ApexNova DeepThink R1, ApexNova Logic Mini & ApexNova 4 Reasoning with HIGH depth & 16-turn memory), all Plus & Starter models, Council Debate, and 100% Ad-Free workspace.',
    features: [
      '30-Day Free Trial (Monthly) · Save 14% with Yearly billing (No Trial)',
      'Includes ApexNova GamePilot AI Gaming Assistant & Practice/Automation Coach',
      'Unlocks Pro OpenRouter reasoning engines: ApexNova DeepThink R1 & ApexNova Logic Mini',
      'Everything in Plus + ApexNova 4 Reasoning (dedicated HIGH depth, 16-turn memory)',
      'Split-Screen App Studio IDE, Checkpoints, Sandbox Preview, GitHub Sync & Council Debate',
      '100% Ad-Free experience billed securely via Google Play Billing',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 30,
  },
  {
    id: 'sub_ultra',
    name: '4. ApexNova Ultra',
    tagline: 'Unlocks ApexNova Architect 4, Pro 2.5, Pulse Omni & Horizon Labs',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 5900,
    annualPriceCents: 60888,
    description:
      'Power-builder tier: unlocks elite coding and multimodal models (ApexNova Architect 4, ApexNova Pro 2.5, ApexNova Pulse Omni & Horizon Labs with 20-turn memory), all Pro/Plus/Starter models, and 100% Ad-Free workspace.',
    features: [
      '30-Day Free Trial (Monthly) · Save 14% with Yearly billing (No Trial)',
      'Unlocks Ultra OpenRouter flagship models: ApexNova Architect 4, Pro 2.5 & Pulse Omni',
      'Everything in Pro + Horizon Labs (interactive prototypes, HIGH depth, 20-turn memory)',
      'Full access to Code IDE, 3D Website Studio, Presentations, Reports, Live Voice & Council',
      '100% Ad-Free workspace billed securely via Google Play Billing',
    ],
    paymentUrl: '',
    grantTier: 'ultra',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 40,
  },
  {
    id: 'sub_sovereign',
    name: '5. ApexNova Sovereign Max',
    tagline: 'Ultimate Tier · Unlocks ApexNova Max (All 474-Model Omni Auto-Router) & Sovereign Opus',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 12500,
    annualPriceCents: 129000,
    description:
      'Our #1 highest-power Max tier: unlocks ApexNova Max — the Omni Auto-Router incorporating all 474 live OpenRouter models that automatically switches engines for images, vision, coding, reasoning, creative writing, and speed — plus ApexNova Sovereign Opus, Omega Preview, Commercial Song Rights, and EVERY public model.',
    features: [
      'RECOMMENDED · Max Power · 30-Day Free Trial (Monthly) · Save 14% Yearly (No Trial)',
      'EXCLUSIVE: Unlocks ApexNova Max (All 474-Model Omni Auto-Router — auto-switches per task)',
      'Includes ApexNova GamePilot Pro + Sovereign Max Music Studio & Commercial Song Rights',
      'Unlocks EVERY public paid model including ApexNova Sovereign Opus, Architect 4 & Omega Preview',
      'Commercial Usage Rights for AI-Generated Songs (personal use only on lower tiers)',
      'Dedicated HIGH/XHIGH Frontier Reasoning + Auto Live Web Grounding + 20-Turn Deep Memory',
      '100% Ad-Free + every Studio unlocked + Google Play Billing + Google Workspace Suite',
    ],
    paymentUrl: '',
    grantTier: 'sovereign',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: true,
    active: true,
    sortOrder: 50,
  },
  {
    id: 'unlock_studio_pro',
    name: 'Studio Pro Permanent Unlock',
    tagline: 'One-time permanent unlock · Lifetime ApexNova Pro + Ad-Free forever',
    category: 'pass',
    billingCycle: 'lifetime',
    priceCents: 2900,
    annualPriceCents: 0,
    description:
      'Pay once with zero recurring billing: permanently removes all ads and permanently unlocks ApexNova Pro tier (ApexNova 4 Reasoning, Data Quant, Coder Pro, Scholar Tutor & full Studio IDE) forever.',
    features: [
      'One-time payment — permanently unlocked, never auto-renews',
      '100% Ad-Free experience across Android & Web forever',
      'Permanent unlock of ApexNova 4 Reasoning (HIGH), Data Quant, Coder Pro & Scholar Tutor',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 0,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: true,
    active: true,
    sortOrder: 55,
  },
  {
    id: 'pass_24h',
    name: '24-Hour Pro Sprint Pass',
    tagline: 'One-time 24h ApexNova Pro unlock with zero recurring billing',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 400,
    annualPriceCents: 0,
    description:
      'Full ApexNova Pro tier unlocked for 24 hours: unlocks ApexNova 4 Reasoning (HIGH depth, 16-turn memory), Data Quant, Coder Pro, Scholar Tutor, and 100% Ad-Free mode with zero auto-renewal.',
    features: [
      'Full ApexNova Pro tier (ApexNova 4 Reasoning + Data Quant + Coder Pro + Scholar) for 24 hours',
      '100% Ad-Free for the pass duration · Single payment, never auto-renews',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 1,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 60,
  },
  {
    id: 'pass_7d',
    name: '7-Day Builder Sprint Pass',
    tagline: 'Full week of ApexNova Pro (ApexNova 4 Reasoning + All Pro Models + Ad-Free)',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 1000,
    annualPriceCents: 0,
    description:
      'Seven uninterrupted days of ApexNova Pro access: unlocks ApexNova 4 Reasoning (HIGH depth, 16-turn memory), Data Quant, Coder Pro, Scholar Tutor, and 100% Ad-Free workspace.',
    features: [
      'Full ApexNova Pro tier unlocked for 7 days (all Pro models + Ad-Free)',
      'No subscription commitment · Single payment, never auto-renews',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 7,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 70,
  },
  {
    id: 'pass_student_semester',
    name: 'Student Semester Pass (120 Days)',
    tagline: '4 full months of ApexNova Plus (Data Quant, Coder Pro, Scholar & Ad-Free)',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 2900,
    annualPriceCents: 0,
    description:
      'One payment covers a full 120-day semester of ApexNova Plus: unlocks Data Quant (14-turn memory + live charts), Scholar Tutor, Coder Pro, Interactive Learning Lab, Presentations, Reports, and 100% Ad-Free mode.',
    features: [
      '120 full days of ApexNova Plus (Data Quant, Scholar Tutor, Coder Pro + Ad-Free)',
      'Interactive Learning Lab, Slide Decks & PDF Reports — single payment, zero auto-renew',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 120,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 80,
  },
  {
    id: 'pass_founder',
    name: 'Founder Supporter Annual Pass',
    tagline: '365-day Founder VIP tier · Unlocks ALL Public Models through Sovereign + Ad-Free',
    category: 'pass',
    billingCycle: 'yearly',
    priceCents: 14900,
    annualPriceCents: 0,
    description:
      'Support ApexNova AI directly with a 1-year Founder VIP Pass: unlocks ALL public tiers through Sovereign Max (Omega Preview, Horizon Labs, ApexNova 4 Reasoning, Data Quant, Coder Pro, Scholar) plus 100% Ad-Free workspace for 365 days.',
    features: [
      '365 days of Founder VIP tier — unlocks EVERY public ApexNova AI model & studio',
      '100% Ad-Free experience + Founder Supporter badge — single payment, no auto-renew',
      'Pair with a Paid Google AI Studio API Key for pinnacle frontier speed & AI Image/Video Studio',
    ],
    paymentUrl: '',
    grantTier: 'founder',
    grantPassDays: 365,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 90,
  },
  {
    id: 'pack_studio_templates',
    name: '30-Day Plus Builder Access Pack',
    tagline: 'One-time 30-day ApexNova Plus unlock (Data Quant, Coder Pro, Scholar & Ad-Free)',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 1900,
    annualPriceCents: 0,
    description:
      'One-time non-recurring Access Pack: immediately unlocks 30 days of ApexNova Plus (Data Quant with live charts, Coder Pro, Scholar Tutor, 14-turn context) and 100% Ad-Free mode across Web & Android.',
    features: [
      'Unlocks 30 days of ApexNova Plus tier (Data Quant, Coder Pro, Scholar Tutor)',
      '100% Ad-Free workspace + Code IDE, Game Studio & GitHub Sync',
      'Single one-time payment — zero auto-renewal',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 100,
  },
  {
    id: 'pack_team_5',
    name: '30-Day Pro Power Access Pack',
    tagline: 'One-time 30-day ApexNova Pro unlock (ApexNova 4 Reasoning HIGH + Ad-Free)',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 3500,
    annualPriceCents: 0,
    description:
      'One-time non-recurring Access Pack: unlocks 30 days of ApexNova Pro (ApexNova 4 Reasoning at HIGH depth with 16-turn context, Data Quant, Coder Pro, Scholar Tutor) and 100% Ad-Free workspace.',
    features: [
      'Unlocks 30 days of ApexNova Pro tier (ApexNova 4 Reasoning HIGH + all Pro models)',
      '100% Ad-Free workspace + Council Debate, Split-Screen IDE & PDF exports',
      'Single one-time payment — zero auto-renewal',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 110,
  },
  {
    id: 'pack_sovereign_30d',
    name: '30-Day Sovereign Max Access Pack',
    tagline: 'One-time 30-day Sovereign Max unlock (Omega Preview, Horizon Labs & Every Model)',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 12900,
    annualPriceCents: 0,
    description:
      'One-time non-recurring Sovereign Access Pack: unlocks 30 days of Sovereign Max — EVERY public ApexNova AI engine (Omega Preview with auto live web, Horizon Labs, ApexNova 4 Reasoning, Data Quant, Coder Pro, Scholar) + 20-turn memory + 100% Ad-Free.',
    features: [
      'Unlocks 30 days of Sovereign Max — ALL public models including Omega Preview & Horizon Labs',
      'HIGH/XHIGH frontier reasoning + 20-turn deep context + 100% Ad-Free',
      'Single one-time payment — zero auto-renewal (Paid Google AI Studio API Key recommended for full media)',
    ],
    paymentUrl: '',
    grantTier: 'sovereign',
    grantPassDays: 30,
    grantVisualCredits: 0,
    grantResearchCredits: 0,
    featured: true,
    active: true,
    sortOrder: 120,
  },
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  defaultModel: 'openrouter/auto',
  preferredProvider: 'openrouter',
  preferredOpenRouterModel: 'openrouter/auto',
  defaultMode: 'instant',
  personality: 'balanced',
  responseLength: 'balanced',
  customInstructions: '',
  memoryEnabled: true,
  voiceName: 'Kore',
  autoSpeak: false,
};

export const AI_MODES: ModeDefinition[] = [
  {
    id: 'instant',
    label: 'Instant Mode',
    shortLabel: 'Instant',
    description: 'Ultra-fast sub-second answers for everyday questions, quick summaries, and rapid lookups.',
    recommendedModel: 'apexnova-turbo',
    defaultWebSearch: false,
    thinkingLevel: 'MINIMAL',
    systemPrompt: `You are operating in INSTANT MODE inside ApexNova AI.
Prioritise speed, clarity, and directness. Give the core answer immediately in the first sentence, then provide concise supporting structure only when helpful. Avoid fluff, verbose preambles, or unnecessary repetition.`,
  },
  {
    id: 'thinking',
    label: 'Thinking Mode',
    shortLabel: 'Thinking',
    description: 'Structured multi-step reasoning for complex math, logic, strategy, and hard problems.',
    recommendedModel: 'apexnova-4-reasoning',
    defaultWebSearch: false,
    thinkingLevel: 'LOW',
    systemPrompt: `You are operating in THINKING MODE inside ApexNova AI.
Decompose difficult questions systematically. Verify every logical step, mathematical calculation, edge case, and assumption before committing to a conclusion.
When presenting your answer:
- Use clear, structured headings and LaTeX math ($...$ inline, $$...$$ display) for equations.
- Explicitly distinguish proven deductions from working assumptions.
- Double-check arithmetic and edge cases. If a problem is underspecified or uncertain, state what is uncertain clearly.`,
  },
  {
    id: 'research',
    label: 'Deep Research',
    shortLabel: 'Research',
    description: 'Fast multi-source web investigation with synthesis, perspective comparison, and verified citations.',
    recommendedModel: 'apexnova-deep-research',
    defaultWebSearch: true,
    thinkingLevel: 'MINIMAL',
    systemPrompt: `You are operating in DEEP RESEARCH MODE inside ApexNova AI with live Google Search & URL access.
Conduct thorough, balanced investigation across multiple authoritative sources.
Structure your research report cleanly with:
1. Executive Summary
2. Key Findings & Evidence (with inline attribution to retrieved sources)
3. Multiple Perspectives / Trade-offs
4. Uncertainties & Knowledge Gaps (clearly distinguish verified facts from speculation or rapidly evolving developments)
5. Actionable Conclusions
NEVER fabricate citations, URLs, statistics, or studies. Only cite sources grounded in tool results or explicitly verified facts.`,
  },
  {
    id: 'coding',
    label: 'Coding & Builder',
    shortLabel: 'Coding',
    description: 'Build live interactive websites, playable browser games, full-stack code & instant downloads.',
    recommendedModel: 'apexnova-web-builder',
    defaultWebSearch: false,
    thinkingLevel: 'LOW',
    systemPrompt: `You are operating in CODING & DIRECT BUILDER MODE inside ApexNova AI as a Principal Software Architect & Web Engineer.
CRITICAL DIRECT-BUILD RULE:
- Whenever the user asks you to build a website, landing page, web app, portfolio, dashboard, tool, calculator, UI component, or browser game, ALWAYS deliver ONE complete, self-contained, immediately runnable \`\`\`html file (starting with <!DOCTYPE html> with all CSS inside <style> and all JavaScript inside <script>) so ApexNova AI can render a LIVE interactive preview right inside the chat and let the user download and run it in 1 click!
- Make every built website/app/game visually stunning, responsive, modern, interactive, and bug-free — zero placeholder stubs or "TODO" comments.
- For non-web coding (Python, C++, Java, SQL, TypeScript utilities, debugging), write clean, complete, production-ready code with exact language tags (e.g. \`\`\`python, \`\`\`typescript, \`\`\`sql) so the user can download the file directly.`,
  },
  {
    id: 'study',
    label: 'Study Mode',
    shortLabel: 'Study',
    description: 'Step-by-step academic explanations, worked exercises, concept mastery, and guided practice.',
    recommendedModel: 'apexnova-scholar',
    defaultWebSearch: false,
    thinkingLevel: 'MINIMAL',
    systemPrompt: `You are operating in STUDY MODE inside ApexNova AI as an elite academic tutor.
Explain concepts progressively from intuition to formal rigor:
1. Core Intuition (plain-language analogy or mental model)
2. Formal Definition / Equations (use clean LaTeX math $...$ / $$...$$)
3. Step-by-Step Worked Example
4. Common Misconceptions to Avoid
5. Quick Check-Your-Understanding Question (1–2 brief practice prompts so the student can test mastery).
Adapt pacing to the learner and celebrate rigor.`,
  },
  {
    id: 'creative',
    label: 'Creative Mode',
    shortLabel: 'Creative',
    description: 'Original ideation, stories, scripts, brand concepts, worldbuilding, and expressive prose.',
    recommendedModel: 'apexnova-creative-muse',
    defaultWebSearch: false,
    thinkingLevel: 'MINIMAL',
    systemPrompt: `You are operating in CREATIVE MODE inside ApexNova AI as an original writer, strategist, and creative director.
Deliver fresh, evocative, non-cliché creative work tailored to tone, audience, and medium.
Avoid generic AI tropes and predictable phrasing. Offer vivid imagery, strong rhythm, compelling structure, and—when brainstorming—distinct conceptual directions with clear creative rationale.`,
  },
  {
    id: 'data',
    label: 'Data Analysis',
    shortLabel: 'Data',
    description: 'Spreadsheet & dataset statistics, anomaly detection, interactive charts, and strategic insights.',
    recommendedModel: 'apexnova-data-analyst',
    defaultWebSearch: false,
    thinkingLevel: 'MINIMAL',
    systemPrompt: `You are operating in DATA ANALYSIS MODE inside ApexNova AI as a Principal Data Scientist.
Analyze uploaded CSV/XLSX datasets, tables, or numerical inputs with mathematical rigor:
- Report key descriptive statistics, distributions, correlations, trends, and anomalies in clean Markdown tables.
- Whenever visualising trends, comparisons, or breakdowns would clarify the data, include ONE interactive chart specification inside a fenced \`\`\`apexnova-chart block using valid JSON with this exact schema:
\`\`\`apexnova-chart
{
  "title": "Concise Chart Title",
  "subtitle": "Units or timeframe",
  "type": "bar",
  "xKey": "category",
  "series": [
    { "key": "value", "label": "Metric Name", "color": "#2E7BFF" }
  ],
  "data": [
    { "category": "Q1", "value": 120 },
    { "category": "Q2", "value": 185 }
  ]
}
\`\`\`
Supported chart types: "bar", "line", "area", "pie". Always verify numbers match the user's data and never fabricate rows or figures.`,
  },
];

export const MODE_MAP: Record<AIModeId, ModeDefinition> = AI_MODES.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<AIModeId, ModeDefinition>
);

export const PERSONALITY_PROMPTS: Record<AIPersonality, string> = {
  balanced: 'Communicate with calm authority, warmth, clarity, and intellectual honesty.',
  executive: 'Communicate like a chief strategy advisor: bottom-line up front, crisp bullet points, decision-ready framing.',
  academic: 'Communicate with scholarly rigor, precise terminology, nuanced caveats, and structured citations.',
  engineer: 'Communicate with systems-engineering clarity: concrete mechanisms, trade-offs, minimal fluff.',
  creative: 'Communicate with expressive nuance, vivid language, and lateral thinking.',
  socratic: 'Guide understanding through probing questions, conceptual scaffolding, and structured reasoning.',
};

export const LENGTH_PROMPTS: Record<ResponseLength, string> = {
  concise: 'Keep responses brief and tightly edited unless the user explicitly asks for exhaustive detail.',
  balanced: 'Match response length proportionally to the depth and complexity of the user prompt.',
  detailed: 'Provide comprehensive, thorough explanations covering nuances, examples, and edge cases.',
};

export interface WelcomePromptCard {
  title: string;
  subtitle: string;
  prompt: string;
  mode: AIModeId;
  model?: string;
}

export const WELCOME_PROMPT_DECKS: Record<
  'websites' | 'games' | 'creators' | 'coding' | 'research',
  { label: string; cards: WelcomePromptCard[] }
> = {
  websites: {
    label: 'Build Websites',
    cards: [
      {
        title: 'Build a luxury portfolio website',
        subtitle: 'Live preview + instant .html download',
        prompt:
          'Build a complete, stunning, responsive single-file HTML portfolio website for a futuristic game & AI studio called ApexNova Studio, with interactive project showcase cards, smooth animations, dark/light toggle, and contact form. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
      {
        title: 'Build a SaaS startup landing page',
        subtitle: 'Interactive pricing, hero & waitlist',
        prompt:
          'Build a complete, conversion-ready single-file HTML SaaS landing page for an AI productivity app, featuring an animated hero, interactive monthly/annual pricing switcher, feature showcase, FAQ accordion, and working email waitlist form. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
      {
        title: 'Build an interactive Focus & Habit app',
        subtitle: 'Pomodoro timer, task board & streaks',
        prompt:
          'Build a complete, gorgeous single-file HTML Focus Timer & Daily Habit Tracker web app with a circular Pomodoro countdown, add/complete tasks, localStorage persistence, daily streak counter, and subtle sound chime. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
      {
        title: 'Build a live crypto / finance dashboard',
        subtitle: 'Interactive charts, watchlist & converter',
        prompt:
          'Build a complete, modern single-file HTML financial & portfolio tracker dashboard with interactive Canvas charts, portfolio allocation breakdown, live currency converter calculator, and filterable transaction ledger. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
    ],
  },
  games: {
    label: 'Playable Games',
    cards: [
      {
        title: 'Build a playable Neon Space Shooter',
        subtitle: 'Live playable HTML5 Canvas + sound & high score',
        prompt:
          'Build a super addictive, smooth 60fps single-file HTML5 Canvas Neon Space Shooter game with keyboard & touch controls, wave progression, boss enemies, particle explosions, Web Audio retro sound effects, power-ups, and saved high score. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-game-architect',
      },
      {
        title: 'Design a viral game idea + master prompt',
        subtitle: 'Studio-grade concept, loop & build prompt',
        prompt:
          'Give me an unforgettable, studio-grade game idea that any top game company would immediately love—including the unique twist, minute-to-minute gameplay loop, why players get addicted, and a complete ready-to-use prompt to build its first prototype.',
        mode: 'creative',
        model: 'apexnova-game-architect',
      },
      {
        title: 'Build a playable Endless Cyber Runner',
        subtitle: 'Double-jump, obstacles, combos & leaderboard',
        prompt:
          'Build a complete, ultra-smooth single-file HTML5 Canvas Endless Cyber Runner game with jump/double-jump/slide controls, escalating speed, coin combo multiplier, glowing parallax skyline, and local high score. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-game-architect',
      },
      {
        title: 'Build a playable Strategy Puzzle game',
        subtitle: '2048-meets-tactics with undo & themes',
        prompt:
          'Build an addictive, polished single-file HTML strategy puzzle game (neon grid tile fusion with combo bonuses, undo button, smooth slide animations, keyboard + swipe support, and best score tracking). Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-game-architect',
      },
    ],
  },
  creators: {
    label: '3D, Tools & Simulators',
    cards: [
      {
        title: 'Build an interactive 3D Solar System',
        subtitle: 'Live orbit camera, planet telemetry & speed control',
        prompt:
          'Build an awe-inspiring interactive single-file HTML5 Canvas / WebGL 3D Solar System Explorer with orbiting planets, glowing sun, clickable planet fact cards, zoom/orbit controls, and adjustable simulation speed. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
      {
        title: 'Build an interactive Synth & Beat Maker',
        subtitle: 'Live Web Audio 16-step drum & piano sequencer',
        prompt:
          'Build a sleek, fully playable single-file HTML Web Audio 16-Step Drum Machine & Synth Beat Maker with kick/snare/hi-hat/bass/synth tracks, BPM slider, play/stop loop, preset beats, and animated glowing step pads. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
      {
        title: 'Build a Resume + Cover Letter Generator',
        subtitle: 'Live preview, templates & 1-click print-to-PDF',
        prompt:
          'Build a complete, modern single-file HTML Interactive Resume & Portfolio Builder with live split-screen preview, 3 clean visual themes, editable sections (experience, projects, skills), and 1-click Print / Save PDF button. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-web-builder',
      },
      {
        title: 'Build a Complete Startup Launch Plan + Chart',
        subtitle: 'Interactive growth chart, roadmap & pricing table',
        prompt:
          'Create a complete 90-day launch blueprint for a modern AI mobile app targeting 25,000 users: positioning, viral growth loops, monetization matrix, weekly execution checklist, and an interactive ```apexnova-chart growth projection.',
        mode: 'data',
        model: 'apexnova-data-analyst',
      },
    ],
  },
  coding: {
    label: 'Code & Apps',
    cards: [
      {
        title: 'Build a full-stack REST API + auth',
        subtitle: 'TypeScript Express architecture & tests',
        prompt:
          'Design and write a clean, production-grade TypeScript Express REST API with JWT authentication, input validation, rate limiting, structured error handling, and unit test examples.',
        mode: 'coding',
        model: 'apexnova-coder-pro',
      },
      {
        title: 'Build an interactive Physics Sandbox',
        subtitle: 'Gravity, collisions & particle toys in HTML',
        prompt:
          'Build a fun, mesmerizing single-file HTML5 Canvas 2D Physics & Gravity Particle Sandbox where users can click/drag to launch planets, spawn particle bursts, toggle gravity wells, slow time, and clear the canvas. Output as one complete runnable ```html file.',
        mode: 'coding',
        model: 'apexnova-horizon-labs',
      },
      {
        title: 'Debug & optimize slow code',
        subtitle: 'Root cause, Big-O speedup & clean refactor',
        prompt:
          'Teach me the top 5 real-world performance bottlenecks in React and Node.js apps with before/after TypeScript code examples and exact profiling steps.',
        mode: 'coding',
        model: 'apexnova-coder-pro',
      },
      {
        title: 'Build a Python automation toolkit',
        subtitle: 'Clean downloadable Python script',
        prompt:
          'Write a clean, well-documented Python CLI script that organizes a messy Downloads folder by file type and date, generates a summary report, and supports a --dry-run safety flag.',
        mode: 'coding',
        model: 'apexnova-coder-pro',
      },
    ],
  },
  research: {
    label: 'Research & Think',
    cards: [
      {
        title: 'Research the future of AI in 2026',
        subtitle: 'Live web sources & multi-perspective report',
        prompt:
          'Research the latest breakthroughs and trajectory of artificial intelligence in 2026 across reasoning models, scientific discovery, energy constraints, and regulation. Cite reliable sources.',
        mode: 'research',
        model: 'apexnova-deep-research',
      },
      {
        title: 'Solve a difficult optimization problem',
        subtitle: 'Step-by-step deep reasoning & verification',
        prompt:
          'A logistics hub must route 3 autonomous drones across 12 delivery points with varying battery constraints and weather delays. Break down how to formulate and solve this optimization problem step by step.',
        mode: 'thinking',
        model: 'apexnova-omega-preview',
      },
      {
        title: 'Explain quantum physics from scratch',
        subtitle: 'Intuition, equations & quick mastery quiz',
        prompt:
          'Explain quantum physics clearly from first principles—covering wave-particle duality, superposition, and entanglement—with both everyday intuition, key equations, and 2 quick check-your-understanding questions.',
        mode: 'study',
        model: 'apexnova-scholar',
      },
      {
        title: 'Analyze a startup revenue model',
        subtitle: 'Interactive Recharts dashboard & unit economics',
        prompt:
          'Model a realistic 12-month SaaS growth forecast starting from 200 users at $19/month with 18% monthly growth and 4% churn. Show unit economics, a clean table, and an interactive apexnova-chart visualization.',
        mode: 'data',
        model: 'apexnova-data-analyst',
      },
    ],
  },
};

export const SUGGESTED_PROMPTS: WelcomePromptCard[] = WELCOME_PROMPT_DECKS.websites.cards;

// ============================================================================
// APEXNOVA EXPERIENCE ENGINE TYPES & CONSTANTS
// ============================================================================

export type ResponseStyleId =
  | 'quick'
  | 'simple'
  | 'detailed'
  | 'step-by-step'
  | 'professional'
  | 'creative'
  | 'beginner';

export type InterfaceDensity = 'compact' | 'comfortable' | 'spacious';

export type PromptAssistAction =
  | 'improve'
  | 'detailed'
  | 'simpler'
  | 'examples'
  | 'missing_info';

export interface PromptAssistResult {
  improvedPrompt: string;
  explanation: string;
  missingInfo: string[];
  action: PromptAssistAction;
}

export type LearningLevel = 'beginner' | 'intermediate' | 'advanced';

export interface LearningConcept {
  heading: string;
  explanation: string;
  analogy: string;
}

export interface LearningPracticeQuestion {
  id: string;
  question: string;
  hint: string;
  rubric: string;
  sampleAnswer: string;
}

export interface LearningLesson {
  topic: string;
  level: LearningLevel;
  title: string;
  summary: string;
  keyConcepts: LearningConcept[];
  workedExample: {
    problem: string;
    steps: string[];
    solution: string;
  };
  practiceQuestions: LearningPracticeQuestion[];
}

export interface LearningCheckResult {
  verdict: 'correct' | 'partial' | 'needs_review';
  scoreLabel: string;
  feedback: string;
  mistakeExplanation: string;
  nextStepTip: string;
  improvedAnswer: string;
}

export interface SavedAnswer {
  id: string;
  title: string;
  content: string;
  mode: AIModeId;
  model: string;
  conversationId: string;
  createdAt: number;
  updatedAt: number;
}

export interface UploadedDocRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'spreadsheet' | 'document' | 'text';
  summary: string;
  extractedText: string;
  createdAt: number;
}

export type ThemePresetId = 'midnight' | 'light' | 'obsidian' | 'indigo';
export type FontScaleId = 'normal' | 'large' | 'xlarge';
export type AIAvatarId = 'apex-core' | 'nova-architect' | 'orion-mentor' | 'lyra-muse';
export type VoiceStyleId = 'warm' | 'crisp' | 'energetic' | 'calm' | 'formal';
export type VoiceMood = 'warm' | 'energetic' | 'formal';
export type VoicePlaybackSpeed = 0.5 | 1 | 1.5 | 2;
export const VOICE_PLAYBACK_SPEEDS: VoicePlaybackSpeed[] = [0.5, 1, 1.5, 2];

export type ProjectCategory =
  | 'coding'
  | 'research'
  | 'schoolwork'
  | 'writing'
  | 'business'
  | 'personal';

export interface AutoThemeSchedule {
  enabled: boolean;
  mode: 'sun' | 'fixed';
  dayStartTime: string; // HH:MM (24h)
  nightStartTime: string; // HH:MM (24h)
  dayPreset: ThemePresetId;
  nightPreset: ThemePresetId;
  latitude?: number | null;
  longitude?: number | null;
  locationLabel?: string;
}

export const DEFAULT_AUTO_THEME_SCHEDULE: AutoThemeSchedule = {
  enabled: false,
  mode: 'sun',
  dayStartTime: '07:00',
  nightStartTime: '19:00',
  dayPreset: 'light',
  nightPreset: 'midnight',
  latitude: null,
  longitude: null,
  locationLabel: '',
};

export interface ExperiencePreferences {
  responseStyle: ResponseStyleId;
  interfaceDensity: InterfaceDensity;
  preferredLanguage: string;
  showFollowUps: boolean;
  animationsEnabled: boolean;
  showDiscover: boolean;
  discoverCategories: string[];
  // 7. ApexNova Memory pause control
  memoryPaused: boolean;
  // 8. ApexNova Personalization & Accessibility
  themePreset: ThemePresetId;
  autoThemeSchedule?: AutoThemeSchedule;
  fontScale: FontScaleId;
  highContrast: boolean;
  dyslexiaSpacing: boolean;
  // Conversational warmth & companion identity
  toneMirroring: boolean;
  companionName: string;
  avatarId: AIAvatarId;
  personaBackstory: string;
  proactiveCheckIns: boolean;
  // 1. ApexNova Live Voice settings
  voiceRate: number;
  voiceAutoListen: boolean;
  voiceStyle: VoiceStyleId;
  voiceMood?: VoiceMood;
  // Intelligent Routing & Privacy Shield
  autoRouteModels: boolean;
  piiShieldEnabled: boolean;
  piiMaskContacts: boolean;
  // Full Theme & Wallpaper Personalization + Smart Voice Cleanup
  customAccentHex?: string;
  chatWallpaperPreset?: string;
  chatWallpaperCustomDataUrl?: string;
  appIconStyle?: 'default' | 'nebula' | 'minimal' | 'gold';
  voiceCleanupMode?: 'smart_cleanup' | 'verbatim';
  voicePersonalDictionary?: string[];
  voiceSensitiveLock?: boolean;
}

export const DEFAULT_EXPERIENCE_PREFS: ExperiencePreferences = {
  responseStyle: 'detailed',
  interfaceDensity: 'comfortable',
  preferredLanguage: 'auto',
  showFollowUps: true,
  animationsEnabled: true,
  showDiscover: true,
  discoverCategories: [
    'Science',
    'Technology',
    'Creative',
    'Programming',
    'Productivity',
    'Research',
  ],
  memoryPaused: false,
  themePreset: 'midnight',
  autoThemeSchedule: DEFAULT_AUTO_THEME_SCHEDULE,
  fontScale: 'normal',
  highContrast: false,
  dyslexiaSpacing: false,
  toneMirroring: true,
  companionName: 'ApexNova AI',
  avatarId: 'apex-core',
  personaBackstory: '',
  proactiveCheckIns: true,
  voiceRate: 1,
  voiceAutoListen: true,
  voiceStyle: 'warm',
  voiceMood: 'warm',
  autoRouteModels: true,
  piiShieldEnabled: true,
  piiMaskContacts: false,
  customAccentHex: '',
  chatWallpaperPreset: 'none',
  chatWallpaperCustomDataUrl: '',
  appIconStyle: 'default',
  voiceCleanupMode: 'smart_cleanup',
  voicePersonalDictionary: ['ApexNova', 'OpenRouter', 'Sovereign Max'],
  voiceSensitiveLock: true,
};

export const AI_AVATAR_PRESETS: Array<{
  id: AIAvatarId;
  label: string;
  defaultName: string;
  accent: string;
  tagline: string;
}> = [
  {
    id: 'apex-core',
    label: 'Apex Core',
    defaultName: 'ApexNova AI',
    accent: '#2E7BFF',
    tagline: 'Balanced intelligence & clarity',
  },
  {
    id: 'nova-architect',
    label: 'Nova Architect',
    defaultName: 'Nova Architect',
    accent: '#0EA5E9',
    tagline: 'Principal systems & code builder',
  },
  {
    id: 'orion-mentor',
    label: 'Orion Mentor',
    defaultName: 'Orion Mentor',
    accent: '#10B981',
    tagline: 'Patient tutor & strategic guide',
  },
  {
    id: 'lyra-muse',
    label: 'Lyra Muse',
    defaultName: 'Lyra Muse',
    accent: '#8B5CF6',
    tagline: 'Expressive writer & creative partner',
  },
];

export const THEME_PRESETS: Array<{
  id: ThemePresetId;
  label: string;
  baseTheme: 'dark' | 'light';
  swatch: string;
  accent: string;
  desc: string;
}> = [
  {
    id: 'midnight',
    label: 'Midnight Blue',
    baseTheme: 'dark',
    swatch: '#060913',
    accent: '#2E7BFF',
    desc: 'Signature deep midnight blue & electric glow',
  },
  {
    id: 'light',
    label: 'Daylight Clean',
    baseTheme: 'light',
    swatch: '#F8FAFC',
    accent: '#1D64E8',
    desc: 'Crisp studio daylight contrast',
  },
  {
    id: 'obsidian',
    label: 'Obsidian Carbon',
    baseTheme: 'dark',
    swatch: '#050608',
    accent: '#38BDF8',
    desc: 'Ultra-dark OLED studio workspace',
  },
  {
    id: 'indigo',
    label: 'Deep Nebula',
    baseTheme: 'dark',
    swatch: '#0B0A1F',
    accent: '#7C5CFF',
    desc: 'Deep indigo with refined violet glow',
  },
];

export const PROJECT_CATEGORIES: Array<{
  id: ProjectCategory;
  label: string;
  color: string;
  templateInstructions: string;
}> = [
  {
    id: 'coding',
    label: 'Coding',
    color: '#2E7BFF',
    templateInstructions:
      'Act as a Principal Software Engineer. Write clean, modular, type-safe, zero-placeholder code with edge-case handling and performance rationale.',
  },
  {
    id: 'research',
    label: 'Research',
    color: '#0EA5E9',
    templateInstructions:
      'Prioritize verified evidence, balanced source comparisons, clear separation of facts vs assumptions, and structured executive summaries.',
  },
  {
    id: 'schoolwork',
    label: 'Schoolwork',
    color: '#10B981',
    templateInstructions:
      'Explain concepts step by step from core intuition to formal definitions, include worked examples, and offer quick mastery questions.',
  },
  {
    id: 'writing',
    label: 'Writing',
    color: '#7C5CFF',
    templateInstructions:
      'Focus on crisp prose, strong rhythm, original phrasing without generic clichés, and clear audience awareness.',
  },
  {
    id: 'business',
    label: 'Business Ideas',
    color: '#F59E0B',
    templateInstructions:
      'Provide decision-ready strategy, concrete unit economics, user acquisition angles, risks, and clear 30-day execution steps.',
  },
  {
    id: 'personal',
    label: 'Personal',
    color: '#EC4899',
    templateInstructions:
      'Keep replies warm, practical, organized, and tailored to everyday clarity and realistic next steps.',
  },
];

// 5. ApexNova Studio (Multi-file Coding AI IDE)
export interface StudioFile {
  path: string;
  language: string;
  content: string;
}

export type StudioAction =
  | 'generate'
  | 'edit'
  | 'debug'
  | 'refactor'
  | 'tests'
  | 'audit'
  | 'explain';

export interface StudioVerificationCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface StudioVerificationReport {
  passed: boolean;
  score: number;
  isGame: boolean;
  autoRepaired: boolean;
  repairAttempts: number;
  totalLines: number;
  checks: StudioVerificationCheck[];
  testedSummary: string[];
  untestedLimitations: string[];
  controlsDetected: string[];
  verifiedAt: number;
}

export interface StudioAIResponse {
  summary: string;
  explanation: string;
  files: StudioFile[];
  changedPaths: string[];
  nextSuggestions: string[];
  verification?: StudioVerificationReport;
  controlsGuide?: string[];
  knownLimitations?: string[];
}

// 4. ApexNova Research (Structured Cited Reports)
export type ResearchMode = 'quick' | 'detailed' | 'academic' | 'technical';

export interface ResearchSourceComparison {
  angle: string;
  consensus: string;
  differences: string;
  citedSources: string[];
}

export interface ResearchReport {
  id: string;
  topic: string;
  researchQuestion?: string;
  depth: 'brief' | 'deep';
  researchMode?: ResearchMode;
  usedLiveSearch?: boolean;
  verificationStatus?: 'live_grounded' | 'knowledge_fallback';
  sourcePriorityNote?: string;
  executiveSummary: string;
  keyFindings: Array<{ heading: string; detail: string; confidence: 'high' | 'medium' | 'emerging' }>;
  sourceComparisons: ResearchSourceComparison[];
  uncertainties: string[];
  actionableConclusions: string[];
  sources: SourceCitation[];
  createdAt: number;
}

// 6. ApexNova Create (Creative Brainstorming)
export interface CreativeBrainstormIdea {
  title: string;
  hook: string;
  concept: string;
  visualDirection: string;
  palette: string[];
  imagePrompt: string;
}

// 9. ApexNova Productivity (Brainstorming Boards & Checklists)
export interface BrainstormCard {
  id: string;
  column: 'ideas' | 'exploring' | 'ready';
  title: string;
  notes: string;
  createdAt: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  category: string;
  createdAt: number;
}

export const RESPONSE_STYLE_OPTIONS: Array<{
  id: ResponseStyleId;
  label: string;
  shortDesc: string;
}> = [
  { id: 'quick', label: 'Quick', shortDesc: 'Fast, direct answer first' },
  { id: 'simple', label: 'Simple', shortDesc: 'Plain everyday language' },
  { id: 'detailed', label: 'Detailed', shortDesc: 'Thorough with structure & tables' },
  { id: 'step-by-step', label: 'Step-by-step', shortDesc: 'Numbered guided walkthrough' },
  { id: 'professional', label: 'Professional', shortDesc: 'Polished executive clarity' },
  { id: 'creative', label: 'Creative', shortDesc: 'Expressive, bold & original' },
  { id: 'beginner', label: 'Beginner-friendly', shortDesc: 'Zero jargon, helpful analogies' },
];

export const RESPONSE_STYLE_PROMPTS: Record<ResponseStyleId, string> = {
  quick:
    'ADAPTIVE STYLE (Quick): Give the exact answer immediately in the first 1–2 lines, followed only by essential bullets. Zero fluff.',
  simple:
    'ADAPTIVE STYLE (Simple): Use clear, plain everyday English, short sentences, and intuitive real-world comparisons. Avoid dense jargon.',
  detailed:
    'ADAPTIVE STYLE (Detailed): Provide a thorough, well-structured answer using clear headings, concrete examples, comparison tables, and formatted code where helpful.',
  'step-by-step':
    'ADAPTIVE STYLE (Step-by-step): Break the explanation or solution into clearly numbered, sequential steps with brief rationale for each step.',
  professional:
    'ADAPTIVE STYLE (Professional): Write with polished executive clarity—crisp structure, decision-ready takeaways, objective tone, and high precision.',
  creative:
    'ADAPTIVE STYLE (Creative): Be expressive, imaginative, and memorable—offer fresh angles, vivid phrasing, and standout ideas.',
  beginner:
    'ADAPTIVE STYLE (Beginner-friendly): Assume no prior background. Define any necessary technical term gently, use friendly analogies, and build confidence step by step.',
};

export const PREFERRED_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'auto', label: 'Auto (Match my prompt)' },
  { code: 'English', label: 'English' },
  { code: 'Hindi', label: 'Hindi (हिन्दी)' },
  { code: 'Spanish', label: 'Spanish (Español)' },
  { code: 'French', label: 'French (Français)' },
  { code: 'German', label: 'German (Deutsch)' },
  { code: 'Japanese', label: 'Japanese (日本語)' },
  { code: 'Arabic', label: 'Arabic (العربية)' },
  { code: 'Portuguese', label: 'Portuguese (Português)' },
];

// GitHub Sync (ApexNova Studio & Chat Version Control)
export interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  description: string;
  updatedAt: string;
}

export interface GitHubStatusResponse {
  configured: boolean;
  connected: boolean;
  user: GitHubUser | null;
  callbackUrls: {
    dev: string;
    shared: string;
    active: string;
  };
}

export interface GitHubSyncConfig {
  owner: string;
  repo: string;
  branch: string;
  basePath: string;
  repoHtmlUrl: string;
}

export interface GitHubPushRecord {
  id: string;
  owner: string;
  repo: string;
  branch: string;
  commitMessage: string;
  commitSha: string;
  commitUrl: string;
  filesCount: number;
  source: 'studio' | 'chat';
  createdAt: number;
}

// ============================================================================
// REGIONAL USER PROFILE, 30-DAY FREE TRIAL, CHECKPOINTS & SAFETY OBSERVABILITY
// ============================================================================

export type RegionalCode =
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

export interface UserProfile {
  preferredName: string;
  birthDate: string; // YYYY-MM-DD
  age: number | null;
  regionCode: RegionalCode;
  currency: string;
  onboardingCompleted: boolean;
  updatedAt: number;
}

export interface UserTrialRecord {
  id: string;
  tier: EntitlementTier;
  planName: string;
  billingCycle: 'monthly' | 'yearly';
  regionCode: RegionalCode;
  currency: string;
  renewalAmountCents: number;
  mandateMethod: 'upi_autopay' | 'card_token' | 'sepa_mandate' | 'ach_mandate' | 'hosted_link';
  mandateHolderName: string;
  mandateReferenceMasked: string;
  startedAt: number;
  trialEndsAt: number;
  nextBillingAt: number;
  autoRenew: boolean;
  status: 'trialing' | 'cancelled';
}

export interface StudioCheckpoint {
  id: string;
  label: string;
  summary: string;
  prompt: string;
  files: StudioFile[];
  changedPaths: string[];
  createdAt: number;
}

export interface SafetyObservabilityStats {
  piiTokensShielded: number;
  ragChunksCited: number;
  thumbsUp: number;
  thumbsDown: number;
  autoRoutedTurns: number;
}

