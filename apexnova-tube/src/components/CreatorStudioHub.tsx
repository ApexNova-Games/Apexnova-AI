import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Check,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Flag,
  FolderOpen,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  Lock,
  MessageCircle,
  Music,
  Package,
  Palette,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  addCreationCommentApi,
  createCreatorChannelApi,
  createVerifiedUpiIntent,
  deletePublishedCreationApi,
  fetchCreatorChannelsApi,
  fetchPublicUpiStatus,
  fetchPublishedCreationByIdApi,
  fetchPublishedCreationsApi,
  fetchStudioModerationStatusApi,
  flagPublishedCreationApi,
  promoteCreatorCreation,
  publishCreationApi,
  toggleFollowChannelApi,
  toggleLikeCreationApi,
  updateCreatorChannelApi,
  updatePublishedCreationApi,
  uploadMediaFileApi,
  verifyUtrSubmission,
  type CreatorChannelItem,
  type PublicUpiStatusResponse,
  type PublishedCreationItem,
  type StudioCreationKind,
  type StudioModerationError,
  type StudioModerationStatus,
  type VerifiedUpiIntentResponse,
} from '../lib/aiClient';
import { isGooglePlayBillingEnvironment } from '../lib/playBillingAndAds';
import { apiUrl } from '../lib/apiBase';
import { APEX_EASE, MOTION_MODAL_BACKDROP, MOTION_MODAL_PANEL } from './MotionPrimitives';
import { playUiSound } from '../lib/soundEffects';

export type StudioTab = 'discover' | 'dashboard' | 'content' | 'upload' | 'channels';

interface CreatorStudioHubProps {
  open: boolean;
  onClose: () => void;
  idToken: string | null;
  currentUid: string | null;
  currentEmail: string | null;
  currentDisplayName: string;
  onRequireSignIn: () => void;
  onUsePromptInChat: (prompt: string) => void;
  initialWatchId?: string | null;
  initialChannelHandle?: string | null;
  initialTab?: StudioTab | null;
  onConsumedDeepLink?: () => void;
  onWatchChange?: (videoId: string | null) => void;
  onTabChange?: (tab: StudioTab) => void;
  onChannelChange?: (handle: string | null) => void;
  onNotify?: (msg: string) => void;
}

export interface FollowerTrophyTier {
  id: string;
  followersRequired: number;
  title: string;
  subtitle: string;
  gradient: string;
  accentText: string;
  iconEmoji: string;
}

export const FOLLOWER_TROPHY_TIERS: FollowerTrophyTier[] = [
  {
    id: 'spark-10',
    followersRequired: 10,
    title: 'Spark Starter Trophy',
    subtitle: 'First 10 Followers Milestone',
    gradient: 'from-sky-500 to-blue-600',
    accentText: 'text-sky-400',
    iconEmoji: '⚡',
  },
  {
    id: 'rising-50',
    followersRequired: 50,
    title: 'Rising Creator Trophy',
    subtitle: '50 Followers Community Award',
    gradient: 'from-emerald-500 to-teal-600',
    accentText: 'text-emerald-400',
    iconEmoji: '🌟',
  },
  {
    id: 'bronze-100',
    followersRequired: 100,
    title: 'Bronze Play Trophy',
    subtitle: '100 Followers Creator Plaque',
    gradient: 'from-amber-600 to-orange-700',
    accentText: 'text-amber-400',
    iconEmoji: '🥉',
  },
  {
    id: 'silver-500',
    followersRequired: 500,
    title: 'Silver Play Button',
    subtitle: '500 Followers Studio Award',
    gradient: 'from-slate-300 to-slate-500',
    accentText: 'text-slate-300',
    iconEmoji: '🥈',
  },
  {
    id: 'gold-1000',
    followersRequired: 1000,
    title: 'Gold Play Button',
    subtitle: '1,000 Followers Partner Award',
    gradient: 'from-yellow-400 to-amber-500',
    accentText: 'text-yellow-400',
    iconEmoji: '🏆',
  },
  {
    id: 'emerald-10k',
    followersRequired: 10000,
    title: 'Emerald Legend Trophy',
    subtitle: '10,000 Followers Elite Award',
    gradient: 'from-emerald-400 to-cyan-500',
    accentText: 'text-emerald-300',
    iconEmoji: '💎',
  },
  {
    id: 'diamond-100k',
    followersRequired: 100000,
    title: 'Diamond Play Button',
    subtitle: '100,000 Followers Global Icon',
    gradient: 'from-cyan-400 via-blue-500 to-indigo-600',
    accentText: 'text-cyan-300',
    iconEmoji: '💠',
  },
  {
    id: 'apex-1m',
    followersRequired: 1000000,
    title: 'Sovereign Apex Trophy',
    subtitle: '1,000,000 Followers Hall of Fame',
    gradient: 'from-fuchsia-500 via-purple-600 to-amber-500',
    accentText: 'text-fuchsia-300',
    iconEmoji: '👑',
  },
];

const BANNER_PRESETS = [
  { id: 'from-blue-600 via-cyan-500 to-violet-600', label: 'Nova Cobalt' },
  { id: 'from-fuchsia-600 via-pink-500 to-amber-500', label: 'Neon Sunset' },
  { id: 'from-emerald-500 via-teal-500 to-cyan-600', label: 'Emerald Pulse' },
  { id: 'from-violet-600 via-indigo-600 to-blue-500', label: 'Cosmic Indigo' },
  { id: 'from-amber-500 via-orange-500 to-rose-600', label: 'Solar Flare' },
  { id: 'from-slate-800 via-blue-700 to-cyan-500', label: 'Obsidian Chrome' },
];

const CHANNEL_EMOJIS = ['⚡', '🎬', '🎮', '🎨', '🧠', '🚀', '🔥', '🌟', '🎵', '💎'];

const CREATION_CATEGORIES = [
  'All',
  'Official & AI Launches',
  'Videos & Cinema',
  'Games & Playables',
  'Art & Photography',
  'AI Prompts & Workflows',
  'Tutorials & Tech',
  'Music & Entertainment',
];

const STUDIO_KINDS: Array<{ id: StudioCreationKind; label: string }> = [
  { id: 'video', label: 'Video' },
  { id: 'image', label: 'Image' },
  { id: 'game', label: 'Game' },
  { id: 'audio', label: 'Audio' },
  { id: 'document', label: 'Document' },
  { id: 'code', label: 'Code' },
  { id: 'prompt', label: 'Prompt' },
  { id: 'other', label: 'Any File' },
];

const FLAG_CATEGORIES: Array<{
  id: 'nudity' | 'explicit' | 'violence' | 'hate' | 'illegal' | 'harassment' | 'spam';
  label: string;
}> = [
  { id: 'nudity', label: 'Nudity / Sexual Content' },
  { id: 'explicit', label: 'NSFW / Adult Material' },
  { id: 'violence', label: 'Violence / Gore' },
  { id: 'hate', label: 'Hate Speech / Slurs' },
  { id: 'illegal', label: 'Illegal / Malware / Scam' },
  { id: 'harassment', label: 'Harassment / Bullying' },
  { id: 'spam', label: 'Spam / Misleading' },
];

const OWNER_ADMIN_EMAIL = 'khamesravansh@gmail.com';

function resolveStudioMediaUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(?:https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  return apiUrl(trimmed);
}

function isImageMedia(item: {
  kind?: string;
  mediaMimeType?: string | null;
  mediaUrl?: string | null;
}): boolean {
  if (item.kind === 'image') return true;
  if ((item.mediaMimeType || '').toLowerCase().startsWith('image/')) return true;
  return /\.(?:png|jpe?g|webp|gif|avif|bmp|ico)(?:\?|$)/i.test(item.mediaUrl || '');
}

function isVideoMedia(item: {
  kind?: string;
  mediaMimeType?: string | null;
  mediaUrl?: string | null;
}): boolean {
  if (item.kind === 'video') return true;
  if ((item.mediaMimeType || '').toLowerCase().startsWith('video/')) return true;
  return /\.(?:mp4|webm|mov|m4v|mkv|ogv)(?:\?|$)/i.test(item.mediaUrl || '');
}

function isAudioMedia(item: {
  kind?: string;
  mediaMimeType?: string | null;
  mediaUrl?: string | null;
}): boolean {
  if (item.kind === 'audio') return true;
  if ((item.mediaMimeType || '').toLowerCase().startsWith('audio/')) return true;
  return /\.(?:mp3|wav|m4a|aac|flac|ogg)(?:\?|$)/i.test(item.mediaUrl || '');
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatRelativeDate(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
  } catch {
    return '';
  }
}

function inferKindFromFile(file: File): StudioCreationKind {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime.startsWith('video/') || /\.(?:mp4|webm|mov|m4v|mkv|avi|ogv)$/.test(name)) return 'video';
  if (mime.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|avif|bmp|ico)$/.test(name)) return 'image';
  if (mime.startsWith('audio/') || /\.(?:mp3|wav|m4a|aac|flac|ogg)$/.test(name)) return 'audio';
  if (/\.(?:pdf|txt|md|csv|doc|docx)$/.test(name)) return 'document';
  if (/\.(?:js|ts|tsx|py|html|css|json|zip)$/.test(name)) return 'code';
  return 'other';
}

async function generateVideoThumbnailFile(videoFile: File): Promise<File | null> {
  return new Promise((resolve) => {
    try {
      const objUrl = URL.createObjectURL(videoFile);
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.src = objUrl;

      let settled = false;
      const done = (result: File | null) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(objUrl);
        resolve(result);
      };

      const timer = window.setTimeout(() => done(null), 5000);

      video.onloadeddata = () => {
        try {
          video.currentTime = Math.min(0.8, Math.max(0, (video.duration || 1) * 0.15));
        } catch {
          done(null);
        }
      };

      video.onseeked = () => {
        try {
          window.clearTimeout(timer);
          const w = Math.min(640, video.videoWidth || 640);
          const h = Math.round((w * (video.videoHeight || 360)) / (video.videoWidth || 640));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(160, w);
          canvas.height = Math.max(90, h);
          const ctx = canvas.getContext('2d');
          if (!ctx) return done(null);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              if (!blob) return done(null);
              done(new File([blob], 'video-thumbnail.jpg', { type: 'image/jpeg' }));
            },
            'image/jpeg',
            0.82
          );
        } catch {
          done(null);
        }
      };

      video.onerror = () => {
        window.clearTimeout(timer);
        done(null);
      };
    } catch {
      resolve(null);
    }
  });
}

function getUnlockedTrophies(followersCount: number): FollowerTrophyTier[] {
  return FOLLOWER_TROPHY_TIERS.filter((t) => followersCount >= t.followersRequired);
}

