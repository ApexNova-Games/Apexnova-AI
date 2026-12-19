export type WebsiteRoute =
  | '/'
  | '/features'
  | '/about'
  | '/insights'
  | '/contact'
  | '/privacy'
  | '/terms'
  | '/app';

export const BRAND_CONFIG = {
  productName: 'ApexNova AI',
  parentBrand: 'APEXNOVA',
  tagline: 'Intelligence Beyond Limits.',
  vision:
    'APEXNOVA is built around one ambition: making powerful technology more accessible, useful, and intuitive.',
  contact: {
    phoneDisplay: '+91 8209158749',
    phoneHref: 'tel:+918209158749',
    email: 'apexnovagames.offic@gmail.com',
    emailHref: 'mailto:apexnovagames.offic@gmail.com',
    responseSla: 'Direct response within 24–48 business hours',
  },
  copyright: '© 2026 APEXNOVA. All rights reserved.',
} as const;

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
}

export const ROUTE_SEO: Record<WebsiteRoute, RouteSeoMeta> = {
  '/': {
    title: 'ApexNova AI — Intelligence Beyond Limits',
    description:
      'ApexNova AI is a next-generation artificial intelligence platform for deep reasoning, live web research, direct website & code creation, study, data analysis, and voice.',
    canonicalPath: '/',
  },
  '/features': {
    title: 'Features & AI Modes — ApexNova AI',
    description:
      'Explore all 7 specialized AI modes, real-time web research with citations, live website and game builder, document analysis, charts, voice, and transparent memory.',
    canonicalPath: '/features',
  },
  '/about': {
    title: 'About APEXNOVA — Intelligence Beyond Limits',
    description:
      'APEXNOVA is built around one ambition: making powerful technology more accessible, useful, and intuitive. Learn about our engineering principles and transparent AI architecture.',
    canonicalPath: '/about',
  },
  '/insights': {
    title: 'Insights & Guides — ApexNova AI',
    description:
      'Practical guides, product notes, and architecture deep dives for getting exceptional results from ApexNova AI modes, live code studio, and user-controlled memory.',
    canonicalPath: '/insights',
  },
  '/contact': {
    title: 'Contact ApexNova AI — Direct Support & Inquiries',
    description:
      'Reach the APEXNOVA team directly for product inquiries, partnerships, custom setups, or support via our verified contact form, phone, or email.',
    canonicalPath: '/contact',
  },
  '/privacy': {
    title: 'Privacy Policy — ApexNova AI',
    description:
      'How ApexNova AI protects your conversations, files, optional cloud sync, transparent memory controls, and contact inquiries.',
    canonicalPath: '/privacy',
  },
  '/terms': {
    title: 'Terms of Service — ApexNova AI',
    description:
      'Master Terms of Service for ApexNova AI covering ApexNova Studio safety and the 8-strike ban policy, real-time phone push alerts and call ringtones, Google Maps in chat, Multiplayer Servers, Sovereign Max plans, direct UPI, Web3 crypto, and user ownership.',
    canonicalPath: '/terms',
  },
  '/app': {
    title: 'Workspace — ApexNova AI',
    description:
      'Start chatting, researching, coding live websites, analyzing documents, and planning your day inside the ApexNova AI workspace.',
    canonicalPath: '/app',
  },
};

export interface InsightArticle {
  slug: string;
  category: string;
  publishedDate: string;
  readTime: string;
  title: string;
  excerpt: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
  }>;
  tryPrompt: {
    label: string;
    mode: 'instant' | 'thinking' | 'research' | 'coding' | 'study' | 'creative' | 'data';
    prompt: string;
  };
}

