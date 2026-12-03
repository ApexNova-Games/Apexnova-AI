import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { BRAND_CONFIG, type WebsiteRoute } from '../config/brand';
import { TERMS_VERSION } from '../types/apex';
import { ApexLogo } from './ApexLogo';

export interface TermsOfServiceViewProps {
  onNavigate: (nextRoute: WebsiteRoute) => void;
  onLaunchApp: () => void;
  onOpenPrivacy?: () => void;
}

interface TermsArticle {
  id: string;
  number: string;
  title: string;
  summary: string;
  paragraphs: string[];
  clauses?: Array<{
    label: string;
    detail: string;
  }>;
  externalLinks?: Array<{
    label: string;
    href: string;
  }>;
}

const KEY_COMMITMENTS: Array<{ topic: string; policy: string }> = [
  {
    topic: 'ApexNova Studio Safety',
    policy:
      'Upload any lawful creative work across 8 formats. Nudity, NSFW, gore, hate, and malware are blocked; 8 safety flags trigger a permanent Studio ban.',
  },
  {
    topic: 'Phone Push & Call Alerts',
    policy:
      'Opt-in Web Push alerts, AI completion dings, incoming call ringtones, and Founder Broadcast alerts. Manage or mute anytime in Settings.',
  },
  {
    topic: 'Google Maps in AI Chat',
    policy:
      'Live maps, Places discovery, and directions render with Google attribution under Google Maps Platform Terms. No scraping or unauthorized caching.',
  },
  {
    topic: 'Accounts & @Usernames',
    policy:
      'Unique @username handles, Friends & Trusted Friends, Multiplayer Servers, and voice/video calling. Owner 2-Step failures trigger automatic sign-out.',
  },
  {
    topic: 'Pricing, UPI & Web3',
    policy:
      'Free tier works without paid API keys. Optional plans up to Sovereign Max (₹5,999/mo in India) support verified direct UPI and Web3 crypto wallets.',
  },
  {
    topic: 'Your Creative Ownership',
    policy:
      'You keep full ownership of your prompts, exported websites, games, code, and Studio uploads. Export or delete your workspace data anytime.',
  },
];

