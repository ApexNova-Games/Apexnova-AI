import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Film,
  Flame,
  FolderKanban,
  Globe,
  Heart,
  Home,
  Keyboard,
  Loader2,
  Menu,
  Mic,
  Moon,
  MoreVertical,
  Play,
  Search,
  Share2,
  Sparkles,
  Sun,
  ThumbsUp,
  Trophy,
  Tv,
  Upload,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import type { TubeRouteMatch, TubeSection } from '../config/brand';
import {
  addCreationCommentApi,
  fetchCreatorChannelsApi,
  fetchPublishedCreationByIdApi,
  fetchPublishedCreationsApi,
  flagPublishedCreationApi,
  toggleFollowChannelApi,
  toggleLikeCreationApi,
  type CreatorChannelItem,
  type PublishedCreationItem,
} from '../lib/aiClient';
import { apiUrl } from '../lib/apiBase';
import type { PublishedPageKind } from '../lib/publishClient';
import { PublishToUrlModal } from './PublishToUrlModal';
import { TubeShortcutsModal } from './tube/TubeShortcutsModal';
import { TubeStudioView, type TubeStudioTab } from './tube/TubeStudioView';
import { TubeWatchView } from './tube/TubeWatchView';
import {
  TUBE_BANNER_PRESETS,
  TUBE_CATEGORIES,
  formatCompactCount,
  formatRelativeTime,
  getCardFallbackGradient,
  getChannelAvatar,
  isShortCandidate,
  kindLabel,
  loadTubeAutoplay,
  loadTubeIdList,
  pushTubeHistoryId,
  saveTubeAutoplay,
  toggleTubeSavedId,
} from './tube/tubeTypes';
import { broadcastTubeSync, subscribeTubeSync } from './tube/tubeSync';

interface ApexNovaTubePageProps {
  route: TubeRouteMatch;
  idToken: string | null;
  userUid: string | null;
  userEmail?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onNavigateTube: (path: string) => void;
  onBackToAI: () => void;
  onUsePromptInAI: (promptText: string) => void;
  onRequireSignIn: () => void;
  onNotify: (msg: string) => void;
}

function sectionToPath(section: TubeSection): string {
  switch (section) {
    case 'shorts': return '/tube/shorts';
    case 'trending': return '/tube/trending';
    case 'subscriptions': return '/tube/subscriptions';
    case 'history': return '/tube/history';
    case 'saved': return '/tube/saved';
    case 'liked': return '/tube/liked';
    case 'channels': return '/tube/channels';
    case 'studio_dashboard': return '/tube/studio';
    case 'studio_upload': return '/tube/upload';
    case 'studio_content': return '/tube/content';
    case 'studio_links': return '/tube/links';
    case 'studio_customize': return '/tube/studio/customize';
    case 'studio_trophies': return '/tube/trophies';
    default: return '/tube';
  }
}

function sectionToStudioTab(section: TubeSection): TubeStudioTab {
  if (section === 'studio_upload') return 'upload';
  if (section === 'studio_content') return 'content';
  if (section === 'studio_links') return 'links';
  if (section === 'studio_customize') return 'customize';
  if (section === 'studio_trophies') return 'trophies';
  return 'dashboard';
}

