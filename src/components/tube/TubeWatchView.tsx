import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  Film,
  Flag,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  Keyboard,
  Link2,
  ListVideo,
  Maximize,
  Maximize2,
  MessageCircle,
  Minimize2,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Send,
  Share2,
  Sparkles,
  StickyNote,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CreatorChannelItem, PublishedCreationItem } from '../../lib/aiClient';
import { apiUrl } from '../../lib/apiBase';
import {
  buildVideoChapters,
  findActiveChapterIndex,
  formatTimestamp,
  type VideoChapter,
} from './tubeChapters';
import {
  formatCompactCount,
  formatFileSize,
  formatRelativeTime,
  getCardFallbackGradient,
  getChannelAvatar,
  kindLabel,
} from './tubeTypes';

interface TubeWatchViewProps {
  item: PublishedCreationItem;
  upNext: PublishedCreationItem[];
  channel: CreatorChannelItem | null;
  currentUid: string | null;
  isOwner: boolean;
  isSubscribed: boolean;
  isLiked: boolean;
  isSaved: boolean;
  autoplay: boolean;
  onToggleAutoplay: () => void;
  onSelectVideo: (videoId: string) => void;
  onOpenChannel: (handle: string) => void;
  onToggleSubscribe: (channelId: string) => Promise<void>;
  onToggleLike: (creationId: string) => Promise<void>;
  onToggleSave: (creationId: string) => void;
  onSubmitComment: (creationId: string, text: string) => Promise<void>;
  onShare: (item: PublishedCreationItem) => void;
  onFlag: (item: PublishedCreationItem) => void;
  onEdit: (item: PublishedCreationItem) => void;
  onPublishDraft: (item: PublishedCreationItem) => Promise<void>;
  onUsePromptInAI: (promptText: string) => void;
  onOpenShortcuts?: () => void;
  shortcutsOpen?: boolean;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface VideoTimestampNote {
  id: string;
  timeSec: number;
  text: string;
  createdAt: number;
}

function getNotesStorageKey(uid: string | null, videoId: string): string {
  return `apexnova_tube_notes_${uid || 'guest'}_${videoId}`;
}

function parseInitialTimestampParam(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = new URLSearchParams(window.location.search).get('t');
    if (!raw) return null;
    const trimmed = raw.trim().toLowerCase();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) && n >= 0 ? n : null;
    }
    // Support compact formats like 1m30s or 1h2m3s
    const h = trimmed.match(/(\d+)h/);
    const m = trimmed.match(/(\d+)m/);
    const s = trimmed.match(/(\d+)s/);
    if (h || m || s) {
      const total =
        (h ? Number(h[1]) * 3600 : 0) +
        (m ? Number(m[1]) * 60 : 0) +
        (s ? Number(s[1]) : 0);
      return Number.isFinite(total) && total >= 0 ? total : null;
    }
    return null;
  } catch {
    return null;
  }
}