export const INSIGHT_ARTICLES: InsightArticle[] = [
  {
    slug: 'choosing-the-right-ai-mode',
    category: 'Product Guide',
    publishedDate: 'November 2026',
    readTime: '4 min read',
    title: 'How to Choose Between Instant, Thinking, and Deep Research Modes',
    excerpt:
      'Every mode in ApexNova AI changes reasoning depth, system instructions, and live web access. Here is when to switch modes for faster, sharper outcomes.',
    sections: [
      {
        heading: 'Why one-size-fits-all AI falls short',
        paragraphs:
          [
            'Asking for a quick unit conversion and asking for a multi-step engineering trade-off analysis are fundamentally different problems. Running heavy reasoning on simple questions wastes time, while rushing complex questions leads to surface-level mistakes.',
            'ApexNova AI separates these workflows into seven purposeful modes—each wired to tailored system instructions, thinking budgets, and tool permissions on the server.',
          ],
      },
      {
        heading: 'Instant, Thinking, and Deep Research in practice',
        paragraphs: [
          'Use Instant Mode when you need direct answers, translations, crisp rewrites, or rapid definitions in under a second.',
          'Switch to Thinking Mode for mathematics, algorithm design, financial modeling, or multi-constraint planning where checking edge cases before answering matters most.',
          'Use Deep Research Mode whenever current facts, recent developments, or verifiable web citations are essential. It invokes live web search and attaches clickable source links directly beneath the synthesis.',
        ],
      },
      {
        heading: 'Combining modes with Projects and Memory',
        paragraphs: [
          'For recurring work, create a dedicated Project inside the workspace sidebar with persistent project instructions. Every mode you use inside that Project automatically respects your context while keeping separate domains isolated.',
        ],
      },
    ],
    tryPrompt: {
      label: 'Try Deep Research Mode now',
      mode: 'research',
      prompt:
        'Compare the key technical breakthroughs in reasoning AI models and open-weights ecosystems in 2026 with verified sources and a summary table.',
    },
  },
  {
    slug: 'live-website-and-code-studio',
    category: 'Engineering',
    publishedDate: 'November 2026',
    readTime: '5 min read',
    title: 'Building Live Interactive Websites and Browser Games Directly in Chat',
    excerpt:
      'Coding & Builder Mode turns plain-language briefs into runnable single-file HTML/CSS/JS applications you can preview on desktop or mobile and download in one click.',
    sections: [
      {
        heading: 'From static code snippets to runnable software',
        paragraphs: [
          'Traditional chat assistants return disconnected code fragments that still require manual setup just to see if the layout works. In ApexNova AI Coding & Builder Mode, web projects are authored as complete, self-contained HTML documents.',
          'The moment generation finishes, APEXNOVA renders an interactive sandboxed preview inside the conversation—complete with desktop and mobile viewport switching, reload controls, and fullscreen inspection.',
        ],
      },
      {
        heading: 'Iterating in natural language and exporting cleanly',
        paragraphs: [
          'Because the entire application stays in conversation context, you can refine animations, add dark/light themes, wire keyboard and touch controls, or add localStorage persistence in a single follow-up message.',
          'Every code block—whether an interactive .html web app, a Python script, a TypeScript module, or a SQL query—includes a one-click Download button with automatic filename detection.',
        ],
      },
    ],
    tryPrompt: {
      label: 'Launch Live Website Builder',
      mode: 'coding',
      prompt:
        'Build a clean, responsive single-file HTML portfolio landing page for an independent product studio with smooth section navigation, project cards, dark/light toggle, and a working contact preview. Output as one complete runnable ```html file.',
    },
  },
  {
    slug: 'transparent-memory-and-honest-ai',
    category: 'Architecture',
    publishedDate: 'November 2026',
    readTime: '4 min read',
    title: 'Transparent Memory, Privacy Controls, and Honest Model Architecture',
    excerpt:
      'Powerful AI should never feel like a black box. Learn how ApexNova AI handles server-side API security, user-editable memory, and honest provider transparency.',
    sections: [
      {
        heading: 'Memory that you inspect and control',
        paragraphs: [
          'ApexNova AI can remember durable preferences such as your programming stack or preferred writing tone across conversations—but never behind your back. You can open Settings → Memory at any time to inspect every stored memory, edit or add entries manually, delete individual items, or switch memory off completely.',
          'Automatic memory extraction explicitly excludes passwords, API keys, phone numbers, financial details, and sensitive personal identifiers.',
        ],
      },
      {
        heading: 'Modular server-side architecture without exposed keys',
        paragraphs: [
          'All AI requests route through secure server-side endpoints with rate limiting, input validation, and structured error handling. Private API keys never touch browser JavaScript.',
          'Our modular provider registry transparently identifies active engines and allows optional external providers (such as OpenAI via BYOK or server environment variables) to be connected cleanly.',
        ],
      },
    ],
    tryPrompt: {
      label: 'Try Thinking Mode now',
      mode: 'thinking',
      prompt:
        'Explain the key architectural principles for building a secure, rate-limited multi-provider AI gateway in TypeScript and Node.js.',
    },
  },
];