const TERMS_ARTICLES: TermsArticle[] = [
  {
    id: 'acceptance-accounts',
    number: '01',
    title: 'Acceptance of Terms, Eligibility & Unique @Username Accounts',
    summary:
      'How you enter into this agreement, claim your unique @username handle, and protect your account credentials.',
    paragraphs: [
      `By accessing or using the ${BRAND_CONFIG.productName} website, AI workspace, ApexNova Studio, Multiplayer Servers, mobile web app, or any connected service operated by ${BRAND_CONFIG.parentBrand}, you agree to be bound by these Terms of Service and our Privacy Policy.`,
      'You must be legally permitted to use online software services in your jurisdiction. If you are under the age of majority, you confirm that a parent or legal guardian has reviewed and consented to your use of the platform.',
    ],
    clauses: [
      {
        label: 'Unique @Username Handles',
        detail:
          'Signed-in users may claim a unique lowercase @username to be discovered for direct chats, friend requests, tagging, and calls. Official or brand-protected handles (including @apexnovacreator) are permanently reserved and cannot be impersonated.',
      },
      {
        label: 'Account Security & Auto Sign-Out',
        detail:
          'You are responsible for keeping your Google sign-in, 2-Step Verification code, and device sessions secure. For protected administrative accounts, submitting an incorrect 2-Step Verification code automatically signs out the active session to prevent unauthorized entry.',
      },
      {
        label: 'Appearance & Accessibility Controls',
        detail:
          'Personal workspace preferences—including Light, Midnight, Obsidian Carbon, and Deep Nebula visual themes, audio muting, and notification settings—are stored for your convenience and may be modified at any time.',
      },
    ],
  },
  {
    id: 'ai-workspace-offline',
    number: '02',
    title: 'AI Workspace, Offline Edge AI & Output Verification',
    summary:
      'Capabilities and honest boundaries of online AI modes, live web grounding, and offline local computation.',
    paragraphs: [
      `${BRAND_CONFIG.productName} provides specialized AI modes—including Instant, Thinking, Deep Research, Coding & Builder, Study, Creative, and Data—alongside an Offline Edge AI engine for math, unit conversions, coding templates, and locally cached chat recall when no internet connection is available.`,
      'Artificial intelligence models are probabilistic systems and may occasionally generate outdated, incomplete, or inaccurate statements. You remain solely responsible for independently verifying outputs before acting on medical, legal, financial, engineering, or safety-critical decisions.',
    ],
    clauses: [
      {
        label: 'Free-Tier Accessibility',
        detail:
          'Core APEXNOVA AI workspace capabilities are engineered to work cleanly without forcing users to purchase or paste third-party paid API keys.',
      },
      {
        label: 'Live Web Grounding & Attachments',
        detail:
          'When web search is enabled, responses may summarize public web sources with citations. You confirm that any documents, images, videos, audio files, or large attachments you upload are lawful and that you hold the right to process them.',
      },
    ],
  },
  {
    id: 'apexnova-studio-safety',
    number: '03',
    title: 'ApexNova Studio — Creator Publishing, Safety Shield & 8-Strike Permanent Ban',
    summary:
      'Strict zero-tolerance community safety policy governing all Studio uploads, channels, flags, and permanent bans.',
    paragraphs: [
      'ApexNova Studio empowers creators to create unlimited channels under one account and publish lawful content across eight formats—videos, playable HTML5 games, images, audio, documents, code, prompts, and other creative files—whether produced with APEXNOVA AI or created externally.',
      'To keep ApexNova Studio safe, welcoming, and lawful for all ages and communities, APEXNOVA enforces a strict zero-tolerance safety policy backed by automated pre-upload screening and community flagging.',
    ],
    clauses: [
      {
        label: 'Strictly Prohibited Content',
        detail:
          'You may never upload, link, or promote nudity, sexually explicit or NSFW material, child sexual abuse or exploitative material (CSAM), graphic gore or extreme violence, self-harm instructions, hate speech, harassment or doxxing, scams, phishing, or malicious scripts (including credential harvesting or browser cookie exfiltration).',
      },
      {
        label: 'Automated Safety Screening',
        detail:
          'Every Studio channel and upload is screened on our servers prior to publication. Submissions containing prohibited terms, explicit metadata, or unsafe script patterns are automatically rejected and recorded as a moderation strike.',
      },
      {
        label: 'Community Flagging & 8-Strike Permanent Ban',
        detail:
          'Signed-in members may flag inappropriate Studio uploads for policy violations. Each confirmed policy violation or unique safety flag increments the uploader’s moderation strike meter. Reaching eight (8) safety strikes results in an immediate, permanent ban from uploading to or creating channels in ApexNova Studio, and violating items are removed from public discovery.',
      },
      {
        label: 'Advanced Search & Public Channels',
        detail:
          'Public uploads are indexed in the Watch & Explore Theater so users can discover creations by keyword, format, category, tag, publication date, source, likes, and trending momentum.',
      },
    ],
  },
  {
    id: 'multiplayer-social-calling',
    number: '04',
    title: 'Multiplayer Servers, Direct Messaging, Calling & Social Conduct',
    summary:
      'Rules for real-time group servers, direct chats, friends, voice/video calls, media sharing, and Founder Broadcasts.',
    paragraphs: [
      `${BRAND_CONFIG.productName} includes real-time Multiplayer Servers, direct messaging by @username, Friends and Trusted Friends lists, voice and video calling, live camera photo capture, stickers, GIFs, message translation, shared prompts/chats, and official Founder Broadcast announcements.`,
      'AI assistance inside Multiplayer Servers and direct chats is strictly optional—you may communicate directly with invited participants like a private messenger and invoke AI only when you choose.',
    ],
    clauses: [
      {
        label: 'Respectful Communications',
        detail:
          'You agree not to use servers, direct chats, stories, or calls for harassment, spam, unwanted solicitation, impersonation, threats, or distributing unlawful or non-consensual media.',
      },
      {
        label: 'Server Invites & Shared Links',
        detail:
          'Server creators control invite codes and participation. Only share conversation links or invite codes with people you trust, as anyone holding a valid public share link can view the shared snapshot.',
      },
      {
        label: 'Founder Broadcast Announcements',
        detail:
          'Official platform release notes and critical updates published through Announcements are authored exclusively by verified platform administrators.',
      },
    ],
  },
  {
    id: 'push-notifications-ringtones',
    number: '05',
    title: 'Phone Push Notifications, AI Answer Dings & Live Call Ringtones',
    summary:
      'How real-time sounds, background Web Push alerts, and incoming call ringtones operate on your phone and desktop.',
    paragraphs: [
      'When you explicitly grant notification permission on your phone, tablet, or desktop browser, APEXNOVA AI registers a Web Push subscription so you can receive timely alerts even when the workspace tab is minimized or running in the background.',
    ],
    clauses: [
      {
        label: 'Notification Types Covered',
        detail:
          'Opt-in alerts cover completed AI responses (such as when a game, website, or long analysis finishes with an audible ding), live incoming voice or video calls with ringtone and vibration patterns, direct or server messages, and official Founder Broadcast announcements.',
      },
      {
        label: 'Full User Control & Muting',
        detail:
          'You may mute all in-app sound effects and ringtones inside Settings at any time, test your phone alert connection, or revoke OS/browser notification permissions directly from your device settings.',
      },
      {
        label: 'Delivery Best-Effort Basis',
        detail:
          'Background push delivery depends on your browser vendor, mobile operating system battery rules, and network connectivity; APEXNOVA does not guarantee instantaneous delivery for emergency communications and should never be used for emergency calling.',
      },
    ],
  },
  {
    id: 'google-maps-integration',
    number: '06',
    title: 'Google Maps Platform Integration Inside AI Chat',
    summary:
      'Mandatory terms and attribution requirements for inline interactive maps, Places search, and directions.',
    paragraphs: [
      `${BRAND_CONFIG.productName} links Google Maps directly inside AI chat—via the Maps toggle, the /map command, location-based questions, and the full Maps Explorer—using the Maps JavaScript API, Places API (New), and Maps Grounding.`,
      'By using any map, place card, marker, or directions feature in APEXNOVA AI, you also agree to be bound by the Google Maps/Google Earth Additional Terms of Service and the Google Privacy Policy.',
    ],
    clauses: [
      {
        label: 'Live Rendering & Attribution',
        detail:
          'All map tiles, markers, ratings, and place details are rendered live with Google attribution. You may not scrape, bulk-download, reverse-engineer, or persistently cache Google Places data obtained through APEXNOVA AI outside what Google’s Terms permit.',
      },
      {
        label: 'Accuracy of Real-World Navigation',
        detail:
          'Real-world road conditions, business hours, and safety factors change continuously. Always exercise independent judgment and obey local traffic laws when following directions.',
      },
    ],
    externalLinks: [
      {
        label: 'Google Maps Platform Terms of Service',
        href: 'https://cloud.google.com/maps-platform/terms',
      },
      {
        label: 'Google Privacy Policy',
        href: 'https://policies.google.com/privacy',
      },
    ],
  },
  {
    id: 'billing-upi-crypto-rewards',
    number: '07',
    title: 'Plans, Sovereign Max Pricing, Direct UPI, Crypto Wallets & Referral Rewards',
    summary:
      'Transparent localized pricing, verified direct UPI and Web3 crypto checkout rules, and anti-cheat referral rewards.',
    paragraphs: [
      'APEXNOVA AI offers a generous free experience alongside optional upgraded tiers—including Sovereign Max, priced at ₹5,999/month in India with localized regional pricing displayed clearly before checkout.',
    ],
    clauses: [
      {
        label: '100% Direct UPI Verification & Anti-Scam Protection',
        detail:
          'Direct UPI transactions require a valid, authentic Transaction ID / 12-digit UTR for server-side verification and status logging inside your Financials ledger. Submitting fabricated, altered, or previously replayed UTRs is automatically rejected and may result in account suspension.',
      },
      {
        label: 'Web3 Crypto Wallet Payments',
        detail:
          'Optional crypto wallet payments (such as MetaMask or WalletConnect on supported EVM networks) are executed directly by your self-custody wallet. Blockchain transactions are irreversible once confirmed on-chain; always double-check network, token, and amount before signing.',
      },
      {
        label: 'Verified Referral & Community Rewards',
        detail:
          'Promotional rewards earned by inviting active friends require genuine invited accounts who stay actively online for the required session duration and submit authentic feedback. Self-referrals, automated bots, or artificially spoofed sessions are disqualified by anti-cheat verification.',
      },
      {
        label: 'Billing Disputes & Fulfillment Support',
        detail:
          `If a verified payment requires manual reconciliation or plan activation assistance, contact ${BRAND_CONFIG.contact.email} with your order reference and transaction ID.`,
      },
    ],
  },
  {
    id: 'plugins-exports-security',
    number: '08',
    title: 'Plugins, Sandboxed Tools & Exported Creations',
    summary:
      'Security boundaries for community plugins, credential encryption, and portability of exported apps.',
    paragraphs: [
      'Community plugins and custom assistants execute inside strict server-side sandboxes with SSRF protections blocking private network targets and AES-256-GCM encryption protecting user-supplied credentials.',
      'You may export generated HTML5 websites, browser games, code snippets, and chat transcripts for personal or commercial deployment, provided your deployed project complies with applicable laws.',
    ],
  },
  {
    id: 'intellectual-property',
    number: '09',
    title: 'Intellectual Property, Studio Licensing & Brand Ownership',
    summary:
      'What belongs to you, what limited hosting license you grant for public uploads, and what belongs to APEXNOVA.',
    paragraphs: [
      'You retain full ownership of the original prompts you write, the websites, games, and code you generate and export, and the original media you upload to ApexNova Studio.',
      'When you publish content publicly to ApexNova Studio or the Community Showcase, you grant APEXNOVA AI a worldwide, non-exclusive, royalty-free license to host, transcode, stream, display, and share that work across the platform until you delete it. You represent that you own or hold all necessary copyrights and permissions for everything you upload.',
      `${BRAND_CONFIG.copyright} The APEXNOVA and APEXNOVA AI names, the electric blue-purple-pink Prism Spark emblem, interface architecture, themes, and original platform code are the exclusive intellectual property of ${BRAND_CONFIG.parentBrand}.`,
    ],
  },
  {
    id: 'privacy-enforcement-termination',
    number: '10',
    title: 'Privacy, Data Control, Enforcement & Suspension',
    summary:
      'How we handle personal data, honor deletion requests, and enforce platform safety.',
    paragraphs: [
      'Our collection, encryption, storage, and deletion practices are detailed in the APEXNOVA AI Privacy Policy (/privacy). Signed-in users may export or delete their workspace conversations, memories, and account records directly from Settings or Trust Centre.',
      'APEXNOVA reserves the right to remove violating uploads, enforce the 8-strike permanent ApexNova Studio ban, throttle abusive traffic, or suspend accounts that engage in fraud, payment tampering, unauthorized scraping, security exploitation, or severe policy violations.',
    ],
  },
  {
    id: 'disclaimers-contact',
    number: '11',
    title: 'Disclaimers, Limitation of Liability, Updates & Direct Contact',
    summary:
      'Service availability disclosures, how Terms updates are announced, and how to reach the founder directly.',
    paragraphs: [
      `${BRAND_CONFIG.productName} is provided on an "as-is" and "as-available" basis without warranties of uninterrupted uptime or fitness for a particular regulated purpose. To the fullest extent permitted by applicable law, ${BRAND_CONFIG.parentBrand} shall not be liable for indirect, incidental, consequential, or lost-profit damages arising from your use of the platform or third-party integrations.`,
      'We may update these Terms of Service as new APEXNOVA AI features launch. Material updates will be reflected by an updated version number and effective date at the top of this page and, where appropriate, announced via Founder Broadcasts. Continued use of the platform after updates take effect constitutes acceptance of the revised Terms.',
      `For legal notices, copyright takedowns, payment inquiries, or Terms questions, contact ${BRAND_CONFIG.parentBrand} directly at ${BRAND_CONFIG.contact.email} or ${BRAND_CONFIG.contact.phoneDisplay} (${BRAND_CONFIG.contact.responseSla}).`,
    ],
  },
];

