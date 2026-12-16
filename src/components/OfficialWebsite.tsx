import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { User } from 'firebase/auth';
import { apiFetch } from '../lib/apiBase';
import { WEB_3D_TEMPLATE_SUMMARIES } from '../data/web3dTemplates';
import { resolveExternalAssetUrl } from '../lib/assetRegistry';

const Apex3DProductStage = lazy(() =>
  import('./Apex3DProductStage').then((m) => ({ default: m.Apex3DProductStage }))
);
const Apex3DShowcaseTunnel = lazy(() =>
  import('./Apex3DShowcaseTunnel').then((m) => ({ default: m.Apex3DShowcaseTunnel }))
);
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AtSign,
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Cpu,
  FileSpreadsheet,
  Flame,
  Gamepad2,
  Globe,
  Heart,
  Infinity as InfinityIcon,
  Layers,
  Loader2,
  Lock,
  Mail,
  Megaphone,
  Menu,
  Mic,
  Moon,
  Orbit,
  Palette,
  Phone,
  Puzzle,
  Radio,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Tv,
  Users,
  Video,
  Wallet,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  AI_MODES,
  DEFAULT_SHOP_ITEMS,
  type AIModeId,
  type ModelDefinition,
  type ProviderStatus,
  type RegionalCode,
  type ShopItem,
} from '../types/apex';
import {
  FREE_TRIAL_DAYS,
  PLAN_COMPARISON_ROWS,
  REGION_LIST,
  REGION_PROFILES,
  YEARLY_DISCOUNT_PERCENT,
  computeYearlyPriceWith14Off,
  convertShopItemPriceToRegion,
  convertUsdCentsToRegion,
  formatRegionalMoney,
} from '../lib/regionalPricing';
import {
  BRAND_CONFIG,
  INSIGHT_ARTICLES,
  type InsightArticle,
  type WebsiteRoute,
} from '../config/brand';
import { ApexLogo } from './ApexLogo';
import { APEX_EASE, MotionFadeIn } from './MotionPrimitives';
import { WebsiteMiniGames } from './WebsiteMiniGames';
import { TermsOfServiceView } from './TermsOfServiceView';
import { PrivacyPolicyView } from './PrivacyPolicyView';
import {
  DepthStageFrame,
  Hardware25DSpriteCard,
  Interactive25DModeSculpture,
  type HardwareSpriteKind,
} from './Photorealistic25D';
import { playUiSound } from '../lib/soundEffects';

const studioBuilderImg = resolveExternalAssetUrl('studio_builder');
const researchVisionImg = resolveExternalAssetUrl('research_vision');
const arcadeShowcaseImg = resolveExternalAssetUrl('arcade_hardware');
const voiceMultiplayerImg = resolveExternalAssetUrl('voice_multiplayer');
const pluginsEcosystemImg = resolveExternalAssetUrl('plugins_ecosystem');
const cryptoSecurityImg = resolveExternalAssetUrl('crypto_security');
const creatorChannelsImg = resolveExternalAssetUrl('creator_studio');
const offlineEngineImg = resolveExternalAssetUrl('offline_silicon');
const socialCallsImg = resolveExternalAssetUrl('social_calls');
const innovationsAtelierImg = resolveExternalAssetUrl('innovations_atelier');
const socialMessengerImg = resolveExternalAssetUrl('social_messenger');

interface ContactInquiryItem {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied';
  createdAt: string;
  updatedAt: string;
}

export interface OfficialWebsiteProps {
  route: Exclude<WebsiteRoute, '/app'>;
  onNavigate: (nextRoute: WebsiteRoute) => void;
  onLaunchApp: (opts?: { mode?: AIModeId; prompt?: string; autoRun?: boolean }) => void;
  onOpenShop: (initialTab?: 'store' | 'compare') => void;
  onOpenSignIn: () => void;
  onOpenCreatorHub?: () => void;
  onOpenMultiplayerHub?: (tab?: 'friends' | 'servers' | 'announcements' | 'showcase' | 'rewards') => void;
  onOpen3DStudio?: (templateId?: string) => void;
  onOpenHelpCenter?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  user: User | null;
  isOwnerAdmin: boolean;
  models: ModelDefinition[];
  providers: ProviderStatus[];
  shopItems: ShopItem[];
  hasVisitedApp?: boolean;
  regionCode: RegionalCode;
  onChangeRegion: (code: RegionalCode) => void;
}

const WEBSITE_LAUNCH_ANNOUNCEMENT = `🚀 ApexNova AI GOATED EDITION IS OFFICIALLY LIVE — ELECTRIC BLUE-PURPLE-PINK EDITION: AI + PHONE CALL RINGTONES + LIVE GOOGLE MAPS IN CHAT + APEXNOVA STUDIO! 💙💜💖

Why jump between 6 different apps when ONE free, ultra-fast platform does it all?

✨ WHAT MAKES ApexNova AI DIFFERENT FROM EVERY OTHER AI:
• 🔔 Real Phone Push Alerts, Call Ringtones & AI Answer Ding (NEW!) — Hear a crisp celebratory ding + receive a phone notification the instant AI finishes building your game or answer! Get REAL incoming call ringtones, live chat messages & Official ApexNova AI Updates directly on your main phone even when the app is closed!
• 🎬 ApexNova Studio — Upload Anything + Advanced Search + 8-Strike Safety Shield (NEW!) — Launch INFINITE creator channels on 1 account, follow @apexnovacreator, and upload Videos (with End Screens, Tags & Descriptions), Playable HTML5 Games, Images, Audio, Documents, Code & Prompts! Zero-tolerance safety shield blocks nudity/NSFW/harmful content (8 flags = permanent Studio ban).
• 🗺️ Live Google Maps Inside AI Chat (NEW!) — Ask about places, restaurants, hotels, or type /map right inside AI Chat to get an interactive live Google Map with pins, ratings & Directions!
• 🆔 Unique @Usernames, Friends, Trusted Friends & 24h Stories — Claim your @handle, post Close Friends stories, click live Camera Snap photos, drop Emojis/Slang/GIFs/Custom Stickers, and 1-Click Translate any chat message into 8+ languages!
• 🎨 True Obsidian Carbon OLED & Deep Nebula Galaxy Themes + Offline Edge AI + Unlimited MB/GB File Attachments + Built-In Arcade!

👉 Jump in right now, enable Phone Alerts, claim your @username, and unlock free Pioneer rewards! 💙💜💖`;

const WEBSITE_FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Can I upload videos, games, and images that were NOT made inside APEXNOVA?',
    a: 'Yes! In the APEXNOVA Creator Channels Hub, you can upload videos, artwork, HTML5 games, and prompts created anywhere—whether edited in Premiere, DaVinci, CapCut, Unity, or built right inside APEXNOVA Studio. Add rich descriptions, tags, thumbnails, and interactive End Screens, then share your direct link to earn real views, likes, comments, and followers.',
  },
  {
    q: 'How many Creator Channels can I create on one account?',
    a: 'Unlimited! One APEXNOVA account lets you launch infinite channels—for example, a gaming channel, a coding tutorials channel, a music visuals channel, and a prompts channel—each with its own handle, gradient banner, avatar, and subscriber count, right alongside our official @apexnovacreator channel.',
  },
  {
    q: 'Do Multiplayer Servers force AI into every message?',
    a: 'Not at all. Multiplayer Servers work like Instagram, Discord, or Facebook group chats first—complete with real-time WebRTC Voice & Video Calls, video/photo/file uploads, and browser notifications. ApexNova AI only joins the conversation when someone intentionally mentions @apex.',
  },
  {
    q: 'What actually works in APEXNOVA Offline Mode without internet?',
    a: 'When your internet drops (or when you toggle Offline Edge AI Mode manually), APEXNOVA stays live on-device: solve scientific math & percentages, convert units (length, weight, temperature, data, speed), access React/Python/SQL/algorithm coding references, run word & reading-time analysis, search your locally cached chats & memories, and play the built-in Arcade games.',
  },
  {
    q: 'Can I attach large multi-MB or GB files in chat?',
    a: 'Yes! APEXNOVA smartly slices and indexes large multi-MB and multi-GB files right on your device without freezing your browser, giving you instant previews and structured AI analysis without arbitrary small-file roadblocks.',
  },
  {
    q: 'How do I mute app sound effects or customize animations?',
    a: 'Open Settings → Voice & Data anytime to toggle "Mute All App & UI Sounds" on or off, or test the subtle audio chime. All Framer Motion entry, exit, and message animations also automatically respect your device’s Reduced Motion accessibility preference.',
  },
];

const MODE_VISUALS: Record<
  AIModeId,
  {
    icon: React.FC<{ className?: string }>;
    samplePrompt: string;
    deliverable: string;
  }
> = {
  instant: {
    icon: Zap,
    samplePrompt: 'Summarize the three biggest architectural differences between REST, GraphQL, and gRPC in a concise table.',
    deliverable: 'Sub-second streaming response',
  },
  thinking: {
    icon: Brain,
    samplePrompt: 'Design a fault-tolerant rate limiter for a globally distributed API with multi-region consistency trade-offs.',
    deliverable: 'Visible step-by-step reasoning',
  },
  research: {
    icon: Globe,
    samplePrompt: 'Compare the latest breakthroughs in solid-state battery energy density and commercial timelines with verified web sources.',
    deliverable: 'Live web grounding + citations',
  },
  coding: {
    icon: Code2,
    samplePrompt: 'Build a responsive single-file HTML portfolio landing page for an architecture studio with project filters and dark/light toggle. Output as one complete runnable ```html file.',
    deliverable: 'Live preview + 1-click download',
  },
  study: {
    icon: BookOpen,
    samplePrompt: 'Teach me how attention mechanisms in transformers work intuitively, then test my understanding with three short questions.',
    deliverable: 'Guided mastery + practice checks',
  },
  creative: {
    icon: Palette,
    samplePrompt: 'Develop a brand manifesto, naming directions, and homepage headline options for a zero-waste urban mobility startup.',
    deliverable: 'Original concepts & copywriting',
  },
  data: {
    icon: BarChart3,
    samplePrompt: 'Given quarterly revenue and churn data, explain the best statistical approach to isolate cohort retention drivers and plot a Recharts visual.',
    deliverable: 'CSV/XLSX/PDF parsing + charts',
  },
};

const NAV_LINKS: Array<{ label: string; route: Exclude<WebsiteRoute, '/app'> }> = [
  { label: 'Home 3D', route: '/' },
  { label: 'Features', route: '/features' },
  { label: 'About', route: '/about' },
  { label: 'Insights', route: '/insights' },
  { label: 'Contact', route: '/contact' },
  { label: 'Terms', route: '/terms' },
];

const SafeFigureImage: React.FC<{
  src: string;
  alt: string;
  aspectClass: string;
  priority?: boolean;
  caption?: string;
  specLabel?: string;
}> = ({ src, alt, aspectClass, priority = false, caption, specLabel }) => (
  <DepthStageFrame
    src={src}
    alt={alt}
    aspectClass={aspectClass}
    priority={priority}
    caption={caption}
    specLabel={specLabel}
  />
);