export type DeepLaunchTarget =
  | 'voice'
  | 'council'
  | 'gamepilot'
  | 'help'
  | 'pricing'
  | 'studio'
  | 'settings'
  | 'profile'
  | 'search'
  | 'library'
  | 'news'
  | 'offline'
  | 'tutorial'
  | 'feedback'
  | 'files'
  | 'projects';

export function extractLaunchFromPathname(pathname: string): DeepLaunchTarget | null {
  const clean = (pathname.replace(/\/+$/, '') || '/').toLowerCase();
  switch (clean) {
    case '/help':
    case '/docs':
    case '/support':
      return 'help';
    case '/pricing':
    case '/shop':
    case '/plans':
    case '/billing':
      return 'pricing';
    case '/studio':
      return 'studio';
    case '/gamepilot':
      return 'gamepilot';
    case '/settings':
      return 'settings';
    case '/profile':
      return 'profile';
    case '/search':
      return 'search';
    case '/history':
    case '/library':
      return 'library';
    case '/news':
      return 'news';
    case '/offline':
      return 'offline';
    case '/tutorial':
      return 'tutorial';
    case '/feedback':
      return 'feedback';
    case '/files':
      return 'files';
    case '/projects':
      return 'projects';
    default:
      return null;
  }
}

export interface VideoRouteMatch {
  isVideoHub: boolean;
  videoId: string | null;
  channelHandle: string | null;
  tab: 'discover' | 'dashboard' | 'content' | 'upload' | 'channels' | null;
}

export function extractVideoRouteFromPathname(pathname: string): VideoRouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  if (lower === '/videos' || lower === '/studio-feed' || lower === '/apexnova-tube' || lower === '/apexnovatube') {
    return { isVideoHub: true, videoId: null, channelHandle: null, tab: 'discover' };
  }
  if (lower === '/videos/upload' || lower === '/studio/upload' || lower === '/apexnova-tube/upload') {
    return { isVideoHub: true, videoId: null, channelHandle: null, tab: 'upload' };
  }
  if (lower === '/videos/content' || lower === '/videos/manage' || lower === '/apexnova-tube/content') {
    return { isVideoHub: true, videoId: null, channelHandle: null, tab: 'content' };
  }
  if (lower === '/videos/dashboard' || lower === '/videos/trophies' || lower === '/apexnova-tube/dashboard') {
    return { isVideoHub: true, videoId: null, channelHandle: null, tab: 'dashboard' };
  }
  if (lower === '/channels' || lower === '/apexnova-tube/channels') {
    return { isVideoHub: true, videoId: null, channelHandle: null, tab: 'channels' };
  }
  const chMatch = clean.match(/^\/(?:channel|c)\/@?([a-zA-Z0-9_.-]{2,48})$/i);
  if (chMatch) {
    return { isVideoHub: true, videoId: null, channelHandle: chMatch[1], tab: 'discover' };
  }
  const atHandleMatch = clean.match(/^\/@([a-zA-Z0-9_.-]{2,48})$/);
  if (atHandleMatch) {
    return { isVideoHub: true, videoId: null, channelHandle: atHandleMatch[1], tab: 'discover' };
  }
  const vidMatch = clean.match(/^\/(?:videos|watch|apexnova-tube)\/([a-zA-Z0-9_-]{3,80})$/i);
  if (vidMatch) {
    return { isVideoHub: true, videoId: vidMatch[1], channelHandle: null, tab: 'discover' };
  }
  return { isVideoHub: false, videoId: null, channelHandle: null, tab: null };
}

