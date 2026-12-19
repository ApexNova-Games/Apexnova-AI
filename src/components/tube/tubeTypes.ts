import type { PublishedCreationItem, StudioCreationKind } from '../../lib/aiClient';

export const TUBE_CATEGORIES = [
  'All',
  'Trending',
  'Videos & Cinema',
  'Games & Playables',
  'Official & AI Launches',
  'Music & Audio',
  'Tutorials & Guides',
  'Tools & Code',
  'Design & Art',
  'Podcasts & Talks',
  'Education',
] as const;

export const TUBE_BANNER_PRESETS = [
  { id: 'from-[#2E7BFF] via-[#1D64E8] to-[#38BDF8]', label: 'ApexNova Blue' },
  { id: 'from-emerald-700 via-teal-600 to-slate-800', label: 'Deep Pine' },
  { id: 'from-cyan-600 via-teal-500 to-blue-600', label: 'Oceanic Teal' },
  { id: 'from-amber-500 via-orange-500 to-rose-600', label: 'Solar Amber' },
  { id: 'from-violet-600 via-indigo-600 to-teal-500', label: 'Aurora Dusk' },
  { id: 'from-slate-800 via-zinc-700 to-teal-700', label: 'Obsidian Mint' },
];

export const TUBE_EMOJIS = ['⚡', '🎬', '🎮', '🎵', '🧠', '🚀', '🌿', '💎', '🎥', '🔥'];

export const TUBE_TROPHY_TIERS = [
  { id: 'spark-10', followersRequired: 10, title: 'Spark Creator Badge', subtitle: '10 Subscribers' },
  { id: 'rising-50', followersRequired: 50, title: 'Rising Channel Plaque', subtitle: '50 Subscribers' },
  { id: 'bronze-100', followersRequired: 100, title: 'Bronze Play Award', subtitle: '100 Subscribers' },
  { id: 'silver-500', followersRequired: 500, title: 'Silver Play Award', subtitle: '500 Subscribers' },
  { id: 'gold-1000', followersRequired: 1000, title: 'Gold Play Button', subtitle: '1,000 Subscribers' },
  { id: 'emerald-10k', followersRequired: 10000, title: 'ApexNova Cobalt Award', subtitle: '10,000 Subscribers' },
  { id: 'diamond-100k', followersRequired: 100000, title: 'Diamond Play Button', subtitle: '100,000 Subscribers' },
  { id: 'apex-1m', followersRequired: 1000000, title: 'Apex Legend Trophy', subtitle: '1,000,000 Subscribers' },
];

export function formatCompactCount(count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, count) : 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(days / 365);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function kindLabel(kind: StudioCreationKind): string {
  switch (kind) {
    case 'video': return 'Video';
    case 'game': return 'Game';
    case 'image': return 'Image';
    case 'audio': return 'Audio';
    case 'document': return 'Doc';
    case 'code': return 'Code';
    case 'prompt': return 'Prompt';
    default: return 'Media';
  }
}

export function isShortCandidate(item: PublishedCreationItem): boolean {
  const hay = `${item.title} ${item.category} ${(item.tagsJson || []).join(' ')}`.toLowerCase();
  return item.kind === 'video' && (hay.includes('#short') || hay.includes('short') || hay.includes('reel') || hay.includes('vertical'));
}

export function getTubeMediaSrc(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  return url;
}

const historyKey = (scope: string) => `apexnova_tube_history_${scope}`;
const savedKey = (scope: string) => `apexnova_tube_watchlater_${scope}`;
const autoplayKey = 'apexnova_tube_autoplay_v1';

export function loadTubeIdList(kind: 'history' | 'saved', scope: string): string[] {
  try {
    const raw = localStorage.getItem(kind === 'history' ? historyKey(scope) : savedKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function pushTubeHistoryId(scope: string, videoId: string): string[] {
  const prev = loadTubeIdList('history', scope).filter((id) => id !== videoId);
  const next = [videoId, ...prev].slice(0, 100);
  try {
    localStorage.setItem(historyKey(scope), JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function toggleTubeSavedId(scope: string, videoId: string): { ids: string[]; saved: boolean } {
  const prev = loadTubeIdList('saved', scope);
  const exists = prev.includes(videoId);
  const next = exists ? prev.filter((id) => id !== videoId) : [videoId, ...prev].slice(0, 150);
  try {
    localStorage.setItem(savedKey(scope), JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return { ids: next, saved: !exists };
}

export function loadTubeAutoplay(): boolean {
  try {
    return localStorage.getItem(autoplayKey) !== '0';
  } catch {
    return true;
  }
}

export function saveTubeAutoplay(enabled: boolean): void {
  try {
    localStorage.setItem(autoplayKey, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getChannelAvatar(ch: {
  avatarUrl?: string | null;
  iconUrl?: string | null;
}): string | null {
  return ch.avatarUrl || ch.iconUrl || null;
}

export function getCardFallbackGradient(seed: string): string {
  const gradients = [
    'from-[#2E7BFF]/30 via-[#0F172A] to-[#070E22]',
    'from-[#1E6BFF]/30 via-[#0A1228] to-[#0F214A]',
    'from-[#3B82F6]/30 via-[#0A1228] to-[#0F214A]',
    'from-[#1E3A8A]/40 via-[#111817] to-[#0B1530]',
    'from-[#1D64E8]/35 via-[#0D152B] to-[#1E3A8A]',
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return gradients[Math.abs(hash) % gradients.length];
}