export const ApexNovaTubePage: React.FC<ApexNovaTubePageProps> = ({
  route,
  idToken,
  userUid,
  userEmail,
  displayName,
  photoURL,
  darkMode,
  onToggleTheme,
  onNavigateTube,
  onBackToAI,
  onUsePromptInAI,
  onRequireSignIn,
  onNotify,
}) => {
  const scope = userUid || 'guest';
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [allCreations, setAllCreations] = useState<PublishedCreationItem[]>([]);
  const [myCreations, setMyCreations] = useState<PublishedCreationItem[]>([]);
  const [channels, setChannels] = useState<CreatorChannelItem[]>([]);
  const [myChannels, setMyChannels] = useState<CreatorChannelItem[]>([]);
  const [watchItem, setWatchItem] = useState<PublishedCreationItem | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingWatch, setLoadingWatch] = useState(false);

  const [category, setCategory] = useState<string>('All');
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);

  const [historyIds, setHistoryIds] = useState<string[]>(() => loadTubeIdList('history', scope));
  const [savedIds, setSavedIds] = useState<string[]>(() => loadTubeIdList('saved', scope));
  const [autoplay, setAutoplay] = useState<boolean>(() => loadTubeAutoplay());
  const [shortsIdx, setShortsIdx] = useState(0);
  const [channelTab, setChannelTab] = useState<'videos' | 'shorts' | 'about'>('videos');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [studioEditingItem, setStudioEditingItem] = useState<PublishedCreationItem | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [chordArmed, setChordArmed] = useState(false);
  const chordTimerRef = useRef<number | null>(null);

  // Flag modal state
  const [flagItem, setFlagItem] = useState<PublishedCreationItem | null>(null);
  const [flagCategory, setFlagCategory] = useState<
    'nudity' | 'explicit' | 'violence' | 'hate' | 'illegal' | 'harassment' | 'spam'
  >('spam');
  const [flagReason, setFlagReason] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);

  // Publish to URL modal state
  const [publishUrlModal, setPublishUrlModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    kind: PublishedPageKind;
    mediaUrl?: string | null;
    htmlContent?: string | null;
    thumbnailUrl?: string | null;
    linkedCreationId?: string | null;
  }>({ open: false, title: '', description: '', kind: 'video' });

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHistoryIds(loadTubeIdList('history', scope));
    setSavedIds(loadTubeIdList('saved', scope));
  }, [scope]);

  const loadData = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const [publicItems, publicChannels] = await Promise.all([
        fetchPublishedCreationsApi({ sort: 'newest', idToken }),
        fetchCreatorChannelsApi({ idToken }),
      ]);
      setAllCreations(publicItems);
      setChannels(publicChannels);

      if (idToken) {
        const [mineItems, mineChs] = await Promise.all([
          fetchPublishedCreationsApi({ mine: true, includeDrafts: true, sort: 'newest', idToken }).catch(
            () => []
          ),
          fetchCreatorChannelsApi({ mine: true, idToken }).catch(() => []),
        ]);
        setMyCreations(mineItems);
        setMyChannels(mineChs);
      } else {
        setMyCreations([]);
        setMyChannels([]);
      }
    } catch {
      // keep previous state on transient network failure
    } finally {
      setLoadingFeed(false);
    }
  }, [idToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep ApexNova Tube automatically synced across tabs, focus changes, and background updates
  useEffect(() => {
    return subscribeTubeSync(() => {
      void loadData();
    });
  }, [loadData]);

  // Load specific watch video when route.videoId changes
  useEffect(() => {
    if (!route.videoId) {
      setWatchItem(null);
      return;
    }
    let cancelled = false;
    setLoadingWatch(true);
    fetchPublishedCreationByIdApi(route.videoId, idToken)
      .then((item) => {
        if (cancelled) return;
        setWatchItem(item);
        setHistoryIds(pushTubeHistoryId(scope, item.id));
      })
      .catch(() => {
        if (!cancelled) {
          const fallback =
            allCreations.find((c) => c.id === route.videoId) ||
            myCreations.find((c) => c.id === route.videoId) ||
            null;
          setWatchItem(fallback);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingWatch(false);
      });
    return () => {
      cancelled = true;
    };
  }, [route.videoId, idToken, scope]);

  // Close menus on outside click
  useEffect(() => {
    if (!openMenuId) return;
    const handler = () => setOpenMenuId(null);
    window.addEventListener('click', handler);
    return () => window.removeEventListener('click', handler);
  }, [openMenuId]);

  const subscribedChannelIds = useMemo(
    () => new Set(channels.filter((c) => c.isFollowing).map((c) => c.id)),
    [channels]
  );

  const subscribedChannels = useMemo(
    () => channels.filter((c) => c.isFollowing),
    [channels]
  );

  const shortsList = useMemo(
    () => allCreations.filter(isShortCandidate),
    [allCreations]
  );

  // Keyboard navigation for Shorts vertical feed
  useEffect(() => {
    if (route.section !== 'shorts' || shortsList.length === 0 || shortcutsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setShortsIdx((i) => Math.min(shortsList.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setShortsIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route.section, shortsList.length, shortcutsOpen]);

  // Global quick-access keyboard shortcuts & G-chord navigation for Tube + Studio
  useEffect(() => {
    const clearChord = () => {
      setChordArmed(false);
      if (chordTimerRef.current) {
        window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = null;
      }
    };

    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearChord();
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (flagItem) {
          setFlagItem(null);
          return;
        }
        if (openMenuId) {
          setOpenMenuId(null);
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        Boolean(target) &&
        (target!.tagName === 'INPUT' ||
          target!.tagName === 'TEXTAREA' ||
          target!.tagName === 'SELECT' ||
          target!.isContentEditable);
      if (isEditable) return;

      if (e.key === '?') {
        e.preventDefault();
        clearChord();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (shortcutsOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        clearChord();
        searchRef.current?.focus();
        return;
      }

      const lower = e.key.toLowerCase();
      if (chordArmed) {
        const navMap: Record<string, string> = {
          h: '/tube',
          s: '/tube/shorts',
          t: '/tube/trending',
          w: '/tube/saved',
          l: '/tube/liked',
          d: '/tube/studio',
          u: '/tube/upload',
          c: '/tube/content',
          p: '/tube/links',
          r: '/tube/trophies',
        };
        if (lower === 'b') {
          e.preventDefault();
          clearChord();
          onBackToAI();
          return;
        }
        const dest = navMap[lower];
        if (dest) {
          e.preventDefault();
          clearChord();
          onNavigateTube(dest);
          return;
        }
        clearChord();
        return;
      }

      if (lower === 'g' && !e.shiftKey) {
        setChordArmed(true);
        if (chordTimerRef.current) window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = window.setTimeout(() => {
          setChordArmed(false);
          chordTimerRef.current = null;
        }, 1200);
      }
    };

    window.addEventListener('keydown', onGlobalKey);
    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      if (chordTimerRef.current) window.clearTimeout(chordTimerRef.current);
    };
  }, [chordArmed, flagItem, onBackToAI, onNavigateTube, openMenuId, shortcutsOpen]);

  const filteredHomeItems = useMemo(() => {
    let list = [...allCreations];
    if (route.section === 'trending') {
      list.sort((a, b) => (b.viewsCount || 0) + (b.likesCount || 0) * 5 - ((a.viewsCount || 0) + (a.likesCount || 0) * 5));
    } else if (route.section === 'subscriptions') {
      list = list.filter((c) => subscribedChannelIds.has(c.channelId));
    } else if (route.section === 'history') {
      const map = new Map([...allCreations, ...myCreations].map((c) => [c.id, c]));
      list = historyIds.map((id) => map.get(id)).filter(Boolean) as PublishedCreationItem[];
    } else if (route.section === 'saved') {
      const map = new Map([...allCreations, ...myCreations].map((c) => [c.id, c]));
      list = savedIds.map((id) => map.get(id)).filter(Boolean) as PublishedCreationItem[];
    } else if (route.section === 'liked') {
      list = list.filter((c) => userUid && c.likedByUids?.includes(userUid));
    }

    if (category !== 'All') {
      if (category === 'Trending') {
        list.sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0));
      } else {
        list = list.filter((c) => c.category === category);
      }
    }

    if (activeSearch.trim()) {
      const q = activeSearch.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q) ||
          c.channel?.name.toLowerCase().includes(q) ||
          c.channel?.handle.toLowerCase().includes(q) ||
          (c.tagsJson || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    return list;
  }, [allCreations, myCreations, route.section, subscribedChannelIds, historyIds, savedIds, userUid, category, activeSearch]);

  const activeChannel = useMemo(() => {
    if (!route.channelHandle) return null;
    const h = route.channelHandle.toLowerCase();
    return (
      channels.find((c) => c.handle.toLowerCase() === h) ||
      myChannels.find((c) => c.handle.toLowerCase() === h) ||
      null
    );
  }, [route.channelHandle, channels, myChannels]);

  const channelVideos = useMemo(() => {
    if (!activeChannel) return [];
    const pool = [...allCreations, ...myCreations];
    const seen = new Set<string>();
    return pool.filter((c) => {
      if (c.channelId !== activeChannel.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [activeChannel, allCreations, myCreations]);

  const handleToggleSubscribe = async (channelId: string) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    try {
      const res = await toggleFollowChannelApi(idToken, channelId, displayName || undefined);
      setChannels((prev) =>
        prev.map((ch) =>
          ch.id === channelId
            ? { ...ch, isFollowing: res.following, followersCount: res.followersCount }
            : ch
        )
      );
      broadcastTubeSync('subscribe');
      onNotify(res.following ? 'Subscribed!' : 'Unsubscribed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update subscription.');
    }
  };

  const handleToggleLike = async (creationId: string) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    try {
      const res = await toggleLikeCreationApi(idToken, creationId);
      const patch = (item: PublishedCreationItem) => {
        if (item.id !== creationId) return item;
        const nextUids = new Set(item.likedByUids || []);
        if (userUid) {
          if (res.liked) nextUids.add(userUid);
          else nextUids.delete(userUid);
        }
        return { ...item, likesCount: res.likesCount, likedByUids: Array.from(nextUids) };
      };
      setAllCreations((prev) => prev.map(patch));
      setMyCreations((prev) => prev.map(patch));
      setWatchItem((prev) => (prev ? patch(prev) : prev));
      broadcastTubeSync('like');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update like.');
    }
  };

  const handleSubmitComment = async (creationId: string, text: string) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    try {
      const res = await addCreationCommentApi({
        idToken,
        displayName: displayName || undefined,
        creationId,
        text,
      });
      const patch = (item: PublishedCreationItem) =>
        item.id === creationId ? { ...item, commentsJson: res.comments } : item;
      setAllCreations((prev) => prev.map(patch));
      setWatchItem((prev) => (prev ? patch(prev) : prev));
      broadcastTubeSync('comment');
      onNotify('Comment posted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post comment.');
    }
  };

  const handleToggleSave = (creationId: string) => {
    const res = toggleTubeSavedId(scope, creationId);
    setSavedIds(res.ids);
    onNotify(res.saved ? 'Saved to Watch Later.' : 'Removed from Watch Later.');
  };

  const handleShare = (item: PublishedCreationItem) => {
    const url = `${window.location.origin}/tube/watch/${encodeURIComponent(item.id)}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    onNotify('Copied watch link to clipboard!');
  };

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as Record<string, new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }>).SpeechRecognition ||
      (window as unknown as Record<string, new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }>).webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify('Voice search is not supported in this browser.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      setVoiceListening(true);
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || '';
        setSearchInput(transcript);
        setActiveSearch(transcript);
      };
      rec.onerror = () => setVoiceListening(false);
      rec.onend = () => setVoiceListening(false);
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  };

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken || !flagItem) {
      onRequireSignIn();
      return;
    }
    setSubmittingFlag(true);
    try {
      const res = await flagPublishedCreationApi({
        idToken,
        creationId: flagItem.id,
        category: flagCategory,
        reason: flagReason.trim() || undefined,
      });
      setFlagItem(null);
      setFlagReason('');
      onNotify(
        res.alreadyFlagged
          ? 'You already reported this item.'
          : res.removed
          ? 'Report submitted and content removed for safety.'
          : 'Report submitted. Thank you for keeping ApexNova Tube safe.'
      );
      if (res.removed) {
        await loadData();
        broadcastTubeSync('flag');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setSubmittingFlag(false);
    }
  };

  const isStudioMode =
    route.section === 'studio_dashboard' ||
    route.section === 'studio_upload' ||
    route.section === 'studio_content' ||
    route.section === 'studio_links' ||
    route.section === 'studio_customize' ||
    route.section === 'studio_trophies';

  const watchUpNext = useMemo(() => {
    if (!watchItem) return [];
    return allCreations
      .filter((c) => c.id !== watchItem.id)
      .sort((a, b) => {
        const aMatch = a.category === watchItem.category ? 1 : 0;
        const bMatch = b.category === watchItem.category ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        return (b.viewsCount || 0) - (a.viewsCount || 0);
      })
      .slice(0, 14);
  }, [allCreations, watchItem]);

  const watchChannel = useMemo(() => {
    if (!watchItem) return null;
    return channels.find((c) => c.id === watchItem.channelId) || null;
  }, [channels, watchItem]);

  const renderVideoCard = (item: PublishedCreationItem) => {
    const chAvatar = getChannelAvatar(item.channel || {});
    const isSaved = savedIds.includes(item.id);
    return (
      <article key={item.id} className="group flex flex-col gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => onNavigateTube(`/tube/watch/${encodeURIComponent(item.id)}`)}
          className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-900 text-left focus:outline-none focus:ring-2 focus:ring-[#2E7BFF]"
        >
          {item.thumbnailUrl ? (
            <img
              src={apiUrl(item.thumbnailUrl)}
              alt={item.title}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              loading="lazy"
            />
          ) : (
            <div
              className={`w-full h-full bg-gradient-to-br ${getCardFallbackGradient(item.id)} flex items-center justify-center`}
            >
              <Play className="w-10 h-10 text-white/80 group-hover:scale-110 transition-transform" />
            </div>
          )}
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white uppercase tracking-wide">
            {isShortCandidate(item) ? 'Short' : kindLabel(item.kind)}
          </span>
        </button>

        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (item.channel?.handle) onNavigateTube(`/tube/@${encodeURIComponent(item.channel.handle)}`);
            }}
            className="w-9 h-9 rounded-full bg-[#2E7BFF] text-white flex items-center justify-center text-sm font-bold overflow-hidden shrink-0"
          >
            {chAvatar ? (
              <img src={apiUrl(chAvatar)} alt={item.channel?.name} className="w-full h-full object-cover" />
            ) : (
              <span>{item.channel?.avatarEmoji || (item.channel?.name?.[0] || 'A').toUpperCase()}</span>
            )}
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onNavigateTube(`/tube/watch/${encodeURIComponent(item.id)}`)}
              className="text-left text-sm font-semibold leading-snug line-clamp-2 hover:text-[#2E7BFF] dark:hover:text-[#68A2FF]"
            >
              {item.title}
            </button>
            <div className="flex items-center gap-1 text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5 truncate">
              <button
                type="button"
                onClick={() => {
                  if (item.channel?.handle) onNavigateTube(`/tube/@${encodeURIComponent(item.channel.handle)}`);
                }}
                className="hover:text-[#0F172A] dark:hover:text-white truncate"
              >
                {item.channel?.name || 'Creator'}
              </button>
              {item.channel?.isOfficial && (
                <BadgeCheck className="w-3.5 h-3.5 text-[#2E7BFF] dark:text-[#68A2FF] shrink-0" />
              )}
            </div>
            <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
              {formatCompactCount(item.viewsCount)} views · {formatRelativeTime(item.createdAt)}
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenuId((cur) => (cur === item.id ? null : item.id));
              }}
              className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
              aria-label="Video actions"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {openMenuId === item.id && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-9 z-40 w-48 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#0E1834] shadow-xl py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    handleToggleSave(item.id);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                >
                  {isSaved ? <BookmarkCheck className="w-4 h-4 text-[#2E7BFF]" /> : <Bookmark className="w-4 h-4" />}
                  <span>{isSaved ? 'Remove Watch Later' : 'Save to Watch Later'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleShare(item);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy Tube Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPublishUrlModal({
                      open: true,
                      title: item.title,
                      description: item.description,
                      kind: item.kind === 'other' ? 'document' : item.kind,
                      mediaUrl: item.mediaUrl,
                      htmlContent: item.htmlGameCode,
                      thumbnailUrl: item.thumbnailUrl,
                      linkedCreationId: item.id,
                    });
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2 text-[#2E7BFF] dark:text-[#68A2FF]"
                >
                  <Globe className="w-4 h-4" />
                  <span>Publish to Custom URL</span>
                </button>
                {item.promptText && (
                  <button
                    type="button"
                    onClick={() => {
                      onUsePromptInAI(item.promptText!);
                      setOpenMenuId(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4 text-[#2E7BFF]" />
                    <span>Remix in AI</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  const renderSidebarLinks = (expanded: boolean) => {
    const primary: Array<{ section: TubeSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { section: 'home', label: 'Home', icon: Home },
      { section: 'shorts', label: 'Shorts', icon: Zap },
      { section: 'subscriptions', label: 'Subscriptions', icon: Tv },
      { section: 'trending', label: 'Trending', icon: Flame },
    ];
    const library: Array<{ section: TubeSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { section: 'history', label: 'History', icon: Clock },
      { section: 'saved', label: 'Watch Later', icon: Bookmark },
      { section: 'liked', label: 'Liked Videos', icon: ThumbsUp },
      { section: 'channels', label: 'Channels', icon: Users },
    ];
    const studio: Array<{ section: TubeSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { section: 'studio_dashboard', label: 'Tube Studio', icon: FolderKanban },
      { section: 'studio_upload', label: 'Upload Video', icon: Upload },
      { section: 'studio_content', label: 'My Content', icon: Film },
      { section: 'studio_trophies', label: 'Gifts & Rewards', icon: Trophy },
    ];

    const itemBtn = (sec: TubeSection, label: string, Icon: React.ComponentType<{ className?: string }>) => {
      const active = route.section === sec && !route.videoId && !route.channelHandle;
      return (
        <button
          key={sec}
          type="button"
          onClick={() => {
            onNavigateTube(sectionToPath(sec));
            setMobileMenuOpen(false);
          }}
          className={`min-h-[40px] w-full rounded-xl flex items-center transition-colors whitespace-nowrap shrink-0 ${
            expanded ? 'px-3 gap-3 text-[13px]' : 'px-0 justify-center flex-col gap-0.5 text-[10px]'
          } ${
            active
              ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] font-bold'
              : 'text-[#0F172A] dark:text-[#D9E3F5] hover:bg-black/5 dark:hover:bg-white/5 font-medium'
          }`}
          title={label}
        >
          <Icon className="w-[18px] h-[18px] shrink-0" />
          <span className={expanded ? 'truncate' : 'truncate max-w-[66px]'}>{label}</span>
        </button>
      );
    };

    return (
      <div className="flex flex-col gap-1 p-2">
        {primary.map((p) => itemBtn(p.section, p.label, p.icon))}
        {expanded && <div className="my-2 border-t border-[#E2E8F0] dark:border-[#1E2B4A]" />}
        {expanded && (
          <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9BB0D4]">
            Library
          </div>
        )}
        {library.map((p) => itemBtn(p.section, p.label, p.icon))}

        {expanded && subscribedChannels.length > 0 && (
          <>
            <div className="my-2 border-t border-[#E2E8F0] dark:border-[#1E2B4A]" />
            <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#9BB0D4]">
              Subscriptions
            </div>
            {subscribedChannels.slice(0, 8).map((ch) => {
              const av = getChannelAvatar(ch);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    onNavigateTube(`/tube/@${encodeURIComponent(ch.handle)}`);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[38px] px-3 rounded-xl flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-[13px] font-medium whitespace-nowrap shrink-0"
                >
                  <span className="w-6 h-6 rounded-full bg-[#2E7BFF] text-white text-xs flex items-center justify-center overflow-hidden shrink-0">
                    {av ? (
                      <img src={apiUrl(av)} alt={ch.name} className="w-full h-full object-cover" />
                    ) : (
                      ch.avatarEmoji || ch.name[0]?.toUpperCase() || 'A'
                    )}
                  </span>
                  <span className="truncate">{ch.name}</span>
                </button>
              );
            })}
          </>
        )}

        {expanded && <div className="my-2 border-t border-[#E2E8F0] dark:border-[#1E2B4A]" />}
        {expanded && (
          <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#2E7BFF] dark:text-[#68A2FF]">
            Creator Studio
          </div>
        )}
        {studio.map((p) => itemBtn(p.section, p.label, p.icon))}

        {expanded && (
          <>
            <div className="my-2 border-t border-[#E2E8F0] dark:border-[#1E2B4A]" />
            <button
              type="button"
              onClick={() => {
                setShortcutsOpen(true);
                setMobileMenuOpen(false);
              }}
              className="min-h-[38px] px-3 rounded-xl flex items-center justify-between gap-2 text-[#64748B] dark:text-[#9BB0D4] hover:bg-black/5 dark:hover:bg-white/5 text-[12px] font-medium whitespace-nowrap shrink-0"
            >
              <span className="inline-flex items-center gap-2.5">
                <Keyboard className="w-4 h-4 shrink-0" />
                <span>Shortcuts</span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded border border-[#CBD5E1] dark:border-[#2B3E69] text-[10px] font-bold">
                ?
              </kbd>
            </button>
            <button
              type="button"
              onClick={onBackToAI}
              className="min-h-[40px] px-3 rounded-xl flex items-center gap-2.5 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#7EB0FF] text-[13px] font-bold whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back to AI</span>
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#050914] text-[#0F172A] dark:text-[#F1F5F3] flex flex-col">
        {/* Sticky 56px YouTube-style Header */}
        <header className="sticky top-0 z-50 h-14 px-2 sm:px-4 border-b border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#FFFFFF]/95 dark:bg-[#050914]/95 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Hamburger + Brand + Back to AI */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileMenuOpen((v) => !v);
                else setSidebarExpanded((v) => !v);
              }}
              className="w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center shrink-0"
              aria-label="Toggle navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTube('/tube')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 pr-1"
            >
              <span className="w-8 h-6 rounded-lg bg-gradient-to-br from-[#2E7BFF] to-[#38BDF8] text-white inline-flex items-center justify-center shadow-sm">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              </span>
              <span className="text-[15px] font-extrabold tracking-tight hidden sm:inline">
                ApexNova <span className="text-[#2E7BFF] dark:text-[#68A2FF]">Tube</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onBackToAI}
              className="min-h-[34px] px-2.5 sm:px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#2E7BFF] dark:text-[#68A2FF]" />
              <span className="hidden md:inline">Back to AI</span>
              <span className="md:hidden">AI</span>
            </button>
          </div>

          {/* Center: Rounded Search Bar + Voice */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveSearch(searchInput);
              if (route.videoId || isStudioMode || route.channelHandle) {
                onNavigateTube('/tube');
              }
            }}
            className="flex-1 max-w-xl flex items-center gap-1.5 min-w-0"
          >
            <div className="flex-1 flex items-center h-9 sm:h-10 rounded-full border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0E1834] overflow-hidden focus-within:border-[#2E7BFF] min-w-0">
              <input
                ref={searchRef}
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search ApexNova Tube"
                className="flex-1 min-w-0 bg-transparent px-4 text-xs sm:text-sm focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setActiveSearch('');
                  }}
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="h-full px-3.5 border-l border-[#E2E8F0] dark:border-[#1E2B4A] hover:bg-black/5 dark:hover:bg-white/5 inline-flex items-center justify-center shrink-0"
                aria-label="Search"
              >
                <Search className="w-4 h-4 text-[#64748B] dark:text-[#9BB0D4]" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleVoiceSearch}
              className={`hidden sm:inline-flex w-9 h-9 rounded-full items-center justify-center shrink-0 ${
                voiceListening
                  ? 'bg-[#2E7BFF] text-white'
                  : 'bg-[#F1F5FB] dark:bg-[#0E1834] hover:bg-black/10 dark:hover:bg-white/10'
              }`}
              title="Voice search"
              aria-label="Voice search"
            >
              <Mic className="w-4 h-4" />
            </button>
          </form>

          {/* Right: Upload + Studio + Theme + Account */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTube('/tube/upload')}
              className="min-h-[34px] px-2.5 sm:px-3.5 rounded-full bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Upload</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTube('/tube/studio')}
              className="hidden md:inline-flex min-h-[34px] px-3 rounded-full border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Video className="w-3.5 h-3.5 text-[#2E7BFF] dark:text-[#68A2FF]" />
              <span>Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden sm:inline-flex w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 items-center justify-center shrink-0 text-[#64748B] dark:text-[#9BB0D4]"
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center shrink-0"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {idToken ? (
              <button
                type="button"
                onClick={() => onNavigateTube('/tube/studio')}
                className="w-8 h-8 rounded-full bg-[#2E7BFF] text-white text-xs font-bold flex items-center justify-center overflow-hidden shrink-0"
                title={displayName || userEmail || 'Account'}
              >
                {photoURL ? (
                  <img src={photoURL} alt={displayName || 'Account'} className="w-full h-full object-cover" />
                ) : (
                  (displayName?.[0] || userEmail?.[0] || 'A').toUpperCase()
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="min-h-[34px] px-3 rounded-full border border-[#2E7BFF]/50 text-[#2E7BFF] dark:text-[#68A2FF] text-xs font-bold whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Body Layout */}
        <div className="flex flex-1 min-h-0">
          {/* Desktop Sidebar */}
          <aside
            className={`hidden lg:block shrink-0 border-r border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#FFFFFF] dark:bg-[#050914] overflow-y-auto sticky top-14 h-[calc(100vh-56px)] transition-all ${
              sidebarExpanded ? 'w-60' : 'w-[72px]'
            }`}
          >
            {renderSidebarLinks(sidebarExpanded)}
          </aside>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-[100] lg:hidden">
              <div
                className="absolute inset-0 bg-black/60"
                onClick={() => setMobileMenuOpen(false)}
              />
              <aside className="absolute left-0 top-0 bottom-0 w-64 bg-[#FFFFFF] dark:bg-[#050914] border-r border-[#E2E8F0] dark:border-[#1E2B4A] overflow-y-auto">
                <div className="h-14 px-3 border-b border-[#E2E8F0] dark:border-[#1E2B4A] flex items-center justify-between">
                  <span className="font-extrabold text-sm">
                    ApexNova <span className="text-[#2E7BFF] dark:text-[#68A2FF]">Tube</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {renderSidebarLinks(true)}
              </aside>
            </div>
          )}

          {/* Main Workspace */}
          <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6">
            {/* WATCH PAGE */}
            {route.videoId ? (
              loadingWatch && !watchItem ? (
                <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#64748B] dark:text-[#9BB0D4]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#2E7BFF]" />
                  <span>Loading video...</span>
                </div>
              ) : watchItem ? (
                <TubeWatchView
                  item={watchItem}
                  upNext={watchUpNext}
                  channel={watchChannel}
                  currentUid={userUid}
                  isOwner={Boolean(userUid && watchItem.authorUid === userUid)}
                  isSubscribed={Boolean(watchChannel?.isFollowing)}
                  isLiked={Boolean(userUid && watchItem.likedByUids?.includes(userUid))}
                  isSaved={savedIds.includes(watchItem.id)}
                  autoplay={autoplay}
                  onToggleAutoplay={() => {
                    setAutoplay((prev) => {
                      saveTubeAutoplay(!prev);
                      return !prev;
                    });
                  }}
                  onSelectVideo={(vid) => onNavigateTube(`/tube/watch/${encodeURIComponent(vid)}`)}
                  onOpenChannel={(handle) => onNavigateTube(`/tube/@${encodeURIComponent(handle)}`)}
                  onToggleSubscribe={handleToggleSubscribe}
                  onToggleLike={handleToggleLike}
                  onToggleSave={handleToggleSave}
                  onSubmitComment={handleSubmitComment}
                  onShare={handleShare}
                  onFlag={(item) => {
                    if (!idToken) {
                      onRequireSignIn();
                      return;
                    }
                    setFlagItem(item);
                  }}
                  onEdit={(item) => {
                    setStudioEditingItem(item);
                    onNavigateTube('/tube/content');
                  }}
                  onPublishDraft={async (item) => {
                    setStudioEditingItem(item);
                    onNavigateTube('/tube/content');
                  }}
                  onUsePromptInAI={onUsePromptInAI}
                  onOpenShortcuts={() => setShortcutsOpen(true)}
                  shortcutsOpen={shortcutsOpen}
                />
              ) : (
                <div className="py-20 text-center space-y-3">
                  <Film className="w-10 h-10 mx-auto text-[#2E7BFF]" />
                  <h2 className="text-lg font-bold">Video not found</h2>
                  <button
                    type="button"
                    onClick={() => onNavigateTube('/tube')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                  >
                    Back to Home
                  </button>
                </div>
              )
            ) : isStudioMode ? (
              /* STUDIO */
              <TubeStudioView
                initialTab={sectionToStudioTab(route.section)}
                idToken={idToken}
                displayName={displayName || undefined}
                userUid={userUid}
                myChannels={myChannels}
                myCreations={myCreations}
                editingItem={studioEditingItem}
                onClearEditingItem={() => setStudioEditingItem(null)}
                onTabChange={(t) => {
                  if (t === 'dashboard') onNavigateTube('/tube/studio');
                  else if (t === 'upload') onNavigateTube('/tube/upload');
                  else if (t === 'content') onNavigateTube('/tube/content');
                  else if (t === 'links') onNavigateTube('/tube/links');
                  else if (t === 'customize') onNavigateTube('/tube/studio/customize');
                  else if (t === 'trophies') onNavigateTube('/tube/trophies');
                }}
                onBackToTube={() => onNavigateTube('/tube')}
                onBackToAI={onBackToAI}
                onWatchVideo={(vid) => onNavigateTube(`/tube/watch/${encodeURIComponent(vid)}`)}
                onOpenChannel={(h) => onNavigateTube(`/tube/@${encodeURIComponent(h)}`)}
                onRefreshData={loadData}
                onOpenPublishUrlModal={(opts) => setPublishUrlModal({ open: true, ...opts })}
                onRequireSignIn={onRequireSignIn}
                onNotify={onNotify}
              />
            ) : route.channelHandle ? (
              /* CHANNEL PAGE */
              activeChannel ? (
                <div className="max-w-6xl mx-auto space-y-5">
                  <div
                    className={`h-32 sm:h-48 w-full rounded-2xl bg-gradient-to-r ${activeChannel.bannerGradient || TUBE_BANNER_PRESETS[0].id} overflow-hidden relative`}
                  >
                    {activeChannel.bannerUrl && (
                      <img
                        src={apiUrl(activeChannel.bannerUrl)}
                        alt={activeChannel.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-4 px-1">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#2E7BFF] text-white flex items-center justify-center text-3xl overflow-hidden shrink-0 border-2 border-[#E2E8F0] dark:border-[#1E2B4A]">
                        {getChannelAvatar(activeChannel) ? (
                          <img
                            src={apiUrl(getChannelAvatar(activeChannel)!)}
                            alt={activeChannel.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{activeChannel.avatarEmoji || activeChannel.name[0]?.toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h1 className="text-xl sm:text-2xl font-bold truncate">{activeChannel.name}</h1>
                          {activeChannel.isOfficial && (
                            <BadgeCheck className="w-5 h-5 text-[#2E7BFF] dark:text-[#68A2FF] shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                          @{activeChannel.handle} · {formatCompactCount(activeChannel.followersCount)} subscribers · {channelVideos.length} uploads
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleSubscribe(activeChannel.id)}
                      className={`min-h-[40px] px-5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
                        activeChannel.isFollowing
                          ? 'border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#122044]'
                          : 'bg-[#2E7BFF] hover:bg-[#1D64E8] text-white'
                      }`}
                    >
                      {activeChannel.isFollowing ? 'Subscribed' : 'Subscribe'}
                    </button>
                  </div>

                  <div className="flex items-center gap-4 border-b border-[#E2E8F0] dark:border-[#1E2B4A]">
                    {(['videos', 'shorts', 'about'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setChannelTab(t)}
                        className={`pb-2.5 text-sm font-semibold capitalize border-b-2 transition-colors ${
                          channelTab === t
                            ? 'border-[#2E7BFF] text-[#2E7BFF] dark:text-[#68A2FF]'
                            : 'border-transparent text-[#64748B] dark:text-[#9BB0D4]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  {channelTab === 'about' ? (
                    <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-5 space-y-2 text-sm">
                      <p className="whitespace-pre-wrap">{activeChannel.bio || 'No channel bio yet.'}</p>
                      <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] pt-2">
                        Category: {activeChannel.category || 'General'} · Joined {formatRelativeTime(activeChannel.createdAt)}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {channelVideos
                        .filter((v) => (channelTab === 'shorts' ? isShortCandidate(v) : true))
                        .map(renderVideoCard)}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-20 text-center space-y-3">
                  <Users className="w-10 h-10 mx-auto text-[#2E7BFF]" />
                  <h2 className="text-lg font-bold">Channel @{route.channelHandle} not found</h2>
                  <button
                    type="button"
                    onClick={() => onNavigateTube('/tube/channels')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                  >
                    Browse Channels
                  </button>
                </div>
              )
            ) : route.section === 'channels' ? (
              /* CHANNELS DIRECTORY */
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Creator Channels</h1>
                  <button
                    type="button"
                    onClick={() => onNavigateTube('/tube/studio/customize')}
                    className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    Create Channel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {channels.map((ch) => {
                    const av = getChannelAvatar(ch);
                    return (
                      <div
                        key={ch.id}
                        className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-4 flex flex-col gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigateTube(`/tube/@${encodeURIComponent(ch.handle)}`)}
                          className="flex items-center gap-3 text-left"
                        >
                          <div className="w-12 h-12 rounded-full bg-[#2E7BFF] text-white flex items-center justify-center text-xl overflow-hidden shrink-0">
                            {av ? (
                              <img src={apiUrl(av)} alt={ch.name} className="w-full h-full object-cover" />
                            ) : (
                              ch.avatarEmoji || ch.name[0]?.toUpperCase() || 'A'
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-bold text-sm truncate">
                              <span className="truncate">{ch.name}</span>
                              {ch.isOfficial && <BadgeCheck className="w-4 h-4 text-[#2E7BFF] shrink-0" />}
                            </div>
                            <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                              @{ch.handle} · {formatCompactCount(ch.followersCount)} subscribers
                            </div>
                          </div>
                        </button>
                        <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] line-clamp-2 flex-1">
                          {ch.bio || 'ApexNova Tube creator.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleToggleSubscribe(ch.id)}
                          className={`min-h-[36px] w-full rounded-full text-xs font-bold ${
                            ch.isFollowing
                              ? 'border border-[#E2E8F0] dark:border-[#1E2B4A]'
                              : 'bg-[#2E7BFF] hover:bg-[#1D64E8] text-white'
                          }`}
                        >
                          {ch.isFollowing ? 'Subscribed' : 'Subscribe'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : route.section === 'shorts' ? (
              /* SHORTS VERTICAL FEED */
              shortsList.length === 0 ? (
                <div className="py-20 text-center space-y-3">
                  <Zap className="w-10 h-10 mx-auto text-[#2E7BFF]" />
                  <h2 className="text-lg font-bold">No Shorts yet</h2>
                  <p className="text-xs text-[#64748B] dark:text-[#9BB0D4]">
                    Upload a video with #Shorts in the title or tags to appear in the vertical Shorts feed.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTube('/tube/upload')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-bold"
                  >
                    Upload a Short
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-4 min-h-[calc(100vh-120px)]">
                  {(() => {
                    const cur = shortsList[Math.min(shortsIdx, shortsList.length - 1)];
                    const liked = Boolean(userUid && cur.likedByUids?.includes(userUid));
                    return (
                      <div className="relative w-full max-w-[380px] aspect-[9/16] rounded-2xl overflow-hidden bg-black shadow-2xl border border-[#1E2B4A]">
                        {cur.mediaUrl ? (
                          <video
                            key={cur.id}
                            src={apiUrl(cur.mediaUrl)}
                            controls
                            autoPlay
                            loop
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            className={`w-full h-full bg-gradient-to-br ${getCardFallbackGradient(cur.id)} flex items-center justify-center`}
                          >
                            <Play className="w-14 h-14 text-white/80" />
                          </div>
                        )}
                        <div className="absolute bottom-14 left-3 right-14 pointer-events-none text-white drop-shadow">
                          <div className="text-xs font-bold">@{cur.channel?.handle || 'creator'}</div>
                          <div className="text-sm font-semibold line-clamp-2">{cur.title}</div>
                        </div>
                        <div className="absolute right-2.5 bottom-16 flex flex-col items-center gap-3 text-white">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(cur.id)}
                            className="flex flex-col items-center gap-0.5 text-[11px] font-bold"
                          >
                            <span className={`w-10 h-10 rounded-full flex items-center justify-center ${liked ? 'bg-[#2E7BFF]' : 'bg-black/50'}`}>
                              <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
                            </span>
                            <span className="tabular-nums">{formatCompactCount(cur.likesCount)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateTube(`/tube/watch/${encodeURIComponent(cur.id)}`)}
                            className="flex flex-col items-center gap-0.5 text-[11px] font-bold"
                          >
                            <span className="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
                              <Play className="w-5 h-5" />
                            </span>
                            <span>Watch</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShare(cur)}
                            className="flex flex-col items-center gap-0.5 text-[11px] font-bold"
                          >
                            <span className="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
                              <Share2 className="w-5 h-5" />
                            </span>
                            <span>Share</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                  <div className="hidden sm:flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={shortsIdx <= 0}
                      onClick={() => setShortsIdx((i) => Math.max(0, i - 1))}
                      className="w-11 h-11 rounded-full border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0E1834] inline-flex items-center justify-center disabled:opacity-40"
                    >
                      <ChevronUp className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      disabled={shortsIdx >= shortsList.length - 1}
                      onClick={() => setShortsIdx((i) => Math.min(shortsList.length - 1, i + 1))}
                      className="w-11 h-11 rounded-full border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0E1834] inline-flex items-center justify-center disabled:opacity-40"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )
            ) : (
              /* HOME / TRENDING / SUBSCRIPTIONS / LIBRARY FEED */
              <div className="space-y-5">
                {/* Category Filter Chips */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {TUBE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        category === cat
                          ? 'bg-[#2E7BFF] text-white'
                          : 'bg-[#F1F5FB] dark:bg-[#0E1834] text-[#0F172A] dark:text-[#D9E3F5] hover:bg-black/10 dark:hover:bg-white/10'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {activeSearch && (
                  <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#9BB0D4]">
                    <span>
                      Showing results for <strong className="text-[#0F172A] dark:text-white">&ldquo;{activeSearch}&rdquo;</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSearch('');
                        setSearchInput('');
                      }}
                      className="text-[#2E7BFF] font-semibold hover:underline"
                    >
                      Clear filter
                    </button>
                  </div>
                )}

                {loadingFeed && allCreations.length === 0 ? (
                  <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#64748B] dark:text-[#9BB0D4]">
                    <Loader2 className="w-5 h-5 animate-spin text-[#2E7BFF]" />
                    <span>Loading ApexNova Tube...</span>
                  </div>
                ) : filteredHomeItems.length === 0 ? (
                  <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-12 text-center space-y-3">
                    <Play className="w-10 h-10 mx-auto text-[#2E7BFF]" />
                    <h2 className="text-lg font-bold">No videos found here yet</h2>
                    <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] max-w-md mx-auto">
                      {route.section === 'subscriptions'
                        ? 'Subscribe to channels to see their latest uploads in your feed.'
                        : 'Upload the first video to ApexNova Tube Studio and share it with everyone.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigateTube('/tube/upload')}
                      className="min-h-[40px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold"
                    >
                      Upload Video
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
                      {filteredHomeItems.map(renderVideoCard)}
                    </div>

                    {route.section === 'home' && shortsList.length > 0 && !activeSearch && (
                      <section className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E2B4A] space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-bold flex items-center gap-2">
                            <Zap className="w-5 h-5 text-[#2E7BFF] dark:text-[#68A2FF]" />
                            <span>Shorts</span>
                          </h2>
                          <button
                            type="button"
                            onClick={() => onNavigateTube('/tube/shorts')}
                            className="text-xs font-semibold text-[#2E7BFF] dark:text-[#68A2FF] hover:underline"
                          >
                            Watch all
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                          {shortsList.slice(0, 6).map((sh) => (
                            <button
                              key={sh.id}
                              type="button"
                              onClick={() => onNavigateTube(`/tube/watch/${encodeURIComponent(sh.id)}`)}
                              className="text-left group space-y-1.5"
                            >
                              <div className="aspect-[9/16] rounded-xl overflow-hidden bg-slate-900">
                                {sh.thumbnailUrl ? (
                                  <img
                                    src={apiUrl(sh.thumbnailUrl)}
                                    alt={sh.title}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  />
                                ) : (
                                  <div
                                    className={`w-full h-full bg-gradient-to-br ${getCardFallbackGradient(sh.id)} flex items-center justify-center`}
                                  >
                                    <Play className="w-7 h-7 text-white/80" />
                                  </div>
                                )}
                              </div>
                              <div className="text-xs font-semibold line-clamp-2">{sh.title}</div>
                              <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                                {formatCompactCount(sh.viewsCount)} views
                              </div>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            )}
          </main>
        </div>

        {/* Publish to URL Modal */}
        <PublishToUrlModal
          open={publishUrlModal.open}
          onClose={() => setPublishUrlModal((p) => ({ ...p, open: false }))}
          idToken={idToken}
          displayName={displayName || undefined}
          initialTitle={publishUrlModal.title}
          initialDescription={publishUrlModal.description}
          kind={publishUrlModal.kind}
          mediaUrl={publishUrlModal.mediaUrl}
          htmlContent={publishUrlModal.htmlContent}
          thumbnailUrl={publishUrlModal.thumbnailUrl}
          linkedCreationId={publishUrlModal.linkedCreationId}
          onRequireSignIn={onRequireSignIn}
          onPublished={() => broadcastTubeSync('publish_url')}
          onNotify={onNotify}
        />

        {/* Flag / Report Modal */}
        {flagItem && (
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
            role="dialog"
            aria-modal="true"
            onClick={() => setFlagItem(null)}
          >
            <form
              onSubmit={handleSubmitFlag}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Report Video</h3>
                <button type="button" onClick={() => setFlagItem(null)} className="p-1.5 rounded-lg">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] truncate">
                Reporting: {flagItem.title}
              </p>
              <select
                value={flagCategory}
                onChange={(e) => setFlagCategory(e.target.value as typeof flagCategory)}
                className="w-full h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 text-xs"
              >
                <option value="spam">Spam or misleading</option>
                <option value="harassment">Harassment or bullying</option>
                <option value="hate">Hate speech</option>
                <option value="violence">Violence or graphic content</option>
                <option value="nudity">Nudity</option>
                <option value="explicit">Explicit content</option>
                <option value="illegal">Illegal activity</option>
              </select>
              <textarea
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                rows={3}
                placeholder="Additional details (optional)"
                className="w-full rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#050914] px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFlagItem(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingFlag}
                  className="min-h-[38px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  {submittingFlag ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        )}
        {/* Quick-Access Keyboard Shortcuts Overlay */}
        <TubeShortcutsModal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
          onNavigate={onNavigateTube}
          onBackToAI={onBackToAI}
          onFocusSearch={() => searchRef.current?.focus()}
        />

        {/* G-chord active navigation hint */}
        {chordArmed && (
          <div className="fixed bottom-4 left-4 z-[135] rounded-xl border border-[#2E7BFF]/50 bg-[#050914]/95 text-white px-3.5 py-2 text-xs font-semibold shadow-2xl flex items-center gap-2">
            <kbd className="px-1.5 py-0.5 rounded bg-[#2E7BFF] text-[10px] font-bold">G</kbd>
            <span className="text-[#9BB0D4]">→</span>
            <span className="tabular-nums">
              H Home · S Shorts · D Studio · U Upload · C Content · P Links · R Rewards · B AI
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