export const TubeWatchView: React.FC<TubeWatchViewProps> = ({
  item,
  upNext,
  channel,
  currentUid,
  isOwner,
  isSubscribed,
  isLiked,
  isSaved,
  autoplay,
  onToggleAutoplay,
  onSelectVideo,
  onOpenChannel,
  onToggleSubscribe,
  onToggleLike,
  onToggleSave,
  onSubmitComment,
  onShare,
  onFlag,
  onEdit,
  onPublishDraft,
  onUsePromptInAI,
  onOpenShortcuts,
  shortcutsOpen = false,
}) => {
  const [theater, setTheater] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentFocused, setCommentFocused] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [copiedId, setCopiedId] = useState(false);
  const [publishingDraft, setPublishingDraft] = useState(false);

  // Interactive chapter timeline & scrubber state
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [chaptersExpanded, setChaptersExpanded] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState(0);
  const [hudFeedback, setHudFeedback] = useState<{ id: number; label: string } | null>(null);
  const [isLooping, setIsLooping] = useState(false);
  const [copiedTimestamp, setCopiedTimestamp] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);

  // Personal timestamped video notes (persisted per user scope + video ID)
  const [notes, setNotes] = useState<VideoTimestampNote[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [notePinnedSec, setNotePinnedSec] = useState<number | null>(null);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [copiedNotesMd, setCopiedNotesMd] = useState(false);

  const playerShellRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const notesPanelRef = useRef<HTMLElement | null>(null);
  const initialSeekDoneRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setPipSupported(
        Boolean(document.pictureInPictureEnabled) &&
          typeof HTMLVideoElement !== 'undefined' &&
          'requestPictureInPicture' in HTMLVideoElement.prototype
      );
    }
  }, []);

  const getActiveMediaEl = useCallback((): HTMLMediaElement | null => {
    if (item.kind === 'video') return videoRef.current;
    if (item.kind === 'audio') return audioRef.current;
    return null;
  }, [item.kind]);

  const showHud = useCallback((label: string) => {
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    setHudFeedback({ id: Date.now(), label });
    hudTimerRef.current = window.setTimeout(() => {
      setHudFeedback(null);
    }, 850);
  }, []);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    };
  }, []);

  // Reset timeline & load scoped personal notes when switching videos
  useEffect(() => {
    setDuration(0);
    setCurrentTime(0);
    setBufferedEnd(0);
    setIsPlaying(false);
    setHoverTime(null);
    setNoteInput('');
    setNotePinnedSec(null);
    setCopiedTimestamp(false);
    setCopiedNotesMd(false);
    initialSeekDoneRef.current = null;
    try {
      const raw = localStorage.getItem(getNotesStorageKey(currentUid, item.id));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter(
              (n) =>
                n &&
                typeof n.id === 'string' &&
                typeof n.timeSec === 'number' &&
                Number.isFinite(n.timeSec) &&
                typeof n.text === 'string'
            )
            .sort((a, b) => a.timeSec - b.timeSec);
          setNotes(valid);
          setNotesExpanded(valid.length > 0);
          return;
        }
      }
    } catch {
      // Ignore storage read errors
    }
    setNotes([]);
    setNotesExpanded(false);
  }, [item.id, currentUid]);

  const mediaUrl = item.mediaUrl
    ? item.mediaUrl.startsWith('/')
      ? apiUrl(item.mediaUrl)
      : item.mediaUrl
    : null;
  const thumbUrl = item.thumbnailUrl
    ? item.thumbnailUrl.startsWith('/')
      ? apiUrl(item.thumbnailUrl)
      : item.thumbnailUrl
    : null;
  const avatarUrl = getChannelAvatar(channel || item.channel);
  const isDraft = item.moderationStatus === 'draft';
  const subscribers = channel?.followersCount ?? item.channel.followersCount ?? 0;

  const comments = useMemo(() => {
    const list = Array.isArray(item.commentsJson) ? [...item.commentsJson] : [];
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [item.commentsJson]);

  const chapters = useMemo(
    () => buildVideoChapters(item.description, duration, item.category),
    [item.description, duration, item.category]
  );

  const activeChapterIdx = useMemo(
    () => findActiveChapterIndex(chapters, currentTime),
    [chapters, currentTime]
  );
  const activeChapter: VideoChapter | null =
    activeChapterIdx >= 0 ? chapters[activeChapterIdx] : null;

  const hoverChapter: VideoChapter | null = useMemo(() => {
    if (hoverTime === null || chapters.length === 0) return null;
    const idx = findActiveChapterIndex(chapters, hoverTime);
    return idx >= 0 ? chapters[idx] : null;
  }, [hoverTime, chapters]);

  const seekTo = useCallback(
    (targetSec: number, feedbackLabel?: string) => {
      const el = getActiveMediaEl();
      const maxDur = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
      const clamped = Math.max(0, maxDur > 0 ? Math.min(maxDur, targetSec) : targetSec);
      if (el) {
        el.currentTime = clamped;
      }
      setCurrentTime(clamped);
      if (feedbackLabel) showHud(feedbackLabel);
    },
    [duration, getActiveMediaEl, showHud]
  );

  const togglePlayPause = useCallback(() => {
    const el = getActiveMediaEl();
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => undefined);
      showHud('Play');
    } else {
      el.pause();
      showHud('Paused');
    }
  }, [getActiveMediaEl, showHud]);

  const toggleMute = useCallback(() => {
    const el = getActiveMediaEl();
    if (!el) return;
    const nextMuted = !el.muted;
    el.muted = nextMuted;
    setIsMuted(nextMuted);
    showHud(nextMuted ? 'Muted' : 'Unmuted');
  }, [getActiveMediaEl, showHud]);

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    const el = getActiveMediaEl();
    if (el) {
      el.volume = clamped;
      if (clamped > 0 && el.muted) {
        el.muted = false;
        setIsMuted(false);
      } else if (clamped === 0 && !el.muted) {
        el.muted = true;
        setIsMuted(true);
      }
    }
  };

  const handleSpeedChange = useCallback(
    (nextRate: number, notify = false) => {
      setPlaybackRate(nextRate);
      const el = getActiveMediaEl();
      if (el) {
        el.playbackRate = nextRate;
      }
      if (notify) showHud(`${nextRate}x`);
    },
    [getActiveMediaEl, showHud]
  );

  const toggleFullscreen = useCallback(() => {
    const target = playerShellRef.current || videoRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void target.requestFullscreen?.().catch(() => undefined);
    }
  }, []);

  const toggleLoop = useCallback(() => {
    setIsLooping((prev) => {
      const next = !prev;
      const el = getActiveMediaEl();
      if (el) el.loop = next;
      showHud(next ? 'Loop on' : 'Loop off');
      return next;
    });
  }, [getActiveMediaEl, showHud]);

  const togglePictureInPicture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !pipSupported) return;
    try {
      if (document.pictureInPictureElement === video) {
        await document.exitPictureInPicture();
        showHud('PiP closed');
      } else {
        await video.requestPictureInPicture();
        showHud('Picture-in-Picture');
      }
    } catch {
      // Browser may block PiP if not ready
    }
  }, [pipSupported, showHud]);

  const handleCopyTimestampLink = useCallback(() => {
    const sec = Math.max(0, Math.floor(currentTime));
    const url = `${window.location.origin}/tube/watch/${encodeURIComponent(item.id)}${
      sec > 0 ? `?t=${sec}` : ''
    }`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedTimestamp(true);
    showHud(sec > 0 ? `Link @ ${formatTimestamp(sec)} copied` : 'Link copied');
    window.setTimeout(() => setCopiedTimestamp(false), 1800);
  }, [currentTime, item.id, showHud]);

  const persistNotes = useCallback(
    (next: VideoTimestampNote[]) => {
      setNotes(next);
      try {
        localStorage.setItem(getNotesStorageKey(currentUid, item.id), JSON.stringify(next));
      } catch {
        // Ignore quota errors gracefully
      }
    },
    [currentUid, item.id]
  );

  const openNoteComposerAtCurrentTime = useCallback(() => {
    setNotePinnedSec(Math.max(0, Math.floor(currentTime)));
    setNotesExpanded(true);
    showHud(`Note pinned @ ${formatTimestamp(currentTime)}`);
    window.setTimeout(() => {
      notesPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      noteInputRef.current?.focus();
    }, 60);
  }, [currentTime, showHud]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    const stamp = notePinnedSec !== null ? notePinnedSec : Math.max(0, Math.floor(currentTime));
    const next: VideoTimestampNote[] = [
      ...notes,
      {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeSec: stamp,
        text: trimmed,
        createdAt: Date.now(),
      },
    ].sort((a, b) => a.timeSec - b.timeSec);
    persistNotes(next);
    setNoteInput('');
    setNotePinnedSec(null);
    showHud(`Saved @ ${formatTimestamp(stamp)}`);
  };

  const handleDeleteNote = (noteId: string) => {
    persistNotes(notes.filter((n) => n.id !== noteId));
  };

  const formatNotesMarkdown = useCallback(() => {
    const header = `# Notes — ${item.title}\nChannel: ${item.channel.name}\nLink: ${window.location.origin}/tube/watch/${encodeURIComponent(item.id)}\n`;
    const body = notes
      .map((n) => `- [${formatTimestamp(n.timeSec)}] ${n.text}`)
      .join('\n');
    return `${header}\n${body}`;
  }, [item.channel.name, item.id, item.title, notes]);

  const handleCopyNotesMarkdown = () => {
    if (notes.length === 0) return;
    navigator.clipboard?.writeText(formatNotesMarkdown()).catch(() => undefined);
    setCopiedNotesMd(true);
    window.setTimeout(() => setCopiedNotesMd(false), 1800);
  };

  const handleStudyNotesInAI = () => {
    const notesBlock = notes
      .map((n) => `- [${formatTimestamp(n.timeSec)}] ${n.text}`)
      .join('\n');
    const descriptionSnippet = item.description ? item.description.slice(0, 600) : '';
    const prompt = [
      `I am studying this ApexNova Tube video: "${item.title}" by ${item.channel.name} (${item.category}).`,
      notesBlock ? `\nMy timestamped notes:\n${notesBlock}` : '',
      descriptionSnippet ? `\nVideo description context:\n${descriptionSnippet}` : '',
      item.promptText ? `\nLinked AI prompt:\n${item.promptText}` : '',
      '\nPlease create:',
      '1. A concise structured study guide organized by topic/timestamp',
      '2. Five key takeaways worth remembering',
      '3. Three practical quiz questions (with hidden/separated answers) to test my understanding',
    ]
      .filter(Boolean)
      .join('\n');
    onUsePromptInAI(prompt);
  };

  const applyInitialTimestampSeek = useCallback(
    (el: HTMLMediaElement) => {
      if (initialSeekDoneRef.current === item.id) return;
      initialSeekDoneRef.current = item.id;
      const startSec = parseInitialTimestampParam();
      if (startSec !== null && startSec > 0) {
        const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : startSec;
        const clamped = Math.min(maxDur, startSec);
        el.currentTime = clamped;
        setCurrentTime(clamped);
        showHud(`Jumped to ${formatTimestamp(clamped)}`);
      }
    },
    [item.id, showHud]
  );

  const jumpChapter = useCallback(
    (dir: -1 | 1) => {
      if (chapters.length === 0) return;
      const curIdx = Math.max(0, activeChapterIdx);
      const nextIdx = Math.max(0, Math.min(chapters.length - 1, curIdx + dir));
      const target =
        dir === -1 && currentTime - chapters[curIdx].startSec > 3
          ? chapters[curIdx]
          : chapters[nextIdx];
      seekTo(target.startSec, `Chapter: ${target.title}`);
    },
    [activeChapterIdx, chapters, currentTime, seekTo]
  );

  // Scrubber pointer math
  const resolvePointerTime = useCallback(
    (clientX: number) => {
      const rect = timelineRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || duration <= 0) return { pct: 0, time: 0 };
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return { pct, time: pct * duration };
    },
    [duration]
  );

  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setScrubbing(true);
    const { pct, time } = resolvePointerTime(e.clientX);
    setHoverPercent(pct * 100);
    setHoverTime(time);
    seekTo(time);
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const { pct, time } = resolvePointerTime(e.clientX);
    setHoverPercent(pct * 100);
    setHoverTime(time);
    if (scrubbing) {
      seekTo(time);
    }
  };

  const handleTimelinePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setScrubbing(false);
  };

  // Playback & chapter keyboard shortcuts scoped to Watch page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shortcutsOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key;
      const lower = key.toLowerCase();
      const hasMedia = (item.kind === 'video' || item.kind === 'audio') && Boolean(mediaUrl);

      if (hasMedia && (key === ' ' || lower === 'k')) {
        e.preventDefault();
        togglePlayPause();
      } else if (hasMedia && key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - 5, '-5s');
      } else if (hasMedia && key === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 5, '+5s');
      } else if (hasMedia && lower === 'j') {
        e.preventDefault();
        seekTo(currentTime - 10, '-10s');
      } else if (hasMedia && lower === 'l') {
        e.preventDefault();
        seekTo(currentTime + 10, '+10s');
      } else if (hasMedia && lower === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (lower === 't') {
        e.preventDefault();
        setTheater((prev) => {
          showHud(!prev ? 'Theater mode' : 'Default view');
          return !prev;
        });
      } else if (hasMedia && lower === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (hasMedia && key === '[') {
        e.preventDefault();
        jumpChapter(-1);
      } else if (hasMedia && key === ']') {
        e.preventDefault();
        jumpChapter(1);
      } else if (hasMedia && key === '<') {
        e.preventDefault();
        const idx = SPEED_OPTIONS.indexOf(playbackRate);
        const nextIdx = Math.max(0, (idx === -1 ? 2 : idx) - 1);
        handleSpeedChange(SPEED_OPTIONS[nextIdx], true);
      } else if (hasMedia && key === '>') {
        e.preventDefault();
        const idx = SPEED_OPTIONS.indexOf(playbackRate);
        const nextIdx = Math.min(SPEED_OPTIONS.length - 1, (idx === -1 ? 2 : idx) + 1);
        handleSpeedChange(SPEED_OPTIONS[nextIdx], true);
      } else if (e.shiftKey && lower === 'n' && upNext.length > 0) {
        e.preventDefault();
        onSelectVideo(upNext[0].id);
      } else if (lower === 'n' && !e.shiftKey) {
        e.preventDefault();
        openNoteComposerAtCurrentTime();
      } else if (hasMedia && duration > 0 && /^[0-9]$/.test(key)) {
        e.preventDefault();
        const pct = Number(key) * 10;
        seekTo((duration * pct) / 100, `${pct}%`);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    currentTime,
    duration,
    handleSpeedChange,
    item.kind,
    jumpChapter,
    mediaUrl,
    onSelectVideo,
    openNoteComposerAtCurrentTime,
    playbackRate,
    seekTo,
    shortcutsOpen,
    showHud,
    toggleFullscreen,
    toggleMute,
    togglePlayPause,
    upNext,
  ]);

  const handleEnded = () => {
    setIsPlaying(false);
    if (autoplay && upNext.length > 0) {
      onSelectVideo(upNext[0].id);
    }
  };

  const handleMediaTimeUpdate = (el: HTMLMediaElement) => {
    if (!scrubbing) {
      setCurrentTime(el.currentTime || 0);
    }
    if (Number.isFinite(el.duration) && el.duration > 0 && el.duration !== duration) {
      setDuration(el.duration);
    }
    if (el.buffered.length > 0) {
      setBufferedEnd(el.buffered.end(el.buffered.length - 1));
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;
    setSubmittingComment(true);
    try {
      await onSubmitComment(item.id, trimmed);
      setCommentText('');
      setCommentFocused(false);
    } finally {
      setSubmittingComment(false);
    }
  };

  // Renders clickable inline timestamp links in video description
  const renderDescriptionWithTimestamps = (text: string) => {
    const lines = text.split('\n');
    return lines.map((line, i) => {
      const m = line.match(/^(\s*\[?)(\d{1,2}:\d{2}(?::\d{2})?)(\]?\s*.*)$/);
      if (m && duration > 0) {
        const parts = m[2].split(':').map(Number);
        const sec =
          parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
        if (Number.isFinite(sec) && sec <= duration) {
          return (
            <div key={i}>
              <span>{m[1]}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  seekTo(sec, formatTimestamp(sec));
                  playerShellRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="font-semibold text-[#2E7BFF] dark:text-[#68A2FF] hover:underline tabular-nums"
              >
                {m[2]}
              </button>
              <span>{m[3]}</span>
            </div>
          );
        }
      }
      return <div key={i}>{line || '\u00A0'}</div>;
    });
  };

  const renderChapterScrubberBar = () => {
    if ((item.kind !== 'video' && item.kind !== 'audio') || !mediaUrl) return null;
    const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

    return (
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F8FAFD] dark:bg-[#090F1E] p-3 space-y-2.5 select-none">
        {/* Segmented Chapter Timeline */}
        <div
          ref={timelineRef}
          onPointerDown={handleTimelinePointerDown}
          onPointerMove={handleTimelinePointerMove}
          onPointerUp={handleTimelinePointerUp}
          onPointerCancel={handleTimelinePointerUp}
          onPointerLeave={() => {
            if (!scrubbing) setHoverTime(null);
          }}
          role="slider"
          aria-label="Interactive chapter timeline scrubber"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              seekTo(currentTime - 5);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              seekTo(currentTime + 5);
            }
          }}
          className="relative h-7 flex items-center cursor-pointer group/scrub touch-none"
        >
          {/* Floating hover timestamp, chapter & nearby note tooltip */}
          {hoverTime !== null && duration > 0 && (() => {
            const nearbyNote = notes.find(
              (n) => Math.abs(n.timeSec - hoverTime) <= Math.max(1.5, duration * 0.015)
            );
            return (
              <div
                className="pointer-events-none absolute -top-12 z-20 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[#050914] text-white border border-[#2E7BFF]/45 shadow-xl whitespace-nowrap max-w-[260px]"
                style={{ left: `clamp(56px, ${hoverPercent}%, calc(100% - 56px))` }}
              >
                <div className="text-[11px] font-bold leading-tight text-[#7EB0FF] tabular-nums text-center truncate">
                  {formatTimestamp(hoverTime)}
                  {hoverChapter ? ` · ${hoverChapter.title}` : ''}
                </div>
                {nearbyNote && (
                  <div className="text-[10px] text-emerald-300 truncate text-center">
                    Note: {nearbyNote.text}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Segmented Chapter Bars */}
          {chapters.length > 0 && duration > 0 ? (
            <div className="relative w-full h-2 group-hover/scrub:h-2.5 transition-all flex items-center gap-[3px]">
              {chapters.map((ch, idx) => {
                const segStartPct = (ch.startSec / duration) * 100;
                const segSpan = Math.max(0.5, ch.endSec - ch.startSec);
                const segWidthPct = (segSpan / duration) * 100;
                const isHovered = hoverChapter?.id === ch.id;
                const fillPct =
                  currentTime >= ch.endSec
                    ? 100
                    : currentTime <= ch.startSec
                    ? 0
                    : ((currentTime - ch.startSec) / segSpan) * 100;
                const bufPct =
                  bufferedEnd >= ch.endSec
                    ? 100
                    : bufferedEnd <= ch.startSec
                    ? 0
                    : ((bufferedEnd - ch.startSec) / segSpan) * 100;

                return (
                  <div
                    key={ch.id}
                    style={{ width: `${segWidthPct}%` }}
                    data-segment-start={segStartPct}
                    className={`relative h-full rounded-full overflow-hidden transition-transform origin-center bg-[#CBD5E1] dark:bg-[#1E2B4A] ${
                      isHovered ? 'scale-y-125' : ''
                    } ${idx === activeChapterIdx ? 'ring-1 ring-[#2E7BFF]/40' : ''}`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-[#94A3B8]/55 dark:bg-[#3B5180]/60 transition-[width] duration-150"
                      style={{ width: `${bufPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#2E7BFF] to-[#38BDF8]"
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                );
              })}

              {/* Personal Timestamp Note Marker Pins */}
              {notes.map((n) => {
                const pinPct = Math.max(0, Math.min(100, (n.timeSec / duration) * 100));
                return (
                  <button
                    key={n.id}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(n.timeSec, `Note @ ${formatTimestamp(n.timeSec)}`);
                    }}
                    title={`Note @ ${formatTimestamp(n.timeSec)}: ${n.text}`}
                    aria-label={`Jump to note at ${formatTimestamp(n.timeSec)}`}
                    style={{ left: `${pinPct}%` }}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 rounded-[2px] bg-emerald-400 border border-[#050914] shadow-[0_0_8px_rgba(52,211,153,0.75)] hover:scale-125 transition-transform z-10"
                  />
                );
              })}

              {/* Scrubber Playhead Thumb */}
              <div
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#2E7BFF] border-2 border-white shadow-[0_0_0_3px_rgba(46,123,255,0.28)] scale-90 group-hover/scrub:scale-110 transition-transform z-20"
                style={{ left: `${progressPct}%` }}
              />
            </div>
          ) : (
            <div className="relative w-full h-2 rounded-full bg-[#CBD5E1] dark:bg-[#1E2B4A] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#2E7BFF] to-[#38BDF8]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Transport Controls + Active Chapter Jump Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={togglePlayPause}
              className="h-8 w-8 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white inline-flex items-center justify-center shrink-0"
              title={isPlaying ? 'Pause (Space / K)' : 'Play (Space / K)'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={() => jumpChapter(-1)}
              disabled={chapters.length === 0}
              className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#0F172A] dark:text-[#D9E3F5] disabled:opacity-40 shrink-0"
              title="Previous chapter ([)"
              aria-label="Previous chapter"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpChapter(1)}
              disabled={chapters.length === 0 || activeChapterIdx >= chapters.length - 1}
              className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#0F172A] dark:text-[#D9E3F5] disabled:opacity-40 shrink-0"
              title="Next chapter (])"
              aria-label="Next chapter"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="text-xs font-semibold tabular-nums text-[#0F172A] dark:text-[#E2E8F0] px-1 whitespace-nowrap">
              {formatTimestamp(currentTime)}
              <span className="text-[#64748B] dark:text-[#9BB0D4]">
                {' '}
                / {formatTimestamp(duration)}
              </span>
            </span>

            {activeChapter && (
              <button
                type="button"
                onClick={() => setChaptersExpanded((v) => !v)}
                className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#7EB0FF] text-[11px] font-bold max-w-[220px] truncate"
                title="Toggle chapters list"
              >
                <ListVideo className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{activeChapter.title}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Volume */}
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                className="h-8 w-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
                title="Mute / Unmute (M)"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="w-16 accent-[#2E7BFF] cursor-pointer"
              />
            </div>

            <select
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value), true)}
              aria-label="Playback speed"
              className="h-8 px-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#0D152B] text-xs font-semibold focus:outline-none focus:border-[#2E7BFF]"
            >
              {SPEED_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setChaptersExpanded((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                chaptersExpanded
                  ? 'border-[#2E7BFF]/50 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'border-[#E2E8F0] dark:border-[#1E2B4A] text-[#64748B] dark:text-[#9BB0D4]'
              }`}
              title="Toggle chapter markers strip"
            >
              <ListVideo className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Chapters</span>
              <span className="tabular-nums">{chapters.length}</span>
            </button>

            <button
              type="button"
              onClick={openNoteComposerAtCurrentTime}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                notesExpanded
                  ? 'border-[#2E7BFF]/50 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'border-[#E2E8F0] dark:border-[#1E2B4A] text-[#64748B] dark:text-[#9BB0D4] hover:border-[#2E7BFF]/60'
              }`}
              title="Pin timestamped note (N)"
              aria-label="Pin timestamped note"
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Note</span>
              {notes.length > 0 && <span className="tabular-nums">{notes.length}</span>}
            </button>

            <button
              type="button"
              onClick={handleCopyTimestampLink}
              className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
              title={`Copy link at ${formatTimestamp(currentTime)}`}
              aria-label="Copy link at current timestamp"
            >
              {copiedTimestamp ? (
                <Check className="w-4 h-4 text-[#38BDF8]" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLoop}
              className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center ${
                isLooping
                  ? 'border-[#2E7BFF]/60 bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 text-[#64748B] dark:text-[#9BB0D4]'
              }`}
              title={isLooping ? 'Disable loop' : 'Loop playback'}
              aria-label={isLooping ? 'Disable loop' : 'Loop playback'}
              aria-pressed={isLooping}
            >
              <Repeat className="w-4 h-4" />
            </button>

            {item.kind === 'video' && pipSupported && (
              <button
                type="button"
                onClick={() => void togglePictureInPicture()}
                className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
                title="Picture-in-Picture"
                aria-label="Picture-in-Picture"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            {onOpenShortcuts && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
                title="Keyboard shortcuts (?)"
                aria-label="Keyboard shortcuts"
              >
                <Keyboard className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setTheater((t) => !t)}
              className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
              title={theater ? 'Exit theater mode (T)' : 'Theater mode (T)'}
              aria-label={theater ? 'Exit theater mode' : 'Theater mode'}
            >
              {theater ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4]"
              title="Fullscreen (F)"
              aria-label="Fullscreen"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clickable Chapter Markers Strip */}
        <AnimatePresence initial={false}>
          {chaptersExpanded && chapters.length > 0 && (
            <motion.div
              key="chapters-strip"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E2B4A] flex items-center gap-2 overflow-x-auto pb-0.5">
                {chapters.map((ch, idx) => {
                  const isActive = idx === activeChapterIdx;
                  const segSpan = Math.max(0.5, ch.endSec - ch.startSec);
                  const localPct =
                    currentTime >= ch.endSec
                      ? 100
                      : currentTime <= ch.startSec
                      ? 0
                      : ((currentTime - ch.startSec) / segSpan) * 100;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => seekTo(ch.startSec, `Chapter: ${ch.title}`)}
                      className={`relative overflow-hidden min-w-[144px] max-w-[200px] px-3 py-2 rounded-xl border text-left transition-all shrink-0 ${
                        isActive
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#0F172A] dark:text-white shadow-[0_0_16px_rgba(46,123,255,0.16)]'
                          : 'border-[#E2E8F0] dark:border-[#1E2B4A] bg-white dark:bg-[#0D152B] hover:border-[#2E7BFF]/50 text-[#0F172A] dark:text-[#D9E3F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold tabular-nums">
                        <span className={isActive ? 'text-[#2E7BFF] dark:text-[#68A2FF]' : 'text-[#64748B] dark:text-[#9BB0D4]'}>
                          {formatTimestamp(ch.startSec)}
                        </span>
                        <span className="text-[#64748B] dark:text-[#9BB0D4]">
                          {idx + 1}/{chapters.length}
                        </span>
                      </div>
                      <div className="text-xs font-semibold truncate mt-0.5">{ch.title}</div>
                      <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-black/5 dark:bg-white/10">
                        <div
                          className="h-full bg-gradient-to-r from-[#2E7BFF] to-[#38BDF8] transition-[width] duration-150"
                          style={{ width: `${localPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
              {chapters[0]?.isAutoGenerated && (
                <p className="text-[10px] text-[#64748B] dark:text-[#9BB0D4] mt-1.5">
                  Auto-segmented chapters · Add timestamps like <span className="font-semibold">0:00 Intro</span> in your video description to customize markers.
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const renderPlayer = () => {
    if (item.kind === 'video' && mediaUrl) {
      return (
        <div
          ref={playerShellRef}
          className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden group border border-[#E2E8F0] dark:border-[#1E2B4A]"
        >
          <video
            ref={videoRef}
            key={mediaUrl}
            src={mediaUrl}
            poster={thumbUrl || undefined}
            autoPlay
            playsInline
            loop={isLooping}
            onClick={togglePlayPause}
            onDoubleClick={toggleFullscreen}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
              el.playbackRate = playbackRate;
              el.loop = isLooping;
              applyInitialTimestampSeek(el);
            }}
            onTimeUpdate={(e) => handleMediaTimeUpdate(e.currentTarget)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onVolumeChange={(e) => {
              setIsMuted(e.currentTarget.muted);
              setVolume(e.currentTarget.volume);
            }}
            onEnded={handleEnded}
            className="w-full h-full object-contain bg-black cursor-pointer"
          />

          {/* Active Chapter Floating Label (top-left on hover or pause) */}
          {activeChapter && (
            <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-sm border border-white/15 text-white text-[11px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5 max-w-[65%]">
              <span className="text-[#68A2FF] tabular-nums">{formatTimestamp(activeChapter.startSec)}</span>
              <span className="truncate">{activeChapter.title}</span>
            </div>
          )}

          {/* Brief center HUD feedback for keyboard shortcuts */}
          <AnimatePresence>
            {hudFeedback && (
              <motion.div
                key={hudFeedback.id}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.08 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="px-4 py-2 rounded-2xl bg-black/75 border border-[#2E7BFF]/45 text-white text-sm font-bold shadow-2xl backdrop-blur-sm">
                  {hudFeedback.label}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Clickable play badge when paused */}
          {!isPlaying && !hudFeedback && (
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label="Play video"
              className="absolute inset-0 flex items-center justify-center bg-black/15 hover:bg-black/25 transition-colors"
            >
              <span className="w-16 h-16 rounded-full bg-[#2E7BFF]/90 text-white shadow-[0_0_32px_rgba(46,123,255,0.55)] flex items-center justify-center transition-transform hover:scale-105">
                <Play className="w-7 h-7 fill-current ml-1" />
              </span>
            </button>
          )}
        </div>
      );
    }

    if (item.kind === 'audio' && mediaUrl) {
      return (
        <div
          ref={playerShellRef}
          className={`w-full aspect-video rounded-2xl bg-gradient-to-br ${getCardFallbackGradient(item.id)} border border-[#E2E8F0] dark:border-[#1E2B4A] flex flex-col items-center justify-center gap-5 p-6 text-white relative overflow-hidden`}
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="w-36 h-36 rounded-2xl object-cover shadow-xl"
            />
          ) : (
            <div className="w-28 h-28 rounded-2xl bg-[#2E7BFF]/20 border border-[#68A2FF]/30 flex items-center justify-center">
              <Music className="w-12 h-12 text-[#68A2FF]" />
            </div>
          )}
          <div className="text-center max-w-md">
            <div className="text-lg font-bold truncate">{item.title}</div>
            <div className="text-xs text-white/75 mt-1">{item.channel.name}</div>
          </div>
          <audio
            ref={audioRef}
            src={mediaUrl}
            loop={isLooping}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
              el.playbackRate = playbackRate;
              el.loop = isLooping;
              applyInitialTimestampSeek(el);
            }}
            onTimeUpdate={(e) => handleMediaTimeUpdate(e.currentTarget)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={handleEnded}
            className="hidden"
          />
          <button
            type="button"
            onClick={togglePlayPause}
            className="min-h-[40px] px-5 rounded-full bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause Audio' : 'Play Audio'}</span>
          </button>
        </div>
      );
    }

    if (item.kind === 'image' && (mediaUrl || thumbUrl)) {
      return (
        <div className="w-full aspect-video rounded-2xl bg-black overflow-hidden flex items-center justify-center">
          <img
            src={mediaUrl || thumbUrl || ''}
            alt={item.title}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-full object-contain"
          />
        </div>
      );
    }

    if (item.kind === 'game' && item.htmlGameCode) {
      return (
        <div className="w-full aspect-video rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E2B4A] bg-black">
          <iframe
            title={item.title}
            srcDoc={item.htmlGameCode}
            sandbox="allow-scripts"
            className="w-full h-full border-0"
          />
        </div>
      );
    }

    return (
      <div
        className={`w-full aspect-video rounded-2xl bg-gradient-to-br ${getCardFallbackGradient(item.id)} border border-[#E2E8F0] dark:border-[#1E2B4A] flex flex-col items-center justify-center gap-3 p-6 text-white`}
      >
        {item.kind === 'game' ? (
          <Gamepad2 className="w-12 h-12 text-[#68A2FF]" />
        ) : item.kind === 'image' ? (
          <ImageIcon className="w-12 h-12 text-[#68A2FF]" />
        ) : (
          <Film className="w-12 h-12 text-[#68A2FF]" />
        )}
        <div className="text-center max-w-md">
          <div className="text-lg font-bold">{item.title}</div>
          <div className="text-xs text-white/75 mt-1">
            {kindLabel(item.kind)} · {item.category}
          </div>
        </div>
        {item.promptText && (
          <button
            type="button"
            onClick={() => onUsePromptInAI(item.promptText!)}
            className="mt-2 px-4 py-2 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Prompt in ApexNova AI</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      className={`w-full max-w-[1680px] mx-auto px-3 sm:px-6 py-4 sm:py-5 ${
        theater
          ? 'space-y-6'
          : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-6'
      }`}
    >
      {/* Primary Column */}
      <div className="min-w-0 space-y-3.5">
        {renderPlayer()}
        {renderChapterScrubberBar()}

        {/* Draft owner banner */}
        {isDraft && isOwner && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-800 dark:text-amber-200 font-medium">
              Saved as Draft — only visible to you until published.
            </div>
            <button
              type="button"
              disabled={publishingDraft}
              onClick={async () => {
                setPublishingDraft(true);
                try {
                  await onPublishDraft(item);
                } finally {
                  setPublishingDraft(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
            >
              {publishingDraft ? 'Publishing...' : 'Publish Live'}
            </button>
          </div>
        )}

        {/* Title */}
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F3] leading-snug">
          {item.title}
        </h1>

        {/* Channel + Actions Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onOpenChannel(item.channel.handle)}
              className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-[#2E7BFF] to-[#1E6BFF] text-white flex items-center justify-center font-bold text-base shrink-0"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={item.channel.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                item.channel.avatarEmoji || item.channel.name.slice(0, 1).toUpperCase()
              )}
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onOpenChannel(item.channel.handle)}
                className="flex items-center gap-1 text-sm font-bold text-[#0F172A] dark:text-[#F1F5F3] hover:text-[#2E7BFF] truncate max-w-[200px]"
              >
                <span className="truncate">{item.channel.name}</span>
                {item.channel.isOfficial && <BadgeCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />}
              </button>
              <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                {formatCompactCount(subscribers)} subscriber{subscribers === 1 ? '' : 's'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onToggleSubscribe(item.channelId)}
              className={`ml-2 min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                isSubscribed
                  ? 'bg-[#E4EAE8] dark:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8] hover:bg-[#D5DFDC] dark:hover:bg-[#2A3B63]'
                  : 'bg-[#2E7BFF] hover:bg-[#1D64E8] text-white'
              }`}
            >
              {isSubscribed ? 'Subscribed' : 'Subscribe'}
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => void onToggleLike(item.id)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border ${
                isLiked
                  ? 'bg-[#2E7BFF]/15 border-[#2E7BFF]/50 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'bg-[#F1F5FB] dark:bg-[#122044] border-transparent hover:bg-[#E2E8F0] dark:hover:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
              <span className="tabular-nums">{formatCompactCount(item.likesCount)}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onShare(item);
                setCopiedId(true);
                window.setTimeout(() => setCopiedId(false), 1800);
              }}
              className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E2E8F0] dark:hover:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copiedId ? <Check className="w-4 h-4 text-[#38BDF8]" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedId ? 'Copied' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(item.id)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isSaved
                  ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E2E8F0] dark:hover:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8]'
              }`}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>

            {item.promptText && (
              <button
                type="button"
                onClick={() => onUsePromptInAI(item.promptText!)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#2E7BFF]/15 hover:text-[#1D64E8] dark:hover:text-[#7EB0FF] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Remix in AI</span>
              </button>
            )}

            {mediaUrl && (
              <a
                href={mediaUrl}
                download={item.mediaFileName || undefined}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E2E8F0] dark:hover:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </a>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E2E8F0] dark:hover:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onFlag(item)}
              className="min-h-[38px] w-[38px] rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-rose-500/15 hover:text-rose-500 text-[#64748B] dark:text-[#9BB0D4] inline-flex items-center justify-center shrink-0"
              title="Report video"
              aria-label="Report video"
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expandable Description Box with clickable timestamp jumps */}
        <div
          onClick={() => !descExpanded && setDescExpanded(true)}
          className={`rounded-xl bg-[#F1F5FB] dark:bg-[#0E1834] p-3.5 text-sm text-[#0F172A] dark:text-[#C5D2E8] ${
            descExpanded ? '' : 'cursor-pointer hover:bg-[#E6ECF6] dark:hover:bg-[#132046]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F3] mb-1.5 tabular-nums">
            <span>{formatCompactCount(item.viewsCount)} views</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(item.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#2E7BFF] dark:text-[#7EB0FF]">{item.category}</span>
            {item.mediaSizeBytes ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#64748B] dark:text-[#9BB0D4] font-normal">
                  {formatFileSize(item.mediaSizeBytes)}
                </span>
              </>
            ) : null}
          </div>

          <div
            className={`text-sm leading-relaxed text-[#2D3E3A] dark:text-[#C5D2E8] ${
              descExpanded ? '' : 'line-clamp-2'
            }`}
          >
            {item.description
              ? renderDescriptionWithTimestamps(item.description)
              : 'No description added.'}
          </div>

          {descExpanded && item.tagsJson?.length > 0 && (
            <div className="mt-3 text-xs text-[#2E7BFF] dark:text-[#7EB0FF] flex flex-wrap gap-2">
              {item.tagsJson.map((tag) => (
                <span key={tag}>#{tag.replace(/^#/, '')}</span>
              ))}
            </div>
          )}

          {descExpanded && item.promptText && (
            <div className="mt-3 pt-3 border-t border-[#D8E1EB] dark:border-[#1E2B4A] space-y-2">
              <div className="text-xs font-semibold text-[#64748B] dark:text-[#9BB0D4]">
                Linked AI Prompt
              </div>
              <p className="text-xs text-[#2D3E3A] dark:text-[#C5D2E8] whitespace-pre-wrap">
                {item.promptText}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDescExpanded((v) => !v);
            }}
            className="mt-2 text-xs font-bold text-[#0F172A] dark:text-[#F1F5F3] hover:text-[#2E7BFF]"
          >
            {descExpanded ? 'Show less' : '...more'}
          </button>
        </div>

        {/* Personal Timestamped Notes + One-Click AI Study Bridge */}
        <section
          ref={notesPanelRef}
          className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F8FAFD] dark:bg-[#090F1E] overflow-hidden"
        >
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setNotesExpanded((v) => !v)}
              className="flex items-center gap-2 text-left min-w-0 group"
            >
              <span className="w-7 h-7 rounded-lg bg-[#2E7BFF]/12 text-[#2E7BFF] dark:text-[#68A2FF] inline-flex items-center justify-center shrink-0">
                <StickyNote className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#F1F5F3] flex items-center gap-2">
                  <span>Personal Timestamp Notes</span>
                  <span className="text-[11px] font-semibold tabular-nums text-[#2E7BFF] dark:text-[#7EB0FF]">
                    {notes.length}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] truncate">
                  Private to this browser · Press <span className="font-semibold">N</span> while watching to pin a moment
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {notes.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyNotesMarkdown}
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E2B4A] hover:border-[#2E7BFF]/50 text-[11px] font-semibold text-[#0F172A] dark:text-[#D9E3F5] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedNotesMd ? (
                    <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedNotesMd ? 'Copied' : 'Copy MD'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleStudyNotesInAI}
                className="h-8 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Study in AI</span>
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {notesExpanded && (
              <motion.div
                key="tube-notes-body"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden border-t border-[#E2E8F0] dark:border-[#1E2B4A]"
              >
                <div className="p-3.5 space-y-3">
                  <form onSubmit={handleAddNote} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNotePinnedSec(Math.max(0, Math.floor(currentTime)))}
                      title="Re-pin to current playback time"
                      className="h-9 px-2.5 rounded-lg bg-[#2E7BFF]/12 border border-[#2E7BFF]/35 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-bold tabular-nums whitespace-nowrap shrink-0"
                    >
                      @ {formatTimestamp(notePinnedSec !== null ? notePinnedSec : currentTime)}
                    </button>
                    <input
                      ref={noteInputRef}
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Write a takeaway or question for this timestamp..."
                      className="flex-1 h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#1E2B4A] bg-white dark:bg-[#0D152B] text-xs sm:text-sm text-[#0F172A] dark:text-[#F1F5F3] placeholder:text-[#64748B] focus:outline-none focus:border-[#2E7BFF]"
                    />
                    <button
                      type="submit"
                      disabled={!noteInput.trim()}
                      className="h-9 px-3.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] disabled:opacity-45 text-white text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      Add Note
                    </button>
                  </form>

                  {notes.length === 0 ? (
                    <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] py-1">
                      No saved notes for this video yet. Add a note above or press <span className="font-semibold">N</span> during playback to capture key moments, then send them to ApexNova AI for a study guide and quiz.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                      {notes.map((n) => (
                        <div
                          key={n.id}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#0D152B] border border-[#E2E8F0] dark:border-[#1E2B4A] group/note"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              seekTo(n.timeSec, `Note @ ${formatTimestamp(n.timeSec)}`);
                              playerShellRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'center',
                              });
                            }}
                            className="px-2 py-0.5 rounded-md bg-[#2E7BFF]/12 hover:bg-[#2E7BFF]/22 text-[#1D64E8] dark:text-[#7EB0FF] text-[11px] font-bold tabular-nums shrink-0 mt-0.5"
                          >
                            {formatTimestamp(n.timeSec)}
                          </button>
                          <p className="flex-1 text-xs sm:text-sm text-[#0F172A] dark:text-[#D9E3F5] leading-snug break-words">
                            {n.text}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(n.id)}
                            aria-label="Delete note"
                            className="p-1 rounded-md text-[#64748B] hover:text-rose-500 hover:bg-rose-500/10 opacity-75 sm:opacity-0 sm:group-hover/note:opacity-100 transition-opacity shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Comments Section */}
        <section className="pt-2 space-y-4">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#64748B] dark:text-[#9BB0D4]" />
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F3] tabular-nums">
              {comments.length} Comment{comments.length === 1 ? '' : 's'}
            </h2>
          </div>

          <form onSubmit={handleCommentSubmit} className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#7EB0FF] flex items-center justify-center text-xs font-bold shrink-0">
              {currentUid ? 'YOU' : '?'}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <input
                type="text"
                value={commentText}
                onFocus={() => setCommentFocused(true)}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={currentUid ? 'Add a comment...' : 'Sign in to add a comment...'}
                className="w-full bg-transparent border-b border-[#CBD5E1] dark:border-[#1E2B4A] focus:border-[#2E7BFF] py-1.5 text-sm text-[#0F172A] dark:text-[#F1F5F3] placeholder:text-[#64748B] focus:outline-none"
              />
              {(commentFocused || commentText.trim()) && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCommentText('');
                      setCommentFocused(false);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#64748B] dark:text-[#9BB0D4] hover:bg-[#F1F5FB] dark:hover:bg-[#122044]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!commentText.trim() || submittingComment}
                    className="px-4 py-1.5 rounded-full bg-[#2E7BFF] hover:bg-[#1D64E8] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingComment ? 'Posting...' : 'Comment'}</span>
                  </button>
                </div>
              )}
            </div>
          </form>

          {comments.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] py-3">
              No comments yet. Be the first to share a thought.
            </p>
          ) : (
            <div className="space-y-4">
              {comments.map((c) => (
                <div key={c.id} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#E2E8F0] dark:bg-[#1E2B4A] text-[#0F172A] dark:text-[#C5D2E8] flex items-center justify-center text-xs font-bold shrink-0">
                    {(c.authorName || 'C').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#0F172A] dark:text-[#F1F5F3]">
                        {c.authorName}
                      </span>
                      <span className="text-[#64748B] dark:text-[#9BB0D4]">
                        {formatRelativeTime(c.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#2D3E3A] dark:text-[#C5D2E8] mt-0.5 break-words">
                      {c.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Up Next Queue */}
      <aside className="space-y-3">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F3]">Up next</h3>
          <button
            type="button"
            onClick={onToggleAutoplay}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#9BB0D4]"
          >
            <span>Autoplay</span>
            <span
              className={`w-9 h-5 rounded-full transition-colors relative inline-flex items-center ${
                autoplay ? 'bg-[#2E7BFF]' : 'bg-[#CBD5E1] dark:bg-[#1E2B4A]'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                  autoplay ? 'translate-x-[18px]' : 'translate-x-[3px]'
                }`}
              />
            </span>
          </button>
        </div>

        <div
          className={
            theater
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'
              : 'space-y-2.5'
          }
        >
          {upNext.map((next) => {
            const nextThumb = next.thumbnailUrl
              ? next.thumbnailUrl.startsWith('/')
                ? apiUrl(next.thumbnailUrl)
                : next.thumbnailUrl
              : null;
            return (
              <button
                key={next.id}
                type="button"
                onClick={() => onSelectVideo(next.id)}
                className={`w-full text-left group rounded-xl p-1 -m-1 hover:bg-[#F1F5FB] dark:hover:bg-[#0E1834] transition-colors ${
                  theater ? 'flex flex-col gap-2' : 'flex items-start gap-2.5'
                }`}
              >
                <div
                  className={`relative rounded-lg overflow-hidden bg-gradient-to-br ${getCardFallbackGradient(next.id)} shrink-0 ${
                    theater ? 'w-full aspect-video' : 'w-40 aspect-video'
                  }`}
                >
                  {nextThumb ? (
                    <img
                      src={nextThumb}
                      alt={next.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : next.kind === 'video' && next.mediaUrl ? (
                    <video
                      src={next.mediaUrl.startsWith('/') ? apiUrl(next.mediaUrl) : next.mediaUrl}
                      muted
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#68A2FF]/80">
                      <Play className="w-6 h-6" />
                    </div>
                  )}
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-white">
                    {kindLabel(next.kind)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F3] line-clamp-2 leading-snug">
                    {next.title}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] mt-1 truncate">
                    {next.channel.name}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] tabular-nums flex items-center gap-1">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>
                      {formatCompactCount(next.viewsCount)} views · {formatRelativeTime(next.createdAt)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};