export const TermsOfServiceView: React.FC<TermsOfServiceViewProps> = ({
  onNavigate,
  onLaunchApp,
  onOpenPrivacy,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(TERMS_ARTICLES[0].id);
  const [copiedLink, setCopiedLink] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return TERMS_ARTICLES;
    return TERMS_ARTICLES.filter((article) => {
      const hay = [
        article.number,
        article.title,
        article.summary,
        ...article.paragraphs,
        ...(article.clauses || []).flatMap((c) => [c.label, c.detail]),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [searchQuery]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
      }
      for (let i = TERMS_ARTICLES.length - 1; i >= 0; i--) {
        const el = document.getElementById(`tos-${TERMS_ARTICLES[i].id}`);
        if (el && el.getBoundingClientRect().top <= 160) {
          setActiveId(TERMS_ARTICLES[i].id);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const jumpToArticle = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(`tos-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyTermsUrl = async () => {
    try {
      const url = `${window.location.origin}/terms`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#060B18] text-slate-900 dark:text-[#E7EEFC] transition-colors">
      {/* Subtle Top Reading Progress Hairline */}
      <div className="sticky top-[61px] z-30 h-[2px] w-full bg-slate-200/70 dark:bg-[#141E36]">
        <div
          className="h-full bg-gradient-to-r from-[#2E7BFF] via-[#8B5CF6] to-[#EC4899] transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Editorial Document Masthead */}
      <div className="border-b border-slate-200 dark:border-[#16203A] bg-white/80 dark:bg-[#080F22]/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Official Website</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTermsUrl}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] hover:border-purple-500/60 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] hover:border-purple-500/60 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
              <button
                type="button"
                onClick={onLaunchApp}
                className="min-h-[38px] px-4 rounded-lg bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#DB2777] hover:brightness-110 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <span>Open AI Workspace</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <ApexLogo size={20} />
              <span className="font-medium text-slate-700 dark:text-[#C5D2E8]">{BRAND_CONFIG.productName}</span>
              <span aria-hidden="true">·</span>
              <span>Master Legal Agreement</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Version {TERMS_VERSION}</span>
              <span aria-hidden="true">·</span>
              <span>Effective November 30, 2026</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12] [text-wrap:balance]">
              Terms of Service
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-[#9AA9C6] leading-relaxed max-w-2xl">
              Clear, comprehensive rules governing the APEXNOVA AI workspace, ApexNova Studio and its 8-strike safety shield, Multiplayer Servers and calling, phone push alerts, Google Maps in chat, and verified UPI and Web3 payments.
            </p>
          </div>

          {/* Search Within Terms */}
          <div className="mt-8 max-w-xl">
            <label htmlFor="tos-search" className="sr-only">
              Search Terms of Service
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tos-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clauses (e.g. 8 flags, Google Maps, Sovereign Max, UPI, ringtone, @username)..."
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-[#FAF9F6] dark:bg-[#060B18] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/40 focus:border-purple-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {searchQuery.trim() && (
              <p className="mt-2 text-xs text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                Showing {filteredArticles.length} of {TERMS_ARTICLES.length} articles matching &ldquo;{searchQuery.trim()}&rdquo;
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Key Commitments Summary Strip (Hairline Definition Grid) */}
      {!searchQuery.trim() && (
        <section className="border-b border-slate-200 dark:border-[#16203A] bg-[#F4F2EC]/60 dark:bg-[#070D1D]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Key Commitments at a Glance
              </h2>
              <span className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                Plain-language summary — full binding articles follow below
              </span>
            </div>
            <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-slate-200 dark:border-[#182340]">
              {KEY_COMMITMENTS.map((item) => (
                <div
                  key={item.topic}
                  className="p-5 border-r border-b border-slate-200 dark:border-[#182340] bg-white/70 dark:bg-[#091024]/70"
                >
                  <dt className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                    {item.topic}
                  </dt>
                  <dd className="mt-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                    {item.policy}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {/* Main Two-Column Asymmetric Reading Layout (70% Editorial Body / 30% Sticky Index) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Primary Reading Column */}
          <article className="lg:col-span-8 space-y-12 max-w-[68ch]">
            {filteredArticles.length === 0 ? (
              <div className="py-12 border-t border-b border-slate-200 dark:border-[#182340] text-center space-y-3">
                <p className="text-base font-medium text-slate-900 dark:text-white">
                  No clauses matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <p className="text-sm text-slate-500 dark:text-[#8E9FBE]">
                  Try searching for Studio, safety, push, Maps, UPI, crypto, Sovereign Max, or ownership.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[38px] px-4 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold text-slate-800 dark:text-white hover:border-purple-500 transition-colors"
                >
                  Show All 11 Articles
                </button>
              </div>
            ) : (
              filteredArticles.map((article) => (
                <section
                  key={article.id}
                  id={`tos-${article.id}`}
                  className="scroll-mt-28 pb-10 border-b border-slate-200/90 dark:border-[#16203A] last:border-b-0"
                >
                  <div className="text-xs font-medium text-purple-700 dark:text-purple-400 tabular-nums mb-1.5">
                    Article {article.number}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight [text-wrap:balance]">
                    {article.number}. {article.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-500 dark:text-[#8E9FBE] italic">
                    {article.summary}
                  </p>

                  <div className="mt-5 space-y-4 text-[15px] sm:text-base text-slate-700 dark:text-[#C5D2E8] leading-[1.75]">
                    {article.paragraphs.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                  </div>

                  {article.clauses && article.clauses.length > 0 && (
                    <dl className="mt-6 space-y-4 pt-5 border-t border-slate-200/70 dark:border-[#16203A]">
                      {article.clauses.map((clause) => (
                        <div key={clause.label} className="space-y-1">
                          <dt className="text-sm font-semibold text-slate-950 dark:text-white">
                            {clause.label}
                          </dt>
                          <dd className="text-sm text-slate-600 dark:text-[#9AA9C6] leading-[1.7]">
                            {clause.detail}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {article.externalLinks && article.externalLinks.length > 0 && (
                    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                      {article.externalLinks.map((link) => (
                        <a
                          key={link.href}
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </section>
              ))
            )}

            {/* Document Footer Sign-Off */}
            <div className="pt-4 space-y-4 text-sm text-slate-600 dark:text-[#9AA9C6]">
              <p className="font-medium text-slate-900 dark:text-white">
                {BRAND_CONFIG.copyright}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => (onOpenPrivacy ? onOpenPrivacy() : onNavigate('/privacy'))}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Read Privacy Policy
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Contact Support
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Return to Official Website
                </button>
              </div>
            </div>
          </article>

          {/* Sticky Right-Hand Table of Contents & Legal Quick Facts */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-8">
            <nav
              aria-label="Terms of Service chapters"
              className="border-t border-slate-200 dark:border-[#182340] pt-5"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                Document Contents
              </div>
              <ol className="space-y-1">
                {TERMS_ARTICLES.map((article) => {
                  const isActive = activeId === article.id;
                  return (
                    <li key={article.id}>
                      <button
                        type="button"
                        onClick={() => jumpToArticle(article.id)}
                        className={`w-full text-left py-2 px-2.5 rounded-lg text-xs transition-colors flex items-baseline gap-2.5 ${
                          isActive
                            ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold'
                            : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/40 dark:hover:bg-[#101930]'
                        }`}
                      >
                        <span className="tabular-nums opacity-70 shrink-0">{article.number}.</span>
                        <span className="leading-snug">{article.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="border-t border-slate-200 dark:border-[#182340] pt-5 space-y-3 text-xs text-slate-600 dark:text-[#9AA9C6]">
              <div className="font-semibold text-slate-900 dark:text-white">
                Direct Legal & Safety Contact
              </div>
              <p className="leading-relaxed">
                Questions about ApexNova Studio strikes, copyright notices, verified UPI or crypto billing, or privacy requests go directly to the founder desk.
              </p>
              <dl className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Email</dt>
                  <dd>
                    <a
                      href={BRAND_CONFIG.contact.emailHref}
                      className="text-slate-900 dark:text-white hover:text-[#2E7BFF] font-medium"
                    >
                      {BRAND_CONFIG.contact.email}
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Phone</dt>
                  <dd className="tabular-nums">
                    <a
                      href={BRAND_CONFIG.contact.phoneHref}
                      className="text-slate-900 dark:text-white hover:text-[#2E7BFF] font-medium"
                    >
                      {BRAND_CONFIG.contact.phoneDisplay}
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Revision</dt>
                  <dd className="tabular-nums text-slate-900 dark:text-white font-medium">
                    v{TERMS_VERSION}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