export type TubeSection =
  | 'home'
  | 'shorts'
  | 'subscriptions'
  | 'trending'
  | 'history'
  | 'saved'
  | 'liked'
  | 'channels'
  | 'studio_dashboard'
  | 'studio_content'
  | 'studio_upload'
  | 'studio_links'
  | 'studio_trophies'
  | 'studio_customize';

export interface TubeRouteMatch {
  isTube: boolean;
  section: TubeSection;
  videoId: string | null;
  channelHandle: string | null;
}

export function isTubePathname(pathname: string): boolean {
  const clean = (pathname.replace(/\/+$/, '') || '/').toLowerCase();
  return clean === '/tube' || clean.startsWith('/tube/');
}

export function extractTubeRouteFromPathname(pathname: string): TubeRouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  if (lower !== '/tube' && !lower.startsWith('/tube/')) {
    return { isTube: false, section: 'home', videoId: null, channelHandle: null };
  }
  if (lower === '/tube' || lower === '/tube/home') {
    return { isTube: true, section: 'home', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/shorts') {
    return { isTube: true, section: 'shorts', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/subscriptions') {
    return { isTube: true, section: 'subscriptions', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/trending') {
    return { isTube: true, section: 'trending', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/history') {
    return { isTube: true, section: 'history', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/saved' || lower === '/tube/watch-later') {
    return { isTube: true, section: 'saved', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/liked') {
    return { isTube: true, section: 'liked', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/channels') {
    return { isTube: true, section: 'channels', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/studio' || lower === '/tube/studio/dashboard' || lower === '/tube/dashboard') {
    return { isTube: true, section: 'studio_dashboard', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/studio/upload' || lower === '/tube/upload') {
    return { isTube: true, section: 'studio_upload', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/studio/content' || lower === '/tube/content') {
    return { isTube: true, section: 'studio_content', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/studio/links' || lower === '/tube/links') {
    return { isTube: true, section: 'studio_links', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/studio/trophies' || lower === '/tube/trophies') {
    return { isTube: true, section: 'studio_trophies', videoId: null, channelHandle: null };
  }
  if (lower === '/tube/studio/customize' || lower === '/tube/studio/customization') {
    return { isTube: true, section: 'studio_customize', videoId: null, channelHandle: null };
  }

  const chMatch = clean.match(/^\/tube\/(?:channel\/)?@([a-zA-Z0-9_.-]{2,48})$/i);
  if (chMatch) {
    return { isTube: true, section: 'home', videoId: null, channelHandle: chMatch[1] };
  }
  const watchMatch = clean.match(/^\/tube\/watch\/([a-zA-Z0-9_-]{3,80})$/i);
  if (watchMatch) {
    return { isTube: true, section: 'home', videoId: watchMatch[1], channelHandle: null };
  }
  const directVidMatch = clean.match(/^\/tube\/([a-zA-Z0-9_-]{3,80})$/i);
  if (directVidMatch) {
    return { isTube: true, section: 'home', videoId: directVidMatch[1], channelHandle: null };
  }

  return { isTube: true, section: 'home', videoId: null, channelHandle: null };
}

export function normalizeWebsiteRoute(pathname: string): WebsiteRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  switch (clean.toLowerCase()) {
    case '/':
    case '/app':
    case '/chat':
    case '/workspace':
      return '/app';
    case '/home':
    case '/website':
      return '/';
    case '/features':
      return '/features';
    case '/about':
      return '/about';
    case '/insights':
      return '/insights';
    case '/contact':
      return '/contact';
    case '/privacy':
      return '/privacy';
    case '/terms':
      return '/terms';
    default:
      return '/app';
  }
}
