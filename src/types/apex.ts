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

export type ModelCategory = 'core' | 'builder' | 'reasoning' | 'early_access' | 'pinnacle' | 'external';

export interface ModelDefinition {
  id: string;
  provider: 'apexnova' | 'openai';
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

export const TERMS_VERSION = '2026-11-20';

export interface ProviderStatus {
  id: 'apexnova' | 'openai';
  name: string;
  configured: boolean;
  primary: boolean;
  envVar: string;
  description: string;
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
    tagline: 'Affordable ₹50/month entry plan · Daily AI, Cloud Sync & Priority Chat',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 100,
    annualPriceCents: 1032,
    fixedInrPaise: 5000,
    description:
      'Ultra-affordable ₹50/month subscription designed for students and everyday users: fast ApexNova Core chats, saved history, project workspaces, and 15 Visual + 20 Deep Research credits every month.',
    features: [
      'Exact ₹50 / month in India · Save 14% with Yearly billing',
      'Faster daily AI chats with ApexNova Turbo & Flash Mini',
      '15 Visual Studio edits & 20 Deep Research lookups / month',
      'Cloud conversation sync, projects & memory',
      'Direct UPI / card activation once merchant payout is configured',
    ],
    paymentUrl: '',
    grantTier: 'starter',
    grantPassDays: 30,
    grantVisualCredits: 15,
    grantResearchCredits: 20,
    featured: true,
    active: true,
    sortOrder: 5,
  },
  {
    id: 'sub_starter',
    name: '1. ApexNova Starter',
    tagline: 'Fast daily AI, Cloud Sync & live Website Builder',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 700,
    annualPriceCents: 7224,
    description:
      'Step up from Free with faster response lanes, 40 Visual Studio edits, 8 AI Videos, 15 Music tracks, 10 Slide Decks, and instant downloadable websites.',
    features: [
      '30-Day Free Trial (2 months for the price of 1 on monthly)',
      'Access to ApexNova Turbo, Flash Mini & WebForge Studio',
      '40 Visual edits, 8 AI Videos & 15 AI Music tracks / month',
      '10 Presentations + 20 Executive Reports + 80 Maps lookups / mo',
      'Live Website & Code Preview with 1-click file download',
    ],
    paymentUrl: '',
    grantTier: 'starter',
    grantPassDays: 30,
    grantVisualCredits: 40,
    grantResearchCredits: 50,
    featured: false,
    active: true,
    sortOrder: 10,
  },
  {
    id: 'sub_plus',
    name: '2. ApexNova Plus',
    tagline: 'Best Value · Coding, 3D & Game Studio, Video, Music & Decks',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 1500,
    annualPriceCents: 15480,
    description:
      'Recommended for everyday builders & students: unlocks Coder Pro, 3D & Game Studio, Scholar, Data Quant, 20 AI Videos, 40 Music tracks, and 30 Presentations every month.',
    features: [
      'RECOMMENDED · Best Value · 30-Day Free Trial · Save 14% Yearly',
      'Everything in Starter + Coder Pro, 3D & Game Studio & Scholar',
      '120 Visuals, 20 AI Videos & 40 AI Music tracks / month',
      '30 Presentations + 60 Executive Reports + 250 Google Maps lookups',
      'Unlimited Project Workspaces, Live Voice & long-term Memory',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 30,
    grantVisualCredits: 120,
    grantResearchCredits: 150,
    featured: true,
    active: true,
    sortOrder: 20,
  },
  {
    id: 'sub_pro',
    name: '3. ApexNova Pro',
    tagline: 'Flagship multi-step reasoning, full-stack studio & priority speed',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 2900,
    annualPriceCents: 29928,
    description:
      'Built for serious creators and developers: ApexNova 4 Reasoning, Split-Screen App Studio with Checkpoints & GitHub Sync, 50 AI Videos, and 80 Slide Decks monthly.',
    features: [
      '30-Day Free Trial · Save 14% with Yearly billing',
      'Everything in Plus + ApexNova 4 Reasoning & Deep Research Pro',
      '350 Visuals, 50 AI Videos & 100 AI Music tracks / month',
      '80 Presentations + 150 Executive Reports + 600 Maps lookups',
      'Split-Screen App Builder, Sandbox Verification & GitHub Sync',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 30,
    grantVisualCredits: 350,
    grantResearchCredits: 400,
    featured: false,
    active: true,
    sortOrder: 30,
  },
  {
    id: 'sub_ultra',
    name: '4. ApexNova Ultra',
    tagline: 'Heavy-duty studio throughput across every AI & media engine',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 5900,
    annualPriceCents: 60888,
    description:
      'Massive monthly reserves across all creative, research, and coding studios — 150 AI Videos, 300 Music tracks, 250 Presentations, and multi-provider hub.',
    features: [
      '30-Day Free Trial · Save 14% with Yearly billing',
      'Everything in Pro with ultra-high concurrency & priority speed',
      '1,000 Visuals, 150 AI Videos & 300 AI Music tracks / month',
      '250 Presentations + 400 Executive Reports + 2,000 Maps lookups',
      'Multi-engine hub (ApexNova Core + OpenAI BYOK & Guest)',
    ],
    paymentUrl: '',
    grantTier: 'ultra',
    grantPassDays: 30,
    grantVisualCredits: 1000,
    grantResearchCredits: 1000,
    featured: false,
    active: true,
    sortOrder: 40,
  },
  {
    id: 'sub_sovereign',
    name: '5. ApexNova Sovereign Max',
    tagline: 'Ultimate ₹5,999/mo Max Tier · Unlimited Power + Day-0 Models',
    category: 'subscription',
    billingCycle: 'monthly',
    priceCents: 12500,
    annualPriceCents: 129000,
    description:
      'Recommended for power users & studios (5,000+ INR flagship tier): our #5 ultimate Sovereign Max tier with maximum limits on every AI engine, 500 AI Videos, 1,000 Music tracks, 1,000 Decks, and guaranteed Day-0 earliest access to every new model.',
    features: [
      'RECOMMENDED · Max Power · 30-Day Free Trial · Save 14% Yearly',
      'MAX OF EVERYTHING across all 13+ APEXNOVA engines & studios',
      'Earliest Day-0 access to ApexNova Omega Preview & Horizon Labs',
      '5,000 Visuals, 500 AI Videos & 1,000 AI Music tracks / month',
      '1,000 Presentations + 1,500 Reports + 5,000 Maps lookups / mo',
      'First access to every experimental model & priority feature voting',
    ],
    paymentUrl: '',
    grantTier: 'sovereign',
    grantPassDays: 30,
    grantVisualCredits: 5000,
    grantResearchCredits: 5000,
    featured: true,
    active: true,
    sortOrder: 50,
  },
  {
    id: 'unlock_studio_pro',
    name: 'Studio Pro Permanent Unlock',
    tagline: 'One-time permanent unlock · Lifetime Ad-Free + Pro Studio Tools',
    category: 'pass',
    billingCycle: 'lifetime',
    priceCents: 2900,
    annualPriceCents: 0,
    description:
      'Pay once via Google Play with zero recurring billing: permanently removes all ads, unlocks ApexNova Pro reasoning & builder studios forever, and includes 250 Visual + 250 Research credits.',
    features: [
      'One-time payment — permanently unlocked, never auto-renews',
      '100% Ad-Free experience across Android & Web forever',
      'Permanent ApexNova Pro Studio, App Builder & GameForge unlock',
      '250 Visual Studio + 250 Deep Research credits included',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 0,
    grantVisualCredits: 250,
    grantResearchCredits: 250,
    featured: true,
    active: true,
    sortOrder: 55,
  },
  {
    id: 'pass_24h',
    name: '24-Hour Pro Sprint Pass',
    tagline: 'One-time 24h boost with zero recurring billing',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 400,
    annualPriceCents: 0,
    description:
      'Full Pro-tier capabilities for 24 hours. Ideal for exam prep, hackathons, presentation deadlines, or urgent code reviews.',
    features: [
      'Full Pro tier unlocked for 24 hours',
      '15 Visual Studio + 15 Deep Research credits included',
      'Single payment — never auto-renews',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 1,
    grantVisualCredits: 15,
    grantResearchCredits: 15,
    featured: false,
    active: true,
    sortOrder: 60,
  },
  {
    id: 'pass_7d',
    name: '7-Day Builder Sprint Pass',
    tagline: 'Full week of Pro + Website, Video & 3D Studio power',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 1000,
    annualPriceCents: 0,
    description:
      'Seven uninterrupted days of ApexNova Pro access for launching a website, game prototype, slide deck, or research dossier.',
    features: [
      'Full Pro tier unlocked for 7 days',
      '35 Visual Studio + 35 Deep Research credits included',
      'No subscription commitment required',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 7,
    grantVisualCredits: 35,
    grantResearchCredits: 35,
    featured: false,
    active: true,
    sortOrder: 70,
  },
  {
    id: 'pass_student_semester',
    name: 'Student Semester Pass (120 Days)',
    tagline: '4 months of ApexNova Plus for exams, coding labs & presentations',
    category: 'pass',
    billingCycle: 'one_time',
    priceCents: 2900,
    annualPriceCents: 0,
    description:
      'One payment covers a full 120-day semester of ApexNova Plus: Scholar Tutor, Interactive Learning Lab, Coder Pro, Slide Decks, and Reports.',
    features: [
      '120 full days of ApexNova Plus — zero auto-renewal',
      'Interactive Learning Lab, Presentations & Reports included',
      '150 Visual Studio + 150 Deep Research credits included',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 120,
    grantVisualCredits: 150,
    grantResearchCredits: 150,
    featured: false,
    active: true,
    sortOrder: 80,
  },
  {
    id: 'pass_founder',
    name: 'Founder Supporter Annual Pass',
    tagline: 'Balanced 1-year Founder VIP tier with capped Pro+ quotas & badge',
    category: 'pass',
    billingCycle: 'yearly',
    priceCents: 14900,
    annualPriceCents: 0,
    description:
      'Support APEXNOVA directly with a balanced 1-year VIP Pass: unlocks Pro+ engines, exclusive Founder Supporter badge, and generous capped monthly Video, Music, Presentation & Report quotas (never replaces Sovereign Max).',
    features: [
      '365 days of Founder Supporter VIP access (balanced Pro+ quotas)',
      '600 Visuals, 80 AI Videos & 160 AI Music tracks / month cap',
      '120 Presentations + 220 Executive Reports / month cap',
      'Exclusive Founder badge & feature roadmap voting — no auto-renew',
    ],
    paymentUrl: '',
    grantTier: 'founder',
    grantPassDays: 365,
    grantVisualCredits: 600,
    grantResearchCredits: 600,
    featured: false,
    active: true,
    sortOrder: 90,
  },
  {
    id: 'pack_media_boost',
    name: 'Creator Media & Video Render Pack',
    tagline: 'Automated top-up bundle for AI Videos, Music, Decks & Reports',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 1400,
    annualPriceCents: 0,
    description:
      '100% self-serve automated digital pack that expands your creative media allowance across Visuals, Motion Videos, Music Tracks, Slide Decks, and Reports — no calls or manual setup needed.',
    features: [
      'Instant automated activation — zero sessions required',
      '120 Visual & Image Edit credits + 80 Research Report credits',
      'Stacks cleanly on top of Free or any monthly subscription',
    ],
    paymentUrl: '',
    grantTier: 'none',
    grantPassDays: 0,
    grantVisualCredits: 120,
    grantResearchCredits: 80,
    featured: false,
    active: true,
    sortOrder: 100,
  },
  {
    id: 'pack_visual_100',
    name: 'Visual Studio Pack (100 Credits)',
    tagline: 'Top-up credits for editorial visuals, image edits & diagrams',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 700,
    annualPriceCents: 0,
    description:
      'Add 100 permanent Visual Studio credits to your account. Credits never expire and stack with any subscription or pass.',
    features: [
      '100 Visual Studio & Image Edit credits',
      'Credits never expire',
      'Stacks with all 5 subscription tiers & passes',
    ],
    paymentUrl: '',
    grantTier: 'none',
    grantPassDays: 0,
    grantVisualCredits: 100,
    grantResearchCredits: 0,
    featured: false,
    active: true,
    sortOrder: 110,
  },
  {
    id: 'pack_research_50',
    name: 'Deep Research & Reports Pack (50 Credits)',
    tagline: 'Multi-source grounded research & executive report bundle',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 800,
    annualPriceCents: 0,
    description:
      'Add 50 Deep Research & Executive Report credits for citation-backed briefings, market studies, and downloadable PDF-ready reports.',
    features: [
      '50 Deep Research & Executive Report credits',
      'Credits never expire',
      'Works across all Projects & custom instructions',
    ],
    paymentUrl: '',
    grantTier: 'none',
    grantPassDays: 0,
    grantVisualCredits: 0,
    grantResearchCredits: 50,
    featured: false,
    active: true,
    sortOrder: 120,
  },
  {
    id: 'pack_voice_120',
    name: 'Live Voice & Transcribe Boost Pack',
    tagline: 'Expanded real-time ApexNova Live Voice & audio file transcription',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 600,
    annualPriceCents: 0,
    description:
      'Unlock expanded real-time Live Voice streaming, studio neural TTS personas, and instant audio file transcription. Automated digital pack.',
    features: [
      'Expanded Live Voice & Audio Transcription allowance',
      'Works with all 5 Studio voices & 4 emotional styles',
      'Never expires — stacks with any plan',
    ],
    paymentUrl: '',
    grantTier: 'none',
    grantPassDays: 0,
    grantVisualCredits: 20,
    grantResearchCredits: 20,
    featured: false,
    active: true,
    sortOrder: 130,
  },
  {
    id: 'pack_studio_templates',
    name: 'Pro App, 3D & Game Builder Pack',
    tagline: 'Self-serve Studio builder boost + 150 credits & 30-day Plus access',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 1900,
    annualPriceCents: 0,
    description:
      '100% automated digital bundle for builders: unlocks 30 days of ApexNova Plus, 150 Visual credits, 150 Research credits, unlimited Studio Checkpoints, and 1-click GitHub Sync.',
    features: [
      '30-day ApexNova Plus tier unlocked automatically',
      '150 Visual Studio + 150 Deep Research credits included',
      '100% self-serve digital delivery — zero live sessions needed',
    ],
    paymentUrl: '',
    grantTier: 'plus',
    grantPassDays: 30,
    grantVisualCredits: 150,
    grantResearchCredits: 150,
    featured: false,
    active: true,
    sortOrder: 140,
  },
  {
    id: 'pack_rag_vault',
    name: 'Hybrid RAG Knowledge Vault Expansion',
    tagline: 'Deep citation search across PDFs, spreadsheets & research notes',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 1200,
    annualPriceCents: 0,
    description:
      'Expand your private document library with high-recall BM25 + semantic retrieval, inline [Doc] citations, and 100 Deep Research credits.',
    features: [
      '100 Deep Research & grounded document citation credits',
      'Instant cross-document hybrid search inside every Project',
      'PII Privacy Shield included automatically',
    ],
    paymentUrl: '',
    grantTier: 'none',
    grantPassDays: 0,
    grantVisualCredits: 20,
    grantResearchCredits: 100,
    featured: false,
    active: true,
    sortOrder: 150,
  },
  {
    id: 'pack_team_5',
    name: 'Studio Team Credit Bundle (500 + 500)',
    tagline: 'Self-serve pooled Pro workspace credits for small teams & clubs',
    category: 'pack',
    billingCycle: 'one_time',
    priceCents: 6900,
    annualPriceCents: 0,
    description:
      'Equip your studio, startup, or study group with a self-serve 30-day Pro workspace boost plus 500 Visual and 500 Deep Research credits — 100% automated.',
    features: [
      '30-day Pro workspace bundle — 100% self-serve digital activation',
      '500 Visual Studio + 500 Deep Research credits included',
      'Shared project instructions, checklists & GitHub Sync workflow',
    ],
    paymentUrl: '',
    grantTier: 'pro',
    grantPassDays: 30,
    grantVisualCredits: 500,
    grantResearchCredits: 500,
    featured: false,
    active: true,
    sortOrder: 160,
  },
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  defaultModel: 'apexnova-turbo',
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
    systemPrompt: `You are operating in INSTANT MODE inside APEXNOVA AI.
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
    systemPrompt: `You are operating in THINKING MODE inside APEXNOVA AI.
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
    systemPrompt: `You are operating in DEEP RESEARCH MODE inside APEXNOVA AI with live Google Search & URL access.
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
    systemPrompt: `You are operating in CODING & DIRECT BUILDER MODE inside APEXNOVA AI as a Principal Software Architect & Web Engineer.
CRITICAL DIRECT-BUILD RULE:
- Whenever the user asks you to build a website, landing page, web app, portfolio, dashboard, tool, calculator, UI component, or browser game, ALWAYS deliver ONE complete, self-contained, immediately runnable \`\`\`html file (starting with <!DOCTYPE html> with all CSS inside <style> and all JavaScript inside <script>) so APEXNOVA AI can render a LIVE interactive preview right inside the chat and let the user download and run it in 1 click!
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
    systemPrompt: `You are operating in STUDY MODE inside APEXNOVA AI as an elite academic tutor.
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
    systemPrompt: `You are operating in CREATIVE MODE inside APEXNOVA AI as an original writer, strategist, and creative director.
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
    systemPrompt: `You are operating in DATA ANALYSIS MODE inside APEXNOVA AI as a Principal Data Scientist.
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
  'websites' | 'games' | 'coding' | 'research',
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
  companionName: 'APEXNOVA AI',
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
    defaultName: 'APEXNOVA AI',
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