export const OfficialWebsite: React.FC<OfficialWebsiteProps> = ({
  route,
  onNavigate,
  onLaunchApp,
  onOpenShop,
  onOpenSignIn,
  onOpenCreatorHub,
  onOpenMultiplayerHub,
  onOpen3DStudio,
  onOpenHelpCenter,
  isDark,
  onToggleTheme,
  user,
  isOwnerAdmin,
  models,
  providers,
  shopItems,
  hasVisitedApp = false,
  regionCode,
  onChangeRegion,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeModeShowcase, setActiveModeShowcase] = useState<AIModeId>('coding');
  const [activeArticleSlug, setActiveArticleSlug] = useState<string | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [copiedLaunchPitch, setCopiedLaunchPitch] = useState(false);
  const [heroPrompt, setHeroPrompt] = useState('');

  const activeRegion = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 280);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Contact form state
  const formStartRef = useRef<number>(Date.now());
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactHoneypot, setContactHoneypot] = useState('');
  const [contactAgreed, setContactAgreed] = useState(true);
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactMailtoFallback, setContactMailtoFallback] = useState<string | null>(null);
  const [contactConfirmation, setContactConfirmation] = useState<{
    id: string;
    createdAt: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'phone' | 'email' | 'draft' | null>(null);

  // Owner Contact Inbox state
  const [ownerInquiries, setOwnerInquiries] = useState<ContactInquiryItem[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [inquiriesError, setInquiriesError] = useState<string | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (route === '/contact') {
      formStartRef.current = Date.now();
    }
    if (route !== '/insights') {
      setActiveArticleSlug(null);
    }
  }, [route]);

  const loadOwnerInquiries = async () => {
    if (!isOwnerAdmin || !user) return;
    setInquiriesLoading(true);
    setInquiriesError(null);
    try {
      const token = await user.getIdToken();
      const res = await apiFetch('/api/contact/inquiries', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not load contact inquiries.');
      }
      const data = (await res.json()) as { inquiries: ContactInquiryItem[] };
      setOwnerInquiries(Array.isArray(data.inquiries) ? data.inquiries : []);
    } catch (err) {
      setInquiriesError(err instanceof Error ? err.message : 'Unable to load inquiries.');
    } finally {
      setInquiriesLoading(false);
    }
  };

  useEffect(() => {
    if (route === '/contact' && isOwnerAdmin && user) {
      void loadOwnerInquiries();
    }
  }, [route, isOwnerAdmin, user]);

  const handleUpdateInquiryStatus = async (id: string, status: 'new' | 'read' | 'replied') => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await apiFetch(`/api/contact/inquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const data = (await res.json()) as { inquiry: ContactInquiryItem };
        setOwnerInquiries((prev) => prev.map((it) => (it.id === id ? data.inquiry : it)));
      }
    } catch {
      // keep existing state on transient error
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await apiFetch(`/api/contact/inquiries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setOwnerInquiries((prev) => prev.filter((it) => it.id !== id));
      }
    } catch {
      // keep existing state
    }
  };

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below for sandboxed iframes (itch.io, embedded previews)
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const buildDirectMailtoUrl = (subjectVal: string, bodyVal: string) => {
    const subject = encodeURIComponent(subjectVal || 'ApexNova AI Inquiry');
    const body = encodeURIComponent(bodyVal || '');
    return `mailto:${BRAND_CONFIG.contact.email}?subject=${subject}&body=${body}`;
  };

  const handleHeroPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = heroPrompt.trim();
    playUiSound('open');
    if (cleaned) {
      onLaunchApp({ mode: 'instant', prompt: cleaned, autoRun: true });
    } else {
      onLaunchApp();
    }
  };

  const handleSubmitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactMailtoFallback(null);

    const trimmedName = contactName.trim();
    const trimmedEmail = contactEmail.trim();
    const trimmedSubject = contactSubject.trim();
    const trimmedMessage = contactMessage.trim();

    if (trimmedName.length < 2) {
      setContactError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setContactError('Please enter a valid email address so we can reply to you.');
      return;
    }
    if (trimmedSubject.length < 2) {
      setContactError('Please enter a subject or pick a quick topic above.');
      return;
    }
    if (trimmedMessage.length < 5) {
      setContactError('Please write a short message so we know how to help.');
      return;
    }
    if (!contactAgreed) {
      setContactError('Please confirm the privacy notice before sending your message.');
      return;
    }

    const fallbackBody = `From: ${trimmedName} (${trimmedEmail})\n\n${trimmedMessage}`;
    const fallbackMailto = buildDirectMailtoUrl(trimmedSubject, fallbackBody);

    setContactSubmitting(true);
    try {
      const res = await apiFetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
          website: contactHoneypot,
          elapsedMs: Date.now() - formStartRef.current,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setContactMailtoFallback(fallbackMailto);
        setContactError(
          `Direct server inbox is unavailable on this static preview. Click below to send directly to ${BRAND_CONFIG.contact.email}.`
        );
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status >= 500 || res.status === 404 || res.status === 405) {
          setContactMailtoFallback(fallbackMailto);
        }
        throw new Error(data.error || 'Could not send your message. Please verify your details.');
      }
      playUiSound('success');
      setContactConfirmation({ id: data.id, createdAt: data.createdAt });
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
      formStartRef.current = Date.now();
      if (isOwnerAdmin && user) {
        void loadOwnerInquiries();
      }
    } catch (err) {
      setContactMailtoFallback(fallbackMailto);
      setContactError(
        err instanceof Error
          ? err.message
          : `Unable to reach server right now. You can email ${BRAND_CONFIG.contact.email} directly below.`
      );
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleCopyText = async (key: 'phone' | 'email' | 'draft', text: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      playUiSound('copy');
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const activeCatalogSubscriptions = useMemo(() => {
    const source = shopItems.length > 0 ? shopItems : DEFAULT_SHOP_ITEMS;
    return source
      .filter((item) => item.category === 'subscription' && item.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 5);
  }, [shopItems]);

  const availableEngineCount = useMemo(
    () => models.filter((m) => m.available).length || 15,
    [models]
  );

  const selectedArticle: InsightArticle | null = useMemo(
    () => INSIGHT_ARTICLES.find((a) => a.slug === activeArticleSlug) ?? null,
    [activeArticleSlug]
  );

  const activeModeObj = AI_MODES.find((m) => m.id === activeModeShowcase) ?? AI_MODES[0];
  const activeModeMeta = MODE_VISUALS[activeModeShowcase];

  const handleNavClick = (e: React.MouseEvent, target: WebsiteRoute) => {
    e.preventDefault();
    onNavigate(target);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F8FAFD] dark:bg-[#050914] text-slate-900 dark:text-[#F4F7FC] selection:bg-[#2E7BFF]/25">
      {/* Strict 3-Zone Top Bar (Brand Wordmark · 5 Concise Text Nav Links · 1 Primary CTA) */}
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200/80 dark:border-[#141E36] bg-[#F8FAFD]/90 dark:bg-[#050914]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => handleNavClick(e, '/')}
            className="inline-flex items-center gap-2.5 shrink-0 focus:outline-none"
          >
            <ApexLogo size={28} />
            <span className="font-display font-bold text-sm sm:text-[15px] tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
              {BRAND_CONFIG.productName}
            </span>
          </a>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav
            aria-label="Primary website navigation"
            className="hidden md:flex items-center gap-8"
          >
            {NAV_LINKS.map((link) => {
              const active = route === link.route;
              return (
                <a
                  key={link.route}
                  href={link.route}
                  onClick={(e) => handleNavClick(e, link.route)}
                  className={`text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'text-[#1D64E8] dark:text-[#68A2FF]'
                      : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
            <button
              type="button"
              onClick={() => onOpenShop('store')}
              className="text-sm font-medium whitespace-nowrap text-slate-600 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              Plans
            </button>
          </nav>

          {/* Zone 3: Theme Toggle + 1 Primary CTA (Mobile Menu Toggle on small viewports) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#131C33] transition-colors"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {isDark ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
            </button>

            <button
              type="button"
              onClick={() => onLaunchApp()}
              className="h-10 px-3.5 sm:px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-sm"
            >
              {hasVisitedApp && <ArrowLeft className="w-3.5 h-3.5 shrink-0" />}
              <span className="sm:hidden">{hasVisitedApp ? 'Back to AI' : 'Open AI'}</span>
              <span className="hidden sm:inline">
                {hasVisitedApp ? 'Back to ApexNova AI' : 'Open ApexNova AI'}
              </span>
              {!hasVisitedApp && <ArrowRight className="w-3.5 h-3.5 hidden sm:inline shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-200/60 dark:hover:bg-[#131C33]"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation with Framer Motion Entry/Exit */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: APEX_EASE }}
              className="md:hidden border-b border-slate-200 dark:border-[#18223C] bg-white dark:bg-[#090F1E] px-4 py-4 shadow-xl"
            >
              <div className="flex flex-col space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLaunchApp();
                  }}
                  className="min-h-[44px] mb-2 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  {hasVisitedApp && <ArrowLeft className="w-4 h-4" />}
                  <span>{hasVisitedApp ? 'Back to ApexNova AI Workspace' : 'Open ApexNova AI Workspace'}</span>
                  {!hasVisitedApp && <ArrowRight className="w-4 h-4" />}
                </button>
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.route}
                    href={link.route}
                    onClick={(e) => handleNavClick(e, link.route)}
                    className={`min-h-[44px] px-3 rounded-xl flex items-center text-sm font-medium ${
                      route === link.route
                        ? 'bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF]'
                        : 'text-slate-700 dark:text-[#CBD6EC] hover:bg-slate-100 dark:hover:bg-[#131C33]'
                    }`}
                  >
                    {link.label}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenShop('store');
                  }}
                  className="min-h-[44px] px-3 rounded-xl flex items-center text-left text-sm font-medium text-slate-700 dark:text-[#CBD6EC] hover:bg-slate-100 dark:hover:bg-[#131C33]"
                >
                  Plans & Subscriptions
                </button>
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenSignIn();
                    }}
                    className="min-h-[44px] px-3 rounded-xl flex items-center text-left text-sm font-medium text-slate-700 dark:text-[#CBD6EC] hover:bg-slate-100 dark:hover:bg-[#131C33]"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Route Content with Smooth Framer Motion Page Entry/Exit */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
        <motion.div
          key={route}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: APEX_EASE }}
        >
        {/* ================= HOME PAGE (/) ================= */}
        {route === '/' && (
          <div>
            {/* Flagship Full-Bleed Webild-Grade 100vh Interactive 3D Hero Stage — Exact 3D ApexNova Neon Robot Logo */}
            <section className="relative overflow-hidden bg-[#04060e]">
              <Suspense
                fallback={
                  <div className="min-h-[calc(100vh-64px)] w-full flex flex-col items-center justify-center bg-[#04060e] text-white px-6 text-center">
                    <img
                      src="/assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png"
                      alt="ApexNova AI 3D Neon Robot Mascot"
                      className="w-36 h-36 object-contain"
                    />
                    <p className="mt-4 text-xs uppercase tracking-[0.26em] text-[#5ce1ff]">
                      Initializing 3D ApexNova Mascot Stage…
                    </p>
                  </div>
                }
              >
                <Apex3DProductStage
                  fullBleed
                  posterSrc="/assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png"
                  tagline={BRAND_CONFIG.tagline}
                  onLaunchApp={() => {
                    playUiSound('open');
                    onLaunchApp();
                  }}
                  onOpen3DStudio={() => {
                    playUiSound('open');
                    if (onOpen3DStudio) {
                      onOpen3DStudio('headphones-3d');
                    } else {
                      onLaunchApp({
                        mode: 'coding',
                        prompt:
                          'Build a Webild-grade full-bleed interactive Three.js 3D product launch website with composite multi-part 3D geometry, RoomEnvironment lighting, giant display typography behind the 3D subject, and live finish swatches.',
                      });
                    }
                  }}
                />
              </Suspense>
            </section>

            {/* Interactive Quick-Try Live Prompt Launcher & Primary Actions Strip */}
            <section className="relative py-12 sm:py-16 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white dark:bg-[#060a16]">
              <div className="max-w-5xl mx-auto text-center">
                <div className="inline-flex items-center gap-2 text-xs font-bold font-cinematic tracking-[0.26em] bg-gradient-to-r from-[#00d4ff] via-[#6D4AFF] to-[#ff2ad4] bg-clip-text text-transparent uppercase">
                  <span>{BRAND_CONFIG.productName} · INTERACTIVE 3D AI &amp; STUDIO PLATFORM</span>
                </div>

                <h2
                  className="mt-3 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.08] text-slate-950 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  {BRAND_CONFIG.tagline}
                </h2>

                <p className="mt-3.5 text-sm sm:text-base text-slate-600 dark:text-[#B4C4E6] leading-relaxed max-w-2xl mx-auto">
                  One electric platform uniting world-class AI reasoning, <strong className="text-slate-900 dark:text-white">Webild-Grade 3D Website &amp; App Studio</strong>, <strong className="text-slate-900 dark:text-white">Unique @Usernames &amp; Calling</strong>, <strong className="text-slate-900 dark:text-white">Creator Channels</strong>, and <strong className="text-slate-900 dark:text-white">True Offline Edge AI</strong>.
                </p>

                {/* Primary + Secondary CTAs */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      playUiSound('open');
                      onLaunchApp();
                    }}
                    className="w-full sm:w-auto min-h-[46px] px-7 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-all shadow-[0_12px_34px_rgba(109,74,255,0.45)]"
                  >
                    <span>Start Using ApexNova AI</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {onOpenMultiplayerHub ? (
                    <button
                      type="button"
                      onClick={() => {
                        playUiSound('open');
                        onOpenMultiplayerHub('friends');
                      }}
                      className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl border border-indigo-400/60 dark:border-indigo-400/50 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-800 dark:text-indigo-100 text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <AtSign className="w-4 h-4 text-[#6D4AFF]" />
                      <span>Claim @Username &amp; Friends</span>
                    </button>
                  ) : onOpenCreatorHub ? (
                    <button
                      type="button"
                      onClick={() => {
                        playUiSound('open');
                        onOpenCreatorHub();
                      }}
                      className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl border border-indigo-400/50 dark:border-purple-500/40 bg-white/90 dark:bg-[#0B1224] hover:border-[#6D4AFF] text-slate-900 dark:text-[#F4F7FC] text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <Tv className="w-4 h-4 text-[#7C5CFF]" />
                      <span>Explore Creator Channels</span>
                    </button>
                  ) : (
                    <a
                      href="/features"
                      onClick={(e) => handleNavClick(e, '/features')}
                      className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] hover:border-[#6D4AFF] text-slate-900 dark:text-[#F4F7FC] text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>Explore Features</span>
                    </a>
                  )}
                </div>

                {/* Interactive Quick-Try Live Prompt Launcher */}
                <form
                  onSubmit={handleHeroPromptSubmit}
                  className="mt-6 max-w-2xl mx-auto rounded-2xl border border-slate-200/90 dark:border-[#24355E] bg-white/95 dark:bg-[#0A1328]/95 p-2 shadow-lg shadow-blue-950/10 dark:shadow-blue-950/40"
                >
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <Sparkles className="w-4 h-4 text-[#2E7BFF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={heroPrompt}
                        onChange={(e) => setHeroPrompt(e.target.value)}
                        placeholder="Ask ApexNova AI anything, build a 3D website, or research live..."
                        aria-label="Try a prompt in ApexNova AI"
                        className="w-full h-11 pl-10 pr-3 rounded-xl bg-transparent text-sm text-slate-950 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#7D90B5] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Ask APEXNOVA</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-[#182545] flex flex-wrap items-center justify-center gap-1.5 px-1">
                    {[
                      {
                        label: 'Build a 3D Product Site',
                        mode: 'coding' as AIModeId,
                        prompt:
                          'Build a full-bleed Webild-grade Three.js 3D flagship product website with a rotatable multi-part 3D subject, giant background display headline, RoomEnvironment lighting, and live color/finish swatches.',
                      },
                      {
                        label: 'Build a Neon Game',
                        mode: 'coding' as AIModeId,
                        prompt:
                          'Build a smooth single-file HTML5 neon space arcade game with keyboard and touch controls, high scores, and sound effects.',
                      },
                      {
                        label: 'Live Web Research',
                        mode: 'research' as AIModeId,
                        prompt:
                          'Compare the biggest breakthroughs in AI and renewable energy this year with verified citations.',
                      },
                      {
                        label: 'Study Tutor',
                        mode: 'study' as AIModeId,
                        prompt:
                          'Explain how neural networks learn step-by-step in simple language, then quiz me with 3 quick questions.',
                      },
                    ].map((starter) => (
                      <button
                        key={starter.label}
                        type="button"
                        onClick={() => {
                          playUiSound('click');
                          onLaunchApp({
                            mode: starter.mode,
                            prompt: starter.prompt,
                            autoRun: true,
                          });
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-slate-100/90 dark:bg-[#121D39] hover:bg-[#2E7BFF]/15 dark:hover:bg-[#2E7BFF]/25 text-slate-700 dark:text-[#C8D6F0] hover:text-[#1D64E8] dark:hover:text-white text-xs font-medium transition-colors"
                      >
                        {starter.label}
                      </button>
                    ))}
                  </div>
                </form>

                {/* Clean typographic metadata strip */}
                <p className="mt-5 text-xs sm:text-sm text-slate-500 dark:text-indigo-200/80">
                  Interactive 3D Websites · Unique @Usernames · Friends &amp; Stories · {availableEngineCount} AI Engines · Offline Edge AI · Support: {BRAND_CONFIG.contact.email}
                </p>
              </div>
            </section>

            {/* Section 1B: Full-Width Interactive 3D Cylindrical Showcase Tunnel & Webild-Grade 3D Website Builder */}
            <section className="py-16 sm:py-24 border-t border-slate-200/80 dark:border-[#141E36] bg-[#04060e] text-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                  <div className="max-w-2xl">
                    <div className="text-xs font-semibold tracking-[0.2em] uppercase text-[#5ce1ff]">
                      Interactive 3D Website Builder
                    </div>
                    <h2
                      className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      Build Webild-grade 3D websites you can rotate, switch, and dive into.
                    </h2>
                    <p className="mt-3 text-sm sm:text-base text-[#A7B7D6] leading-relaxed">
                      Generate full-bleed Three.js WebGL product stages, cylindrical portfolio tunnels, and sculptural brand launches in ApexNova Studio—complete with live preview, AI editing, and 1-click ZIP export.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playUiSound('open');
                      if (onOpen3DStudio) {
                        onOpen3DStudio('soda-brand-3d');
                      } else {
                        onLaunchApp({
                          mode: 'coding',
                          prompt:
                            'Build a full-bleed Webild-grade 3D beverage brand website with a rotatable 3D aluminum can, floating fruit, giant headline behind the can, and 3 interactive flavor buttons.',
                        });
                      }
                    }}
                    className="self-start lg:self-auto min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7c3aed] hover:brightness-110 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Launch 3D Website Studio</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Edge-to-Edge Live 3D Cylindrical Showcase Tunnel */}
              <div className="mt-10 w-full px-2 sm:px-4 max-w-[1600px] mx-auto">
                <Suspense
                  fallback={
                    <div className="w-full h-[500px] sm:h-[580px] rounded-[24px] border border-white/10 bg-[#05070e] flex items-center justify-center text-sm text-white/60">
                      Initializing 3D Showcase Tunnel...
                    </div>
                  }
                >
                  <Apex3DShowcaseTunnel
                    onSelectTemplate={(templateId) => {
                      playUiSound('open');
                      if (onOpen3DStudio) {
                        onOpen3DStudio(templateId);
                      } else {
                        onLaunchApp({ mode: 'coding' });
                      }
                    }}
                    onLaunchCapability={({ mode, prompt }) => {
                      playUiSound('open');
                      onLaunchApp({ mode, prompt, autoRun: true });
                    }}
                  />
                </Suspense>
              </div>

              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                {/* 4 Webild-Grade 3D Website Starter Blueprints */}
                <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {WEB_3D_TEMPLATE_SUMMARIES.map((tpl, idx) => (
                    <div
                      key={tpl.id}
                      className="rounded-2xl border border-white/10 bg-[#0a1020] overflow-hidden flex flex-col justify-between hover:border-[#2E7BFF]/70 transition-colors"
                    >
                      <div>
                        <div
                          className="h-28 p-4 flex flex-col justify-between"
                          style={{ background: tpl.previewGradient }}
                        >
                          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">
                            0{idx + 1} · {tpl.category}
                          </span>
                          <span className="font-display text-lg font-extrabold tracking-tight text-white">
                            {tpl.name}
                          </span>
                        </div>
                        <p className="p-4 text-xs text-[#A7B7D6] leading-relaxed">
                          {tpl.tagline}
                        </p>
                      </div>
                      <div className="px-4 pb-4">
                        <button
                          type="button"
                          onClick={() => {
                            playUiSound('open');
                            if (onOpen3DStudio) {
                              onOpen3DStudio(tpl.id);
                            } else {
                              onLaunchApp({ mode: 'coding', prompt: tpl.promptHint });
                            }
                          }}
                          className="w-full h-10 rounded-xl bg-white/10 hover:bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <span>Customize 3D Site</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 2: Interactive 7-Mode Capability Showcase */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36]">
              <div className="max-w-6xl mx-auto">
                <div className="max-w-2xl">
                  <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                    Specialized Intelligence
                  </div>
                  <h2
                    className="mt-2.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                    style={{ textWrap: 'balance' }}
                  >
                    Seven genuine modes engineered for how real work happens.
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                    Every mode reconfigures server-side reasoning depth, live web search grounding, and output formatting—never a cosmetic label change.
                  </p>
                </div>

                {/* Mode Tabs + Interactive Live Preview Panel */}
                <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 space-y-1.5">
                    {AI_MODES.map((m) => {
                      const Icon = MODE_VISUALS[m.id].icon;
                      const active = m.id === activeModeShowcase;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setActiveModeShowcase(m.id)}
                          className={`w-full text-left px-4 py-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                            active
                              ? 'border-[#2E7BFF] bg-white dark:bg-[#0D162C] shadow-sm'
                              : 'border-transparent hover:bg-slate-200/50 dark:hover:bg-[#0B1224]'
                          }`}
                        >
                          <Icon
                            className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${
                              active ? 'text-[#2E7BFF]' : 'text-slate-400 dark:text-[#6F82A6]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-950 dark:text-white">
                              {m.label}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5 leading-relaxed">
                              {m.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-6 sm:p-8 flex flex-col justify-between min-h-[340px]">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeModeObj.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: APEX_EASE }}
                        className="flex-1 flex flex-col justify-between"
                      >
                        <div className="space-y-5">
                          {/* Interactive 5-Layer 2.5D Optical Silicon Compute Stack */}
                          <Interactive25DModeSculpture
                            modeId={activeModeObj.id}
                            modeLabel={activeModeObj.label}
                          />

                          <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-[#17223E] pb-4">
                            <div className="flex items-center gap-2.5">
                              <activeModeMeta.icon className="w-5 h-5 text-[#2E7BFF]" />
                              <span className="font-display text-lg font-bold text-slate-950 dark:text-white">
                                {activeModeObj.label}
                              </span>
                            </div>
                            <span className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                              {activeModeMeta.deliverable}
                            </span>
                          </div>

                          <div>
                            <div className="text-xs font-medium text-slate-500 dark:text-[#7E90B0] mb-2">
                              Example workflow prompt
                            </div>
                            <p className="rounded-xl border border-slate-200/80 dark:border-[#1B2745] bg-slate-50 dark:bg-[#070D1B] p-4 text-sm text-slate-800 dark:text-[#E2EAF7] leading-relaxed">
                              “{activeModeMeta.samplePrompt}”
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs text-slate-600 dark:text-[#9AA9C6]">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                Reasoning depth
                              </div>
                              <div className="mt-0.5">
                                {activeModeObj.thinkingLevel === 'MINIMAL'
                                  ? 'Direct fast streaming'
                                  : activeModeObj.thinkingLevel === 'HIGH' || activeModeObj.thinkingLevel === 'XHIGH'
                                  ? 'Extended multi-step verification'
                                  : 'Structured balanced reasoning'}
                              </div>
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                Web grounding
                              </div>
                              <div className="mt-0.5">
                                {activeModeObj.defaultWebSearch
                                  ? 'Enabled automatically with clickable citations'
                                  : 'Optional one-click toggle inside chat'}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-8 pt-5 border-t border-slate-200/80 dark:border-[#17223E] flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
                            Runs live inside the ApexNova AI workspace
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onLaunchApp({
                                mode: activeModeObj.id,
                                prompt: activeModeMeta.samplePrompt,
                                autoRun: true,
                              })
                            }
                            className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                          >
                            <span>Try {activeModeObj.shortLabel} live</span>
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3: Asymmetric Feature Bento (Live Studio + Multimodal Research) */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white/60 dark:bg-[#070C1A]">
              <div className="max-w-6xl mx-auto space-y-16">
                {/* Feature Row 1: Direct Website & Code Studio */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <div className="lg:col-span-6">
                    <SafeFigureImage
                      src={studioBuilderImg}
                      alt="Layered smoked-glass architectural modules representing ApexNova AI live website and code creation"
                      aspectClass="aspect-[4/3]"
                      caption="Live Sandboxed Code & Web Studio"
                      specLabel="HTML5 · TS · ZIP"
                    />
                  </div>
                  <div className="lg:col-span-6 space-y-4">
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                      Live Website & Code Studio
                    </div>
                    <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                      Describe a website or app. Preview and download it immediately.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      In Coding & Builder Mode, ApexNova AI writes complete, runnable single-file web applications, browser games, and interactive tools—rendering a live desktop and mobile preview directly inside your conversation with one-click download.
                    </p>
                    <ul className="space-y-2.5 pt-2 text-sm text-slate-700 dark:text-[#C5D2E8]">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#2E7BFF] mt-0.5 shrink-0" />
                        <span>Live sandboxed preview with desktop, mobile, reload, and fullscreen controls</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#2E7BFF] mt-0.5 shrink-0" />
                        <span>One-click file downloads (.html, .ts, .py, .sql, .json) and full project ZIP export</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#2E7BFF] mt-0.5 shrink-0" />
                        <span>Conversational follow-up edits without losing state or design structure</span>
                      </li>
                    </ul>
                    <div className="pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchApp({
                            mode: 'coding',
                            prompt: MODE_VISUALS.coding.samplePrompt,
                          })
                        }
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                      >
                        <span>Open Live Builder in Workspace</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Feature Row 2: Research, Documents, Voice & Calm Planner */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <div className="lg:col-span-6 order-2 lg:order-1 space-y-4">
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                      Multimodal Workspace
                    </div>
                    <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                      Documents, datasets, images, voice, and daily focus—in one place.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      Upload PDFs, Word documents, CSV/Excel spreadsheets, or images for structured analysis and interactive charts. Speak naturally with neural speech synthesis, generate clean SVG diagrams in Visual Studio, and organize energy-aware schedules in Calm Planner.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <div className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0B1224] p-4">
                        <FileSpreadsheet className="w-4.5 h-4.5 text-[#2E7BFF]" />
                        <div className="mt-2.5 text-sm font-semibold text-slate-950 dark:text-white">
                          Document & Data Analysis
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                          Server-parsed PDF, DOCX, CSV & XLSX files with interactive Recharts visualizations.
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0B1224] p-4">
                        <Mic className="w-4.5 h-4.5 text-[#7C5CFF]" />
                        <div className="mt-2.5 text-sm font-semibold text-slate-950 dark:text-white">
                          Voice & Calm Planner
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                          Voice dictation, neural read-aloud personas, and consent-driven daily schedule planning.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-6 order-1 lg:order-2">
                    <SafeFigureImage
                      src={researchVisionImg}
                      alt="Precision optical crystal prism splitting soft electric-blue light representing ApexNova AI research and analysis"
                      aspectClass="aspect-[4/3]"
                      caption="Optical Research & Multimodal Analysis"
                      specLabel="PDF · XLSX · VOICE"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3B: Ecosystem Visual Gallery — Multiplayer Voice, Community Hub & Secure UPI/Web3 Vault */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36]">
              <div className="max-w-6xl mx-auto space-y-12">
                <MotionFadeIn className="max-w-2xl">
                  <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                    Platform Ecosystem
                  </div>
                  <h2
                    className="mt-2.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                    style={{ textWrap: 'balance' }}
                  >
                    Live multiplayer servers, all 14 Google Workspace apps, and Lyria 3 AI songs.
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                    ApexNova AI extends far beyond solo chat—connecting live friend rooms with @apex co-hosting, all 14 Google Workspace apps (Drive, Gmail, Sheets, Docs, Calendar, Meet &amp; more), full-song Google Lyria 3 music generation, sandboxed plugins, and verified Google Play Billing.
                  </p>
                </MotionFadeIn>

                {/* Featured 16:9 Live Voice & Multiplayer Server Showcase */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-7">
                    <SafeFigureImage
                      src={voiceMultiplayerImg}
                      alt="Acoustic cobalt-glass studio architecture representing ApexNova AI real-time voice conversations and multiplayer chat servers"
                      aspectClass="aspect-[16/9]"
                    />
                  </div>
                  <MotionFadeIn delay={0.08} className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] uppercase tracking-[0.16em]">
                      <Users className="w-4 h-4" />
                      <span>Multiplayer Servers &amp; Live Voice</span>
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                      Invite friends into private AI servers or talk live in real time.
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      Spin up invite-only group servers backed by PostgreSQL &amp; WebSockets, summon <strong className="text-slate-900 dark:text-white">@apex</strong> inside any room, share favorite prompts to the Community Showcase, and follow official ApexNova AI Announcements.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                      WebSocket Real-Time Rooms · Natural Neural Voice · Public Prompt Showcase · Pioneer Rewards
                    </p>
                  </MotionFadeIn>
                </div>

                {/* Two 4:3 Editorial Pillars: Plugins Ecosystem + Crypto & 2FA Security Vault */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <MotionFadeIn className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-5 sm:p-6 flex flex-col gap-5">
                    <SafeFigureImage
                      src={pluginsEcosystemImg}
                      alt="Precision isometric anodized titanium and smoked-glass modular blocks representing APEXNOVA Community Plugins and Custom Assistants"
                      aspectClass="aspect-[4/3]"
                    />
                    <div className="space-y-2.5">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] uppercase tracking-[0.16em]">
                        <Puzzle className="w-4 h-4" />
                        <span>Community Plugins &amp; Assistant Studio</span>
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                        Build, review, and invoke sandboxed tools &amp; custom AI assistants.
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                        Every community plugin runs inside a strict permission sandbox with encrypted AES-256-GCM credentials, owner review queues, user ratings, and versioned APIs—never exposing private keys or host files.
                      </p>
                    </div>
                  </MotionFadeIn>

                  <MotionFadeIn delay={0.08} className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-5 sm:p-6 flex flex-col gap-5">
                    <SafeFigureImage
                      src={cryptoSecurityImg}
                      alt="Precision milled titanium and smoked-glass security vault representing APEXNOVA 2FA auto-logout, Google Play Billing verification, and RAM-only Google Workspace OAuth security"
                      aspectClass="aspect-[4/3]"
                    />
                    <div className="space-y-2.5">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] uppercase tracking-[0.16em]">
                        <Wallet className="w-4 h-4" />
                        <span>Google Play Billing · 14 Workspace Apps · 2FA Vault</span>
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                        Verified Google Play Billing, RAM-only Workspace OAuth &amp; instant 2FA protection.
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                        Every subscription is billed securely via Google Play Billing with server-side receipt verification, alongside encrypted API key vaults, offline PBKDF2 security, and Sovereign Max commercial rights for Lyria 3 AI songs.
                      </p>
                    </div>
                  </MotionFadeIn>
                </div>
              </div>
            </section>

            {/* Section 3C: Interactive APEXNOVA Arcade Playground (Playable Games Right on the Website) */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white/60 dark:bg-[#070C1A]">
              <div className="max-w-6xl mx-auto space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <MotionFadeIn className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] uppercase tracking-[0.16em]">
                      <Gamepad2 className="w-4 h-4" />
                      <span>Interactive Arcade &amp; GameForge</span>
                    </div>
                    <h2
                      className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      Play three built-in browser games right here—or forge your own with AI.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      Test your reflexes in <strong>Orbit Blaster</strong>, challenge your recall in <strong>Neural Memory</strong>, or chase the 2048 tile in <strong>Quantum 2048</strong>. Inside the workspace, GameForge generates complete playable HTML5 games from a single prompt.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchApp({
                          mode: 'coding',
                          prompt:
                            'Build a smooth 60fps single-file HTML5 neon arcade game with keyboard and touch controls, particle explosions, and high-score tracking.',
                        })
                      }
                      className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <span>Create a Custom Game in GameForge</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  </MotionFadeIn>

                  <div className="lg:col-span-7">
                    <SafeFigureImage
                      src={arcadeShowcaseImg}
                      alt="Precision CNC-milled matte obsidian game engine workstation and faceted optical polyhedron on dark brushed basalt"
                      aspectClass="aspect-[16/9]"
                      caption="GameForge Studio & Built-In Arcade"
                      specLabel="60FPS HTML5 ENGINE"
                    />
                  </div>
                </div>

                {/* Live Playable 3-Game Arcade Suite */}
                <MotionFadeIn>
                  <WebsiteMiniGames />
                </MotionFadeIn>
              </div>
            </section>

            {/* Section 3D: Multi-Platform Delivery & Architecture */}
            <section className="py-16 sm:py-20 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36]">
              <div className="max-w-6xl mx-auto">
                <MotionFadeIn className="max-w-2xl">
                  <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                    Engineered Everywhere
                  </div>
                  <h2
                    className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                    style={{ textWrap: 'balance' }}
                  >
                    One responsive core across Web, Mobile, Desktop, and Cloud SQL.
                  </h2>
                </MotionFadeIn>

                <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(
                    [
                      {
                        kind: 'pwa' as HardwareSpriteKind,
                        title: 'Web & Installable PWA',
                        detail: 'Instant browser access with offline caching, adaptive dark/light themes, and smooth keyboard shortcuts.',
                      },
                      {
                        kind: 'mobile' as HardwareSpriteKind,
                        title: 'Android & iOS Ready',
                        detail: 'Mobile-first touch layouts, safe-area framing, Capacitor native packaging, and voice-first dictation.',
                      },
                      {
                        kind: 'silicon' as HardwareSpriteKind,
                        title: 'Multi-Engine Routing',
                        detail: 'Ultra-fast streaming responses, extended reasoning modes, live Google Search & Maps grounding.',
                      },
                      {
                        kind: 'vault' as HardwareSpriteKind,
                        title: 'Google Play & Cloud Ledger',
                        detail: 'Verified Google Play Billing entitlements, multiplayer servers, Creator Studio moderation, and encrypted API vaults.',
                      },
                    ]
                  ).map((card, idx) => (
                    <MotionFadeIn key={card.title} delay={idx * 0.05} className="h-full">
                      <Hardware25DSpriteCard
                        kind={card.kind}
                        title={card.title}
                        detail={card.detail}
                      />
                    </MotionFadeIn>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 3E: APEXNOVA Creator Channels & Publishing Studio (YouTube + Arcade + Prompts Hub) */}
            <section className="relative overflow-hidden py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-gradient-to-b from-fuchsia-500/[0.05] via-transparent to-cyan-500/[0.05]">
              <div className="max-w-6xl mx-auto space-y-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <MotionFadeIn className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase text-fuchsia-600 dark:text-fuchsia-400">
                      <Tv className="w-4 h-4" />
                      <span>Creator Channels &amp; Publishing Hub</span>
                    </div>
                    <h2
                      className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      Create infinite channels. Publish videos, games, art &amp; prompts to the world.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      Just like YouTube meets an interactive AI showcase—upload videos edited <em>anywhere</em> (even completely outside APEXNOVA) with full descriptions, tags, thumbnails, and clickable <strong>End Screens</strong>. Launch playable HTML5 games, high-res visuals, and curated prompts, follow our official <strong className="text-slate-900 dark:text-white">@apexnovacreator</strong> channel, and share direct links to grow views, likes, comments, and followers.
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      {[
                        { icon: InfinityIcon, color: 'text-fuchsia-500', label: 'Infinite Channels', sub: 'Unlimited brands on 1 account' },
                        { icon: Video, color: 'text-cyan-500', label: 'External Uploads', sub: 'Videos, thumbnails & end screens' },
                        { icon: Heart, color: 'text-rose-500', label: 'Live Engagement', sub: 'Real views, likes, comments & subs' },
                        { icon: Share2, color: 'text-violet-500', label: 'Direct Share Links', sub: 'Instant ?watch= & ?channel= URLs' },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-xl border border-slate-200/80 dark:border-[#1E2B4A] bg-white/90 dark:bg-[#0A1122] p-3"
                        >
                          <stat.icon className={`w-4 h-4 ${stat.color}`} />
                          <div className="mt-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            {stat.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                            {stat.sub}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('open');
                          if (onOpenCreatorHub) onOpenCreatorHub();
                          else onLaunchApp();
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-fuchsia-600 via-violet-600 to-[#2E7BFF] hover:brightness-110 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all shadow-md shadow-fuchsia-500/20"
                      >
                        <Tv className="w-4 h-4" />
                        <span>Launch Creator Channels Hub</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </MotionFadeIn>

                  <div className="lg:col-span-7">
                    <SafeFigureImage
                      src={creatorChannelsImg}
                      alt="Photorealistic minimalist anodized aluminum and dark acoustic timber creator mastering studio with triple frameless OLED displays"
                      aspectClass="aspect-[16/9]"
                      caption="ApexNova Creator Mastering Suite"
                      specLabel="CHANNELS · VIDEO · GAMES"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3F: Multiplayer Social Servers + Live Voice & Video Calls (Instagram/Discord Style) */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white/70 dark:bg-[#070C1A]">
              <div className="max-w-6xl mx-auto">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <div className="lg:col-span-7 order-2 lg:order-1">
                    <SafeFigureImage
                      src={socialCallsImg}
                      alt="Photorealistic architectural spatial-audio acoustic studio lounge with machined titanium speakers and fluted smoked glass partitions"
                      aspectClass="aspect-[16/9]"
                      caption="Spatial Voice & Video Rooms"
                      specLabel="WEBRTC · @APEX CO-HOST"
                    />
                  </div>
                  <MotionFadeIn delay={0.06} className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase text-emerald-600 dark:text-emerald-400">
                      <Radio className="w-4 h-4" />
                      <span>Multiplayer Social Servers &amp; Calls</span>
                    </div>
                    <h2
                      className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      Hang out, voice &amp; video call, send videos—summon AI only when you want.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      Chat with friends, study partners, or gaming squads inside real-time invite-only servers. Start live <strong>WebRTC Voice &amp; Video Calls</strong>, upload videos, images, and files right into the feed, receive instant notifications, and call in <strong className="text-slate-900 dark:text-white">@apex</strong> only when your group wants an AI boost.
                    </p>
                    <ul className="space-y-2 text-sm text-slate-700 dark:text-[#C5D2E8]">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        <span>Live peer-to-peer Voice &amp; Video calling with camera/mic controls &amp; incoming ring alerts</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        <span>Share videos, photos, audio &amp; files inline just like Instagram or Discord</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        <span>Invite 2 friends who stay active for 20+ minutes &amp; rate 5★ to unlock Free Pioneer Rewards</span>
                      </li>
                    </ul>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('open');
                          if (onOpenMultiplayerHub) onOpenMultiplayerHub('servers');
                          else onLaunchApp();
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 hover:brightness-110 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all shadow-md shadow-emerald-500/20"
                      >
                        <Users className="w-4 h-4" />
                        <span>Open Multiplayer Servers &amp; Calls</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </MotionFadeIn>
                </div>
              </div>
            </section>
            {/* Section 3F-2: WhatsApp & Instagram Social Suite — Unique @Usernames, Camera Snap, Stickers, Trusted Friends & 1-Click Translation */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-indigo-400/20 bg-gradient-to-br from-[#2E7BFF]/[0.09] via-[#6D4AFF]/[0.08] to-[#9333EA]/[0.11]">
              <div className="max-w-6xl mx-auto">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <MotionFadeIn className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] bg-clip-text text-transparent">
                      <AtSign className="w-4 h-4 text-[#6D4AFF]" />
                      <span>Social Messenger · Unique @Usernames</span>
                    </div>
                    <h2
                      className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      Every WhatsApp &amp; Instagram superpower—fused into electric blue-purple AI.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#B4C4E6] leading-relaxed">
                      Claim your one-of-a-kind <strong className="text-slate-900 dark:text-white">@username</strong> (like <strong className="text-indigo-500 dark:text-indigo-300">@apexnovacreator</strong>) on login, search friends by handle or main name, and launch private 1-on-1 Direct Chats, Voice Calls, or Video Calls—complete with live <strong className="text-slate-900 dark:text-white">Camera Snap</strong> photos, animated GIFs, custom stickers, slang packs, Trusted Friends stories, and 1-click message translation.
                    </p>
                    <ul className="space-y-2 text-sm text-slate-700 dark:text-[#CBD6F2]">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#6D4AFF] mt-0.5 shrink-0" />
                        <span>Search by @username or display name to start separate 1-on-1 Chats, Voice Calls &amp; Video Calls</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#6D4AFF] mt-0.5 shrink-0" />
                        <span>Click live photos with filters right from AI Chat or Friend Chats—plus Emojis, Slang, GIFs &amp; Custom Sticker Maker</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#6D4AFF] mt-0.5 shrink-0" />
                        <span>Add Friends &amp; Trusted Friends, share 24h Trusted-Only Stories, react live (❤️ 😂 🔥), @mention, reply, copy &amp; translate into 8+ languages</span>
                      </li>
                    </ul>
                    <div className="pt-2 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('open');
                          if (onOpenMultiplayerHub) onOpenMultiplayerHub('friends');
                          else onLaunchApp();
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all shadow-[0_8px_28px_rgba(109,74,255,0.4)]"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Open Friends, Stories &amp; Direct Calls</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </MotionFadeIn>

                  <div className="lg:col-span-7">
                    <SafeFigureImage
                      src={socialMessengerImg}
                      alt="Photorealistic matte-black titanium smartphone and faceted optical camera lens resting on dark honed stone"
                      aspectClass="aspect-[16/9]"
                      caption="Direct @Username Messenger & Camera Snap"
                      specLabel="1-ON-1 CALLS · STORIES"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3G: True Offline Edge AI Engine */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-gradient-to-b from-amber-500/[0.04] via-transparent to-indigo-500/[0.05]">
              <div className="max-w-6xl mx-auto">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <MotionFadeIn className="lg:col-span-6 space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase text-amber-600 dark:text-amber-400">
                      <WifiOff className="w-4 h-4" />
                      <span>True Offline Edge Intelligence</span>
                    </div>
                    <h2
                      className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      No Wi-Fi? No problem. APEXNOVA keeps thinking right on your device.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      Other AI apps show a blank error screen the second you step onto a flight or lose signal. APEXNOVA switches seamlessly into our local <strong>Offline Edge AI Engine</strong>—delivering instant answers, coding blueprints, scientific math, unit conversions, writing tools, cached conversation recall, and playable Arcade games with zero internet.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      {[
                        { title: 'Scientific Math & % Solver', desc: 'Safe local parser for equations, powers, roots, trig & discounts.' },
                        { title: 'Instant Unit Conversions', desc: 'Length, mass, temperature, speed & GB/MB/TB data sizes.' },
                        { title: 'Code & Study Blueprints', desc: 'Offline React, Python, SQL, Big-O, science formulas & templates.' },
                        { title: 'Local Memory & Chat Recall', desc: 'Search cached threads, saved memories & play 3 offline games.' },
                      ].map((item) => (
                        <div
                          key={item.title}
                          className="rounded-xl border border-amber-500/25 bg-white dark:bg-[#0B1224] p-3.5"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</div>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('open');
                          onLaunchApp({
                            mode: 'instant',
                            prompt: 'Calculate (25 * 4) + sqrt(144) and convert 100 km to miles',
                            autoRun: true,
                          });
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
                      >
                        <WifiOff className="w-4 h-4" />
                        <span>Try Offline-Ready Workspace</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </MotionFadeIn>
                  <div className="lg:col-span-6">
                    <SafeFigureImage
                      src={offlineEngineImg}
                      alt="Photorealistic macro photograph of an exposed lithographed silicon neural processor wafer inside a brushed titanium and sapphire heatsink"
                      aspectClass="aspect-[4/3]"
                      caption="On-Device Offline Edge Processor"
                      specLabel="ZERO-WI-FI COMPUTE"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 3H: Innovations Comparison Matrix — What APEXNOVA Has That Ordinary AIs Don't */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white/70 dark:bg-[#070C1A]">
              <div className="max-w-6xl mx-auto space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-5">
                    <SafeFigureImage
                      src={innovationsAtelierImg}
                      alt="Prismatic colourful architectural studio gallery celebrating ApexNova AI breakthrough innovations"
                      aspectClass="aspect-[4/3]"
                    />
                  </div>
                  <MotionFadeIn className="lg:col-span-7 space-y-4">
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase bg-gradient-to-r from-[#2E7BFF] via-violet-500 to-fuchsia-500 bg-clip-text text-transparent">
                      Why Creators &amp; Teams Switch to APEXNOVA
                    </div>
                    <h2
                      className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      Breakthrough innovations you won’t find in ordinary AI chatbots.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      We built ApexNova AI from the ground up to combine frontier AI intelligence with real social multiplayer, an open creator economy, offline resilience, and joyful polish.
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1122] overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200/80 dark:border-[#17223E] bg-slate-50 dark:bg-[#0D1529]">
                            <th className="py-3 px-4 font-semibold text-slate-700 dark:text-[#CBD6EC]">Innovation</th>
                            <th className="py-3 px-3 font-bold text-[#1D64E8] dark:text-[#7EB0FF]">ApexNova AI</th>
                            <th className="py-3 px-3 font-medium text-slate-400 dark:text-[#6E82A6]">Typical AI Apps</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60 dark:divide-[#151F38]">
                          {[
                            ['Infinite Creator Channels (Videos, Games, End Screens)', 'Built-In & Free', 'Not Available'],
                            ['Multiplayer Servers + Live Voice & Video Calls', 'WebRTC + Optional @apex', 'Solo Chat Only'],
                            ['True Offline Edge AI Assistant', 'Works Without Wi-Fi', 'Error Screen Offline'],
                            ['Smart MB / GB Large File Attachments', 'Zero-Lag Client Slicing', 'Strict Tiny Limits'],
                            ['1-Click Header Copy Share Link + Smart Suggestions', 'Always Included', 'Limited / Paid'],
                            ['Built-In 3-Game Arcade + GameForge + UI Sound Controls', 'Included + Mute Toggle', 'Not Available'],
                          ].map(([feat, apex, other]) => (
                            <tr key={feat} className="hover:bg-slate-50/60 dark:hover:bg-[#0E172E]/60">
                              <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{feat}</td>
                              <td className="py-2.5 px-3 font-semibold text-emerald-600 dark:text-emerald-400">
                                {apex}
                              </td>
                              <td className="py-2.5 px-3 text-slate-400 dark:text-[#6E82A6]">{other}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </MotionFadeIn>
                </div>
              </div>
            </section>

            {/* Section 3I: Official Copy-Paste Launch Announcement + Animated FAQ Accordion */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36]">
              <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Ready-to-Share Persuasive Launch Announcement Card */}
                <MotionFadeIn className="lg:col-span-5 rounded-3xl border border-fuchsia-500/30 bg-gradient-to-br from-[#2E7BFF]/10 via-violet-500/10 to-fuchsia-500/10 dark:from-[#0E1935] dark:via-[#141436] dark:to-[#1F1032] p-6 sm:p-7 space-y-4">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-fuchsia-600 dark:text-fuchsia-300">
                    <Megaphone className="w-4 h-4" />
                    <span>Official Release Announcement</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                    Share ApexNova AI anywhere in one click.
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B9C6DF] leading-relaxed">
                    Copy our ready-to-post launch announcement highlighting Creator Channels, Multiplayer Video Calls, Offline Edge AI, and 7 AI Modes—perfect for WhatsApp, Discord, Instagram, or YouTube.
                  </p>
                  <div className="rounded-2xl border border-slate-200/80 dark:border-[#243459] bg-white/85 dark:bg-[#070D1B]/90 p-4 max-h-56 overflow-y-auto text-xs text-slate-700 dark:text-[#D5E1F6] whitespace-pre-wrap leading-relaxed font-sans">
                    {WEBSITE_LAUNCH_ANNOUNCEMENT}
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(WEBSITE_LAUNCH_ANNOUNCEMENT);
                        if (ok) {
                          setCopiedLaunchPitch(true);
                          playUiSound('copy');
                          window.setTimeout(() => setCopiedLaunchPitch(false), 2400);
                        }
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-fuchsia-600 hover:brightness-110 text-white text-xs font-semibold inline-flex items-center gap-2 transition-all"
                    >
                      {copiedLaunchPitch ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedLaunchPitch ? 'Copied Announcement!' : 'Copy Launch Announcement'}</span>
                    </button>
                    {onOpenMultiplayerHub && (
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('open');
                          onOpenMultiplayerHub('announcements');
                        }}
                        className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B3E68] bg-white/80 dark:bg-[#0D1529] hover:border-[#2E7BFF] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span>Open Announcements Feed</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </MotionFadeIn>

                {/* Interactive Animated FAQ Accordion */}
                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                      Everything You Need to Know
                    </div>
                    <h3 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
                      Frequently Asked Questions
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {WEBSITE_FAQ_ITEMS.map((item, idx) => {
                      const isOpen = openFaqIdx === idx;
                      return (
                        <div
                          key={item.q}
                          className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              playUiSound('click');
                              setOpenFaqIdx(isOpen ? null : idx);
                            }}
                            className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-[#0F1933]/60 transition-colors"
                            aria-expanded={isOpen}
                          >
                            <span className="text-sm font-semibold text-slate-950 dark:text-white">
                              {item.q}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-[#2E7BFF] shrink-0 transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          <AnimatePresence initial={false}>
                            {isOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.22, ease: APEX_EASE }}
                                className="overflow-hidden"
                              >
                                <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed border-t border-slate-100 dark:border-[#15203B] pt-3">
                                  {item.a}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: About APEXNOVA Vision & Honest Architecture */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36]">
              <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-6 space-y-4">
                  <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                    About {BRAND_CONFIG.parentBrand}
                  </div>
                  <h2
                    className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    “{BRAND_CONFIG.vision}”
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                    We believe extraordinary AI tools should be transparent, fast, and respectful of user control. ApexNova AI routes every request through secure server-side architecture, displays real reasoning progress instead of fake animations, and lets you inspect or delete your saved memory at any moment.
                  </p>
                  <div className="pt-2">
                    <a
                      href="/about"
                      onClick={(e) => handleNavClick(e, '/about')}
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                    >
                      <span>Read our vision & architecture principles</span>
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      icon: ShieldCheck,
                      title: 'Server-Side Security',
                      desc: 'API keys stay strictly on the server with rate limiting, input validation, and clean error handling.',
                    },
                    {
                      icon: Layers,
                      title: 'Modular Model Gateway',
                      desc: 'Supports active models today and optional external provider connections without rebuilding the app.',
                    },
                    {
                      icon: Brain,
                      title: 'User-Controlled Memory',
                      desc: 'View, add, edit, or clear every stored preference—with sensitive credentials excluded automatically.',
                    },
                    {
                      icon: Calendar,
                      title: 'Instant Guest or Cloud Sync',
                      desc: 'Start immediately in your browser, or sign in with Google to sync conversations, projects, and plans.',
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-5"
                    >
                      <item.icon className="w-5 h-5 text-[#2E7BFF]" />
                      <h3 className="mt-3 text-sm font-semibold text-slate-950 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-[#8E9FBE] leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 5: Plans, Regional Pricing, 30-Day Free Trial & Comparison Matrix */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white/60 dark:bg-[#070C1A]">
              <div className="max-w-6xl mx-auto">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
                  <div className="max-w-2xl">
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                      Access & Memberships · {activeRegion.name} ({activeRegion.currency})
                    </div>
                    <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                      Start free today. Save {YEARLY_DISCOUNT_PERCENT}% on 12-month Yearly plans.
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C6]">
                      Prices automatically adapt to your region. Monthly plans include a {FREE_TRIAL_DAYS}-day free trial (cancel anytime). Yearly plans bill all 12 months upfront at {YEARLY_DISCOUNT_PERCENT}% off (no free trial on yearly).
                    </p>
                  </div>

                  {/* Region Selector + Monthly/Yearly (Save 14%) Switcher */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#0B1224] px-3 h-10 text-xs font-medium text-slate-700 dark:text-[#CBD6EC]">
                      <Globe className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                      <span className="sr-only">Pricing region</span>
                      <select
                        value={regionCode}
                        onChange={(e) => onChangeRegion(e.target.value as RegionalCode)}
                        className="bg-transparent focus:outline-none text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                      >
                        {REGION_LIST.map((r) => (
                          <option
                            key={r.code}
                            value={r.code}
                            className="bg-white dark:bg-[#0B1224] text-slate-900 dark:text-white"
                          >
                            {r.name} ({r.symbol} {r.currency})
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#0B1224]">
                      <button
                        type="button"
                        onClick={() => setBillingCycle('monthly')}
                        className={`px-3 h-8 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          billingCycle === 'monthly'
                            ? 'bg-slate-900 dark:bg-[#1B2B4E] text-white'
                            : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('yearly')}
                        className={`px-3 h-8 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                          billingCycle === 'yearly'
                            ? 'bg-[#2E7BFF] text-white'
                            : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        <span>Yearly (12 Months)</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            billingCycle === 'yearly'
                              ? 'bg-white/20 text-white'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          Save {YEARLY_DISCOUNT_PERCENT}%
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Localized 4-Card Plan Showcase (Free + Plus + Pro + Sovereign Max) */}
                <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      name: 'Free Workspace',
                      price: formatRegionalMoney(0, regionCode),
                      strikePrice: null as string | null,
                      cycle: 'always available',
                      subnote: 'No mandate required',
                      desc: 'Core fast engines, live website previewing, Calm Planner, and cloud-synced history.',
                      cta: 'Launch Free Workspace',
                      action: () => onLaunchApp(),
                      highlight: false,
                      badge: null as string | null,
                    },
                    ...activeCatalogSubscriptions
                      .filter(
                        (it) =>
                          it.grantTier === 'plus' ||
                          it.grantTier === 'pro' ||
                          it.grantTier === 'sovereign'
                      )
                      .slice(0, 3)
                      .map((it) => {
                        const monthlyLocal = convertShopItemPriceToRegion(it, regionCode);
                        const full12MonthsLocal = monthlyLocal * 12;
                        const yearlyLocal = computeYearlyPriceWith14Off(monthlyLocal, regionCode);
                        const shownPrice =
                          billingCycle === 'yearly'
                            ? formatRegionalMoney(yearlyLocal, regionCode)
                            : formatRegionalMoney(monthlyLocal, regionCode);
                        const subnote =
                          billingCycle === 'yearly'
                            ? `12 months upfront · Save ${YEARLY_DISCOUNT_PERCENT}% · No free trial`
                            : `${FREE_TRIAL_DAYS}-day free trial · then ${shownPrice}/mo`;
                        return {
                          name: it.name,
                          price: shownPrice,
                          strikePrice:
                            billingCycle === 'yearly'
                              ? formatRegionalMoney(full12MonthsLocal, regionCode)
                              : null,
                          cycle: billingCycle === 'yearly' ? '/ year' : '/ month',
                          subnote,
                          desc: it.description,
                          cta:
                            billingCycle === 'yearly'
                              ? `Subscribe Yearly (${YEARLY_DISCOUNT_PERCENT}% Off)`
                              : `Start ${FREE_TRIAL_DAYS}-Day Free Trial`,
                          action: () => onOpenShop('store'),
                          highlight: it.grantTier === 'plus' || it.grantTier === 'sovereign',
                          badge:
                            it.grantTier === 'sovereign'
                              ? 'Recommended · Max Power'
                              : it.grantTier === 'plus'
                              ? 'Recommended · Best Value'
                              : null,
                        };
                      }),
                  ].map((tier) => (
                    <div
                      key={tier.name}
                      className={`rounded-2xl border p-5 flex flex-col justify-between ${
                        tier.highlight
                          ? 'border-[#2E7BFF] bg-white dark:bg-[#0C162F]'
                          : 'border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                            {tier.name}
                          </h3>
                          {tier.badge && (
                            <span className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF] whitespace-nowrap">
                              {tier.badge}
                            </span>
                          )}
                        </div>
                        <div className="mt-3 flex items-baseline gap-1.5 flex-wrap">
                          <span className="font-display text-3xl font-bold text-slate-950 dark:text-white tabular-nums">
                            {tier.price}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                            {tier.cycle}
                          </span>
                          {tier.strikePrice && (
                            <span className="text-xs text-slate-400 dark:text-[#6E80A4] line-through tabular-nums">
                              {tier.strikePrice}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {tier.subnote}
                        </div>
                        <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                          {tier.desc}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={tier.action}
                        className={`mt-6 w-full min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                          tier.highlight
                            ? 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                            : 'border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-slate-900 dark:text-white'
                        }`}
                      >
                        {tier.cta}
                      </button>
                    </div>
                  ))}
                </div>

                {/* Plan Comparison Matrix */}
                <div className="mt-10 rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#17223E] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                        Compare Plans Side-by-Side
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        See exactly what unlocks across Free, Starter, Plus, Pro, Ultra, and Sovereign Max.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenShop('compare')}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline whitespace-nowrap"
                    >
                      <span>Open full Shop & Add-ons</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                      <thead>
                        <tr className="border-b border-slate-200/80 dark:border-[#17223E] bg-slate-50/70 dark:bg-[#0D1529] text-slate-600 dark:text-[#9AA9C6]">
                          <th className="py-3 px-4 font-semibold">Capability</th>
                          <th className="py-3 px-3 font-semibold">Free</th>
                          <th className="py-3 px-3 font-semibold">Starter</th>
                          <th className="py-3 px-3 font-semibold">Plus</th>
                          <th className="py-3 px-3 font-semibold">Pro</th>
                          <th className="py-3 px-3 font-semibold">Ultra</th>
                          <th className="py-3 px-3 font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
                            Sovereign Max
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-[#151F38]">
                        {PLAN_COMPARISON_ROWS.slice(0, 8).map((row) => (
                          <tr
                            key={row.feature}
                            className="hover:bg-slate-50/60 dark:hover:bg-[#0E172E]/60"
                          >
                            <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                              {row.feature}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 dark:text-[#8E9FBE]">
                              {row.values.free}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-[#A5B4CF]">
                              {row.values.starter}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-[#A5B4CF]">
                              {row.values.plus}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-[#CBD6EC]">
                              {row.values.pro}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-[#CBD6EC]">
                              {row.values.ultra}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                              {row.values.sovereign}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 6: Latest Insights Preview */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36]">
              <div className="max-w-6xl mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                      Insights & Guides
                    </div>
                    <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                      Built for clarity from day one.
                    </h2>
                  </div>
                  <a
                    href="/insights"
                    onClick={(e) => handleNavClick(e, '/insights')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline whitespace-nowrap"
                  >
                    <span>All insights</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>

                <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
                  {INSIGHT_ARTICLES.map((article) => (
                    <article
                      key={article.slug}
                      className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-6 flex flex-col justify-between"
                    >
                      <div>
                        <div className="text-xs text-slate-500 dark:text-[#7E90B0]">
                          {article.category} · {article.readTime}
                        </div>
                        <h3 className="mt-2.5 font-display text-lg font-bold text-slate-950 dark:text-white leading-snug">
                          {article.title}
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                          {article.excerpt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveArticleSlug(article.slug);
                          onNavigate('/insights');
                        }}
                        className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline self-start"
                      >
                        <span>Read guide</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* Section 7: Direct Contact & Launch CTA */}
            <section className="py-16 sm:py-24 px-4 sm:px-6 border-t border-slate-200/80 dark:border-[#141E36] bg-white/60 dark:bg-[#070C1A]">
              <div className="max-w-5xl mx-auto rounded-3xl border border-slate-200 dark:border-[#1D2B4C] bg-white dark:bg-[#0B1224] p-8 sm:p-12 text-center">
                <h2
                  className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Ready to experience ApexNova AI?
                </h2>
                <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-[#9AA9C6] max-w-xl mx-auto">
                  Launch the workspace immediately, or contact our team directly for partnerships, custom setups, and support.
                </p>

                <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onLaunchApp()}
                    className="w-full sm:w-auto min-h-[48px] px-7 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Start Using ApexNova AI</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="/contact"
                    onClick={(e) => handleNavClick(e, '/contact')}
                    className="w-full sm:w-auto min-h-[48px] px-7 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Contact Us</span>
                  </a>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-500 dark:text-[#8E9FBE]">
                  <a
                    href={BRAND_CONFIG.contact.phoneHref}
                    className="inline-flex items-center gap-1.5 hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#2E7BFF]" />
                    <span>{BRAND_CONFIG.contact.phoneDisplay}</span>
                  </a>
                  <span className="inline-flex items-center gap-1.5">
                    <a
                      href={BRAND_CONFIG.contact.emailHref}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-white hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#2E7BFF]" />
                      <span>{BRAND_CONFIG.contact.email}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('email', BRAND_CONFIG.contact.email)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-[11px] font-medium text-slate-600 dark:text-[#C5D2E8] transition-colors"
                      aria-label="Copy official APEXNOVA email"
                    >
                      {copiedKey === 'email' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= FEATURES PAGE (/features) ================= */}
        {route === '/features' && (
          <div className="pb-16 sm:pb-24">
            {/* Spatial 3D Features Hero Strip */}
            <div className="relative overflow-hidden border-b border-slate-200/80 dark:border-[#141E36] bg-[#04060e] text-white">
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 65% 75% at 78% 45%, rgba(0, 212, 255, 0.16), transparent 62%), radial-gradient(ellipse 55% 65% at 24% 80%, rgba(255, 42, 212, 0.14), transparent 60%)',
                }}
                aria-hidden="true"
              />
              <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7">
                  <div className="text-xs font-semibold tracking-[0.2em] uppercase text-[#5ce1ff]">
                    Platform Capabilities · Spatial 3D Architecture
                  </div>
                  <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
                    Built to think, research, build 3D websites, analyze, and organize.
                  </h1>
                  <p className="mt-4 text-base text-[#A8B9DA] leading-relaxed">
                    Every capability listed below is live and working inside the ApexNova AI workspace today—backed by real streaming models, Webild-grade Three.js 3D website generation, secure server-side parsing, and true offline Edge AI.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playUiSound('open');
                        onNavigate('/');
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#00d4ff] via-[#6D4AFF] to-[#ff2ad4] hover:brightness-110 text-white text-sm font-bold inline-flex items-center gap-2 transition-all"
                    >
                      <Orbit className="w-4 h-4" />
                      <span>Explore Interactive 3D Home Stage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playUiSound('open');
                        if (onOpen3DStudio) {
                          onOpen3DStudio('headphones-3d');
                        } else {
                          onLaunchApp({ mode: 'coding' });
                        }
                      }}
                      className="min-h-[44px] px-5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <Sparkles className="w-4 h-4 text-[#5ce1ff]" />
                      <span>Open 3D Website Studio</span>
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-5">
                  <div className="rounded-3xl border border-white/12 bg-[#070b17] p-4 shadow-[0_24px_70px_rgba(0,0,0,0.6)]">
                    <Suspense
                      fallback={
                        <div className="h-[280px] flex items-center justify-center text-xs text-white/60">
                          Loading 3D Mascot Preview…
                        </div>
                      }
                    >
                      <Apex3DProductStage
                        fullBleed={false}
                        posterSrc="/assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png"
                        onLaunchApp={() => onLaunchApp()}
                        onOpen3DStudio={() => {
                          if (onOpen3DStudio) onOpen3DStudio('headphones-3d');
                          else onLaunchApp({ mode: 'coding' });
                        }}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            </div>

            <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 space-y-16">
              {/* 7 Modes Grid — Dimensional Tactile Cards */}
              <div className="space-y-6">
                <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                  Seven Specialized AI Modes
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {AI_MODES.map((m) => {
                    const meta = MODE_VISUALS[m.id];
                    const Icon = meta.icon;
                    return (
                      <div
                        key={m.id}
                        className="group rounded-2xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-gradient-to-b dark:from-[#0D162E] dark:to-[#080F20] p-6 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1.5 hover:border-[#2E7BFF]/70 hover:shadow-[0_18px_45px_rgba(46,123,255,0.16)]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="w-10 h-10 rounded-xl bg-[#2E7BFF]/12 border border-[#2E7BFF]/25 flex items-center justify-center group-hover:scale-105 transition-transform">
                              <Icon className="w-5 h-5 text-[#2E7BFF]" />
                            </div>
                            <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
                              {meta.deliverable}
                            </span>
                          </div>
                          <h3 className="mt-4 font-display text-lg font-bold text-slate-950 dark:text-white">
                            {m.label}
                          </h3>
                          <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                            {m.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchApp({ mode: m.id, prompt: meta.samplePrompt, autoRun: false })
                          }
                          className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline self-start"
                        >
                          <span>Launch {m.shortLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Core Workspace Systems */}
              <div className="space-y-6 border-t border-slate-200/80 dark:border-[#141E36] pt-14">
                <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                  Workspace Systems Included
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {[
                    {
                      title: 'Webild-Grade 3D Website & Live App Studio',
                      desc: 'Generate full-bleed Three.js 3D product launches, rotatable 3D sculptures, cylindrical portfolio tunnels, and single-file HTML/CSS/JS apps with instant sandboxed preview and 1-click ZIP download.',
                    },
                    {
                      title: 'Document, Spreadsheet & Image Understanding',
                      desc: 'Upload PDFs, Word documents (.docx), CSV/Excel datasets (.csv, .xlsx), or images. The server extracts structured tables and summaries and renders interactive charts.',
                    },
                    {
                      title: 'Voice Input & Neural Read-Aloud',
                      desc: 'Dictate prompts hands-free with server transcription and listen to replies using five selectable neural voice personas.',
                    },
                    {
                      title: 'Visual Studio (Clean SVG & Diagrams)',
                      desc: 'Generate crisp, scalable architecture diagrams, flowcharts, and editorial vector graphics ready for immediate download.',
                    },
                    {
                      title: 'Calm Planner — Energy-Aware Scheduling',
                      desc: 'Plan your day around High, Medium, or Low energy levels. AI suggests realistic buffers and reschedules only when you approve.',
                    },
                    {
                      title: 'Projects, Saved Prompts & Transparent Memory',
                      desc: 'Isolate domain instructions inside Projects, reuse favorite prompts, and inspect or delete every stored memory entry at any time.',
                    },
                  ].map((feat) => (
                    <div
                      key={feat.title}
                      className="rounded-2xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-gradient-to-b dark:from-[#0C1429] dark:to-[#080E1E] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#2E7BFF]/60 hover:shadow-[0_14px_34px_rgba(46,123,255,0.14)]"
                    >
                      <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* CTA */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    Try every feature directly inside ApexNova AI
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-[#9AA9C6]">
                    No waitlist required. Start immediately in guest mode or sign in with Google for cloud sync.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onLaunchApp()}
                  className="min-h-[46px] px-6 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Start Using ApexNova AI</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= ABOUT PAGE (/about) ================= */}
        {route === '/about' && (
          <div className="py-14 sm:py-20 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto space-y-16">
              <div className="max-w-3xl">
                <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                  About {BRAND_CONFIG.parentBrand}
                </div>
                <h1
                  className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {BRAND_CONFIG.vision}
                </h1>
                <p className="mt-5 text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                  ApexNova AI is designed for people who want serious capability without clutter—bringing fast streaming answers, deeper step-by-step thinking, verified web search, runnable code creation, and everyday planning together in one calm, reliable workspace.
                </p>
              </div>

              <SafeFigureImage
                src={researchVisionImg}
                alt="Optical crystal prism representing clarity and engineering precision at APEXNOVA"
                aspectClass="aspect-[16/9]"
              />

              {/* Engineering Commitments */}
              <div className="space-y-6">
                <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                  Our Engineering Principles
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {[
                    {
                      title: 'Honest Intelligence, Zero Theater',
                      body: 'We never fabricate citations, invent fake reasoning scripts, or pretend an unconfigured model answered your prompt. Status lines reflect real server events as they happen.',
                    },
                    {
                      title: 'Modular Multi-Provider Architecture',
                      body: 'ApexNova AI uses a clean server-side model gateway so active engines run securely today and external providers (such as OpenAI via BYOK or Guest Mode) work cleanly without exposing secrets.',
                    },
                    {
                      title: 'Privacy & User Ownership',
                      body: 'Your memories are visible, editable, and deletable at any moment. Your conversations can be exported to Markdown or JSON, and private API keys never leave the server.',
                    },
                    {
                      title: 'Speed and Usability First',
                      body: 'Whether on desktop or Android Chrome, ApexNova AI is tuned for readable typography, clean light and dark themes, responsive touch targets, and immediate streaming.',
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-6"
                    >
                      <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Honest Server Provider Transparency */}
              {providers.length > 0 && (
                <div className="space-y-4 border-t border-slate-200/80 dark:border-[#141E36] pt-12">
                  <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                    Transparent Model Infrastructure
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-[#9AA9C6] max-w-2xl leading-relaxed">
                    ApexNova AI integrates genuinely accessible foundation models through secure server-side APIs rather than claiming third-party models as proprietary training. Live provider availability on this server:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    {providers.map((prov) => (
                      <div
                        key={prov.id}
                        className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-slate-950 dark:text-white">
                            {prov.name}
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              prov.configured
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-[#7E90B0]'
                            }`}
                          >
                            {prov.configured ? 'Connected' : 'Optional'}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-600 dark:text-[#8E9FBE] leading-relaxed">
                          {prov.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= INSIGHTS PAGE (/insights) ================= */}
        {route === '/insights' && (
          <div className="py-14 sm:py-20 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto">
              {selectedArticle ? (
                <article className="max-w-3xl mx-auto space-y-8">
                  <button
                    type="button"
                    onClick={() => setActiveArticleSlug(null)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Insights</span>
                  </button>

                  <header className="space-y-3 border-b border-slate-200 dark:border-[#1B2745] pb-8">
                    <div className="text-xs font-medium text-[#1D64E8] dark:text-[#68A2FF]">
                      {selectedArticle.category} · {selectedArticle.publishedDate} · {selectedArticle.readTime}
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
                      {selectedArticle.title}
                    </h1>
                    <p className="text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      {selectedArticle.excerpt}
                    </p>
                  </header>

                  <div className="space-y-8">
                    {selectedArticle.sections.map((sec) => (
                      <section key={sec.heading} className="space-y-3">
                        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                          {sec.heading}
                        </h2>
                        {sec.paragraphs.map((p, idx) => (
                          <p
                            key={idx}
                            className="text-sm sm:text-base text-slate-700 dark:text-[#C5D2E8] leading-relaxed"
                          >
                            {p}
                          </p>
                        ))}
                      </section>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-950 dark:text-white">
                        Put this guide into action
                      </div>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                        Open ApexNova AI with this workflow preloaded in the recommended mode.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchApp({
                          mode: selectedArticle.tryPrompt.mode,
                          prompt: selectedArticle.tryPrompt.prompt,
                          autoRun: true,
                        })
                      }
                      className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{selectedArticle.tryPrompt.label}</span>
                    </button>
                  </div>
                </article>
              ) : (
                <div className="space-y-12">
                  <div className="max-w-3xl">
                    <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                      Insights & Launch Guides
                    </div>
                    <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white">
                      Practical playbooks for getting the most out of ApexNova AI.
                    </h1>
                    <p className="mt-4 text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      Architecture notes, workflow guides, and product updates from the APEXNOVA team.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {INSIGHT_ARTICLES.map((article) => (
                      <article
                        key={article.slug}
                        className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-6 flex flex-col justify-between"
                      >
                        <div>
                          <div className="text-xs text-slate-500 dark:text-[#7E90B0]">
                            {article.category} · {article.publishedDate} · {article.readTime}
                          </div>
                          <h2 className="mt-3 font-display text-xl font-bold text-slate-950 dark:text-white leading-snug">
                            {article.title}
                          </h2>
                          <p className="mt-2.5 text-sm text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                            {article.excerpt}
                          </p>
                        </div>

                        <div className="mt-6 pt-4 border-t border-slate-200/80 dark:border-[#16213B] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveArticleSlug(article.slug)}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                          >
                            <span>Read article</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= CONTACT PAGE (/contact) ================= */}
        {route === '/contact' && (
          <div className="py-14 sm:py-20 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto space-y-12">
              <div className="max-w-2xl">
                <div className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1D64E8] dark:text-[#68A2FF]">
                  Contact {BRAND_CONFIG.parentBrand}
                </div>
                <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Get in touch directly.
                </h1>
                <p className="mt-3 text-base text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                  Questions about ApexNova AI, partnerships, memberships, or custom support? Send a message below or reach us directly by phone or email.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Direct Business Contact Information */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-[#2E7BFF]/35 bg-white dark:bg-[#0A1122] p-6 space-y-5 shadow-sm">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                        Official APEXNOVA Contact
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#8E9FBE]">
                        Reach our founder &amp; support team directly for help, creator partnerships, or privacy requests.
                      </p>
                    </div>

                    <div className="space-y-4">
                      {/* Official Email — Featured First */}
                      <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/[0.06] dark:bg-[#2E7BFF]/10 p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Mail className="w-4.5 h-4.5 text-[#2E7BFF] mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D64E8] dark:text-[#68A2FF]">
                                Official Support &amp; Business Email
                              </div>
                              <a
                                href={BRAND_CONFIG.contact.emailHref}
                                className="mt-0.5 block text-sm sm:text-base font-bold text-slate-950 dark:text-white hover:text-[#2E7BFF] transition-colors break-all"
                              >
                                {BRAND_CONFIG.contact.email}
                              </a>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyText('email', BRAND_CONFIG.contact.email)}
                            className="min-w-[38px] min-h-[38px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg bg-white dark:bg-[#0D162C] border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-medium text-slate-700 dark:text-white shrink-0"
                            aria-label="Copy email address"
                            title="Copy email address"
                          >
                            {copiedKey === 'email' ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <a
                          href={buildDirectMailtoUrl(
                            contactSubject.trim() || 'Hello ApexNova AI Team',
                            contactMessage.trim()
                          )}
                          className="w-full min-h-[42px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <Mail className="w-4 h-4" />
                          <span>Email {BRAND_CONFIG.contact.email} Directly</span>
                          <ArrowUpRight className="w-4 h-4" />
                        </a>
                      </div>

                      {/* Phone */}
                      <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-[#17223E]">
                        <div className="flex items-start gap-3 min-w-0">
                          <Phone className="w-4.5 h-4.5 text-[#2E7BFF] mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-500 dark:text-[#7E90B0]">
                              Phone
                            </div>
                            <a
                              href={BRAND_CONFIG.contact.phoneHref}
                              className="mt-0.5 block text-sm sm:text-base font-semibold text-slate-950 dark:text-white hover:text-[#2E7BFF] transition-colors tabular-nums"
                            >
                              {BRAND_CONFIG.contact.phoneDisplay}
                            </a>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyText('phone', BRAND_CONFIG.contact.phoneDisplay)}
                          className="min-w-[38px] min-h-[38px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-600 dark:text-[#C5D2E8] hover:text-slate-900 dark:hover:text-white hover:border-[#2E7BFF]"
                          aria-label="Copy phone number"
                          title="Copy phone number"
                        >
                          {copiedKey === 'phone' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                        {BRAND_CONFIG.contact.responseSla}. Inquiries submitted via this page or sent to{' '}
                        <span className="font-semibold text-slate-800 dark:text-white">
                          {BRAND_CONFIG.contact.email}
                        </span>{' '}
                        are reviewed directly by the APEXNOVA team.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Validated + Spam-Protected Contact Form */}
                <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1122] p-6 sm:p-8">
                  {contactConfirmation ? (
                    <div className="py-6 text-center space-y-4">
                      <CheckCircle2 className="w-11 h-11 text-emerald-500 mx-auto" />
                      <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                        Message received
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-[#9AA9C6] max-w-md mx-auto leading-relaxed">
                        Thank you for reaching out to {BRAND_CONFIG.productName}. Your inquiry has been recorded under reference{' '}
                        <span className="font-mono font-semibold text-slate-950 dark:text-white">
                          {contactConfirmation.id}
                        </span>
                        . Our team ({BRAND_CONFIG.contact.email}) will reply shortly.
                      </p>
                      <button
                        type="button"
                        onClick={() => setContactConfirmation(null)}
                        className="min-h-[42px] px-5 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-sm font-medium text-slate-900 dark:text-white transition-colors"
                      >
                        Send another message
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitContact} className="space-y-4" noValidate>
                      <div className="space-y-2">
                        <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                          Send a Message
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            'General Support',
                            'Bug Report',
                            'Creator Partnership',
                            'Plans & Billing',
                            'Privacy / Data Deletion',
                          ].map((topic) => {
                            const selected = contactSubject === topic;
                            return (
                              <button
                                key={topic}
                                type="button"
                                onClick={() => {
                                  playUiSound('click');
                                  setContactSubject(topic);
                                  setContactError(null);
                                }}
                                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                                  selected
                                    ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                                    : 'border-slate-200 dark:border-[#223257] bg-slate-50 dark:bg-[#0D1529] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]'
                                }`}
                              >
                                {topic}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Hidden spam honeypot field */}
                      <div className="hidden" aria-hidden="true">
                        <label htmlFor="contact-website">Website</label>
                        <input
                          id="contact-website"
                          type="text"
                          tabIndex={-1}
                          autoComplete="off"
                          value={contactHoneypot}
                          onChange={(e) => setContactHoneypot(e.target.value)}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="contact-name"
                            className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C6]"
                          >
                            Name *
                          </label>
                          <input
                            id="contact-name"
                            type="text"
                            required
                            maxLength={100}
                            value={contactName}
                            onChange={(e) => setContactName(e.target.value)}
                            placeholder="Your full name"
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="contact-email"
                            className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C6]"
                          >
                            Email *
                          </label>
                          <input
                            id="contact-email"
                            type="email"
                            required
                            maxLength={200}
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-subject"
                          className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C6]"
                        >
                          Subject *
                        </label>
                        <input
                          id="contact-subject"
                          type="text"
                          required
                          maxLength={160}
                          value={contactSubject}
                          onChange={(e) => setContactSubject(e.target.value)}
                          placeholder="How can we help?"
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-message"
                          className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C6]"
                        >
                          Message *
                        </label>
                        <textarea
                          id="contact-message"
                          required
                          rows={5}
                          maxLength={4000}
                          value={contactMessage}
                          onChange={(e) => setContactMessage(e.target.value)}
                          placeholder="Share details about your question, project, or partnership inquiry..."
                          className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#2E7BFF] resize-y"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-[#8E9FBE] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={contactAgreed}
                          onChange={(e) => setContactAgreed(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 dark:border-[#2A3B63] accent-[#2E7BFF]"
                        />
                        <span>
                          I agree that APEXNOVA may use the contact details submitted above solely to respond to my inquiry in accordance with the{' '}
                          <a
                            href="/privacy"
                            onClick={(e) => handleNavClick(e, '/privacy')}
                            className="text-[#1D64E8] dark:text-[#68A2FF] underline"
                          >
                            Privacy Policy
                          </a>
                          .
                        </span>
                      </label>

                      {contactError && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300 space-y-2.5">
                          <div>{contactError}</div>
                          {contactMailtoFallback && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <a
                                href={contactMailtoFallback}
                                className="min-h-[36px] px-3.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold inline-flex items-center gap-1.5"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>Open Email to {BRAND_CONFIG.contact.email}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(
                                    'draft',
                                    `To: ${BRAND_CONFIG.contact.email}\nSubject: ${contactSubject.trim()}\nFrom: ${contactName.trim()} (${contactEmail.trim()})\n\n${contactMessage.trim()}`
                                  )
                                }
                                className="min-h-[36px] px-3.5 rounded-lg border border-slate-300 dark:border-[#2C3F69] bg-white dark:bg-[#0B1326] text-slate-800 dark:text-white font-semibold inline-flex items-center gap-1.5"
                              >
                                {copiedKey === 'draft' ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                    <span>Copied Draft</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy Message Draft</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="submit"
                          disabled={contactSubmitting}
                          className="w-full sm:w-auto min-h-[46px] px-7 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          {contactSubmitting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Sending message...</span>
                            </>
                          ) : (
                            <>
                              <span>Send Message</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                        <a
                          href={buildDirectMailtoUrl(
                            contactSubject.trim() || 'ApexNova AI Support Inquiry',
                            contactMessage.trim()
                          )}
                          className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-slate-800 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <Mail className="w-4 h-4 text-[#2E7BFF]" />
                          <span>Send via Email App</span>
                        </a>
                      </div>
                    </form>
                  )}
                </div>
              </div>

              {/* Owner-Only Live Contact Inquiry Inbox */}
              {isOwnerAdmin && (
                <div className="rounded-2xl border border-[#2E7BFF]/40 bg-white dark:bg-[#0A1226] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                        Owner Contact Inquiry Inbox ({ownerInquiries.length})
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        Private to verified owner account ({BRAND_CONFIG.contact.email})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadOwnerInquiries()}
                      disabled={inquiriesLoading}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${inquiriesLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {inquiriesError && (
                    <div className="text-xs text-red-500">{inquiriesError}</div>
                  )}

                  {ownerInquiries.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#7E90B0] py-4">
                      No website contact inquiries yet. Submissions from the form above will appear here immediately.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {ownerInquiries.map((inq) => (
                        <div
                          key={inq.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-slate-50 dark:bg-[#0E162B] p-4 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-slate-950 dark:text-white">
                              {inq.subject}{' '}
                              <span className="font-mono text-xs font-normal text-slate-400">
                                · {inq.id}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={inq.status}
                                onChange={(e) =>
                                  void handleUpdateInquiryStatus(
                                    inq.id,
                                    e.target.value as 'new' | 'read' | 'replied'
                                  )
                                }
                                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
                              >
                                <option value="new">New</option>
                                <option value="read">Read</option>
                                <option value="replied">Replied</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => void handleDeleteInquiry(inq.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                                aria-label="Delete inquiry"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                            From {inq.name} ({inq.email}) · {new Date(inq.createdAt).toLocaleString()}
                          </div>
                          <p className="text-sm text-slate-700 dark:text-[#D9E3F5] whitespace-pre-wrap">
                            {inq.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= PRIVACY POLICY (/privacy) ================= */}
        {route === '/privacy' && (
          <PrivacyPolicyView
            onNavigate={onNavigate}
            onLaunchApp={() => onLaunchApp()}
          />
        )}

        {/* ================= TERMS OF SERVICE (/terms) ================= */}
        {route === '/terms' && (
          <TermsOfServiceView
            onNavigate={onNavigate}
            onLaunchApp={() => onLaunchApp()}
          />
        )}
        </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Commercial Footer */}
      <footer className="border-t border-slate-200/80 dark:border-[#141E36] bg-white dark:bg-[#050914]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-4 space-y-3">
            <a
              href="/"
              onClick={(e) => handleNavClick(e, '/')}
              className="inline-flex items-center gap-2.5"
            >
              <ApexLogo size={26} />
              <span className="font-display font-bold text-sm tracking-tight text-slate-950 dark:text-white">
                {BRAND_CONFIG.productName}
              </span>
            </a>
            <p className="text-xs text-slate-500 dark:text-[#7E90B0] leading-relaxed max-w-xs">
              {BRAND_CONFIG.tagline} {BRAND_CONFIG.vision}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Platform
            </div>
            <ul className="space-y-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <li>
                <button
                  type="button"
                  onClick={() => onLaunchApp()}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Open AI Workspace
                </button>
              </li>
              <li>
                <a
                  href="/features"
                  onClick={(e) => handleNavClick(e, '/features')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Features & AI Modes
                </a>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleNavClick(e, '/about')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  About APEXNOVA
                </a>
              </li>
              <li>
                <a
                  href="/insights"
                  onClick={(e) => handleNavClick(e, '/insights')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Insights & Guides
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Legal
            </div>
            <ul className="space-y-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <li>
                <a
                  href="/privacy"
                  onClick={(e) => handleNavClick(e, '/privacy')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => handleNavClick(e, '/terms')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Terms of Service
                </a>
              </li>
              <li>
                <a
                  href="/delete-account"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Account &amp; Data Deletion
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenShop('store')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Plans &amp; Shop
                </button>
              </li>
              {onOpenHelpCenter && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenHelpCenter}
                    className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                  >
                    Help Center &amp; Docs
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Direct Contact
            </div>
            <ul className="space-y-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <li>
                <a
                  href={BRAND_CONFIG.contact.phoneHref}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  {BRAND_CONFIG.contact.phoneDisplay}
                </a>
              </li>
              <li>
                <a
                  href={BRAND_CONFIG.contact.emailHref}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF] break-all"
                >
                  {BRAND_CONFIG.contact.email}
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleNavClick(e, '/contact')}
                  className="hover:text-[#1D64E8] dark:hover:text-[#68A2FF]"
                >
                  Contact Form
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-200/80 dark:border-[#141E36]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-[#6E80A3]">
            <span>{BRAND_CONFIG.copyright}</span>
            <span>{BRAND_CONFIG.productName} · {BRAND_CONFIG.tagline}</span>
          </div>
        </div>
      </footer>

      {/* Effortless Scroll-to-Top & Return-to-AI Floating Actions with Entry/Exit Animation */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: APEX_EASE }}
            className="fixed bottom-5 right-4 sm:right-6 z-40 flex items-center gap-2 pb-safe"
          >
            <button
              type="button"
              onClick={() => onLaunchApp()}
              className="h-11 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-blue-950/30 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{hasVisitedApp ? 'Back to AI' : 'Open AI'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Scroll to top"
              title="Scroll back to top"
              className="w-11 h-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-white/95 dark:bg-[#0D162C]/95 backdrop-blur-md text-slate-800 dark:text-white hover:border-[#2E7BFF] inline-flex items-center justify-center shadow-lg transition-colors"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