function getNextTrophy(followersCount: number): FollowerTrophyTier | null {
  return FOLLOWER_TROPHY_TIERS.find((t) => followersCount < t.followersRequired) || null;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export const CreatorStudioHub: React.FC<CreatorStudioHubProps> = ({
  open,
  onClose,
  idToken,
  currentUid,
  currentEmail,
  currentDisplayName,
  onRequireSignIn,
  onUsePromptInChat,
  initialWatchId,
  initialChannelHandle,
  initialTab,
  onConsumedDeepLink,
  onWatchChange,
  onTabChange,
  onChannelChange,
  onNotify,
}) => {
  const [tab, setTab] = useState<StudioTab>(initialTab || 'discover');
  const [creations, setCreations] = useState<PublishedCreationItem[]>([]);
  const [myStudioCreations, setMyStudioCreations] = useState<PublishedCreationItem[]>([]);
  const [contentFilter, setContentFilter] = useState<'all' | 'published' | 'drafts'>('all');
  const [channels, setChannels] = useState<CreatorChannelItem[]>([]);
  const [myChannels, setMyChannels] = useState<CreatorChannelItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Discover filters
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'trending' | 'popular' | 'newest' | 'views'>('newest');
  const [channelFilterId, setChannelFilterId] = useState<string | null>(null);

  // Watch theater state
  const [watchItem, setWatchItem] = useState<PublishedCreationItem | null>(null);
  const [loadingWatch, setLoadingWatch] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [promoteItem, setPromoteItem] = useState<PublishedCreationItem | null>(null);
  const [promoteTier, setPromoteTier] = useState<'boost_starter' | 'boost_pro' | 'boost_viral'>('boost_pro');
  const [promotePaymentRef, setPromotePaymentRef] = useState('');
  const [promotingBusy, setPromotingBusy] = useState(false);
  const [promoUpiStatus, setPromoUpiStatus] = useState<PublicUpiStatusResponse | null>(null);
  const [promoUpiIntent, setPromoUpiIntent] = useState<VerifiedUpiIntentResponse | null>(null);
  const [promoUpiLoading, setPromoUpiLoading] = useState(false);
  const [promoUpiError, setPromoUpiError] = useState<string | null>(null);
  const [promoUpiNonce, setPromoUpiNonce] = useState(0);

  // Upload Studio state (YouTube Studio style)
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [pubKind, setPubKind] = useState<StudioCreationKind>('video');
  const [pubTitle, setPubTitle] = useState('');
  const [pubDescription, setPubDescription] = useState('');
  const [pubCategory, setPubCategory] = useState('Videos & Cinema');
  const [pubTags, setPubTags] = useState('');
  const [pubMediaUrl, setPubMediaUrl] = useState<string | null>(null);
  const [pubMediaMime, setPubMediaMime] = useState<string | null>(null);
  const [pubMediaName, setPubMediaName] = useState<string | null>(null);
  const [pubMediaSize, setPubMediaSize] = useState<number | null>(null);
  const [pubLocalPreviewUrl, setPubLocalPreviewUrl] = useState<string | null>(null);
  const [pubThumbUrl, setPubThumbUrl] = useState<string | null>(null);
  const [pubGameCode, setPubGameCode] = useState('');
  const [pubPromptText, setPubPromptText] = useState('');
  const [pubMadeOutside, setPubMadeOutside] = useState(false);
  const [pubEndScreenEnabled, setPubEndScreenEnabled] = useState(false);
  const [pubEndHeadline, setPubEndHeadline] = useState('Thanks for watching! Subscribe for more.');
  const [pubEndCtaLabel, setPubEndCtaLabel] = useState('Visit Channel');
  const [pubEndCtaUrl, setPubEndCtaUrl] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  // Live upload progress state (0% -> 100%)
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadLoadedBytes, setUploadLoadedBytes] = useState(0);
  const [uploadTotalBytes, setUploadTotalBytes] = useState(0);
  const [uploadStageText, setUploadStageText] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [thumbUploadPercent, setThumbUploadPercent] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  // Edit Creation Modal state (supports editing details + replacing uploaded file + Draft/Live toggle)
  const [editingItem, setEditingItem] = useState<PublishedCreationItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('General');
  const [editKind, setEditKind] = useState<StudioCreationKind>('video');
  const [editTags, setEditTags] = useState('');
  const [editThumbUrl, setEditThumbUrl] = useState<string | null>(null);
  const [editMediaUrl, setEditMediaUrl] = useState<string | null>(null);
  const [editMediaMime, setEditMediaMime] = useState<string | null>(null);
  const [editMediaName, setEditMediaName] = useState<string | null>(null);
  const [editMediaSize, setEditMediaSize] = useState<number | null>(null);
  const [uploadingEditMedia, setUploadingEditMedia] = useState(false);
  const [editMediaPercent, setEditMediaPercent] = useState(0);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingEditThumb, setUploadingEditThumb] = useState(false);

  // Delete confirmation state
  const [deletingItem, setDeletingItem] = useState<PublishedCreationItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Create / Customize Channel modal/form state
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [newChName, setNewChName] = useState('');
  const [newChHandle, setNewChHandle] = useState('');
  const [newChBio, setNewChBio] = useState('');
  const [newChEmoji, setNewChEmoji] = useState('⚡');
  const [newChBanner, setNewChBanner] = useState(BANNER_PRESETS[0].id);
  const [newChIconUrl, setNewChIconUrl] = useState<string | null>(null);
  const [newChAvatarUrl, setNewChAvatarUrl] = useState<string | null>(null);
  const [newChBannerUrl, setNewChBannerUrl] = useState<string | null>(null);
  const [uploadingChAsset, setUploadingChAsset] = useState<'icon' | 'avatar' | 'banner' | null>(null);
  const [creatingChannel, setCreatingChannel] = useState(false);

  // Moderation & flag modal
  const [moderationStatus, setModerationStatus] = useState<StudioModerationStatus | null>(null);
  const [flagModalItem, setFlagModalItem] = useState<PublishedCreationItem | null>(null);
  const [flagCategory, setFlagCategory] = useState<
    'nudity' | 'explicit' | 'violence' | 'hate' | 'illegal' | 'harassment' | 'spam'
  >('spam');
  const [flagReason, setFlagReason] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);

  const mediaInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const editThumbInputRef = useRef<HTMLInputElement>(null);
  const editMediaInputRef = useRef<HTMLInputElement>(null);
  const channelIconInputRef = useRef<HTMLInputElement>(null);
  const channelAvatarInputRef = useRef<HTMLInputElement>(null);
  const channelBannerInputRef = useRef<HTMLInputElement>(null);

  const selectTab = useCallback(
    (nextTab: StudioTab) => {
      setWatchItem(null);
      onWatchChange?.(null);
      setTab(nextTab);
      onTabChange?.(nextTab);
    },
    [onTabChange, onWatchChange]
  );

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [initialTab, open]);

  const isOwnerAdmin =
    Boolean(currentEmail && currentEmail.trim().toLowerCase() === OWNER_ADMIN_EMAIL);

  const canManageChannel = useCallback(
    (ch?: { ownerUid?: string; ownerEmail?: string } | null) => {
      if (!ch) return false;
      if (isOwnerAdmin) return true;
      if (currentUid && ch.ownerUid === currentUid) return true;
      if (
        currentEmail &&
        ch.ownerEmail &&
        ch.ownerEmail.toLowerCase() === currentEmail.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    },
    [currentEmail, currentUid, isOwnerAdmin]
  );

  const canManageItem = useCallback(
    (item: PublishedCreationItem) => {
      if (isOwnerAdmin) return true;
      if (currentUid && item.authorUid === currentUid) return true;
      if (currentUid && item.channel?.ownerUid === currentUid) return true;
      if (
        currentEmail &&
        item.channel?.ownerEmail &&
        item.channel.ownerEmail.toLowerCase() === currentEmail.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    },
    [currentEmail, currentUid, isOwnerAdmin]
  );

  // Cleanup local preview blob URL
  useEffect(() => {
    return () => {
      if (pubLocalPreviewUrl) {
        URL.revokeObjectURL(pubLocalPreviewUrl);
      }
    };
  }, [pubLocalPreviewUrl]);

  const loadHubData = useCallback(async () => {
    setLoading(true);
    try {
      const [allCreations, mineAll, allChannels, mineList] = await Promise.all([
        fetchPublishedCreationsApi({
          kind: kindFilter !== 'all' ? kindFilter : undefined,
          category: categoryFilter !== 'All' ? categoryFilter : undefined,
          channelId: channelFilterId || undefined,
          search: searchQuery.trim() || undefined,
          sort: sortBy,
        }),
        idToken
          ? fetchPublishedCreationsApi({
              mine: true,
              includeDrafts: true,
              sort: 'newest',
              idToken,
            }).catch(() => [])
          : Promise.resolve([]),
        fetchCreatorChannelsApi({ idToken }),
        idToken ? fetchCreatorChannelsApi({ idToken, mine: true }) : Promise.resolve([]),
      ]);
      setCreations(allCreations);
      setMyStudioCreations(mineAll);
      setChannels(allChannels);
      setMyChannels(mineList);
      if (mineList.length > 0) {
        setSelectedChannelId((prev) => prev || mineList[0].id);
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to load ApexNova Studio.');
    } finally {
      setLoading(false);
    }
  }, [
    categoryFilter,
    channelFilterId,
    idToken,
    kindFilter,
    onNotify,
    searchQuery,
    sortBy,
  ]);

  useEffect(() => {
    if (!open) return;
    void loadHubData();
  }, [open, loadHubData]);

  useEffect(() => {
    if (!open || !idToken) return;
    fetchStudioModerationStatusApi(idToken)
      .then((s) => setModerationStatus(s))
      .catch(() => undefined);
  }, [open, idToken]);

  // Fetch verified Web UPI intent when Promote modal is open on Web / itch.io
  useEffect(() => {
    if (!promoteItem || isGooglePlayBillingEnvironment()) {
      setPromoUpiIntent(null);
      setPromoUpiError(null);
      return;
    }
    let cancelled = false;
    setPromoUpiLoading(true);
    setPromoUpiError(null);
    void (async () => {
      try {
        const status = await fetchPublicUpiStatus();
        if (cancelled) return;
        setPromoUpiStatus(status);
        if (!status.upiConfigured) {
          setPromoUpiIntent(null);
          return;
        }
        if (!idToken) {
          setPromoUpiIntent(null);
          return;
        }
        const intent = await createVerifiedUpiIntent({
          idToken,
          itemId: `creator_promo_${promoteTier}`,
          billingCycle: 'one_time',
          quantity: 1,
        });
        if (!cancelled) {
          setPromoUpiIntent(intent);
        }
      } catch (err) {
        if (!cancelled) {
          setPromoUpiError(err instanceof Error ? err.message : 'Unable to prepare Web UPI checkout.');
        }
      } finally {
        if (!cancelled) {
          setPromoUpiLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [promoteItem, promoteTier, promoUpiNonce, idToken]);

  // Handle deep links (?watch=... or ?channel=... or /channel/@handle)
  useEffect(() => {
    if (!open) return;
    if (initialWatchId) {
      setLoadingWatch(true);
      fetchPublishedCreationByIdApi(initialWatchId)
        .then((item) => {
          setWatchItem(item);
          onConsumedDeepLink?.();
        })
        .catch(() => {
          onNotify?.('That creation could not be found.');
          onConsumedDeepLink?.();
        })
        .finally(() => setLoadingWatch(false));
    } else if (initialChannelHandle) {
      const target = channels.find(
        (c) => c.handle.toLowerCase() === initialChannelHandle.replace(/^@/, '').toLowerCase()
      );
      if (target) {
        setChannelFilterId(target.id);
        setTab('discover');
        onConsumedDeepLink?.();
      }
    }
  }, [channels, initialChannelHandle, initialWatchId, onConsumedDeepLink, onNotify, open]);

  // My Studio analytics + follower trophy stats (includes published & drafts owned by user)
  const myCreations = useMemo(() => {
    const merged = new Map<string, PublishedCreationItem>();
    for (const item of myStudioCreations) {
      merged.set(item.id, item);
    }
    for (const item of creations) {
      if (canManageItem(item) && !merged.has(item.id)) {
        merged.set(item.id, item);
      }
    }
    return Array.from(merged.values());
  }, [canManageItem, creations, myStudioCreations]);

  const myPublishedCount = useMemo(
    () => myCreations.filter((item) => item.moderationStatus !== 'draft').length,
    [myCreations]
  );
  const myDraftsCount = useMemo(
    () => myCreations.filter((item) => item.moderationStatus === 'draft').length,
    [myCreations]
  );
  const visibleMyCreations = useMemo(() => {
    if (contentFilter === 'drafts') {
      return myCreations.filter((item) => item.moderationStatus === 'draft');
    }
    if (contentFilter === 'published') {
      return myCreations.filter((item) => item.moderationStatus !== 'draft');
    }
    return myCreations;
  }, [contentFilter, myCreations]);

  const activeFilterChannel = useMemo(
    () => (channelFilterId ? channels.find((c) => c.id === channelFilterId) || null : null),
    [channelFilterId, channels]
  );

  const studioStats = useMemo(() => {
    const ownedChannelPool = myChannels.length > 0
      ? myChannels
      : isOwnerAdmin
      ? channels.filter((c) => c.isOfficial || c.ownerEmail?.toLowerCase() === OWNER_ADMIN_EMAIL)
      : [];
    const totalFollowers = ownedChannelPool.reduce((acc, ch) => acc + (ch.followersCount || 0), 0);
    const highestChannelFollowers = ownedChannelPool.reduce(
      (max, ch) => Math.max(max, ch.followersCount || 0),
      0
    );
    const trophyFollowerScore = Math.max(totalFollowers, highestChannelFollowers);
    const totalViews = myCreations.reduce((acc, c) => acc + (c.viewsCount || 0), 0);
    const totalLikes = myCreations.reduce((acc, c) => acc + (c.likesCount || 0), 0);
    const unlockedTrophies = getUnlockedTrophies(trophyFollowerScore);
    const nextTrophy = getNextTrophy(trophyFollowerScore);
    return {
      totalFollowers: trophyFollowerScore,
      totalViews,
      totalLikes,
      uploadsCount: myCreations.length,
      unlockedTrophies,
      nextTrophy,
    };
  }, [channels, isOwnerAdmin, myChannels, myCreations]);

  const handleOpenWatch = async (item: PublishedCreationItem) => {
    setWatchItem(item);
    onWatchChange?.(item.id);
    playUiSound('click');
    try {
      const fresh = await fetchPublishedCreationByIdApi(item.id, idToken);
      setWatchItem(fresh);
      setCreations((prev) => prev.map((c) => (c.id === fresh.id ? fresh : c)));
      setMyStudioCreations((prev) => prev.map((c) => (c.id === fresh.id ? fresh : c)));
    } catch {
      // keep existing card snapshot
    }
  };

  const handleCloseWatch = () => {
    setWatchItem(null);
    onWatchChange?.(null);
  };

  const handleSubmitPromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteItem) return;
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    const isPlay = isGooglePlayBillingEnvironment();
    const billingChannel = isPlay ? 'google_play' : 'web_upi';
    const refText = promotePaymentRef.trim() || (isPlay ? `PLAY-${Date.now()}` : '');
    if (!refText || refText.length < 6) {
      onNotify?.('Enter your verified 12-digit UPI UTR / transaction reference after paying to ApexNova Games.');
      return;
    }
    setPromotingBusy(true);
    try {
      if (!isPlay && promoUpiIntent?.intentId) {
        await verifyUtrSubmission({
          idToken,
          intentId: promoUpiIntent.intentId,
          utr: refText,
        });
      }
      const res = await promoteCreatorCreation(idToken, promoteItem.id, {
        tier: promoteTier,
        billingChannel,
        paymentReference: refText,
      });
      const isPending = Boolean(res.pendingVerification);
      const patchPromo = (c: PublishedCreationItem): PublishedCreationItem => {
        if (c.id !== promoteItem.id) return c;
        const baseTags = (c.tagsJson || []).filter((t) => !t.startsWith('promo_pending:'));
        const nextTags = isPending
          ? Array.from(new Set([...baseTags, `promo_pending:${promoteTier}`]))
          : Array.from(new Set([...baseTags, 'promoted', `promo:${promoteTier}`]));
        return {
          ...c,
          tagsJson: nextTags,
          endScreenJson: {
            ...(c.endScreenJson || { enabled: false, headline: '', ctaLabel: '', ctaUrl: '' }),
            promotion: res.promotion as Record<string, unknown>,
          } as PublishedCreationItem['endScreenJson'],
        };
      };
      setCreations((prev) => prev.map(patchPromo));
      setWatchItem((prev) => (prev ? patchPromo(prev) : null));
      setPromoteItem(null);
      setPromotePaymentRef('');
      setPromoUpiIntent(null);
      playUiSound('success');
      onNotify?.(
        res.message ||
          (isPending
            ? 'UPI UTR submitted to ApexNova Games and awaiting verification before spotlight goes live.'
            : 'Creation promoted! It now displays a Promoted spotlight badge across Discover.')
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to promote creation.');
    } finally {
      setPromotingBusy(false);
    }
  };

  const handleCopyShareLink = async (item: PublishedCreationItem) => {
    const url = `${window.location.origin}/videos/${encodeURIComponent(item.id)}`;
    const ok = await copyTextSafe(url);
    if (ok) {
      setCopiedId(item.id);
      playUiSound('copy');
      onNotify?.('Share link copied to clipboard!');
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } else {
      onNotify?.('Could not access clipboard.');
    }
  };

  const handleToggleLike = async (item: PublishedCreationItem) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    try {
      const res = await toggleLikeCreationApi(idToken, item.id);
      const patch = (c: PublishedCreationItem): PublishedCreationItem => {
        if (c.id !== item.id) return c;
        const set = new Set(c.likedByUids || []);
        if (currentUid) {
          if (res.liked) set.add(currentUid);
          else set.delete(currentUid);
        }
        return { ...c, likesCount: res.likesCount, likedByUids: Array.from(set) };
      };
      setCreations((prev) => prev.map(patch));
      setWatchItem((prev) => (prev ? patch(prev) : null));
      playUiSound('click');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update like.');
    }
  };

  const handleToggleFollow = async (channelId: string) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    try {
      const res = await toggleFollowChannelApi(idToken, channelId, currentDisplayName);
      setChannels((prev) =>
        prev.map((c) =>
          c.id === channelId
            ? { ...c, isFollowing: res.following, followersCount: res.followersCount }
            : c
        )
      );
      setMyChannels((prev) =>
        prev.map((c) =>
          c.id === channelId
            ? { ...c, isFollowing: res.following, followersCount: res.followersCount }
            : c
        )
      );
      setWatchItem((prev) =>
        prev && prev.channel?.id === channelId
          ? { ...prev, channel: { ...prev.channel, followersCount: res.followersCount } }
          : prev
      );
      playUiSound(res.following ? 'success' : 'click');
      onNotify?.(res.following ? 'Subscribed to channel!' : 'Unsubscribed from channel.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update subscription.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!watchItem || !commentInput.trim()) return;
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    setPostingComment(true);
    try {
      const res = await addCreationCommentApi({
        idToken,
        displayName: currentDisplayName,
        creationId: watchItem.id,
        text: commentInput.trim(),
      });
      setWatchItem((prev) => (prev ? { ...prev, commentsJson: res.comments } : null));
      setCreations((prev) =>
        prev.map((c) => (c.id === watchItem.id ? { ...c, commentsJson: res.comments } : c))
      );
      setCommentInput('');
      playUiSound('success');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleUploadPrimaryFile = async (file: File) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      setUploadError('File exceeds the 150 MB maximum upload size.');
      return;
    }

    setUploadError(null);
    const detectedKind = inferKindFromFile(file);
    setPubKind(detectedKind);
    if (!pubTitle.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleanName.length >= 2) setPubTitle(cleanName.slice(0, 120));
    }
    if (detectedKind === 'video') setPubCategory('Videos & Cinema');
    else if (detectedKind === 'image') setPubCategory('Art & Photography');
    else if (detectedKind === 'audio') setPubCategory('Music & Entertainment');

    // Immediate local preview so user sees their video/image right away!
    if (pubLocalPreviewUrl) URL.revokeObjectURL(pubLocalPreviewUrl);
    if (detectedKind === 'video' || detectedKind === 'image' || detectedKind === 'audio') {
      setPubLocalPreviewUrl(URL.createObjectURL(file));
    } else {
      setPubLocalPreviewUrl(null);
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadingMedia(true);
    setUploadPercent(2);
    setUploadLoadedBytes(0);
    setUploadTotalBytes(file.size);
    setUploadStageText(`Uploading ${file.name}…`);

    try {
      const uploaded = await uploadMediaFileApi(idToken, file, {
        signal: controller.signal,
        onProgress: ({ percent, loadedBytes, totalBytes }) => {
          setUploadPercent(percent);
          setUploadLoadedBytes(loadedBytes);
          setUploadTotalBytes(totalBytes);
          setUploadStageText(
            percent >= 99 ? 'Finalizing on server…' : `Uploading ${file.name} (${percent}%)`
          );
        },
      });
      setPubMediaUrl(uploaded.url);
      setPubMediaMime(uploaded.mimeType);
      setPubMediaName(uploaded.originalName);
      setPubMediaSize(uploaded.sizeBytes);

      // For images, automatically use the uploaded image as thumbnail too!
      if (detectedKind === 'image' && !pubThumbUrl) {
        setPubThumbUrl(uploaded.url);
      }

      // For videos without a thumbnail, auto-capture a frame thumbnail & upload it seamlessly!
      if (detectedKind === 'video' && !pubThumbUrl) {
        setUploadStageText('Generating video thumbnail…');
        const autoThumb = await generateVideoThumbnailFile(file);
        if (autoThumb && !controller.signal.aborted) {
          try {
            const uploadedThumb = await uploadMediaFileApi(idToken, autoThumb);
            setPubThumbUrl(uploadedThumb.url);
          } catch {
            // Non-fatal: video still plays cleanly without custom thumbnail
          }
        }
      }

      setUploadPercent(100);
      setUploadStageText('Upload complete — ready to publish!');
      playUiSound('success');
      onNotify?.(`${file.name} uploaded (100%) — click Publish to go live!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setUploadError(msg);
      if (msg !== 'Upload cancelled.') {
        onNotify?.(msg);
      }
    } finally {
      setUploadingMedia(false);
      uploadAbortRef.current = null;
    }
  };

  const handleCancelActiveUpload = () => {
    uploadAbortRef.current?.abort();
    setUploadingMedia(false);
    setUploadPercent(0);
    setUploadStageText('Upload cancelled.');
  };

  const handleUploadThumbnailFile = async (file: File) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    setUploadingThumb(true);
    setThumbUploadPercent(5);
    try {
      const res = await uploadMediaFileApi(idToken, file, {
        onProgress: ({ percent }) => setThumbUploadPercent(percent),
      });
      setPubThumbUrl(res.url);
      setThumbUploadPercent(100);
      playUiSound('success');
      onNotify?.('Custom thumbnail uploaded!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Thumbnail upload failed.');
    } finally {
      setUploadingThumb(false);
    }
  };

  const openCreateChannelModal = () => {
    setEditingChannelId(null);
    setNewChName('');
    setNewChHandle('');
    setNewChBio('');
    setNewChEmoji('⚡');
    setNewChBanner(BANNER_PRESETS[0].id);
    setNewChIconUrl(null);
    setNewChAvatarUrl(null);
    setNewChBannerUrl(null);
    setShowCreateChannel(true);
  };

  const openEditChannelModal = (ch: Partial<CreatorChannelItem> & { id: string }) => {
    const full = channels.find((item) => item.id === ch.id);
    setEditingChannelId(ch.id);
    setNewChName(ch.name || full?.name || '');
    setNewChHandle(ch.handle || full?.handle || '');
    setNewChBio(ch.bio ?? full?.bio ?? '');
    setNewChEmoji(ch.avatarEmoji || full?.avatarEmoji || '⚡');
    setNewChBanner(ch.bannerGradient || full?.bannerGradient || BANNER_PRESETS[0].id);
    setNewChIconUrl(ch.iconUrl ?? full?.iconUrl ?? null);
    setNewChAvatarUrl(ch.avatarUrl ?? full?.avatarUrl ?? null);
    setNewChBannerUrl(ch.bannerUrl ?? full?.bannerUrl ?? null);
    setShowCreateChannel(true);
  };

  const handleUploadChannelAsset = async (
    assetKind: 'icon' | 'avatar' | 'banner',
    file: File
  ) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (!file.type.startsWith('image/')) {
      onNotify?.('Please upload an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    setUploadingChAsset(assetKind);
    try {
      const res = await uploadMediaFileApi(idToken, file);
      if (assetKind === 'icon') setNewChIconUrl(res.url);
      else if (assetKind === 'avatar') setNewChAvatarUrl(res.url);
      else setNewChBannerUrl(res.url);
      playUiSound('success');
      onNotify?.(`Channel ${assetKind} uploaded!`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : `Failed to upload channel ${assetKind}.`);
    } finally {
      setUploadingChAsset(null);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (newChName.trim().length < 2) {
      onNotify?.('Channel name must be at least 2 characters.');
      return;
    }
    if (uploadingChAsset) {
      onNotify?.('Please wait for your channel image upload to finish.');
      return;
    }
    setCreatingChannel(true);
    try {
      if (editingChannelId) {
        const updated = await updateCreatorChannelApi({
          idToken,
          channelId: editingChannelId,
          name: newChName.trim(),
          handle: newChHandle.trim() || undefined,
          bio: newChBio.trim(),
          avatarEmoji: newChEmoji,
          iconUrl: newChIconUrl,
          avatarUrl: newChAvatarUrl,
          bannerUrl: newChBannerUrl,
          bannerGradient: newChBanner,
        });
        setMyChannels((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setChannels((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setCreations((prev) =>
          prev.map((cr) =>
            cr.channel?.id === updated.id ? { ...cr, channel: { ...cr.channel, ...updated } } : cr
          )
        );
        setWatchItem((prev) =>
          prev && prev.channel?.id === updated.id
            ? { ...prev, channel: { ...prev.channel, ...updated } }
            : prev
        );
        setShowCreateChannel(false);
        setEditingChannelId(null);
        playUiSound('success');
        onNotify?.(`Channel "${updated.name}" branding updated!`);
      } else {
        const created = await createCreatorChannelApi({
          idToken,
          name: newChName.trim(),
          handle: newChHandle.trim() || undefined,
          bio: newChBio.trim() || undefined,
          avatarEmoji: newChEmoji,
          iconUrl: newChIconUrl,
          avatarUrl: newChAvatarUrl,
          bannerUrl: newChBannerUrl,
          bannerGradient: newChBanner,
        });
        setMyChannels((prev) => [created, ...prev]);
        setChannels((prev) => [created, ...prev]);
        setSelectedChannelId(created.id);
        setNewChName('');
        setNewChHandle('');
        setNewChBio('');
        setNewChIconUrl(null);
        setNewChAvatarUrl(null);
        setNewChBannerUrl(null);
        setShowCreateChannel(false);
        playUiSound('success');
        onNotify?.(`Channel "${created.name}" created!`);
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not save channel.');
    } finally {
      setCreatingChannel(false);
    }
  };

  const ensureUploadChannel = async (): Promise<string | null> => {
    if (selectedChannelId) return selectedChannelId;
    if (myChannels.length > 0) {
      setSelectedChannelId(myChannels[0].id);
      return myChannels[0].id;
    }
    if (!idToken) {
      onRequireSignIn();
      return null;
    }
    const baseName = (currentDisplayName || 'Creator').trim().slice(0, 40);
    const created = await createCreatorChannelApi({
      idToken,
      name: `${baseName} Studio`,
      bio: 'Official creator channel on APEXNOVA Studio.',
      avatarEmoji: '⚡',
      bannerGradient: BANNER_PRESETS[0].id,
    });
    setMyChannels((prev) => [created, ...prev]);
    setChannels((prev) => [created, ...prev]);
    setSelectedChannelId(created.id);
    return created.id;
  };

  const submitCreation = async (isDraft: boolean) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (uploadingMedia || uploadingThumb) {
      onNotify?.(
        `Wait for your media & thumbnail uploads to reach 100% before ${isDraft ? 'saving your draft' : 'publishing'}.`
      );
      return;
    }
    const cleanTitle = pubTitle.trim();
    if (!isDraft && cleanTitle.length < 2) {
      setUploadError('Please enter a title (at least 2 characters).');
      return;
    }
    const resolvedTitle =
      cleanTitle ||
      (pubMediaName ? pubMediaName.replace(/\.[^.]+$/, '').slice(0, 120) : '') ||
      'Untitled Draft';

    if (isDraft) setSavingDraft(true);
    else setPublishing(true);
    setUploadError(null);
    try {
      const targetChannelId = await ensureUploadChannel();
      if (!targetChannelId) return;

      const parsedTags = pubTags
        .split(',')
        .map((t) => t.trim().replace(/^#+/, ''))
        .filter(Boolean);

      const created = await publishCreationApi({
        idToken,
        channelId: targetChannelId,
        kind: pubKind,
        title: resolvedTitle,
        description: pubDescription.trim(),
        category: pubCategory,
        tags: parsedTags,
        mediaUrl: pubMediaUrl,
        mediaMimeType: pubMediaMime,
        mediaFileName: pubMediaName,
        mediaSizeBytes: pubMediaSize,
        thumbnailUrl: pubThumbUrl || (pubKind === 'image' ? pubMediaUrl : null),
        htmlGameCode: pubKind === 'game' && pubGameCode.trim() ? pubGameCode : null,
        promptText: pubKind === 'prompt' && pubPromptText.trim() ? pubPromptText : null,
        madeOutsideApex: pubMadeOutside,
        endScreen: pubEndScreenEnabled
          ? {
              enabled: true,
              headline: pubEndHeadline.trim() || 'Thanks for watching!',
              ctaLabel: pubEndCtaLabel.trim() || 'Visit Channel',
              ctaUrl: pubEndCtaUrl.trim() || undefined,
              showSubscribeButton: true,
            }
          : null,
        isDraft,
      });

      setMyStudioCreations((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      if (!isDraft) {
        setCreations((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      }

      // Reset upload form cleanly
      setPubTitle('');
      setPubDescription('');
      setPubTags('');
      setPubMediaUrl(null);
      setPubMediaMime(null);
      setPubMediaName(null);
      setPubMediaSize(null);
      if (pubLocalPreviewUrl) URL.revokeObjectURL(pubLocalPreviewUrl);
      setPubLocalPreviewUrl(null);
      setPubThumbUrl(null);
      setPubGameCode('');
      setPubPromptText('');
      setUploadPercent(0);
      setUploadStageText('');
      playUiSound('success');
      if (isDraft) {
        onNotify?.(`Saved "${created.title}" to Drafts! Resume or publish anytime from My Content.`);
        setContentFilter('drafts');
        setTab('content');
        onTabChange?.('content');
      } else {
        onNotify?.(`Published "${created.title}" live on ApexNova Studio!`);
        setContentFilter('all');
        setTab('content');
        onTabChange?.('content');
        setWatchItem(created);
        onWatchChange?.(created.id);
      }
      void loadHubData();
    } catch (err) {
      const modErr = err as StudioModerationError;
      setUploadError(
        modErr.message || (isDraft ? 'Could not save draft.' : 'Could not publish creation.')
      );
      onNotify?.(
        modErr.message || (isDraft ? 'Could not save draft.' : 'Could not publish creation.')
      );
    } finally {
      setPublishing(false);
      setSavingDraft(false);
    }
  };

  const handlePublishCreation = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreation(false);
  };

  const handlePublishDraftNow = async (item: PublishedCreationItem) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    try {
      const updated = await updatePublishedCreationApi({
        idToken,
        creationId: item.id,
        isDraft: false,
      });
      setMyStudioCreations((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, ...updated, channel: updated.channel || c.channel } : c))
      );
      setCreations((prev) => [
        { ...updated, channel: updated.channel || item.channel },
        ...prev.filter((c) => c.id !== updated.id),
      ]);
      setWatchItem((prev) =>
        prev && prev.id === updated.id
          ? { ...prev, ...updated, channel: updated.channel || prev.channel }
          : prev
      );
      playUiSound('success');
      onNotify?.(`"${updated.title}" is now live on Discover Feed!`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not publish draft.');
    }
  };

  const openEditModal = (item: PublishedCreationItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditDescription(item.description || '');
    setEditCategory(item.category || 'General');
    setEditKind((item.kind as StudioCreationKind) || 'video');
    setEditTags((item.tagsJson || []).join(', '));
    setEditThumbUrl(item.thumbnailUrl || null);
    setEditMediaUrl(item.mediaUrl || null);
    setEditMediaMime(item.mediaMimeType || null);
    setEditMediaName(item.mediaFileName || null);
    setEditMediaSize(item.mediaSizeBytes ?? null);
    setUploadingEditMedia(false);
    setEditMediaPercent(0);
  };

  const handleUploadEditMediaFile = async (file: File) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      onNotify?.('File exceeds the 150 MB maximum upload size.');
      return;
    }
    setUploadingEditMedia(true);
    setEditMediaPercent(2);
    try {
      const uploaded = await uploadMediaFileApi(idToken, file, {
        onProgress: ({ percent }) => setEditMediaPercent(percent),
      });
      const detectedKind = inferKindFromFile(file);
      setEditMediaUrl(uploaded.url);
      setEditMediaMime(uploaded.mimeType);
      setEditMediaName(uploaded.originalName);
      setEditMediaSize(uploaded.sizeBytes);
      setEditKind(detectedKind);

      if (detectedKind === 'image') {
        setEditThumbUrl(uploaded.url);
      } else if (detectedKind === 'video' && !editThumbUrl) {
        const autoThumb = await generateVideoThumbnailFile(file);
        if (autoThumb) {
          try {
            const uploadedThumb = await uploadMediaFileApi(idToken, autoThumb);
            setEditThumbUrl(uploadedThumb.url);
          } catch {
            // non-fatal
          }
        }
      }
      setEditMediaPercent(100);
      playUiSound('success');
      onNotify?.(`Replacement media "${file.name}" uploaded (100%)! Click Save Changes to apply.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to upload replacement media.');
    } finally {
      setUploadingEditMedia(false);
    }
  };

  const handleSaveEdit = async (e?: React.FormEvent, overrideIsDraft?: boolean) => {
    e?.preventDefault();
    if (!editingItem || !idToken) {
      onRequireSignIn();
      return;
    }
    if (uploadingEditMedia || uploadingEditThumb) {
      onNotify?.('Please wait for your new media/thumbnail upload to finish.');
      return;
    }
    setSavingEdit(true);
    try {
      const updated = await updatePublishedCreationApi({
        idToken,
        creationId: editingItem.id,
        title: editTitle.trim(),
        description: editDescription.trim(),
        category: editCategory,
        kind: editKind,
        tags: editTags
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean),
        thumbnailUrl: editThumbUrl,
        mediaUrl: editMediaUrl,
        mediaMimeType: editMediaMime,
        mediaFileName: editMediaName,
        mediaSizeBytes: editMediaSize,
        isDraft: overrideIsDraft,
      });
      const merged = { ...editingItem, ...updated, channel: updated.channel || editingItem.channel };
      setMyStudioCreations((prev) => prev.map((c) => (c.id === updated.id ? merged : c)));
      if (merged.moderationStatus === 'draft') {
        setCreations((prev) => prev.filter((c) => c.id !== updated.id));
      } else {
        setCreations((prev) => {
          const exists = prev.some((c) => c.id === updated.id);
          return exists ? prev.map((c) => (c.id === updated.id ? merged : c)) : [merged, ...prev];
        });
      }
      setWatchItem((prev) => (prev && prev.id === updated.id ? merged : prev));
      setEditingItem(null);
      playUiSound('success');
      if (overrideIsDraft === false) {
        onNotify?.(`Published "${updated.title}" live on Discover!`);
      } else if (overrideIsDraft === true) {
        onNotify?.(`Saved "${updated.title}" as a draft.`);
      } else {
        onNotify?.(`Saved changes to "${updated.title}"!`);
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not save edits.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || !idToken) {
      onRequireSignIn();
      return;
    }
    setDeletingBusy(true);
    try {
      await deletePublishedCreationApi(idToken, deletingItem.id);
      setCreations((prev) => prev.filter((c) => c.id !== deletingItem.id));
      setMyStudioCreations((prev) => prev.filter((c) => c.id !== deletingItem.id));
      if (watchItem?.id === deletingItem.id) {
        setWatchItem(null);
      }
      playUiSound('click');
      onNotify?.(`Deleted "${deletingItem.title}" permanently.`);
      setDeletingItem(null);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not delete creation.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagModalItem || !idToken) {
      onRequireSignIn();
      return;
    }
    setSubmittingFlag(true);
    try {
      const res = await flagPublishedCreationApi({
        idToken,
        creationId: flagModalItem.id,
        category: flagCategory,
        reason: flagReason.trim() || undefined,
      });
      if (res.removed) {
        setCreations((prev) => prev.filter((c) => c.id !== flagModalItem.id));
        if (watchItem?.id === flagModalItem.id) setWatchItem(null);
        onNotify?.('Flag recorded — content was removed by Safety Shield.');
      } else {
        onNotify?.(
          res.alreadyFlagged
            ? 'You have already reported this item.'
            : 'Safety report submitted. Thank you for keeping Studio safe.'
        );
      }
      setFlagModalItem(null);
      setFlagReason('');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not submit safety report.');
    } finally {
      setSubmittingFlag(false);
    }
  };

  const renderThumbnailMedia = (item: PublishedCreationItem, className = 'w-full h-full object-cover') => {
    const thumbSrc = resolveStudioMediaUrl(item.thumbnailUrl);
    const mediaSrc = resolveStudioMediaUrl(item.mediaUrl);
    const showImg = thumbSrc || (isImageMedia(item) ? mediaSrc : '');

    if (showImg) {
      return (
        <img
          src={showImg}
          alt={item.title}
          loading="lazy"
          className={className}
          onError={(e) => {
            const el = e.currentTarget;
            if (mediaSrc && el.src !== mediaSrc && isImageMedia(item)) {
              el.src = mediaSrc;
            } else {
              const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
              el.src = `${base}assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png`;
            }
          }}
        />
      );
    }

    if (isVideoMedia(item) && mediaSrc) {
      return (
        <video
          src={mediaSrc}
          preload="metadata"
          muted
          playsInline
          className={className}
        />
      );
    }

    return (
      <div
        className={`w-full h-full bg-gradient-to-br ${
          item.channel?.bannerGradient || 'from-blue-600 via-indigo-600 to-violet-700'
        } flex flex-col items-center justify-center p-4 text-white/90`}
      >
        {item.kind === 'game' ? (
          <Gamepad2 className="w-10 h-10 mb-1.5 opacity-90" />
        ) : item.kind === 'audio' ? (
          <Music className="w-10 h-10 mb-1.5 opacity-90" />
        ) : item.kind === 'code' ? (
          <Code2 className="w-10 h-10 mb-1.5 opacity-90" />
        ) : item.kind === 'prompt' ? (
          <Sparkles className="w-10 h-10 mb-1.5 opacity-90" />
        ) : item.kind === 'document' ? (
          <FileText className="w-10 h-10 mb-1.5 opacity-90" />
        ) : (
          <Package className="w-10 h-10 mb-1.5 opacity-90" />
        )}
        <span className="text-[11px] font-semibold uppercase tracking-wider opacity-85">
          {item.kind}
        </span>
      </div>
    );
  };

  const renderChannelAvatar = (
    ch?: Partial<CreatorChannelItem> | null,
    sizeClass = 'w-10 h-10',
    textSizeClass = 'text-lg'
  ) => {
    const avatarSrc = resolveStudioMediaUrl(ch?.avatarUrl);
    const iconSrc = resolveStudioMediaUrl(ch?.iconUrl);
    return (
      <div className={`relative ${sizeClass} shrink-0`}>
        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt={ch?.name || 'Channel avatar'}
            className={`${sizeClass} rounded-xl object-cover border border-white/25 shadow-sm`}
          />
        ) : (
          <div
            className={`${sizeClass} rounded-xl bg-gradient-to-br ${
              ch?.bannerGradient || 'from-[#2E7BFF] to-[#9333EA]'
            } flex items-center justify-center ${textSizeClass} text-white shadow-sm`}
          >
            {ch?.avatarEmoji || '⚡'}
          </div>
        )}
        {iconSrc && (
          <img
            src={iconSrc}
            alt=""
            className="w-4 h-4 rounded-md object-cover border border-white dark:border-[#0B1120] absolute -bottom-1 -right-1 shadow bg-slate-900"
          />
        )}
      </div>
    );
  };

  const navItems: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }> = [
    { id: 'discover', label: 'Discover Feed', icon: Tv, count: creations.length },
    { id: 'dashboard', label: 'Studio & Trophies', icon: Trophy, count: studioStats.unlockedTrophies.length },
    { id: 'content', label: 'My Content', icon: Film, count: myCreations.length },
    { id: 'upload', label: 'Upload Video / File', icon: Upload },
    { id: 'channels', label: 'Channels', icon: Users, count: channels.length },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          {...MOTION_MODAL_BACKDROP}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ApexNova Tube — APEXNOVA Studio"
        >
          <motion.div
            {...MOTION_MODAL_PANEL}
            transition={{ duration: 0.2, ease: APEX_EASE }}
            className="w-full max-w-[1340px] h-[94dvh] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-[#F8FAFD] dark:bg-[#070B16] text-slate-900 dark:text-[#F4F7FC] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Top ApexNova Tube Studio Header Bar */}
            <div className="h-[60px] px-3 sm:px-5 border-b border-slate-200 dark:border-[#1A2542] bg-white dark:bg-[#0B1120] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899] flex items-center justify-center text-white shadow-md shrink-0">
                  <Tv className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm sm:text-base font-bold font-display tracking-tight truncate">
                      ApexNova Tube
                    </h2>
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      APEXNOVA Creator Studio
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate hidden sm:block">
                    Upload videos up to 150 MB · Save Drafts · Customize channel icon &amp; banner · Promote with Verified Web UPI
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="/apexnova-tube"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex min-h-[38px] px-3 rounded-xl border border-pink-500/40 bg-pink-500/10 hover:bg-pink-500/20 text-pink-700 dark:text-pink-200 text-xs font-bold items-center gap-1.5 transition-colors"
                  title="Open ApexNova Tube in a dedicated tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open ApexNova Tube Tab</span>
                </a>
                <a
                  href={apiUrl('/api/release/apexnova-tube.zip')}
                  download="apexnova-tube.zip"
                  className="hidden lg:inline-flex min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] bg-white dark:bg-[#0D1529] text-slate-700 dark:text-[#C5D2E8] text-xs font-semibold items-center gap-1.5 transition-colors"
                  title="Download ready-to-run ApexNova Tube standalone project (.zip)"
                >
                  <Download className="w-3.5 h-3.5 text-[#2E7BFF]" />
                  <span>Download ApexNova Tube Project</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    selectTab('upload');
                    playUiSound('click');
                  }}
                  className="min-h-[38px] px-3 sm:px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] hover:brightness-110 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-md transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create / Upload</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:bg-slate-100 dark:hover:bg-[#141E36] inline-flex items-center justify-center text-slate-500 dark:text-[#9BB0D4]"
                  aria-label="Close APEXNOVA Studio"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
            </div>

            {/* Mobile Horizontal Tabs */}
            <div className="md:hidden flex items-center gap-1.5 px-3 py-2 border-b border-slate-200 dark:border-[#1A2542] bg-white dark:bg-[#0B1120] overflow-x-auto shrink-0">
              {navItems.map((nav) => {
                const Icon = nav.icon;
                const active = tab === nav.id && !watchItem;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => selectTab(nav.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#2E7BFF] text-white'
                        : 'bg-slate-100 dark:bg-[#131C33] text-slate-700 dark:text-[#C5D2E8]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{nav.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body: Left YouTube Studio Sidebar + Main Canvas */}
            <div className="flex flex-1 min-h-0 overflow-hidden">
              {/* Desktop Studio Left Sidebar */}
              <aside className="hidden md:flex flex-col w-60 border-r border-slate-200 dark:border-[#1A2542] bg-white dark:bg-[#0B1120] p-3 shrink-0 justify-between overflow-y-auto">
                <div className="space-y-4">
                  {/* Creator Mini Profile */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200/80 dark:border-[#1E2B4A] overflow-hidden text-center">
                    <div
                      className={`h-10 bg-gradient-to-r ${
                        myChannels[0]?.bannerGradient || 'from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899]'
                      } bg-cover bg-center`}
                      style={
                        myChannels[0]?.bannerUrl
                          ? { backgroundImage: `url(${resolveStudioMediaUrl(myChannels[0].bannerUrl)})` }
                          : undefined
                      }
                    />
                    <div className="p-3 -mt-6 space-y-1.5">
                      <div className="flex justify-center">
                        {renderChannelAvatar(myChannels[0], 'w-12 h-12', 'text-xl')}
                      </div>
                      <div className="text-xs font-bold truncate">
                        {myChannels[0]?.name || currentDisplayName || 'Creator Studio'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                        {formatCount(studioStats.totalFollowers)} followers · {studioStats.uploadsCount} uploads
                      </div>
                      {myChannels[0] && (
                        <button
                          type="button"
                          onClick={() => openEditChannelModal(myChannels[0])}
                          className="w-full py-1 rounded-lg border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#86B6FF] text-[10px] font-bold hover:bg-[#2E7BFF]/18 inline-flex items-center justify-center gap-1"
                        >
                          <Palette className="w-3 h-3" />
                          <span>Customize Channel</span>
                        </button>
                      )}
                      {studioStats.nextTrophy && (
                        <div className="pt-1">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-amber-600 dark:text-amber-300 mb-1">
                            <span>Next: {studioStats.nextTrophy.iconEmoji} {studioStats.nextTrophy.followersRequired}</span>
                            <span className="tabular-nums">
                              {Math.min(
                                100,
                                Math.round(
                                  (studioStats.totalFollowers / studioStats.nextTrophy.followersRequired) * 100
                                )
                              )}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#1E2B4A] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (studioStats.totalFollowers / studioStats.nextTrophy.followersRequired) * 100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Nav Links */}
                  <nav className="space-y-1">
                    {navItems.map((nav) => {
                      const Icon = nav.icon;
                      const active = tab === nav.id && !watchItem;
                      return (
                        <button
                          key={nav.id}
                          type="button"
                          onClick={() => selectTab(nav.id)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#86B6FF]'
                              : 'text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-100 dark:hover:bg-[#141F3A]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{nav.label}</span>
                          </span>
                          {typeof nav.count === 'number' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-[#1B2742] tabular-nums">
                              {nav.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {/* Safety Standing Footer */}
                <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Studio Safety Standing</span>
                  </div>
                  <div className="opacity-85">
                    {moderationStatus
                      ? `Strikes: ${moderationStatus.strikesCount}/${moderationStatus.maxStrikes}`
                      : 'All uploads protected by ApexNova Safety Shield'}
                  </div>
                </div>
              </aside>

              {/* Main Scrollable Content Area */}
              <div className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-6">
                {/* ========================================================= */}
                {/* WATCH THEATER VIEW */}
                {/* ========================================================= */}
                {watchItem ? (
                  <div className="max-w-5xl mx-auto space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleCloseWatch}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1529] text-xs font-semibold hover:border-[#2E7BFF] transition-colors"
                      >
                        ← Back to Studio
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        {canManageItem(watchItem) && (
                          <>
                            {watchItem.moderationStatus === 'draft' && (
                              <button
                                type="button"
                                onClick={() => void handlePublishDraftNow(watchItem)}
                                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Publish Draft Live</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPromoteItem(watchItem)}
                              className="px-3 py-1.5 rounded-xl border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>{(watchItem.tagsJson || []).includes('promoted') ? 'Promoted' : 'Promote'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(watchItem)}
                              className="px-3 py-1.5 rounded-xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Video / Info</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingItem(watchItem)}
                              className="px-3 py-1.5 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyShareLink(watchItem)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1529] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#2E7BFF]"
                        >
                          {copiedId === watchItem.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
                          )}
                          <span>{copiedId === watchItem.id ? 'Copied Link!' : 'Copy Link'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Media Stage */}
                    <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-black shadow-xl">
                      {loadingWatch ? (
                        <div className="aspect-video flex items-center justify-center text-white/70 gap-2">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-sm">Loading media…</span>
                        </div>
                      ) : isVideoMedia(watchItem) && watchItem.mediaUrl ? (
                        <video
                          key={watchItem.id}
                          src={resolveStudioMediaUrl(watchItem.mediaUrl)}
                          poster={resolveStudioMediaUrl(watchItem.thumbnailUrl) || undefined}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-[62dvh] bg-black"
                        />
                      ) : isImageMedia(watchItem) && (watchItem.mediaUrl || watchItem.thumbnailUrl) ? (
                        <div className="w-full bg-[#060913] flex items-center justify-center p-4">
                          <img
                            src={resolveStudioMediaUrl(watchItem.mediaUrl || watchItem.thumbnailUrl)}
                            alt={watchItem.title}
                            className="max-h-[62dvh] max-w-full rounded-xl object-contain shadow-lg"
                            onError={(e) => {
                              const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
                              e.currentTarget.src = `${base}assets/aistudio/Neon_Robot_Chatbot_Icon_cfaf8223.png`;
                            }}
                          />
                        </div>
                      ) : isAudioMedia(watchItem) && watchItem.mediaUrl ? (
                        <div className="p-8 bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#3B0764] flex flex-col items-center gap-4">
                          <Music className="w-14 h-14 text-sky-400" />
                          <div className="text-white font-bold text-lg">{watchItem.title}</div>
                          <audio
                            src={resolveStudioMediaUrl(watchItem.mediaUrl)}
                            controls
                            className="w-full max-w-lg"
                          />
                        </div>
                      ) : watchItem.htmlGameCode ? (
                        <iframe
                          title={watchItem.title}
                          srcDoc={watchItem.htmlGameCode}
                          sandbox="allow-scripts allow-pointer-lock"
                          className="w-full h-[62dvh] bg-white border-0"
                        />
                      ) : watchItem.promptText ? (
                        <div className="p-6 bg-[#0B1224] text-slate-100 space-y-3">
                          <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                            AI Prompt Workflow
                          </div>
                          <pre className="whitespace-pre-wrap text-sm font-mono bg-[#060913] p-4 rounded-xl border border-[#1E2B4A]">
                            {watchItem.promptText}
                          </pre>
                          <button
                            type="button"
                            onClick={() => {
                              onUsePromptInChat(watchItem.promptText || '');
                              onClose();
                            }}
                            className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-2"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>Run Prompt in APEXNOVA Chat</span>
                          </button>
                        </div>
                      ) : watchItem.mediaUrl ? (
                        <div className="p-8 bg-[#0B1224] text-center space-y-3 text-white">
                          <FileText className="w-12 h-12 mx-auto text-sky-400" />
                          <div className="font-semibold">{watchItem.mediaFileName || watchItem.title}</div>
                          <a
                            href={resolveStudioMediaUrl(watchItem.mediaUrl)}
                            download={watchItem.mediaFileName || undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download File ({formatBytes(watchItem.mediaSizeBytes)})</span>
                          </a>
                        </div>
                      ) : (
                        <div className="aspect-video flex items-center justify-center text-white/70 text-sm">
                          No media attached.
                        </div>
                      )}
                    </div>

                    {/* Title, Stats, Channel Bar & Actions */}
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-4 sm:p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-lg sm:text-xl font-bold font-display">{watchItem.title}</h3>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-[#8E9FBE]">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Eye className="w-3.5 h-3.5" />
                              {formatCount(watchItem.viewsCount)} views
                            </span>
                            <span>{formatRelativeDate(watchItem.createdAt)}</span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#141F3A] font-medium">
                              {watchItem.category}
                            </span>
                            {watchItem.mediaSizeBytes ? (
                              <span>{formatBytes(watchItem.mediaSizeBytes)}</span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleLike(watchItem)}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                              currentUid && watchItem.likedByUids?.includes(currentUid)
                                ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                : 'border-slate-200 dark:border-[#1E2B4A] hover:border-rose-400'
                            }`}
                          >
                            <Heart className="w-4 h-4" />
                            <span className="tabular-nums">{formatCount(watchItem.likesCount)}</span>
                          </button>

                          {watchItem.mediaUrl && (
                            <a
                              href={resolveStudioMediaUrl(watchItem.mediaUrl)}
                              download={watchItem.mediaFileName || undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => setFlagModalItem(watchItem)}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-amber-500 text-xs font-semibold text-slate-500 hover:text-amber-500 inline-flex items-center gap-1.5"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>Report</span>
                          </button>
                        </div>
                      </div>

                      {/* Channel Row */}
                      {watchItem.channel && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-[#1A2542]">
                          <button
                            type="button"
                            onClick={() => {
                              const handle = watchItem.channel.handle;
                              setChannelFilterId(watchItem.channel.id);
                              selectTab('discover');
                              onChannelChange?.(handle);
                            }}
                            className="flex items-center gap-3 min-w-0 text-left group"
                          >
                            {renderChannelAvatar(watchItem.channel, 'w-11 h-11', 'text-lg')}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-sm font-bold truncate group-hover:text-[#2E7BFF] transition-colors">
                                <span>{watchItem.channel.name}</span>
                                {watchItem.channel.isOfficial && (
                                  <BadgeCheck className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-[#8E9FBE] flex items-center gap-2">
                                <span>@{watchItem.channel.handle}</span>
                                <span>·</span>
                                <span className="tabular-nums">
                                  {formatCount(watchItem.channel.followersCount)} followers
                                </span>
                                {getUnlockedTrophies(watchItem.channel.followersCount).length > 0 && (
                                  <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                                    <Trophy className="w-3 h-3" />
                                    {
                                      getUnlockedTrophies(watchItem.channel.followersCount).slice(-1)[0]
                                        .title
                                    }
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-2">
                            {canManageChannel(watchItem.channel) && (
                              <button
                                type="button"
                                onClick={() => openEditChannelModal(watchItem.channel)}
                                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Palette className="w-3.5 h-3.5" />
                                <span>Customize</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleToggleFollow(watchItem.channel.id)}
                              className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Follow Channel</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {watchItem.description && (
                        <p className="text-sm text-slate-700 dark:text-[#C5D2E8] whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-[#0F172A] p-3.5 rounded-xl">
                          {watchItem.description}
                        </p>
                      )}

                      {watchItem.tagsJson?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {watchItem.tagsJson.map((tag) => (
                            <span
                              key={tag}
                              className="px-2.5 py-1 rounded-lg bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-medium"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Comments Section */}
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-4 sm:p-5 space-y-4">
                      <h4 className="text-sm font-bold flex items-center gap-2">
                        <MessageCircle className="w-4 h-4 text-[#2E7BFF]" />
                        <span>Comments ({watchItem.commentsJson?.length || 0})</span>
                      </h4>
                      <form onSubmit={handlePostComment} className="flex gap-2">
                        <input
                          type="text"
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          placeholder="Add a comment…"
                          className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm focus:outline-none focus:border-[#2E7BFF]"
                        />
                        <button
                          type="submit"
                          disabled={postingComment || !commentInput.trim()}
                          className="px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          {postingComment ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          <span>Post</span>
                        </button>
                      </form>
                      <div className="space-y-2.5">
                        {(watchItem.commentsJson || []).length === 0 ? (
                          <div className="text-xs text-slate-500 dark:text-[#8E9FBE] py-2">
                            No comments yet. Be the first to comment!
                          </div>
                        ) : (
                          watchItem.commentsJson.map((cm) => (
                            <div
                              key={cm.id}
                              className="p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200/60 dark:border-[#1A2542] space-y-1"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold">{cm.authorName}</span>
                                <span className="text-slate-400">{formatRelativeDate(cm.createdAt)}</span>
                              </div>
                              <p className="text-xs sm:text-sm text-slate-700 dark:text-[#DCE5F5]">
                                {cm.text}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ) : tab === 'dashboard' ? (
                  /* ========================================================= */
                  /* STUDIO DASHBOARD & FOLLOWER TROPHIES (STARTING AT 10!) */
                  /* ========================================================= */
                  <div className="max-w-5xl mx-auto space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-bold font-display flex items-center gap-2">
                          <LayoutDashboard className="w-5 h-5 text-[#2E7BFF]" />
                          <span>Creator Dashboard &amp; Follower Trophies</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                          Track your views, likes, uploads, and unlock Studio Trophies starting at just 10 followers!
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('upload')}
                        className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload New Video / Media</span>
                      </button>
                    </div>

                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        { label: 'Total Followers', value: formatCount(studioStats.totalFollowers), icon: Users, color: 'text-[#2E7BFF]' },
                        { label: 'Total Views', value: formatCount(studioStats.totalViews), icon: Eye, color: 'text-emerald-500' },
                        { label: 'Total Likes', value: formatCount(studioStats.totalLikes), icon: Heart, color: 'text-rose-500' },
                        { label: 'Trophies Unlocked', value: `${studioStats.unlockedTrophies.length}/${FOLLOWER_TROPHY_TIERS.length}`, icon: Trophy, color: 'text-amber-500' },
                      ].map((kpi) => {
                        const Icon = kpi.icon;
                        return (
                          <div
                            key={kpi.label}
                            className="p-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                                {kpi.label}
                              </span>
                              <Icon className={`w-4 h-4 ${kpi.color}`} />
                            </div>
                            <div className="text-2xl font-bold font-display tabular-nums">
                              {kpi.value}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Next Trophy Milestone Progress Banner */}
                    {studioStats.nextTrophy && (
                      <div className="p-5 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-orange-500/10 to-purple-500/12 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${studioStats.nextTrophy.gradient} flex items-center justify-center text-2xl shadow-md`}>
                              {studioStats.nextTrophy.iconEmoji}
                            </div>
                            <div>
                              <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                                Next Creator Trophy Milestone
                              </div>
                              <div className="text-base font-bold">{studioStats.nextTrophy.title}</div>
                              <div className="text-xs text-slate-600 dark:text-[#B4C3DF]">
                                Reach <strong>{studioStats.nextTrophy.followersRequired.toLocaleString()} followers</strong> to unlock this award!
                              </div>
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="text-lg font-bold text-amber-600 dark:text-amber-300">
                              {studioStats.totalFollowers.toLocaleString()} / {studioStats.nextTrophy.followersRequired.toLocaleString()}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                              {Math.max(0, studioStats.nextTrophy.followersRequired - studioStats.totalFollowers).toLocaleString()} followers to go
                            </div>
                          </div>
                        </div>
                        <div className="h-3 rounded-full bg-slate-200 dark:bg-[#16213D] overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${studioStats.nextTrophy.gradient} transition-all duration-500`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(
                                  3,
                                  Math.round(
                                    (studioStats.totalFollowers / studioStats.nextTrophy.followersRequired) * 100
                                  )
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* All Follower Trophy Tiers Grid (10 -> 1,000,000) */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold flex items-center gap-2">
                        <Award className="w-4 h-4 text-amber-500" />
                        <span>ApexNova Creator Trophy Cabinet (Starting at 10 Followers)</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {FOLLOWER_TROPHY_TIERS.map((tier) => {
                          const unlocked = studioStats.totalFollowers >= tier.followersRequired;
                          const pct = Math.min(
                            100,
                            Math.round((studioStats.totalFollowers / tier.followersRequired) * 100)
                          );
                          return (
                            <div
                              key={tier.id}
                              className={`p-4 rounded-2xl border transition-all space-y-2.5 ${
                                unlocked
                                  ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/12 to-white dark:to-[#0D1529] shadow-md'
                                  : 'border-slate-200 dark:border-[#1E2B4A] bg-white/70 dark:bg-[#0B1120]/80 opacity-85'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div
                                  className={`w-11 h-11 rounded-xl bg-gradient-to-br ${tier.gradient} flex items-center justify-center text-xl shadow-sm ${
                                    unlocked ? '' : 'grayscale opacity-70'
                                  }`}
                                >
                                  {tier.iconEmoji}
                                </div>
                                {unlocked ? (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                                    <Check className="w-3 h-3" />
                                    UNLOCKED
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#141F3A] text-slate-500 dark:text-[#8E9FBE] text-[10px] font-semibold inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    {formatCount(tier.followersRequired)}
                                  </span>
                                )}
                              </div>
                              <div>
                                <div className="text-sm font-bold">{tier.title}</div>
                                <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                                  {tier.subtitle}
                                </div>
                              </div>
                              <div className="space-y-1">
                                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#1A2542] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full bg-gradient-to-r ${tier.gradient}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                                  <span>{tier.followersRequired.toLocaleString()} followers</span>
                                  <span>{pct}%</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : tab === 'content' ? (
                  /* ========================================================= */
                  /* YOUTUBE STUDIO CONTENT MANAGER (EDIT & DELETE UPLOADS!) */
                  /* ========================================================= */
                  <div className="max-w-5xl mx-auto space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-bold font-display flex items-center gap-2">
                          <Film className="w-5 h-5 text-[#2E7BFF]" />
                          <span>Channel Content Manager</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                          View, edit titles/thumbnails/descriptions, copy links, or delete any of your uploads.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('upload')}
                        className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload Video / File</span>
                      </button>
                    </div>

                    {!idToken ? (
                      <div className="p-8 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-center space-y-3">
                        <p className="text-sm text-slate-600 dark:text-[#9BB0D4]">
                          Sign in to manage, edit, draft, and delete your uploaded creations.
                        </p>
                        <button
                          type="button"
                          onClick={onRequireSignIn}
                          className="px-5 py-2.5 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                        >
                          Sign In to Studio
                        </button>
                      </div>
                    ) : myCreations.length === 0 ? (
                      <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1120] text-center space-y-3">
                        <FolderOpen className="w-10 h-10 mx-auto text-slate-400" />
                        <div className="text-sm font-bold">No uploads or drafts yet</div>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                          Upload your first video, image, game, or audio track — save as a draft or publish live with instant editing.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('upload')}
                          className="px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload Now</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: `All (${myCreations.length})` },
                              { id: 'published', label: `Published (${myPublishedCount})` },
                              { id: 'drafts', label: `Drafts (${myDraftsCount})` },
                            ] as const
                          ).map((pill) => (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setContentFilter(pill.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                contentFilter === pill.id
                                  ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                                  : 'border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-600 dark:text-[#C5D2E8] hover:border-[#2E7BFF]/50'
                              }`}
                            >
                              {pill.label}
                            </button>
                          ))}
                        </div>

                        {visibleMyCreations.length === 0 ? (
                          <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1120] text-center text-xs text-slate-500">
                            No {contentFilter === 'drafts' ? 'drafts' : 'published uploads'} found.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {visibleMyCreations.map((item) => {
                              const isDraft = item.moderationStatus === 'draft';
                              return (
                              <div
                                key={item.id}
                                className="p-3 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] flex flex-col sm:flex-row items-start sm:items-center gap-3.5 hover:border-[#2E7BFF]/50 transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => void handleOpenWatch(item)}
                                  className="w-full sm:w-40 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0 relative group"
                                >
                                  {renderThumbnailMedia(item)}
                                  {isDraft && (
                                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wide shadow">
                                      DRAFT
                                    </span>
                                  )}
                                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                                    <Play className="w-7 h-7 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
                                  </div>
                                </button>

                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenWatch(item)}
                                      className="text-left text-sm font-bold hover:text-[#2E7BFF] transition-colors line-clamp-1"
                                    >
                                      {item.title}
                                    </button>
                                    {isDraft && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold">
                                        Draft
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] line-clamp-2">
                                    {item.description || 'No description added yet.'}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                                    <span className="uppercase font-semibold text-[#2E7BFF]">{item.kind}</span>
                                    {!isDraft && <span>{formatCount(item.viewsCount)} views</span>}
                                    {!isDraft && <span>{formatCount(item.likesCount)} likes</span>}
                                    <span>{formatRelativeDate(item.createdAt)}</span>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end">
                                  {isDraft && (
                                    <button
                                      type="button"
                                      onClick={() => void handlePublishDraftNow(item)}
                                      className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1"
                                      title="Publish this draft live on Discover"
                                    >
                                      <Sparkles className="w-3.5 h-3.5" />
                                      <span>Publish Live</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenWatch(item)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1"
                                    title="Watch / Open"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>View</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-semibold inline-flex items-center gap-1"
                                    title="Edit details, replace media file, or change thumbnail"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyShareLink(item)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1"
                                    title="Copy Share Link"
                                  >
                                    {copiedId === item.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingItem(item)}
                                    className="px-2.5 py-1.5 rounded-lg border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                                    title="Delete permanently"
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
                  </div>
                ) : tab === 'upload' ? (
                  /* ========================================================= */
                  /* YOUTUBE STUDIO EASY UPLOADER WITH LIVE 0-100% PROGRESS! */
                  /* ========================================================= */
                  <div className="max-w-4xl mx-auto space-y-5">
                    <div>
                      <h3 className="text-xl font-bold font-display flex items-center gap-2">
                        <Upload className="w-5 h-5 text-[#2E7BFF]" />
                        <span>Upload Studio</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        Drag &amp; drop a video (up to 150 MB), image, audio, or document. Watch live upload progress and publish in one click!
                      </p>
                    </div>

                    {!idToken ? (
                      <div className="p-8 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-center space-y-3">
                        <p className="text-sm text-slate-600 dark:text-[#9BB0D4]">
                          Sign in to upload videos, images, games, and files to APEXNOVA Studio.
                        </p>
                        <button
                          type="button"
                          onClick={onRequireSignIn}
                          className="px-5 py-2.5 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                        >
                          Sign In to Upload
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handlePublishCreation} className="space-y-5">
                        {/* Drag & Drop File Dropzone */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDragOver(true);
                          }}
                          onDragLeave={() => setIsDragOver(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDragOver(false);
                            const f = e.dataTransfer.files?.[0];
                            if (f) void handleUploadPrimaryFile(f);
                          }}
                          className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
                            isDragOver
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                              : 'border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1120]'
                          }`}
                        >
                          <input
                            ref={mediaInputRef}
                            type="file"
                            className="hidden"
                            accept="video/*,image/*,audio/*,.pdf,.txt,.md,.csv,.json,.zip"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadPrimaryFile(f);
                              e.target.value = '';
                            }}
                          />

                          {uploadingMedia ? (
                            <div className="max-w-md mx-auto space-y-3">
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className="truncate text-[#2E7BFF]">{uploadStageText}</span>
                                <span className="tabular-nums text-sm">{uploadPercent}%</span>
                              </div>
                              <div className="h-3 rounded-full bg-slate-200 dark:bg-[#16213D] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899] transition-all duration-150"
                                  style={{ width: `${uploadPercent}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                                <span>
                                  {formatBytes(uploadLoadedBytes)} / {formatBytes(uploadTotalBytes)}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleCancelActiveUpload}
                                  className="text-red-500 hover:underline font-semibold"
                                >
                                  Cancel Upload
                                </button>
                              </div>
                            </div>
                          ) : pubMediaUrl ? (
                            <div className="space-y-3">
                              {/* Live Preview of Uploaded Media */}
                              <div className="max-w-md mx-auto rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-black">
                                {pubKind === 'video' ? (
                                  <video
                                    src={pubLocalPreviewUrl || resolveStudioMediaUrl(pubMediaUrl)}
                                    poster={resolveStudioMediaUrl(pubThumbUrl) || undefined}
                                    controls
                                    playsInline
                                    className="w-full max-h-56"
                                  />
                                ) : pubKind === 'image' ? (
                                  <img
                                    src={pubLocalPreviewUrl || resolveStudioMediaUrl(pubMediaUrl)}
                                    alt={pubTitle || 'Uploaded preview'}
                                    className="w-full max-h-56 object-contain bg-[#060913]"
                                  />
                                ) : pubKind === 'audio' ? (
                                  <div className="p-4">
                                    <audio
                                      src={pubLocalPreviewUrl || resolveStudioMediaUrl(pubMediaUrl)}
                                      controls
                                      className="w-full"
                                    />
                                  </div>
                                ) : (
                                  <div className="p-4 text-xs text-white flex items-center justify-center gap-2">
                                    <FileText className="w-5 h-5 text-sky-400" />
                                    <span>{pubMediaName}</span>
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                                  <Check className="w-4 h-4" />
                                  Uploaded 100% ({formatBytes(pubMediaSize)})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => mediaInputRef.current?.click()}
                                  className="text-[#2E7BFF] font-semibold hover:underline"
                                >
                                  Replace File
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#2E7BFF]/12 text-[#2E7BFF] flex items-center justify-center">
                                <Upload className="w-7 h-7" />
                              </div>
                              <div>
                                <div className="text-sm font-bold">
                                  Drag &amp; drop video, image, or file here
                                </div>
                                <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                                  Supports MP4, WebM, MOV, PNG, JPG, MP3, WAV, PDF, ZIP up to 150 MB
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => mediaInputRef.current?.click()}
                                className="px-5 py-2.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold shadow-md"
                              >
                                Select File to Upload
                              </button>
                            </div>
                          )}
                        </div>

                        {uploadError && (
                          <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>{uploadError}</span>
                          </div>
                        )}

                        {/* Clean Details Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-4 sm:p-5">
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="text-xs font-semibold">Title (required)</label>
                              <input
                                type="text"
                                required
                                value={pubTitle}
                                onChange={(e) => setPubTitle(e.target.value)}
                                placeholder="Give your video or creation a catchy title"
                                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm focus:outline-none focus:border-[#2E7BFF]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold">Description</label>
                              <textarea
                                rows={4}
                                value={pubDescription}
                                onChange={(e) => setPubDescription(e.target.value)}
                                placeholder="Tell viewers about your creation…"
                                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm focus:outline-none focus:border-[#2E7BFF]"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              <div className="space-y-1">
                                <label className="text-xs font-semibold">Content Type</label>
                                <select
                                  value={pubKind}
                                  onChange={(e) => setPubKind(e.target.value as StudioCreationKind)}
                                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs font-medium"
                                >
                                  {STUDIO_KINDS.map((k) => (
                                    <option key={k.id} value={k.id}>
                                      {k.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs font-semibold">Category</label>
                                <select
                                  value={pubCategory}
                                  onChange={(e) => setPubCategory(e.target.value)}
                                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs font-medium"
                                >
                                  {CREATION_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-3">
                            {/* Channel Selector */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold">Publish to Channel</label>
                                <button
                                  type="button"
                                  onClick={() => setShowCreateChannel(true)}
                                  className="text-[11px] font-semibold text-[#2E7BFF] hover:underline"
                                >
                                  + New Channel
                                </button>
                              </div>
                              {myChannels.length > 0 ? (
                                <select
                                  value={selectedChannelId}
                                  onChange={(e) => setSelectedChannelId(e.target.value)}
                                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs font-medium"
                                >
                                  {myChannels.map((ch) => (
                                    <option key={ch.id} value={ch.id}>
                                      {ch.avatarEmoji} {ch.name} (@{ch.handle})
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-800 dark:text-sky-200">
                                  A Studio Channel will be auto-created for you when you click Publish!
                                </div>
                              )}
                            </div>

                            {/* Thumbnail Uploader */}
                            <div className="space-y-1">
                              <label className="text-xs font-semibold">Thumbnail</label>
                              <input
                                ref={thumbInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleUploadThumbnailFile(f);
                                  e.target.value = '';
                                }}
                              />
                              <div className="flex items-center gap-3">
                                <div className="w-28 aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-slate-100 dark:bg-[#0F172A] flex items-center justify-center shrink-0">
                                  {pubThumbUrl ? (
                                    <img
                                      src={resolveStudioMediaUrl(pubThumbUrl)}
                                      alt="Thumbnail"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon className="w-5 h-5 text-slate-400" />
                                  )}
                                </div>
                                <div className="space-y-1 flex-1">
                                  <button
                                    type="button"
                                    disabled={uploadingThumb}
                                    onClick={() => thumbInputRef.current?.click()}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold"
                                  >
                                    {uploadingThumb
                                      ? `Uploading ${thumbUploadPercent}%…`
                                      : pubThumbUrl
                                      ? 'Change Thumbnail'
                                      : 'Upload Thumbnail'}
                                  </button>
                                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                                    Auto-generated for videos &amp; images if skipped
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold">Tags (comma separated)</label>
                              <input
                                type="text"
                                value={pubTags}
                                onChange={(e) => setPubTags(e.target.value)}
                                placeholder="ai, gaming, tutorial, apexnova"
                                className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                              />
                            </div>

                            {pubKind === 'game' && (
                              <div className="space-y-1">
                                <label className="text-xs font-semibold">Playable HTML5 Game Code</label>
                                <textarea
                                  rows={3}
                                  value={pubGameCode}
                                  onChange={(e) => setPubGameCode(e.target.value)}
                                  placeholder="Paste complete <!DOCTYPE html>... playable code"
                                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs font-mono"
                                />
                              </div>
                            )}

                            {pubKind === 'prompt' && (
                              <div className="space-y-1">
                                <label className="text-xs font-semibold">Reusable AI Prompt</label>
                                <textarea
                                  rows={3}
                                  value={pubPromptText}
                                  onChange={(e) => setPubPromptText(e.target.value)}
                                  placeholder="Paste the AI prompt others can run in 1 click…"
                                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                                />
                              </div>
                            )}

                            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                              <input
                                type="checkbox"
                                checked={pubMadeOutside}
                                onChange={(e) => setPubMadeOutside(e.target.checked)}
                                className="rounded"
                              />
                              <span>Created outside ApexNova AI</span>
                            </label>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2.5">
                          <button
                            type="button"
                            onClick={() => setTab('content')}
                            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={publishing || savingDraft || uploadingMedia || uploadingThumb}
                            onClick={() => void submitCreation(true)}
                            className="px-4 py-2.5 rounded-xl border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 disabled:opacity-50 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            {savingDraft ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Saving Draft…</span>
                              </>
                            ) : (
                              <>
                                <FileText className="w-4 h-4" />
                                <span>Save as Draft</span>
                              </>
                            )}
                          </button>
                          <button
                            type="submit"
                            disabled={publishing || savingDraft || uploadingMedia || uploadingThumb || !pubTitle.trim()}
                            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg"
                          >
                            {publishing ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Publishing…</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-4 h-4" />
                                <span>Publish Live</span>
                              </>
                            )}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : tab === 'channels' ? (
                  /* ========================================================= */
                  /* CHANNELS DIRECTORY + CREATE / CUSTOMIZE CHANNEL */
                  /* ========================================================= */
                  <div className="max-w-5xl mx-auto space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-bold font-display">Creator Channels</h3>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                          Customize each channel&apos;s icon, avatar image, and banner art — and share direct channel URLs!
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!idToken) return onRequireSignIn();
                          openCreateChannelModal();
                        }}
                        className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Channel</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {channels.map((ch) => {
                        const trophies = getUnlockedTrophies(ch.followersCount);
                        const topTrophy = trophies[trophies.length - 1];
                        const canEditCh = canManageChannel(ch);
                        return (
                          <div
                            key={ch.id}
                            className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] overflow-hidden flex flex-col"
                          >
                            <div
                              className={`h-24 bg-gradient-to-r ${ch.bannerGradient} bg-cover bg-center relative`}
                              style={
                                ch.bannerUrl
                                  ? { backgroundImage: `url(${resolveStudioMediaUrl(ch.bannerUrl)})` }
                                  : undefined
                              }
                            >
                              {canEditCh && (
                                <button
                                  type="button"
                                  onClick={() => openEditChannelModal(ch)}
                                  className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/65 hover:bg-black/85 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-xs"
                                >
                                  <Palette className="w-3 h-3" />
                                  <span>Customize</span>
                                </button>
                              )}
                            </div>
                            <div className="p-4 -mt-7 flex-1 flex flex-col justify-between space-y-3">
                              <div className="space-y-2">
                                <div className="flex items-end justify-between">
                                  {renderChannelAvatar(ch, 'w-12 h-12', 'text-2xl')}
                                  {topTrophy && (
                                    <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold">
                                      {topTrophy.iconEmoji} {topTrophy.title}
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <div className="font-bold text-sm flex items-center gap-1.5">
                                    <span>{ch.name}</span>
                                    {ch.isOfficial && <BadgeCheck className="w-4 h-4 text-[#2E7BFF]" />}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                                    @{ch.handle} · {formatCount(ch.followersCount)} followers
                                  </div>
                                </div>
                                {ch.bio && (
                                  <p className="text-xs text-slate-600 dark:text-[#9BB0D4] line-clamp-2">
                                    {ch.bio}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-2 pt-2">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleFollow(ch.id)}
                                  className={`flex-1 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                                    ch.isFollowing
                                      ? 'border border-slate-300 dark:border-[#243459] text-slate-700 dark:text-[#C5D2E8]'
                                      : 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                                  }`}
                                >
                                  {ch.isFollowing ? (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>Following</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserPlus className="w-3.5 h-3.5" />
                                      <span>Follow</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setChannelFilterId(ch.id);
                                    selectTab('discover');
                                    onChannelChange?.(ch.handle);
                                  }}
                                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold"
                                >
                                  Open Channel
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* ========================================================= */
                  /* DISCOVER FEED (YOUTUBE-GRADE MEDIA GRID) */
                  /* ========================================================= */
                  <div className="space-y-4">
                    {/* Active Channel Showcase Banner when filtering by channel */}
                    {activeFilterChannel && (
                      <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] overflow-hidden shadow-xs">
                        <div
                          className={`h-28 sm:h-36 bg-gradient-to-r ${activeFilterChannel.bannerGradient} bg-cover bg-center relative`}
                          style={
                            activeFilterChannel.bannerUrl
                              ? { backgroundImage: `url(${resolveStudioMediaUrl(activeFilterChannel.bannerUrl)})` }
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setChannelFilterId(null);
                              onChannelChange?.(null);
                            }}
                            className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 hover:bg-black/85 text-white text-[11px] font-semibold backdrop-blur-xs"
                          >
                            ← All Discover Videos
                          </button>
                        </div>
                        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0 -mt-9 sm:-mt-10">
                            {renderChannelAvatar(activeFilterChannel, 'w-14 h-14 sm:w-16 sm:h-16 border-2 border-white dark:border-[#0B1120]', 'text-2xl')}
                            <div className="pt-6 sm:pt-7 min-w-0">
                              <div className="flex items-center gap-1.5 text-base font-bold">
                                <span className="truncate">{activeFilterChannel.name}</span>
                                {activeFilterChannel.isOfficial && <BadgeCheck className="w-4 h-4 text-[#2E7BFF]" />}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                                @{activeFilterChannel.handle} · {formatCount(activeFilterChannel.followersCount)} followers
                              </div>
                              {activeFilterChannel.bio && (
                                <p className="text-xs text-slate-600 dark:text-[#9BB0D4] mt-0.5 line-clamp-2">
                                  {activeFilterChannel.bio}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const chUrl = `${window.location.origin}/channel/@${encodeURIComponent(activeFilterChannel.handle)}`;
                                const ok = await copyTextSafe(chUrl);
                                onNotify?.(ok ? `Copied ${chUrl}` : 'Could not copy channel link.');
                              }}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Channel URL</span>
                            </button>
                            {canManageChannel(activeFilterChannel) && (
                              <button
                                type="button"
                                onClick={() => openEditChannelModal(activeFilterChannel)}
                                className="px-3 py-1.5 rounded-xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-bold inline-flex items-center gap-1"
                              >
                                <Palette className="w-3.5 h-3.5" />
                                <span>Customize</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleToggleFollow(activeFilterChannel.id)}
                              className="px-4 py-1.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold"
                            >
                              {activeFilterChannel.isFollowing ? 'Following' : 'Follow'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Search + Filters */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search videos, logos, games, creators, tags…"
                          className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-sm focus:outline-none focus:border-[#2E7BFF]"
                        />
                      </div>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-xs font-semibold"
                      >
                        <option value="newest">Newest First</option>
                        <option value="trending">Trending</option>
                        <option value="popular">Most Liked</option>
                        <option value="views">Most Viewed</option>
                      </select>
                    </div>

                    {/* Kind Filter Strip */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => {
                          setKindFilter('all');
                          setChannelFilterId(null);
                          onChannelChange?.(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                          kindFilter === 'all' && !channelFilterId
                            ? 'bg-[#2E7BFF] text-white'
                            : 'bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-[#1E2B4A] text-slate-700 dark:text-[#C5D2E8]'
                        }`}
                      >
                        All ({creations.length})
                      </button>
                      {STUDIO_KINDS.map((k) => (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => setKindFilter(k.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                            kindFilter === k.id
                              ? 'bg-[#2E7BFF] text-white'
                              : 'bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-[#1E2B4A] text-slate-700 dark:text-[#C5D2E8]'
                          }`}
                        >
                          {k.label}
                        </button>
                      ))}
                      {channelFilterId && (
                        <button
                          type="button"
                          onClick={() => {
                            setChannelFilterId(null);
                            onChannelChange?.(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold whitespace-nowrap"
                        >
                          Clear Channel Filter ×
                        </button>
                      )}
                    </div>

                    {/* Creations Grid */}
                    {loading ? (
                      <div className="py-16 flex items-center justify-center gap-2 text-slate-500">
                        <Loader2 className="w-5 h-5 animate-spin text-[#2E7BFF]" />
                        <span className="text-sm font-medium">Loading ApexNova Studio…</span>
                      </div>
                    ) : creations.length === 0 ? (
                      <div className="py-16 text-center space-y-3">
                        <Video className="w-10 h-10 mx-auto text-slate-400" />
                        <div className="text-sm font-bold">No creations found</div>
                        <button
                          type="button"
                          onClick={() => selectTab('upload')}
                          className="px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Be the First to Upload</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[...creations]
                          .sort((a, b) => {
                            const ap = (a.tagsJson || []).includes('promoted') ? 1 : 0;
                            const bp = (b.tagsJson || []).includes('promoted') ? 1 : 0;
                            return bp - ap;
                          })
                          .map((item) => {
                            const isPromoted = (item.tagsJson || []).includes('promoted');
                            return (
                          <div
                            key={item.id}
                            className="group rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] overflow-hidden hover:border-[#2E7BFF]/60 transition-all flex flex-col shadow-xs hover:shadow-lg"
                          >
                            <button
                              type="button"
                              onClick={() => void handleOpenWatch(item)}
                              className="relative aspect-video w-full bg-[#060913] overflow-hidden"
                            >
                              {renderThumbnailMedia(item)}
                              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold uppercase tracking-wide backdrop-blur-xs">
                                {item.kind}
                              </span>
                              {isPromoted && (
                                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wide shadow">
                                  Promoted
                                </span>
                              )}
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                <div className="w-11 h-11 rounded-full bg-[#2E7BFF]/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all shadow-lg">
                                  <Play className="w-5 h-5 fill-current ml-0.5" />
                                </div>
                              </div>
                            </button>

                            <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                              <div className="flex items-start gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!item.channel) return;
                                    setChannelFilterId(item.channel.id);
                                    onChannelChange?.(item.channel.handle);
                                  }}
                                  title={item.channel?.name || 'Channel'}
                                  className="shrink-0"
                                >
                                  {renderChannelAvatar(item.channel, 'w-9 h-9', 'text-base')}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenWatch(item)}
                                    className="text-left text-sm font-bold line-clamp-2 hover:text-[#2E7BFF] transition-colors leading-snug"
                                  >
                                    {item.title}
                                  </button>
                                  <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5 flex items-center gap-1 truncate">
                                    <span className="truncate">{item.channel?.name || 'Creator'}</span>
                                    {item.channel?.isOfficial && (
                                      <BadgeCheck className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-400 dark:text-[#7E90B0] tabular-nums">
                                    {formatCount(item.viewsCount)} views · {formatCount(item.likesCount)} likes ·{' '}
                                    {formatRelativeDate(item.createdAt)}
                                  </div>
                                </div>
                              </div>

                              {canManageItem(item) && (
                                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-[#16213D]">
                                  <button
                                    type="button"
                                    onClick={() => setPromoteItem(item)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>{isPromoted ? 'Promoted' : 'Promote'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    className="px-2.5 py-1 rounded-lg bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#86B6FF] text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingItem(item)}
                                    className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* ========================================================= */}
            {/* EDIT CREATION MODAL (Metadata + Media File Replacement + Draft/Publish) */}
            {/* ========================================================= */}
            {editingItem && (
              <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto">
                <form
                  onSubmit={(e) => void handleSaveEdit(e)}
                  className="w-full max-w-xl max-h-[92dvh] overflow-y-auto apex-scroll rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold flex items-center gap-2">
                      <Edit3 className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Edit Video / Creation</span>
                      {editingItem.moderationStatus === 'draft' && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold">
                          DRAFT
                        </span>
                      )}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#16213D]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Replace or Upload Primary Media File */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-[#2E7BFF]" />
                        <span>Uploaded Media File</span>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingEditMedia}
                        onClick={() => editMediaInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3 h-3" />
                        <span>
                          {uploadingEditMedia
                            ? `Uploading ${editMediaPercent}%…`
                            : editMediaUrl
                            ? 'Upload Another Video / File'
                            : 'Upload Video / File'}
                        </span>
                      </button>
                    </div>
                    <input
                      ref={editMediaInputRef}
                      type="file"
                      className="hidden"
                      accept="video/*,image/*,audio/*,.pdf,.txt,.md,.csv,.json,.zip"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadEditMediaFile(f);
                        e.target.value = '';
                      }}
                    />

                    {uploadingEditMedia && (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full bg-slate-200 dark:bg-[#1B2742] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] transition-all duration-150"
                            style={{ width: `${editMediaPercent}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-[#2E7BFF] font-semibold tabular-nums">
                          Uploading replacement file via 4 MB chunks ({editMediaPercent}%)…
                        </div>
                      </div>
                    )}

                    {editMediaUrl ? (
                      <div className="text-[11px] text-slate-600 dark:text-[#9BB0D4] flex flex-wrap items-center justify-between gap-2">
                        <span className="truncate max-w-[300px]">
                          <strong>{editMediaName || editMediaUrl.split('/').pop()}</strong>
                          {editMediaSize ? ` · ${formatBytes(editMediaSize)}` : ''}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                          <Check className="w-3 h-3" /> Ready
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                        No primary media file attached yet — upload one above (up to 150 MB).
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">Title</label>
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">Description</label>
                      <textarea
                        rows={3}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Content Type</label>
                        <select
                          value={editKind}
                          onChange={(e) => setEditKind(e.target.value as StudioCreationKind)}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                        >
                          {STUDIO_KINDS.map((k) => (
                            <option key={k.id} value={k.id}>
                              {k.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Category</label>
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                        >
                          {CREATION_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">Tags</label>
                        <input
                          type="text"
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="tag1, tag2"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold">Thumbnail</label>
                      <input
                        ref={editThumbInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f || !idToken) return;
                          setUploadingEditThumb(true);
                          try {
                            const res = await uploadMediaFileApi(idToken, f);
                            setEditThumbUrl(res.url);
                          } catch (err) {
                            onNotify?.(err instanceof Error ? err.message : 'Thumbnail upload failed.');
                          } finally {
                            setUploadingEditThumb(false);
                          }
                          e.target.value = '';
                        }}
                      />
                      <div className="flex items-center gap-3">
                        <div className="w-24 aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-slate-900">
                          {editThumbUrl && (
                            <img
                              src={resolveStudioMediaUrl(editThumbUrl)}
                              alt="Preview"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={uploadingEditThumb}
                          onClick={() => editThumbInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                        >
                          {uploadingEditThumb ? 'Uploading…' : 'Upload New Thumbnail'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    {editingItem.moderationStatus === 'draft' ? (
                      <>
                        <button
                          type="submit"
                          disabled={savingEdit || uploadingEditMedia || uploadingEditThumb}
                          className="px-4 py-2 rounded-xl border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 disabled:opacity-50 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Save Draft</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit || uploadingEditMedia || uploadingEditThumb || !editTitle.trim()}
                          onClick={() => void handleSaveEdit(undefined, false)}
                          className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#7C3AED] hover:brightness-110 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Publish Live</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={savingEdit || uploadingEditMedia || uploadingEditThumb}
                          onClick={() => void handleSaveEdit(undefined, true)}
                          className="px-4 py-2 rounded-xl border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <span>Move to Drafts</span>
                        </button>
                        <button
                          type="submit"
                          disabled={savingEdit || uploadingEditMedia || uploadingEditThumb || !editTitle.trim()}
                          className="px-5 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Save Changes</span>
                        </button>
                      </>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* ========================================================= */}
            {/* DELETE CONFIRMATION MODAL */}
            {/* ========================================================= */}
            {deletingItem && (
              <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4">
                <div className="w-full max-w-md rounded-2xl border border-red-500/35 bg-white dark:bg-[#0B1120] p-5 space-y-4 shadow-2xl">
                  <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
                    <Trash2 className="w-5 h-5" />
                    <h4 className="text-base font-bold">Delete Permanently?</h4>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B4C3DF]">
                    Are you sure you want to permanently delete <strong>“{deletingItem.title}”</strong>? This cannot be undone.
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={deletingBusy}
                      onClick={() => setDeletingItem(null)}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingBusy}
                      onClick={() => void handleConfirmDelete()}
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {deletingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Yes, Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* CREATE / CUSTOMIZE CHANNEL MODAL */}
            {/* ========================================================= */}
            {showCreateChannel && (
              <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto">
                <form
                  onSubmit={handleCreateChannel}
                  className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[#2E7BFF]" />
                      <span>{editingChannelId ? 'Customize Channel Branding' : 'Create New Studio Channel'}</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateChannel(false);
                        setEditingChannelId(null);
                      }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#16213D]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Live Channel Branding Preview */}
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] overflow-hidden bg-slate-50 dark:bg-[#0F172A]">
                    <div
                      className={`h-24 bg-gradient-to-r ${newChBanner} bg-cover bg-center relative`}
                      style={
                        newChBannerUrl
                          ? { backgroundImage: `url(${resolveStudioMediaUrl(newChBannerUrl)})` }
                          : undefined
                      }
                    />
                    <div className="px-4 pb-3 -mt-6 flex items-end gap-3">
                      <div className="relative w-12 h-12 shrink-0">
                        {newChAvatarUrl ? (
                          <img
                            src={resolveStudioMediaUrl(newChAvatarUrl)}
                            alt="Avatar preview"
                            className="w-12 h-12 rounded-xl object-cover border-2 border-white dark:border-[#0B1120] shadow"
                          />
                        ) : (
                          <div
                            className={`w-12 h-12 rounded-xl border-2 border-white dark:border-[#0B1120] bg-gradient-to-br ${newChBanner} text-white text-2xl flex items-center justify-center shadow`}
                          >
                            {newChEmoji}
                          </div>
                        )}
                        {newChIconUrl && (
                          <img
                            src={resolveStudioMediaUrl(newChIconUrl)}
                            alt="Icon badge preview"
                            className="w-5 h-5 rounded-md object-cover border border-white dark:border-[#0B1120] absolute -bottom-1 -right-1 shadow bg-slate-900"
                          />
                        )}
                      </div>
                      <div className="pt-6 min-w-0">
                        <div className="text-sm font-bold truncate">{newChName.trim() || 'Your Channel Name'}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                          @{(newChHandle || 'handle').replace(/^@/, '')}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Hidden file inputs for Channel Icon, Avatar, Banner */}
                  <input
                    ref={channelIconInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadChannelAsset('icon', f);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={channelAvatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadChannelAsset('avatar', f);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={channelBannerInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadChannelAsset('banner', f);
                      e.target.value = '';
                    }}
                  />

                  {/* Upload Custom Channel Icon / Image / Banner */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] space-y-1.5">
                      <div className="text-[11px] font-bold">Channel Icon</div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(uploadingChAsset)}
                          onClick={() => channelIconInputRef.current?.click()}
                          className="flex-1 px-2 py-1.5 rounded-lg bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#86B6FF] text-[11px] font-bold hover:bg-[#2E7BFF]/20"
                        >
                          {uploadingChAsset === 'icon' ? 'Uploading…' : newChIconUrl ? 'Change' : 'Upload Icon'}
                        </button>
                        {newChIconUrl && (
                          <button
                            type="button"
                            onClick={() => setNewChIconUrl(null)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                            title="Clear icon"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] space-y-1.5">
                      <div className="text-[11px] font-bold">Channel Image</div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(uploadingChAsset)}
                          onClick={() => channelAvatarInputRef.current?.click()}
                          className="flex-1 px-2 py-1.5 rounded-lg bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#86B6FF] text-[11px] font-bold hover:bg-[#2E7BFF]/20"
                        >
                          {uploadingChAsset === 'avatar' ? 'Uploading…' : newChAvatarUrl ? 'Change' : 'Upload Image'}
                        </button>
                        {newChAvatarUrl && (
                          <button
                            type="button"
                            onClick={() => setNewChAvatarUrl(null)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                            title="Clear image"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] space-y-1.5">
                      <div className="text-[11px] font-bold">Channel Banner</div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(uploadingChAsset)}
                          onClick={() => channelBannerInputRef.current?.click()}
                          className="flex-1 px-2 py-1.5 rounded-lg bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#86B6FF] text-[11px] font-bold hover:bg-[#2E7BFF]/20"
                        >
                          {uploadingChAsset === 'banner' ? 'Uploading…' : newChBannerUrl ? 'Change' : 'Upload Banner'}
                        </button>
                        {newChBannerUrl && (
                          <button
                            type="button"
                            onClick={() => setNewChBannerUrl(null)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                            title="Clear banner"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <input
                      type="text"
                      required
                      value={newChName}
                      onChange={(e) => setNewChName(e.target.value)}
                      placeholder="Channel Name (e.g., ApexNova Games)"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm"
                    />
                    <input
                      type="text"
                      value={newChHandle}
                      onChange={(e) => setNewChHandle(e.target.value)}
                      placeholder="@handle (optional)"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm"
                    />
                    <textarea
                      rows={2}
                      value={newChBio}
                      onChange={(e) => setNewChBio(e.target.value)}
                      placeholder="Channel bio…"
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-sm"
                    />
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                        Fallback Banner Gradient
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {BANNER_PRESETS.map((bp) => (
                          <button
                            key={bp.id}
                            type="button"
                            onClick={() => setNewChBanner(bp.id)}
                            className={`h-7 rounded-lg bg-gradient-to-r ${bp.id} text-[10px] font-bold text-white border-2 ${
                              newChBanner === bp.id ? 'border-white ring-2 ring-[#2E7BFF]' : 'border-transparent opacity-85'
                            }`}
                          >
                            {bp.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CHANNEL_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setNewChEmoji(em)}
                          className={`w-9 h-9 rounded-lg text-lg border ${
                            newChEmoji === em
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/15'
                              : 'border-slate-200 dark:border-[#1E2B4A]'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateChannel(false);
                        setEditingChannelId(null);
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingChannel || Boolean(uploadingChAsset) || !newChName.trim()}
                      className="px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {creatingChannel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {creatingChannel
                          ? 'Saving…'
                          : editingChannelId
                          ? 'Save Channel Branding'
                          : 'Create Channel'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* ========================================================= */}
            {/* SAFETY REPORT MODAL */}
            {/* ========================================================= */}
            {flagModalItem && (
              <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4">
                <form
                  onSubmit={handleSubmitFlag}
                  className="w-full max-w-md rounded-2xl border border-amber-500/35 bg-white dark:bg-[#0B1120] p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold flex items-center gap-2 text-amber-500">
                      <Flag className="w-4 h-4" />
                      <span>Report Content</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => setFlagModalItem(null)}
                      className="p-1.5 rounded-lg"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <select
                    value={flagCategory}
                    onChange={(e) => setFlagCategory(e.target.value as typeof flagCategory)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                  >
                    {FLAG_CATEGORIES.map((fc) => (
                      <option key={fc.id} value={fc.id}>
                        {fc.label}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    value={flagReason}
                    onChange={(e) => setFlagReason(e.target.value)}
                    placeholder="Optional details…"
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setFlagModalItem(null)}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingFlag}
                      className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                    >
                      {submittingFlag ? 'Submitting…' : 'Submit Report'}
                    </button>
                  </div>
                </form>
              </div>
            )}
            {/* ========================================================= */}
            {/* PROMOTE CREATION MODAL (Play Billing / Verified Web UPI -> ApexNova Games) */}
            {/* ========================================================= */}
            {promoteItem && (
              <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto">
                <form
                  onSubmit={handleSubmitPromote}
                  className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-amber-500/40 bg-white dark:bg-[#0B1120] p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold flex items-center gap-2 text-amber-500">
                      <Sparkles className="w-4 h-4" />
                      <span>Promote Video / Creation</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => setPromoteItem(null)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#16213D]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#9BB0D4]">
                    Spotlight <strong>{promoteItem.title}</strong> near the top of Discover feeds with a verified Promoted badge.
                  </p>
                  <div className="space-y-2">
                    {[
                      { id: 'boost_starter', label: 'Starter Spotlight (48h)', price: '₹99 ($1.25)' },
                      { id: 'boost_pro', label: 'Pro Creator Boost (7 Days)', price: '₹299 ($3.75)' },
                      { id: 'boost_viral', label: 'Viral Studio Takeover (30 Days)', price: '₹799 ($9.99)' },
                    ].map((tier) => (
                      <label
                        key={tier.id}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer text-xs font-semibold ${
                          promoteTier === tier.id
                            ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9BB0D4]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="promoteTier"
                            checked={promoteTier === tier.id}
                            onChange={() => setPromoteTier(tier.id as typeof promoteTier)}
                            className="accent-amber-500"
                          />
                          <span>{tier.label}</span>
                        </span>
                        <span className="text-amber-600 dark:text-amber-300 font-bold">{tier.price}</span>
                      </label>
                    ))}
                  </div>
                  {isGooglePlayBillingEnvironment() ? (
                    <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-200">
                      Processed natively via <strong>Google Play Billing</strong> on Android. Tap Activate Promotion to record your Play order token.
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          Paying to: {promoUpiIntent?.payeeName || promoUpiStatus?.payeeDisplayName || 'ApexNova Games'}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPromoUpiNonce((n) => n + 1)}
                          className="px-2 py-1 rounded-lg border border-emerald-500/35 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Refresh QR</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-[#9BB0D4]">
                        Verified merchant Web UPI checkout for Web, apexnova.ai.ai.studio &amp; itch.io — pay directly to <strong>ApexNova Games</strong> without exposing any private UPI ID.
                      </p>

                      {promoUpiLoading ? (
                        <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
                          <span>Generating ApexNova Games UPI QR…</span>
                        </div>
                      ) : promoUpiIntent ? (
                        <div className="flex flex-col sm:flex-row items-center gap-3">
                          <img
                            src={promoUpiIntent.qrDataUrl}
                            alt="ApexNova Games Verified UPI QR"
                            className="w-28 h-28 rounded-xl bg-white p-1.5 border border-slate-200 shrink-0"
                          />
                          <div className="flex-1 space-y-2 text-[11px]">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              Amount: {promoUpiIntent.formattedInr} · Ref: {promoUpiIntent.orderRef}
                            </div>
                            <a
                              href={promoUpiIntent.upiUri}
                              className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Open UPI App (Pay ApexNova Games)</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      ) : promoUpiError ? (
                        <div className="text-[11px] text-amber-600 dark:text-amber-300">
                          {promoUpiError}
                        </div>
                      ) : null}

                      <div className="space-y-1">
                        <label className="text-xs font-semibold">12-Digit UPI UTR / Transaction ID</label>
                        <input
                          type="text"
                          required
                          value={promotePaymentRef}
                          onChange={(e) => setPromotePaymentRef(e.target.value)}
                          placeholder="Enter 12-digit UPI UTR after paying ApexNova Games…"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0F172A] text-xs"
                        />
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPromoteItem(null)}
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={promotingBusy}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {promotingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Activate Promotion</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
