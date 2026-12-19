import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Film,
  Gamepad2,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Mic,
  Music,
  Navigation,
  Palette,
  Pause,
  Play,
  Presentation,
  Printer,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type { CreativeBrainstormIdea, EntitlementTier, StudioBuildLogEntry } from '../types/apex';
import { auth } from '../lib/firebase';
import {
  generateVectorVisual,
  requestCreativeBrainstorm,
  requestExecutiveReport,
  requestGoogleMapsSearch,
  requestLyriaSong,
  requestMusicComposition,
  requestPresentationDeck,
  requestRichDocument,
  requestSpreadsheetWorkbook,
  requestVideoStoryboard,
  requestVisualEdit,
  type ExecutiveReportResult,
  type GoogleMapsExplorerResult,
  type LyriaSongResult,
  type MusicTrackScore,
  type PresentationDeck,
  type RichDocumentResult,
  type SpreadsheetWorkbookResult,
  type VideoStoryboard,
  type VisualEditResult,
} from '../lib/aiClient';
import {
  buildSheetCsvString,
  buildStandaloneDocumentHtml,
  buildStandalonePresentationHtml,
  buildStandaloneReportHtml,
  buildWorkbookXlsxBlob,
  createUnlockedAudioContext,
  drawCinemaFrame,
  prepareCinemaAssets,
  renderMusicScoreToWav,
  renderStoryboardToWebm,
  startCinemaSoundtrackStream,
  type CinemaVideoStyle,
  type CinemaVisualMode,
  type PreparedCinemaAssets,
} from '../lib/mediaRenderers';
import {
  getQuotaStatus,
  incrementMonthlyUsage,
  QUOTA_LABELS,
  type CreationQuotaKey,
} from '../lib/usageLimits';
import { ThreeSceneStudio } from './ThreeSceneStudio';

export type CreateStudioTab =
  | 'visual'
  | 'video'
  | 'music'
  | 'spreadsheets'
  | 'documents'
  | 'presentations'
  | 'reports'
  | 'maps'
  | 'studio3d'
  | 'brainstorm';

interface VisualStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: CreateStudioTab;
  scopeKey?: string;
  currentTier?: EntitlementTier;
  isOwnerAdmin?: boolean;
  onOpenShop?: () => void;
  onLaunchGameInStudio?: (promptText: string) => void;
  onBuildStateChange?: (
    busy: boolean,
    label: string,
    completedMessage?: string,
    progress?: number,
    logs?: StudioBuildLogEntry[]
  ) => void;
  onOpenWaitingArcade?: () => void;
  onCreationComplete?: (kind: string) => void;
  onOpenUnifiedMediaStudio?: (tab: 'image' | 'video') => void;
}

const STYLES = [
  'Modern editorial vector',
  'Technical architecture diagram',
  'Isometric sci-fi concept',
  'Minimalist geometric brand artwork',
  'Scientific infographic',
  'Cinematic neon poster illustration',
];

const RATIOS: Array<'16:9' | '1:1' | '4:3' | '3:4'> = ['16:9', '1:1', '4:3', '3:4'];

const MUSIC_GENRES = [
  'Pop Anthem',
  'Hip-Hop / Trap',
  'Bollywood / Desi Pop',
  'Electronic / EDM',
  'Cinematic Synthwave',
  'Lo-Fi Study Beats',
  'R&B / Soul',
  'Indie Rock',
  'Orchestral Trailer',
  'Afrobeats',
  'Acoustic Folk',
  'K-Pop',
  'Jazz Lounge',
  'Retro Arcade Chiptune',
];

const SONG_MOODS = [
  'Uplifting & Euphoric',
  'Epic & Cinematic',
  'Chill & Dreamy',
  'Dark & Intense',
  'Romantic & Warm',
  'High-Energy Workout',
  'Nostalgic & Emotional',
];

const REPORT_TYPES: Array<{ id: 'executive' | 'market' | 'technical' | 'academic'; label: string }> = [
  { id: 'executive', label: 'Executive Brief' },
  { id: 'market', label: 'Market Analysis' },
  { id: 'technical', label: 'Technical Architecture' },
  { id: 'academic', label: 'Academic Research' },
];

const BRAINSTORM_CATEGORIES = [
  'Game Concept',
  'Brand Identity',
  'Story & Worldbuilding',
  'App & Product Vision',
  'Marketing Campaign',
  'Poster & Visual Art',
];

function fileToDataUrl(file: File): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const comma = dataUrl.indexOf(',');
      const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
      resolve({
        dataUrl,
        base64,
        mimeType: file.type || 'image/png',
      });
    };
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function downloadBlobFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function safeSlug(input: string, fallback: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || fallback
  );
}

export const VisualStudioModal: React.FC<VisualStudioModalProps> = ({
  open,
  onClose,
  initialTab = 'visual',
  scopeKey = 'guest',
  currentTier = 'free',
  isOwnerAdmin = false,
  onOpenShop,
  onLaunchGameInStudio,
  onBuildStateChange,
  onOpenWaitingArcade,
  onCreationComplete,
  onOpenUnifiedMediaStudio,
}) => {
  const [tab, setTab] = useState<CreateStudioTab>(initialTab);
  const [showLegacyMediaTabs, setShowLegacyMediaTabs] = useState(
    initialTab === 'visual' || initialTab === 'video'
  );
  const [error, setError] = useState<string | null>(null);
  const [usageVersion, setUsageVersion] = useState(0);

  // 1. Images & Edit state
  const [visualMode, setVisualMode] = useState<'create' | 'edit'>('create');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '1:1' | '4:3' | '3:4'>('16:9');
  const [style, setStyle] = useState(STYLES[0]);
  const [visualLoading, setVisualLoading] = useState(false);
  const [visualResult, setVisualResult] = useState<{
    title: string;
    description: string;
    svg: string;
    realPhotoUrl?: string;
    realPhotoCredit?: string;
  } | null>(null);
  const [visualDisplayMode, setVisualDisplayMode] = useState<'art' | 'photo'>('art');
  const [visualPhotoFailed, setVisualPhotoFailed] = useState(false);

  const [editSourceImg, setEditSourceImg] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [editInstruction, setEditInstruction] = useState('');
  const [editResult, setEditResult] = useState<VisualEditResult | null>(null);
  const [editPreviewUrl, setEditPreviewUrl] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);

  const [visualBlobUrl, setVisualBlobUrl] = useState<string | null>(null);
  const [editRemixBlobUrl, setEditRemixBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!visualResult?.svg) {
      setVisualBlobUrl(null);
      return;
    }
    const blob = new Blob([visualResult.svg], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    setVisualBlobUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [visualResult?.svg]);

  useEffect(() => {
    if (!editResult?.svgRemix) {
      setEditRemixBlobUrl(null);
      return;
    }
    const blob = new Blob([editResult.svgRemix], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    setEditRemixBlobUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [editResult?.svgRemix]);

  // 2. Video & Animate state (Instant Live Cinema Player + 1-Click HD WebM Export)
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoRatio, setVideoRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [videoDuration, setVideoDuration] = useState<number>(8);
  const [videoStyle, setVideoStyle] = useState<CinemaVideoStyle>('blockbuster');
  const [videoVisualMode, setVideoVisualMode] = useState<CinemaVisualMode>('hybrid');
  const [videoIncludeAudio, setVideoIncludeAudio] = useState<boolean>(true);
  const [videoLetterbox, setVideoLetterbox] = useState<boolean>(true);
  const [videoHasAudio, setVideoHasAudio] = useState<boolean>(false);
  const [videoSourceImg, setVideoSourceImg] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoStageLabel, setVideoStageLabel] = useState('');
  const [videoExporting, setVideoExporting] = useState(false);
  const [videoRenderPct, setVideoRenderPct] = useState(0);
  const [videoStoryboard, setVideoStoryboard] = useState<VideoStoryboard | null>(null);
  const [cinemaAssets, setCinemaAssets] = useState<PreparedCinemaAssets | null>(null);
  const [cinemaPlaying, setCinemaPlaying] = useState(false);
  const [cinemaTimeSec, setCinemaTimeSec] = useState(0);
  const [cinemaMuted, setCinemaMuted] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);

  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cinemaPlayerBoxRef = useRef<HTMLDivElement | null>(null);
  const unlockedAudioCtxRef = useRef<AudioContext | null>(null);
  const liveAudioStopRef = useRef<(() => void) | null>(null);
  const cinemaTimeRef = useRef<number>(0);
  const cinemaRafRef = useRef<number | null>(null);

  // 3. AI Song & Music Studio state (Google Lyria 3 Pro / Clip + Offline Synth Composer)
  const [songEngine, setSongEngine] = useState<'lyria_pro' | 'lyria_clip' | 'offline_synth'>('lyria_pro');
  const [songTitle, setSongTitle] = useState('');
  const [musicPrompt, setMusicPrompt] = useState('');
  const [musicGenre, setMusicGenre] = useState(MUSIC_GENRES[0]);
  const [songMood, setSongMood] = useState(SONG_MOODS[0]);
  const [songBpm, setSongBpm] = useState<number>(118);
  const [songInstrumental, setSongInstrumental] = useState(false);
  const [useCustomLyrics, setUseCustomLyrics] = useState(false);
  const [customLyrics, setCustomLyrics] = useState('');
  const [musicDuration, setMusicDuration] = useState<number>(18);
  const [musicMoodImg, setMusicMoodImg] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicScore, setMusicScore] = useState<MusicTrackScore | null>(null);
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicBlob, setMusicBlob] = useState<Blob | null>(null);
  const [lyriaSong, setLyriaSong] = useState<LyriaSongResult | null>(null);
  const [lyriaAudioUrl, setLyriaAudioUrl] = useState<string | null>(null);
  const [lyriaAudioBlob, setLyriaAudioBlob] = useState<Blob | null>(null);
  const [songHistory, setSongHistory] = useState<Array<{ song: LyriaSongResult; url: string; blob: Blob }>>([]);
  const [copiedLyrics, setCopiedLyrics] = useState(false);

  const hasCommercialSongLicense =
    isOwnerAdmin || currentTier === 'sovereign' || currentTier === 'founder';

  // 4. Presentations state
  const [deckTopic, setDeckTopic] = useState('');
  const [deckAudience, setDeckAudience] = useState('Founders, investors & team');
  const [deckCount, setDeckCount] = useState<number>(7);
  const [deckLoading, setDeckLoading] = useState(false);
  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // 5. Reports state
  const [reportTopic, setReportTopic] = useState('');
  const [reportType, setReportType] = useState<'executive' | 'market' | 'technical' | 'academic'>(
    'executive'
  );
  const [reportWebSearch, setReportWebSearch] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [report, setReport] = useState<ExecutiveReportResult | null>(null);

  // 6. Google Maps state
  const [mapsQuery, setMapsQuery] = useState('');
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsResult, setMapsResult] = useState<GoogleMapsExplorerResult | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  // 7. Brainstorm state
  const [bsCategory, setBsCategory] = useState(BRAINSTORM_CATEGORIES[0]);
  const [bsPrompt, setBsPrompt] = useState('');
  const [bsLoading, setBsLoading] = useState(false);
  const [bsIdeas, setBsIdeas] = useState<CreativeBrainstormIdea[]>([]);

  // 8. Spreadsheets state
  const [sheetTopic, setSheetTopic] = useState('');
  const [sheetCount, setSheetCount] = useState<number>(2);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [workbook, setWorkbook] = useState<SpreadsheetWorkbookResult | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  // 9. Documents state
  const [docTopic, setDocTopic] = useState('');
  const [docType, setDocType] = useState<'proposal' | 'resume' | 'business_plan' | 'study_guide' | 'letter' | 'spec'>('proposal');
  const [docTone, setDocTone] = useState('Executive & persuasive');
  const [docLoading, setDocLoading] = useState(false);
  const [richDoc, setRichDoc] = useState<RichDocumentResult | null>(null);

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
      if (initialTab === 'visual' || initialTab === 'video') {
        setShowLegacyMediaTabs(true);
      }
      setError(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (musicUrl) URL.revokeObjectURL(musicUrl);
    };
  }, [videoUrl, musicUrl]);

  // Cleanup prepared cinema assets & audio on replacement/unmount
  useEffect(() => {
    return () => {
      cinemaAssets?.cleanup();
    };
  }, [cinemaAssets]);

  // Stop Live Cinema playback cleanly when modal closes or user leaves the video tab
  useEffect(() => {
    if (!open || tab !== 'video') {
      setCinemaPlaying(false);
      liveAudioStopRef.current?.();
      liveAudioStopRef.current = null;
    }
  }, [open, tab]);

  // Drive the Live 60fps Cinema Canvas Player
  useEffect(() => {
    if (!open || tab !== 'video' || !cinemaAssets || !videoStoryboard) return;
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    canvas.width = cinemaAssets.dims.w;
    canvas.height = cinemaAssets.dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const effectiveLetterbox = videoLetterbox && videoStoryboard.aspectRatio === '16:9';

    if (!cinemaPlaying) {
      liveAudioStopRef.current?.();
      liveAudioStopRef.current = null;
      drawCinemaFrame(ctx, cinemaAssets, videoStoryboard, cinemaTimeRef.current, {
        style: videoStyle,
        letterbox: effectiveLetterbox,
      });
      return;
    }

    // Start live speakers soundtrack from current time if enabled & unmuted
    liveAudioStopRef.current?.();
    liveAudioStopRef.current = null;
    if (videoIncludeAudio && !cinemaMuted) {
      if (!unlockedAudioCtxRef.current || unlockedAudioCtxRef.current.state === 'closed') {
        unlockedAudioCtxRef.current = createUnlockedAudioContext();
      } else if (unlockedAudioCtxRef.current.state === 'suspended') {
        void unlockedAudioCtxRef.current.resume().catch(() => {});
      }
      const handle = startCinemaSoundtrackStream({
        totalSec: cinemaAssets.totalSec,
        sceneStartTimes: cinemaAssets.sceneStartTimes,
        style: videoStyle,
        audioCtx: unlockedAudioCtxRef.current,
        connectToSpeakers: true,
        startOffsetSec: cinemaTimeRef.current,
      });
      liveAudioStopRef.current = handle.cleanup;
    }

    let lastWallMs = performance.now();
    let frameTick = Math.round(cinemaTimeRef.current * 30);
    let lastUiSyncMs = 0;

    const tick = (nowMs: number) => {
      const dt = Math.min(0.1, Math.max(0, (nowMs - lastWallMs) / 1000));
      lastWallMs = nowMs;

      let nextT = cinemaTimeRef.current + dt;
      if (nextT >= cinemaAssets.totalSec) {
        // Loop seamlessly from 0
        nextT = 0;
        cinemaTimeRef.current = 0;
        if (videoIncludeAudio && !cinemaMuted) {
          liveAudioStopRef.current?.();
          const handle = startCinemaSoundtrackStream({
            totalSec: cinemaAssets.totalSec,
            sceneStartTimes: cinemaAssets.sceneStartTimes,
            style: videoStyle,
            audioCtx: unlockedAudioCtxRef.current,
            connectToSpeakers: true,
            startOffsetSec: 0,
          });
          liveAudioStopRef.current = handle.cleanup;
        }
      } else {
        cinemaTimeRef.current = nextT;
      }

      drawCinemaFrame(ctx, cinemaAssets, videoStoryboard, nextT, {
        style: videoStyle,
        letterbox: effectiveLetterbox,
        frameTick: frameTick++,
      });

      if (nowMs - lastUiSyncMs > 70) {
        lastUiSyncMs = nowMs;
        setCinemaTimeSec(nextT);
      }

      cinemaRafRef.current = window.requestAnimationFrame(tick);
    };

    cinemaRafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (cinemaRafRef.current !== null) {
        window.cancelAnimationFrame(cinemaRafRef.current);
        cinemaRafRef.current = null;
      }
      liveAudioStopRef.current?.();
      liveAudioStopRef.current = null;
    };
  }, [
    open,
    tab,
    cinemaAssets,
    videoStoryboard,
    cinemaPlaying,
    videoStyle,
    videoLetterbox,
    videoIncludeAudio,
    cinemaMuted,
  ]);

  const anyCreateBusy =
    visualLoading ||
    editLoading ||
    videoLoading ||
    videoExporting ||
    musicLoading ||
    deckLoading ||
    reportLoading ||
    sheetLoading ||
    docLoading ||
    bsLoading;

  const busyCreateLabel = videoExporting
    ? `Exporting HD video (${videoRenderPct}%)...`
    : videoLoading
    ? videoStageLabel || 'Directing cinema storyboard & scene visuals...'
    : musicLoading
    ? 'Composing & rendering audio track...'
    : sheetLoading
    ? 'Building your multi-sheet Excel workbook...'
    : docLoading
    ? 'Drafting your formatted document...'
    : deckLoading
    ? 'Building your presentation deck...'
    : reportLoading
    ? 'Researching & compiling your report...'
    : visualLoading || editLoading
    ? 'Creating visual artwork...'
    : bsLoading
    ? 'Brainstorming concepts...'
    : '';

  const prevBusyRef = useRef(false);
  const lastBusyTaskRef = useRef('');
  const createBuildLogsRef = useRef<StudioBuildLogEntry[]>([]);
  const onBuildStateChangeRef = useRef(onBuildStateChange);
  onBuildStateChangeRef.current = onBuildStateChange;

  useEffect(() => {
    const nowTime = () =>
      new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

    if (anyCreateBusy) {
      const label = busyCreateLabel || 'Creating in APEXNOVA Studio...';
      const isNewRun = !prevBusyRef.current;
      const pct = videoExporting
        ? Math.max(10, Math.min(98, videoRenderPct))
        : videoLoading
        ? 48
        : musicLoading
        ? 55
        : sheetLoading || docLoading || deckLoading || reportLoading
        ? 62
        : 45;

      if (isNewRun) {
        createBuildLogsRef.current = [
          { id: `cb-${Date.now()}-0`, time: nowTime(), message: 'Initialized Create Studio pipeline', status: 'done' as const },
          { id: `cb-${Date.now()}-1`, time: nowTime(), message: label, status: 'active' as const },
        ];
      } else if (lastBusyTaskRef.current !== label) {
        createBuildLogsRef.current = [
          ...createBuildLogsRef.current.map((item): StudioBuildLogEntry =>
            item.status === 'active' ? { ...item, status: 'done' } : item
          ),
          { id: `cb-${Date.now()}-${createBuildLogsRef.current.length}`, time: nowTime(), message: label, status: 'active' as const },
        ].slice(-8);
      }
      lastBusyTaskRef.current = label;
      onBuildStateChangeRef.current?.(true, label, undefined, pct, [...createBuildLogsRef.current]);
    } else if (prevBusyRef.current) {
      const doneMsg = lastBusyTaskRef.current
        ? 'Your Create Studio deliverable is ready!'
        : undefined;
      const finishedLogs: StudioBuildLogEntry[] = [
        ...createBuildLogsRef.current.map((item): StudioBuildLogEntry =>
          item.status === 'active' ? { ...item, status: 'done' } : item
        ),
        { id: `cb-${Date.now()}-done`, time: nowTime(), message: doneMsg || 'Build completed', status: 'done' as const },
      ].slice(-8);
      createBuildLogsRef.current = finishedLogs;
      onBuildStateChangeRef.current?.(false, '', doneMsg, 100, finishedLogs);
    }
    prevBusyRef.current = anyCreateBusy;
  }, [
    anyCreateBusy,
    busyCreateLabel,
    videoExporting,
    videoRenderPct,
    videoLoading,
    musicLoading,
    sheetLoading,
    docLoading,
    deckLoading,
    reportLoading,
  ]);

  if (!open) return null;

  // Compute quotas (usageVersion triggers re-read after increments)
  void usageVersion;
  const checkQuota = (key: CreationQuotaKey) =>
    getQuotaStatus(scopeKey, currentTier, key, isOwnerAdmin);

  const ensureQuota = (key: CreationQuotaKey): boolean => {
    const status = checkQuota(key);
    if (status.exceeded) {
      setError(
        `You reached your monthly limit for ${QUOTA_LABELS[key]} (${status.used}/${status.limit} on ${currentTier.toUpperCase()}). Upgrade your plan in APEXNOVA Shop for higher limits.`
      );
      return false;
    }
    return true;
  };

  const renderQuotaBar = (key: CreationQuotaKey) => {
    const q = checkQuota(key);
    const pct = Math.min(100, Math.round((q.used / Math.max(1, q.limit)) * 100));
    return (
      <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/80 dark:bg-[#0D152B] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-slate-800 dark:text-white whitespace-nowrap">
            {QUOTA_LABELS[key]}
          </span>
          <span className="text-slate-500 dark:text-[#8E9FBE] tabular-nums">
            {q.used} / {q.limit} used this month
          </span>
          <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-[#1A2644] overflow-hidden hidden sm:block">
            <div
              className={`h-full rounded-full transition-all ${
                q.exceeded ? 'bg-red-500' : 'bg-[#2E7BFF]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        {!isOwnerAdmin && (q.exceeded || currentTier === 'free') && onOpenShop && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShop();
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline whitespace-nowrap"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{q.exceeded ? 'Limit reached · Upgrade Plan' : 'Raise Limits in Shop'}</span>
          </button>
        )}
      </div>
    );
  };

  // --- 1. IMAGES & EDIT ---
  const runVisualGenerate = async (custom?: {
    prompt: string;
    aspectRatio: '16:9' | '1:1' | '4:3' | '3:4';
    style: string;
  }) => {
    const p = (custom?.prompt ?? prompt).trim();
    if (p.length < 3 || visualLoading) return;
    if (!ensureQuota('visual')) return;
    setError(null);
    setVisualLoading(true);
    try {
      const data = await generateVectorVisual({
        prompt: p,
        aspectRatio: custom?.aspectRatio ?? aspectRatio,
        style: custom?.style ?? style,
      });
      setVisualResult(data);
      setVisualPhotoFailed(false);
      const prefersArt = /\b(draw|sketch|illustrat|anime|cartoon|logo|icon|poster|banner|cyberpunk|neon|dragon|alien|fantasy|futuristic|sci-fi|3d|pixel|minimalist|vector|art|painting|watercolor)\b/i.test(p);
      setVisualDisplayMode(data.realPhotoUrl && !prefersArt ? 'photo' : 'art');
      incrementMonthlyUsage(scopeKey, 'visual');
      setUsageVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate artwork.');
    } finally {
      setVisualLoading(false);
    }
  };

  const renderEditedImageToDataUrl = async (
    sourceDataUrl: string,
    edit: VisualEditResult
  ): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = Math.min(1600, Math.max(720, img.width));
        const h = Math.round((img.height / Math.max(1, img.width)) * w);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));

        const f = edit.filter;
        ctx.filter = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturate}%) hue-rotate(${f.hueRotate}deg) sepia(${f.sepia}%)`;
        ctx.drawImage(img, 0, 0, w, h);
        ctx.filter = 'none';

        if (f.tintOpacity > 0.01) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.45, f.tintOpacity);
          ctx.fillStyle = f.tintColor || '#2E7BFF';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }

        const vigAlpha = f.vignette > 1 ? f.vignette / 100 : f.vignette;
        if (vigAlpha > 0.02) {
          const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.72);
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, `rgba(4,8,20,${Math.min(0.85, vigAlpha)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }

        if (edit.overlayHeadline) {
          const scrim = ctx.createLinearGradient(0, h * 0.62, 0, h);
          scrim.addColorStop(0, 'rgba(6,9,19,0)');
          scrim.addColorStop(1, 'rgba(6,9,19,0.78)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, h * 0.62, w, h * 0.38);

          ctx.fillStyle = edit.accentColor || '#2E7BFF';
          ctx.fillRect(Math.round(w * 0.05), Math.round(h * 0.78), 44, 4);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = `800 ${Math.round(w * 0.042)}px "Plus Jakarta Sans", system-ui, sans-serif`;
          ctx.fillText(edit.overlayHeadline, Math.round(w * 0.05), Math.round(h * 0.86));

          if (edit.overlaySubtext) {
            ctx.fillStyle = 'rgba(226, 234, 247, 0.9)';
            ctx.font = `500 ${Math.round(w * 0.02)}px "Inter", system-ui, sans-serif`;
            ctx.fillText(edit.overlaySubtext, Math.round(w * 0.05), Math.round(h * 0.92));
          }
        }

        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Could not load uploaded image onto canvas.'));
      img.src = sourceDataUrl;
    });
  };

  const handleVisualEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSourceImg || editInstruction.trim().length < 2 || editLoading) return;
    if (!ensureQuota('visual')) return;
    setError(null);
    setEditLoading(true);
    try {
      const res = await requestVisualEdit({
        imageBase64: editSourceImg.base64,
        mimeType: editSourceImg.mimeType,
        instruction: editInstruction.trim(),
        style,
      });
      setEditResult(res);
      const renderedUrl = await renderEditedImageToDataUrl(editSourceImg.dataUrl, res);
      setEditPreviewUrl(renderedUrl);
      incrementMonthlyUsage(scopeKey, 'visual');
      setUsageVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image editing failed.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDownloadSvg = (svg: string, title: string) => {
    downloadBlobFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${safeSlug(title, 'apexnova-visual')}.svg`);
  };

  const handleDownloadVisualPng = () => {
    if (!visualResult) return;
    const usePhoto = Boolean(visualResult.realPhotoUrl && !visualPhotoFailed && visualDisplayMode === 'photo');
    const svgBlob = usePhoto ? null : new Blob([visualResult.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = usePhoto ? visualResult.realPhotoUrl! : URL.createObjectURL(svgBlob!);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const dims = usePhoto
        ? { w: img.naturalWidth || 1280, h: img.naturalHeight || 720 }
        : aspectRatio === '16:9'
        ? { w: 1920, h: 1080 }
        : aspectRatio === '4:3'
        ? { w: 1600, h: 1200 }
        : aspectRatio === '3:4'
        ? { w: 1200, h: 1600 }
        : { w: 1440, h: 1440 };
      const canvas = document.createElement('canvas');
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, dims.w, dims.h);
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${safeSlug(visualResult.title, 'apexnova-visual')}.png`;
        a.click();
      }
      if (!usePhoto) URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      if (!usePhoto) URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // --- 2. VIDEO & ANIMATE (Instant Live 60fps Cinema + 1-Click HD WebM Export) ---
  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (videoPrompt.trim().length < 3 || videoLoading || videoExporting) return;
    if (!ensureQuota('video')) return;

    // Synchronously unlock Web Audio inside the click gesture before any await!
    if (!unlockedAudioCtxRef.current || unlockedAudioCtxRef.current.state === 'closed') {
      unlockedAudioCtxRef.current = createUnlockedAudioContext();
    } else if (unlockedAudioCtxRef.current.state === 'suspended') {
      void unlockedAudioCtxRef.current.resume().catch(() => {});
    }

    setError(null);
    setCinemaPlaying(false);
    liveAudioStopRef.current?.();
    liveAudioStopRef.current = null;
    setVideoLoading(true);
    setVideoRenderPct(0);
    setVideoStageLabel('Directing scenes & sourcing matching visuals...');
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }
    setVideoBlob(null);

    try {
      const sb = await requestVideoStoryboard({
        prompt: `[Cinema Style: ${videoStyle.replace('_', ' ')}] ${videoPrompt.trim()}`,
        aspectRatio: videoRatio,
        durationSec: videoDuration,
        visualMode: videoVisualMode,
        imageBase64: videoSourceImg?.base64,
        imageMimeType: videoSourceImg?.mimeType,
      });

      setVideoStageLabel('Loading high-resolution scene photography & AI art...');
      const prepared = await prepareCinemaAssets({
        storyboard: sb,
        sourceImageUrl: videoSourceImg?.dataUrl || null,
        visualMode: videoVisualMode,
      });

      cinemaTimeRef.current = 0;
      setCinemaTimeSec(0);
      setVideoStoryboard(sb);
      setCinemaAssets(prepared);
      setCinemaMuted(!videoIncludeAudio);
      setCinemaPlaying(true);

      incrementMonthlyUsage(scopeKey, 'video');
      setUsageVersion((v) => v + 1);
      onCreationComplete?.('video');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cinema video generation failed.');
    } finally {
      setVideoLoading(false);
      setVideoStageLabel('');
    }
  };

  const handleExportCinemaWebm = async () => {
    if (!videoStoryboard || !cinemaAssets || videoExporting) return;

    // If already exported for this storyboard, download instantly
    if (videoBlob) {
      downloadBlobFile(videoBlob, `${safeSlug(videoStoryboard.title, 'apexnova-cinema')}.webm`);
      return;
    }

    // Unlock audio context synchronously inside click
    if (!unlockedAudioCtxRef.current || unlockedAudioCtxRef.current.state === 'closed') {
      unlockedAudioCtxRef.current = createUnlockedAudioContext();
    } else if (unlockedAudioCtxRef.current.state === 'suspended') {
      void unlockedAudioCtxRef.current.resume().catch(() => {});
    }

    setError(null);
    setCinemaPlaying(false);
    liveAudioStopRef.current?.();
    liveAudioStopRef.current = null;
    setVideoExporting(true);
    setVideoRenderPct(2);

    try {
      const exportCanvas = document.createElement('canvas');
      const rendered = await renderStoryboardToWebm({
        storyboard: videoStoryboard,
        sourceImageUrl: videoSourceImg?.dataUrl || null,
        visualMode: videoVisualMode,
        preparedAssets: cinemaAssets,
        unlockedAudioCtx: unlockedAudioCtxRef.current,
        canvas: exportCanvas,
        style: videoStyle,
        includeAudio: videoIncludeAudio,
        letterbox: videoLetterbox && videoStoryboard.aspectRatio === '16:9',
        onProgress: (pct) => setVideoRenderPct(pct),
      });

      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(rendered.url);
      setVideoBlob(rendered.blob);
      setVideoHasAudio(rendered.hasAudio);
      downloadBlobFile(rendered.blob, `${safeSlug(videoStoryboard.title, 'apexnova-cinema')}.webm`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video export failed on this browser.');
    } finally {
      setVideoExporting(false);
    }
  };

  const handleSeekCinema = (targetSec: number) => {
    if (!cinemaAssets || !videoStoryboard) return;
    const clamped = Math.max(0, Math.min(cinemaAssets.totalSec, targetSec));
    cinemaTimeRef.current = clamped;
    setCinemaTimeSec(clamped);

    if (cinemaPlaying && videoIncludeAudio && !cinemaMuted) {
      liveAudioStopRef.current?.();
      const handle = startCinemaSoundtrackStream({
        totalSec: cinemaAssets.totalSec,
        sceneStartTimes: cinemaAssets.sceneStartTimes,
        style: videoStyle,
        audioCtx: unlockedAudioCtxRef.current,
        connectToSpeakers: true,
        startOffsetSec: clamped,
      });
      liveAudioStopRef.current = handle.cleanup;
    } else if (liveCanvasRef.current) {
      const ctx = liveCanvasRef.current.getContext('2d');
      if (ctx) {
        drawCinemaFrame(ctx, cinemaAssets, videoStoryboard, clamped, {
          style: videoStyle,
          letterbox: videoLetterbox && videoStoryboard.aspectRatio === '16:9',
        });
      }
    }
  };

  const handleToggleCinemaFullscreen = () => {
    const el = cinemaPlayerBoxRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  // --- 3. AI SONG & MUSIC STUDIO (Lyria 3 Pro / Clip + Offline Synth Composer) ---
  const handleComposeMusic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (musicPrompt.trim().length < 3 || musicLoading) return;
    if (!ensureQuota('music')) return;
    setError(null);
    setMusicLoading(true);
    try {
      if (songEngine === 'offline_synth') {
        const score = await requestMusicComposition({
          prompt: musicPrompt.trim(),
          genre: musicGenre,
          durationSec: musicDuration,
          imageBase64: musicMoodImg?.base64,
          imageMimeType: musicMoodImg?.mimeType,
        });
        setMusicScore(score);
        const rendered = await renderMusicScoreToWav(score, musicDuration);
        if (musicUrl) URL.revokeObjectURL(musicUrl);
        setMusicUrl(rendered.url);
        setMusicBlob(rendered.blob);
      } else {
        const authToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
        let userGeminiKey: string | null = null;
        try {
          userGeminiKey =
            window.localStorage.getItem('apexnova_byok_gemini_key') ||
            window.localStorage.getItem('apexnova_user_gemini_key') ||
            null;
        } catch {
          userGeminiKey = null;
        }

        const generated = await requestLyriaSong({
          prompt: musicPrompt.trim(),
          title: songTitle.trim() || undefined,
          genre: musicGenre,
          mood: songMood,
          bpm: songBpm,
          instrumental: songInstrumental,
          customLyrics: useCustomLyrics && !songInstrumental ? customLyrics.trim() : undefined,
          mode: songEngine === 'lyria_clip' ? 'clip' : 'pro',
          imageBase64: musicMoodImg?.base64,
          imageMimeType: musicMoodImg?.mimeType,
          authToken,
          userGeminiKey,
        });

        // Decode base64 MP3/audio cleanly into Blob + object URL
        const binaryStr = window.atob(generated.audioBase64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: generated.audioMimeType || 'audio/mpeg' });
        const url = URL.createObjectURL(blob);

        setLyriaSong(generated);
        setLyriaAudioUrl(url);
        setLyriaAudioBlob(blob);
        setSongHistory((prev) => [{ song: generated, url, blob }, ...prev].slice(0, 6));
      }
      incrementMonthlyUsage(scopeKey, 'music');
      setUsageVersion((v) => v + 1);
      onCreationComplete?.('music');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'AI song generation failed. You can also try Offline Synth Composer.'
      );
    } finally {
      setMusicLoading(false);
    }
  };

  const downloadSongLicenseAndLyrics = (song: LyriaSongResult) => {
    const isCommercial = song.licenseType === 'commercial_sovereign_max' || hasCommercialSongLicense;
    const text = [
      `APEXNOVA AI SONG STUDIO — TRACK & LICENSE CERTIFICATE`,
      `======================================================`,
      `Title: ${song.title}`,
      `Genre: ${song.genre} | Mood: ${song.mood} | Tempo: ${song.bpm} BPM`,
      `Engine: ${song.modelUsed}`,
      `Generated At: ${song.createdAt}`,
      ``,
      `LICENSE STATUS: ${isCommercial ? 'COMMERCIAL LICENSE ACTIVE (SOVEREIGN MAX)' : 'PERSONAL USE ONLY (NON-COMMERCIAL)'}`,
      `------------------------------------------------------`,
      song.licenseNotice,
      isCommercial
        ? `Commercial rights verified under Sovereign Max. Always ensure any custom lyrics you provided do not infringe third-party copyrights.`
        : `To use this track commercially (YouTube monetization, Spotify/Apple Music distribution, ads, games, or client work), subscribe to ApexNova Sovereign Max via Google Play.`,
      ``,
      `LYRICS`,
      `------------------------------------------------------`,
      song.lyrics || '[Instrumental Track]',
    ].join('\n');
    downloadBlobFile(
      new Blob([text], { type: 'text/plain;charset=utf-8' }),
      `${safeSlug(song.title, 'apexnova-song')}-lyrics-and-license.txt`
    );
  };

  // --- 4. PRESENTATIONS ---
  const handleGenerateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deckTopic.trim().length < 3 || deckLoading) return;
    if (!ensureQuota('presentation')) return;
    setError(null);
    setDeckLoading(true);
    try {
      const generated = await requestPresentationDeck({
        topic: deckTopic.trim(),
        audience: deckAudience.trim() || 'General audience',
        slideCount: deckCount,
      });
      setDeck(generated);
      setActiveSlideIdx(0);
      incrementMonthlyUsage(scopeKey, 'presentation');
      setUsageVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Presentation generation failed.');
    } finally {
      setDeckLoading(false);
    }
  };

  // --- 5. REPORTS ---
  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportTopic.trim().length < 3 || reportLoading) return;
    if (!ensureQuota('report')) return;
    setError(null);
    setReportLoading(true);
    try {
      const generated = await requestExecutiveReport({
        topic: reportTopic.trim(),
        reportType,
        useWebSearch: reportWebSearch,
      });
      setReport(generated);
      incrementMonthlyUsage(scopeKey, 'report');
      setUsageVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report generation failed.');
    } finally {
      setReportLoading(false);
    }
  };

  const handlePrintReport = () => {
    if (!report) return;
    const html = buildStandaloneReportHtml(report);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => document.body.removeChild(iframe), 1200);
      }, 250);
    }
  };

  // --- 6. GOOGLE MAPS ---
  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setError('Could not access device location. You can still type any city or neighborhood in your query.');
        setLocating(false);
      },
      { timeout: 8000 }
    );
  };

  const handleMapsSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mapsQuery.trim().length < 2 || mapsLoading) return;
    if (!ensureQuota('maps')) return;
    setError(null);
    setMapsLoading(true);
    try {
      const res = await requestGoogleMapsSearch({
        query: mapsQuery.trim(),
        latitude: userCoords?.lat,
        longitude: userCoords?.lng,
      });
      setMapsResult(res);
      incrementMonthlyUsage(scopeKey, 'maps');
      setUsageVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Maps search failed.');
    } finally {
      setMapsLoading(false);
    }
  };

  // --- 7. BRAINSTORM ---
  const handleBrainstorm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bsPrompt.trim() || bsLoading) return;
    setError(null);
    setBsLoading(true);
    try {
      const data = await requestCreativeBrainstorm({
        category: bsCategory,
        prompt: bsPrompt.trim(),
      });
      setBsIdeas(data.ideas);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Creative brainstorming failed.');
    } finally {
      setBsLoading(false);
    }
  };

  // --- 8. SPREADSHEETS (.xlsx / .csv) ---
  const handleGenerateSpreadsheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sheetTopic.trim().length < 3 || sheetLoading) return;
    if (!ensureQuota('spreadsheet')) return;
    setError(null);
    setSheetLoading(true);
    try {
      const wb = await requestSpreadsheetWorkbook({
        topic: sheetTopic.trim(),
        sheetCount,
      });
      setWorkbook(wb);
      setActiveSheetIdx(0);
      incrementMonthlyUsage(scopeKey, 'spreadsheet');
      setUsageVersion((v) => v + 1);
      onCreationComplete?.('spreadsheet');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spreadsheet generation failed.');
    } finally {
      setSheetLoading(false);
    }
  };

  // --- 9. DOCUMENTS (.doc / .html / .md / PDF) ---
  const handleGenerateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (docTopic.trim().length < 3 || docLoading) return;
    if (!ensureQuota('document')) return;
    setError(null);
    setDocLoading(true);
    try {
      const generated = await requestRichDocument({
        topic: docTopic.trim(),
        docType,
        tone: docTone.trim() || 'Clear & executive',
      });
      setRichDoc(generated);
      incrementMonthlyUsage(scopeKey, 'document');
      setUsageVersion((v) => v + 1);
      onCreationComplete?.('document');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document generation failed.');
    } finally {
      setDocLoading(false);
    }
  };

  const handlePrintRichDoc = () => {
    if (!richDoc) return;
    const html = buildStandaloneDocumentHtml(richDoc);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const d = iframe.contentWindow?.document;
    if (d) {
      d.open();
      d.write(html);
      d.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => document.body.removeChild(iframe), 1200);
      }, 250);
    }
  };

  const PRIMARY_TABS: Array<{ id: CreateStudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'spreadsheets', label: 'Spreadsheets', icon: FileSpreadsheet },
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'presentations', label: 'Presentations', icon: Presentation },
    { id: 'music', label: 'Music Studio', icon: Music },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'studio3d', label: '3D & Games', icon: Box },
    { id: 'maps', label: 'Maps & Places', icon: MapPin },
    { id: 'brainstorm', label: 'Brainstorm', icon: Lightbulb },
  ];

  const LEGACY_MEDIA_TABS: Array<{ id: CreateStudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'visual', label: 'Photo Filter & SVG', icon: ImageIcon },
    { id: 'video', label: 'Reel Storyboard', icon: Film },
  ];

  const TABS =
    showLegacyMediaTabs || tab === 'visual' || tab === 'video'
      ? [...PRIMARY_TABS, ...LEGACY_MEDIA_TABS]
      : PRIMARY_TABS;

  const activeSlide = deck?.slides[activeSlideIdx] ?? null;
  const activeSheet = workbook?.sheets[activeSheetIdx] ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-5xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#1C2742] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display truncate">
                ApexNova Docs, Data, Music &amp; 3D Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Spreadsheets (.xlsx) · Docs (.doc) · Slides · Music (Lyria 3) · Reports · 3D &amp; Games · Maps
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenUnifiedMediaStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUnifiedMediaStudio(tab === 'video' ? 'video' : 'image');
                }}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>AI Image &amp; Video Studio</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
              aria-label="Close ApexNova Create Studio"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#080D1B] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                  active
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#9AA9C6] hover:bg-slate-200/70 dark:hover:bg-[#141F3A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          {!showLegacyMediaTabs && tab !== 'visual' && tab !== 'video' && (
            <button
              type="button"
              onClick={() => setShowLegacyMediaTabs(true)}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border border-dashed border-slate-300 dark:border-[#243459] text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Photo Filter &amp; Storyboard</span>
            </button>
          )}
        </div>

        {/* Live Build Watcher Strip -> Jump to Waiting Lounge Arcade */}
        {anyCreateBusy && onOpenWaitingArcade && (
          <div className="shrink-0 px-5 py-2.5 border-b border-[#2E7BFF]/30 bg-[#2E7BFF]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium text-[#1D64E8] dark:text-[#84B4FF] min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">{busyCreateLabel}</span>
            </div>
            <button
              type="button"
              onClick={onOpenWaitingArcade}
              className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Play Mini-Game While Waiting</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
              <span>{error}</span>
              {onOpenShop && error.includes('monthly limit') && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShop();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#2E7BFF] text-white font-semibold whitespace-nowrap shrink-0"
                >
                  Open Shop
                </button>
              )}
            </div>
          )}

          {/* ===================== TAB 1: IMAGES & EDIT ===================== */}
          {tab === 'visual' && (
            <div className="space-y-4">
              {onOpenUnifiedMediaStudio && (
                <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-[#D5E1F5]">
                    Looking for photorealistic Gemini/OpenAI image generation?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUnifiedMediaStudio('image');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold whitespace-nowrap shrink-0"
                  >
                    Open Unified AI Media Studio
                  </button>
                </div>
              )}
              {renderQuotaBar('visual')}

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0E162B] border border-slate-200 dark:border-[#1E2B4A]">
                <button
                  type="button"
                  onClick={() => setVisualMode('create')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    visualMode === 'create'
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-600 dark:text-[#9AA9C6]'
                  }`}
                >
                  Create New Visual
                </button>
                <button
                  type="button"
                  onClick={() => setVisualMode('edit')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                    visualMode === 'edit'
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-600 dark:text-[#9AA9C6]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Upload &amp; Edit Image</span>
                </button>
              </div>

              {visualMode === 'create' ? (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runVisualGenerate();
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                        Describe the illustration, poster, concept art, or architecture diagram
                      </label>
                      <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        rows={3}
                        placeholder="e.g., Futuristic orbital research observatory above Earth's midnight horizon with electric-blue solar wings..."
                        className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                          Aspect Ratio
                        </span>
                        <div className="flex items-center gap-1.5">
                          {RATIOS.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setAspectRatio(r)}
                              className={`flex-1 min-h-[38px] rounded-xl text-xs font-medium transition-colors ${
                                aspectRatio === r
                                  ? 'bg-[#2E7BFF] text-white'
                                  : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                          Visual Style
                        </label>
                        <select
                          value={style}
                          onChange={(e) => setStyle(e.target.value)}
                          className="w-full h-[38px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                        >
                          {STYLES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={visualLoading || prompt.trim().length < 3}
                      className="w-full min-h-[44px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      {visualLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Generating HD Artwork...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Generate Artwork</span>
                        </>
                      )}
                    </button>
                  </form>

                  {visualResult && (
                    <div className="space-y-3 pt-1">
                      {visualResult.realPhotoUrl && !visualPhotoFailed && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                            {visualDisplayMode === 'photo'
                              ? `Real Photo Match · ${visualResult.realPhotoCredit || 'Verified Source'}`
                              : 'APEXNOVA Creator Artwork'}
                          </span>
                          <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-100 dark:bg-[#080E1E] p-0.5 text-[11px] font-semibold">
                            <button
                              type="button"
                              onClick={() => setVisualDisplayMode('photo')}
                              className={`px-2.5 py-1 rounded-md transition-colors ${
                                visualDisplayMode === 'photo'
                                  ? 'bg-[#2E7BFF] text-white'
                                  : 'text-slate-600 dark:text-[#9AA9C6]'
                              }`}
                            >
                              Photo
                            </button>
                            <button
                              type="button"
                              onClick={() => setVisualDisplayMode('art')}
                              className={`px-2.5 py-1 rounded-md transition-colors ${
                                visualDisplayMode === 'art'
                                  ? 'bg-[#2E7BFF] text-white'
                                  : 'text-slate-600 dark:text-[#9AA9C6]'
                              }`}
                            >
                              AI Art
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-[#060913] overflow-hidden p-2">
                        {((visualDisplayMode === 'photo' && visualResult.realPhotoUrl && !visualPhotoFailed) || visualBlobUrl) && (
                          <img
                            src={
                              visualDisplayMode === 'photo' && visualResult.realPhotoUrl && !visualPhotoFailed
                                ? visualResult.realPhotoUrl
                                : visualBlobUrl || ''
                            }
                            alt={visualResult.title}
                            referrerPolicy="no-referrer"
                            onError={() => {
                              if (visualDisplayMode === 'photo') {
                                setVisualPhotoFailed(true);
                                setVisualDisplayMode('art');
                              }
                            }}
                            className="w-full h-auto max-h-[380px] object-contain mx-auto rounded-lg"
                          />
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold font-display truncate">
                            {visualResult.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                            {visualResult.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={handleDownloadVisualPng}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold hover:bg-[#1E6BFF]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Save HD PNG</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSvg(visualResult.svg, visualResult.title)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Save SVG</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <form onSubmit={handleVisualEditSubmit} className="space-y-4">
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#243459] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editSourceImg ? `Loaded: ${editSourceImg.name}` : 'Upload any PNG, JPG, or WebP photo to edit'}
                      </div>
                      <p className="mt-0.5">
                        AI analyzes your photo, applies cinematic color grading, lighting, poster typography, and generates a stylized vector remix.
                      </p>
                    </div>
                    <label className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-[#1A2746] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{editSourceImg ? 'Change Image' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const parsed = await fileToDataUrl(file);
                            setEditSourceImg({ ...parsed, name: file.name });
                            setEditResult(null);
                            setEditPreviewUrl(null);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Failed to load image.');
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                      Edit instruction (color grade, mood, poster headline, or artistic remix)
                    </label>
                    <input
                      type="text"
                      value={editInstruction}
                      onChange={(e) => setEditInstruction(e.target.value)}
                      placeholder="e.g., Turn into a dramatic midnight cyberpunk movie poster with electric-blue highlights and title 'NEON HORIZON'"
                      className="w-full h-11 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={editLoading || !editSourceImg || editInstruction.trim().length < 2}
                    className="w-full min-h-[44px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    {editLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Analyzing &amp; Styling Image...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        <span>Apply AI Image Edit</span>
                      </>
                    )}
                  </button>

                  {editPreviewUrl && editResult && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-[#060913] p-3 space-y-2.5">
                        <div className="text-xs font-semibold text-white">
                          Graded &amp; Styled Photo ({editResult.title})
                        </div>
                        <img
                          src={editPreviewUrl}
                          alt={editResult.title}
                          className="w-full max-h-[300px] object-contain rounded-lg"
                        />
                        <a
                          href={editPreviewUrl}
                          download={`${safeSlug(editResult.title, 'apexnova-edit')}.png`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Edited PNG</span>
                        </a>
                      </div>
                      <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-[#060913] p-3 space-y-2.5">
                        <div className="text-xs font-semibold text-white">AI Vector Art Remix</div>
                        {editRemixBlobUrl && (
                          <img
                            src={editRemixBlobUrl}
                            alt={`${editResult.title} Remix`}
                            className="w-full max-h-[300px] object-contain rounded-lg"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadSvg(editResult.svgRemix, `${editResult.title}-remix`)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#243459] text-white text-xs font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Remix SVG</span>
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {/* ===================== TAB 2: CINEMA VIDEO STUDIO ===================== */}
          {tab === 'video' && (
            <div className="space-y-4">
              {onOpenUnifiedMediaStudio && (
                <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-[#D5E1F5]">
                    Switch to the unified Flow &amp; Omni Flash MP4 Video Studio for instant cinema reels or native MP4 renders.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUnifiedMediaStudio('video');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold whitespace-nowrap shrink-0"
                  >
                    Open Unified Video Studio
                  </button>
                </div>
              )}
              {renderQuotaBar('video')}

              {/* Viral Cinema Quick Starters */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0B1328] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D64E8] dark:text-[#68A2FF] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>APEXNOVA Cinema Engine · Scene-Accurate Visuals</span>
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                    Real photography + custom AI art · 60fps Live Player + HD WebM
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: 'Tokyo Neon Hypercar',
                      style: 'blockbuster' as CinemaVideoStyle,
                      visualMode: 'hybrid' as CinemaVisualMode,
                      ratio: '16:9' as const,
                      prompt:
                        'A sleek red supercar racing through rain-slicked neon Tokyo streets at midnight with glowing skyline reflections and dramatic speed.',
                    },
                    {
                      label: 'Deep Ocean Documentary',
                      style: 'documentary' as CinemaVideoStyle,
                      visualMode: 'photo' as CinemaVisualMode,
                      ratio: '16:9' as const,
                      prompt:
                        'Breathtaking nature documentary descending from sunlit coral reefs to bioluminescent jellyfish and whales gliding through the deep blue ocean.',
                    },
                    {
                      label: 'Space Odyssey 9:16',
                      style: 'anime' as CinemaVideoStyle,
                      visualMode: 'illustrated' as CinemaVisualMode,
                      ratio: '9:16' as const,
                      prompt:
                        'An astronaut launching from a glowing orbital station toward ringed gas giants and a golden nebula across deep space.',
                    },
                    {
                      label: 'Luxury Watch Reveal',
                      style: 'luxury' as CinemaVideoStyle,
                      visualMode: 'hybrid' as CinemaVisualMode,
                      ratio: '16:9' as const,
                      prompt:
                        'Ultra-luxury minimalist commercial unveiling a handcrafted titanium mechanical wristwatch gleaming under warm studio spotlights.',
                    },
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setVideoPrompt(tpl.prompt);
                        setVideoStyle(tpl.style);
                        setVideoVisualMode(tpl.visualMode);
                        setVideoRatio(tpl.ratio);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#223254] bg-white dark:bg-[#111C38] hover:border-[#2E7BFF] text-[11px] font-semibold text-slate-700 dark:text-[#CBD6EC] transition-colors"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleGenerateVideo} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                    Describe every subject, setting, or story you want to see in your video
                  </label>
                  <textarea
                    value={videoPrompt}
                    onChange={(e) => setVideoPrompt(e.target.value)}
                    rows={3}
                    placeholder="e.g., A golden retriever puppy running across a sunlit autumn forest trail, splashing through a sparkling mountain stream at sunset..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>

                {/* Visual Source Mode Selector */}
                <div>
                  <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                    Scene Visual Engine
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'hybrid',
                          label: 'Smart Photo + AI Art',
                          desc: 'Real matching photography with AI art fallback',
                        },
                        {
                          id: 'illustrated',
                          label: 'AI Illustrated Cinema',
                          desc: 'Custom scene-by-scene vector art (sci-fi/fantasy)',
                        },
                        {
                          id: 'photo',
                          label: 'Real Photo Documentary',
                          desc: 'High-res real-world photography per scene',
                        },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setVideoVisualMode(mode.id)}
                        className={`text-left px-3 py-2 rounded-xl border transition-all ${
                          videoVisualMode === mode.id
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#84B4FF]'
                            : 'border-slate-200 dark:border-[#1E2B4A] bg-slate-50/50 dark:bg-[#0E162B] text-slate-700 dark:text-[#CBD6EC] hover:border-[#2E7BFF]/50'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{mode.label}</div>
                        <div className="text-[10px] opacity-75 mt-0.5">{mode.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cinema Style Selector */}
                <div>
                  <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                    Cinema Grade &amp; Soundtrack Mood
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'blockbuster', label: 'Blockbuster Trailer', desc: 'Epic booms & warm grade' },
                        { id: 'viral_reel', label: 'Viral Short / Reel', desc: 'Fast cuts & energetic pulse' },
                        { id: 'cyberpunk', label: 'Cyberpunk Sci-Fi', desc: 'Neon contrast & synth bass' },
                        { id: 'luxury', label: 'Luxury Commercial', desc: 'Editorial poise & soft glow' },
                        { id: 'anime', label: 'Anime Action', desc: 'Dynamic pace & crisp highlights' },
                        { id: 'documentary', label: 'Documentary', desc: 'Clean natural story & score' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setVideoStyle(st.id)}
                        className={`text-left px-3 py-2 rounded-xl border transition-all ${
                          videoStyle === st.id
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#84B4FF]'
                            : 'border-slate-200 dark:border-[#1E2B4A] bg-slate-50/50 dark:bg-[#0E162B] text-slate-700 dark:text-[#CBD6EC] hover:border-[#2E7BFF]/50'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{st.label}</div>
                        <div className="text-[10px] opacity-75 mt-0.5">{st.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                      Format
                    </span>
                    <div className="flex gap-1.5">
                      {(['16:9', '9:16', '1:1'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setVideoRatio(r)}
                          className={`flex-1 min-h-[38px] rounded-xl text-xs font-semibold ${
                            videoRatio === r
                              ? 'bg-[#2E7BFF] text-white'
                              : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                      Duration ({videoDuration}s)
                    </label>
                    <select
                      value={videoDuration}
                      onChange={(e) => setVideoDuration(Number(e.target.value))}
                      className="w-full h-[38px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3 text-xs"
                    >
                      <option value={6}>6 seconds (Quick Hook)</option>
                      <option value={8}>8 seconds (Standard Reel)</option>
                      <option value={12}>12 seconds (Extended Trailer)</option>
                      <option value={16}>16 seconds (Full Cinema Cut)</option>
                    </select>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1.5">
                      Optional: Animate Your Photo
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="flex-1 h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer truncate">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {videoSourceImg ? videoSourceImg.name : 'Upload Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const parsed = await fileToDataUrl(file);
                            setVideoSourceImg({ ...parsed, name: file.name });
                          }}
                        />
                      </label>
                      {videoSourceImg && (
                        <button
                          type="button"
                          onClick={() => setVideoSourceImg(null)}
                          className="h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs text-slate-500"
                          aria-label="Clear image"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Audio + Cinema Framing Options */}
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-[#CBD6EC]">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={videoIncludeAudio}
                      onChange={(e) => {
                        setVideoIncludeAudio(e.target.checked);
                        setCinemaMuted(!e.target.checked);
                      }}
                      className="rounded border-slate-300 text-[#2E7BFF] focus:ring-[#2E7BFF]"
                    />
                    <span className="font-medium">Synchronized Cinema Soundtrack</span>
                  </label>
                  {videoRatio === '16:9' && (
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={videoLetterbox}
                        onChange={(e) => setVideoLetterbox(e.target.checked)}
                        className="rounded border-slate-300 text-[#2E7BFF] focus:ring-[#2E7BFF]"
                      />
                      <span className="font-medium">2.39:1 Widescreen Cinema Bars</span>
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={videoLoading || videoExporting || videoPrompt.trim().length < 3}
                  className="w-full min-h-[46px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  {videoLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{videoStageLabel || 'Directing Cinema Video...'}</span>
                    </>
                  ) : (
                    <>
                      <Film className="w-4 h-4" />
                      <span>
                        {videoSourceImg
                          ? 'Animate Photo in Cinema Studio'
                          : 'Generate & Play Cinema Video'}
                      </span>
                    </>
                  )}
                </button>
              </form>

              {/* INSTANT LIVE 60FPS CINEMA PLAYER */}
              {videoStoryboard && cinemaAssets && !videoLoading && (
                <div className="space-y-3 pt-1">
                  <div
                    ref={cinemaPlayerBoxRef}
                    className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-[#040711] overflow-hidden shadow-lg"
                  >
                    <div className="relative bg-black flex items-center justify-center">
                      <canvas
                        ref={liveCanvasRef}
                        onClick={() => setCinemaPlaying((p) => !p)}
                        className="w-full max-h-[420px] object-contain mx-auto cursor-pointer"
                      />
                      {!cinemaPlaying && (
                        <button
                          type="button"
                          onClick={() => setCinemaPlaying(true)}
                          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[#2E7BFF]/90 hover:bg-[#1E6BFF] text-white flex items-center justify-center shadow-xl transition-transform hover:scale-105"
                          aria-label="Play Cinema Video"
                        >
                          <Play className="w-6 h-6 ml-0.5 fill-current" />
                        </button>
                      )}
                    </div>

                    {/* Player Controls Bar */}
                    <div className="px-3.5 py-2.5 bg-[#090F20] border-t border-white/10 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="range"
                          min={0}
                          max={cinemaAssets.totalSec}
                          step={0.05}
                          value={Math.min(cinemaAssets.totalSec, cinemaTimeSec)}
                          onChange={(e) => handleSeekCinema(Number(e.target.value))}
                          className="flex-1 accent-[#2E7BFF] cursor-pointer h-1.5"
                          aria-label="Video timeline"
                        />
                        <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
                          {cinemaTimeSec.toFixed(1)}s / {cinemaAssets.totalSec.toFixed(1)}s
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCinemaPlaying((p) => !p)}
                            className="h-8 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            {cinemaPlaying ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                <span>Play</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              handleSeekCinema(0);
                              setCinemaPlaying(true);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium inline-flex items-center gap-1"
                            title="Restart from beginning"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Restart</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const nextMuted = !cinemaMuted;
                              setCinemaMuted(nextMuted);
                              if (!nextMuted && !videoIncludeAudio) {
                                setVideoIncludeAudio(true);
                              }
                            }}
                            className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 inline-flex items-center justify-center"
                            title={cinemaMuted ? 'Unmute soundtrack' : 'Mute soundtrack'}
                            aria-label={cinemaMuted ? 'Unmute soundtrack' : 'Mute soundtrack'}
                          >
                            {cinemaMuted ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={handleToggleCinemaFullscreen}
                            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium inline-flex items-center gap-1"
                            title="Watch Fullscreen"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Fullscreen</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleExportCinemaWebm}
                          disabled={videoExporting}
                          className="h-8 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          {videoExporting ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Exporting HD ({videoRenderPct}%)...</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>{videoBlob ? 'Download HD (.webm)' : 'Export HD Video (.webm)'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Metadata Summary */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                    <div>
                      <div className="text-sm font-bold font-display">{videoStoryboard.title}</div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        {videoStoryboard.scenes.length} directed scenes · Mood: {videoStoryboard.mood} · {videoStoryboard.aspectRatio}
                        {videoHasAudio || (videoIncludeAudio && !cinemaMuted) ? ' · Synchronized Cinema Audio' : ''}
                      </div>
                    </div>
                    {videoUrl && (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        HD WebM Master Ready
                      </span>
                    )}
                  </div>

                  {/* Interactive Scene Storyboard Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {videoStoryboard.scenes.map((scene, idx) => {
                      const vis = cinemaAssets.sceneVisuals[idx];
                      const startT = cinemaAssets.sceneStartTimes[idx] ?? 0;
                      const endT = startT + (scene.durationSec || 2.5);
                      const isCurrent = cinemaTimeSec >= startT && cinemaTimeSec < endT;
                      return (
                        <button
                          key={`${idx}-${scene.headline}`}
                          type="button"
                          onClick={() => handleSeekCinema(startT + 0.05)}
                          className={`group text-left rounded-xl border overflow-hidden transition-all ${
                            isCurrent
                              ? 'border-[#2E7BFF] ring-2 ring-[#2E7BFF]/30 bg-[#2E7BFF]/10'
                              : 'border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] hover:border-[#2E7BFF]/50'
                          }`}
                        >
                          <div className="relative aspect-video bg-[#060913] overflow-hidden">
                            {vis?.thumbUrl ? (
                              <img
                                src={vis.thumbUrl}
                                alt={scene.headline}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div
                                className="w-full h-full"
                                style={{
                                  background: `linear-gradient(135deg, ${scene.bgStart}, ${scene.bgEnd})`,
                                }}
                              />
                            )}
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                              0{idx + 1} · {vis?.sourceType === 'photo' ? 'Photo' : vis?.sourceType === 'svg' ? 'AI Art' : vis?.sourceType === 'upload' ? 'Upload' : 'Scene'}
                            </span>
                          </div>
                          <div className="p-2">
                            <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                              {scene.headline}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-[#8E9FBE] line-clamp-1 mt-0.5">
                              {scene.caption}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Coherent Visual Bible, QA Audit & Pro Production Prompts */}
                  {(videoStoryboard.visualBible || videoStoryboard.qualityCheck) && (
                    <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0B1328] p-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          Visual Continuity Bible &amp; Production QA
                        </span>
                        {videoStoryboard.qualityCheck && (
                          <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                            {videoStoryboard.qualityCheck.verifiedSvgScenes}/{videoStoryboard.qualityCheck.totalScenes} AI Art Scenes ·{' '}
                            {videoStoryboard.qualityCheck.matchedPhotoScenes} Matched Photos
                          </span>
                        )}
                      </div>
                      {videoStoryboard.visualBible && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-[#A9B9D6]">
                          <div>
                            <strong className="text-slate-800 dark:text-white">Subject:</strong>{' '}
                            {videoStoryboard.visualBible.subjectDesign}
                          </div>
                          <div>
                            <strong className="text-slate-800 dark:text-white">Environment:</strong>{' '}
                            {videoStoryboard.visualBible.environment}
                          </div>
                          <div>
                            <strong className="text-slate-800 dark:text-white">Lighting &amp; Palette:</strong>{' '}
                            {videoStoryboard.visualBible.lightingAndPalette}
                          </div>
                          <div>
                            <strong className="text-slate-800 dark:text-white">Pacing:</strong>{' '}
                            {videoStoryboard.visualBible.pacingStyle}
                          </div>
                        </div>
                      )}
                      {videoStoryboard.qualityCheck?.honestNote && (
                        <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                          {videoStoryboard.qualityCheck.honestNote}
                        </p>
                      )}
                      <details className="pt-1 border-t border-slate-200/70 dark:border-[#182341]">
                        <summary className="cursor-pointer text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF] select-none">
                          View Director Shot List &amp; Neural Video Prompts ({videoStoryboard.scenes.length} cuts)
                        </summary>
                        <div className="mt-2 space-y-1.5">
                          {videoStoryboard.scenes.map((scene, i) => (
                            <div
                              key={`prompt-${scene.id}-${i}`}
                              className="rounded-lg bg-white dark:bg-[#080E1E] border border-slate-200/80 dark:border-[#1B2847] p-2 text-[11px] space-y-0.5"
                            >
                              <div className="font-semibold text-slate-900 dark:text-white">
                                Shot 0{i + 1}: {scene.headline} ({scene.durationSec.toFixed(1)}s · {scene.motion.replace('_', ' ')})
                              </div>
                              <div className="text-slate-600 dark:text-[#B4C3DF]">
                                {scene.productionPrompt || scene.caption}
                              </div>
                              {scene.transition && (
                                <div className="text-[10px] text-slate-400 dark:text-[#7E90B0]">
                                  Transition: {scene.transition}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: AI SONG & MUSIC STUDIO (LYRIA 3) ===================== */}
          {tab === 'music' && (
            <div className="space-y-4">
              {renderQuotaBar('music')}

              {/* Licensing Banner: Personal Use Only vs Sovereign Max Commercial License */}
              {hasCommercialSongLicense ? (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Commercial License Active (Sovereign Max)
                      </div>
                      <p className="text-[11px] text-emerald-900/80 dark:text-emerald-200/85 mt-0.5 leading-relaxed">
                        You hold commercial usage rights for AI songs you generate here (YouTube, streaming, games, podcasts &amp; client work, subject to third-party copyright compliance).
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                    Sovereign Max Verified
                  </span>
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        Personal Use Only License (Non-Commercial)
                      </div>
                      <p className="text-[11px] text-amber-900/85 dark:text-amber-200/85 mt-0.5 leading-relaxed">
                        Songs generated on your current plan are licensed <strong>strictly for personal, non-commercial use</strong>. Commercial monetization, streaming release, ads, or client projects require an active{' '}
                        <strong>Sovereign Max</strong> subscription via Google Play.
                      </p>
                    </div>
                  </div>
                  {onOpenShop && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenShop();
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>Upgrade to Sovereign Max</span>
                    </button>
                  )}
                </div>
              )}

              {/* Engine Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'lyria_pro' as const,
                      title: 'Lyria 3 Pro · Full Song',
                      sub: 'Vocals, harmonies & full studio mix (MP3)',
                    },
                    {
                      id: 'lyria_clip' as const,
                      title: 'Lyria 3 Clip · 30s Track',
                      sub: 'Fast studio hook, beat or jingle (MP3)',
                    },
                    {
                      id: 'offline_synth' as const,
                      title: 'Offline Synth Composer',
                      sub: 'Free browser-synthesized instrumental (WAV)',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSongEngine(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      songEngine === opt.id
                        ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-slate-950 dark:text-white'
                        : 'border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0D152B] text-slate-600 dark:text-[#94A3C2]'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                      <span>{opt.title}</span>
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>

              <form onSubmit={handleComposeMusic} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                      Song Title (optional)
                    </label>
                    <input
                      type="text"
                      value={songTitle}
                      onChange={(e) => setSongTitle(e.target.value)}
                      maxLength={90}
                      placeholder="e.g., Midnight Neon Horizon"
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <label className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-medium inline-flex items-center justify-between cursor-pointer">
                      <span className="inline-flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5 text-[#2E7BFF]" />
                        <span>Instrumental Only (No Vocals)</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={songInstrumental}
                        onChange={(e) => setSongInstrumental(e.target.checked)}
                        className="w-4 h-4 accent-[#2E7BFF]"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                    Describe your song style, instruments, vocals, and story (Suno / Google Flow Music style)
                  </label>
                  <textarea
                    value={musicPrompt}
                    onChange={(e) => setMusicPrompt(e.target.value)}
                    rows={2}
                    placeholder="e.g., Anthemic synth-pop track with soaring female vocals, punchy 808 bass, shimmering electric guitars, and a huge stadium chorus about chasing your dreams..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>

                {/* Custom Lyrics vs Auto-Lyrics Toggle (when vocals enabled & Lyria selected) */}
                {songEngine !== 'offline_synth' && !songInstrumental && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-600 dark:text-[#94A3C2]">
                        Lyrics Mode
                      </span>
                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0E162B] border border-slate-200 dark:border-[#1E2B4A]">
                        <button
                          type="button"
                          onClick={() => setUseCustomLyrics(false)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                            !useCustomLyrics
                              ? 'bg-white dark:bg-[#192647] text-slate-950 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-[#8E9FBE]'
                          }`}
                        >
                          AI Auto-Lyrics
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseCustomLyrics(true)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                            useCustomLyrics
                              ? 'bg-white dark:bg-[#192647] text-slate-950 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-[#8E9FBE]'
                          }`}
                        >
                          Write My Own Lyrics
                        </button>
                      </div>
                    </div>
                    {useCustomLyrics && (
                      <textarea
                        value={customLyrics}
                        onChange={(e) => setCustomLyrics(e.target.value)}
                        rows={4}
                        maxLength={2200}
                        placeholder={`[Verse 1]\nCity lights glowing on the midnight rain...\n\n[Chorus]\nWe rise higher than the skyline tonight...`}
                        className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                      Genre
                    </label>
                    <select
                      value={musicGenre}
                      onChange={(e) => setMusicGenre(e.target.value)}
                      className="w-full h-[38px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3 text-xs"
                    >
                      {MUSIC_GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                      Mood
                    </label>
                    <select
                      value={songMood}
                      onChange={(e) => setSongMood(e.target.value)}
                      className="w-full h-[38px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3 text-xs"
                    >
                      {SONG_MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  {songEngine === 'offline_synth' ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                        Synth Length
                      </label>
                      <select
                        value={musicDuration}
                        onChange={(e) => setMusicDuration(Number(e.target.value))}
                        className="w-full h-[38px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3 text-xs"
                      >
                        <option value={14}>14 seconds (Jingle)</option>
                        <option value={18}>18 seconds (Loopable)</option>
                        <option value={26}>26 seconds (Extended)</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1 tabular-nums">
                        Tempo ({songBpm} BPM)
                      </label>
                      <input
                        type="range"
                        min={65}
                        max={175}
                        value={songBpm}
                        onChange={(e) => setSongBpm(Number(e.target.value))}
                        className="w-full h-[38px] accent-[#2E7BFF]"
                      />
                    </div>
                  )}

                  <div>
                    <span className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                      Inspiration Photo
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="flex-1 h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer truncate">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {musicMoodImg ? musicMoodImg.name : 'Add Photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const parsed = await fileToDataUrl(file);
                            setMusicMoodImg({ ...parsed, name: file.name });
                          }}
                        />
                      </label>
                      {musicMoodImg && (
                        <button
                          type="button"
                          onClick={() => setMusicMoodImg(null)}
                          className="h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs text-slate-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={musicLoading || musicPrompt.trim().length < 3}
                  className="w-full min-h-[46px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {musicLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {songEngine === 'offline_synth'
                          ? 'Composing & Synthesizing Studio WAV…'
                          : 'Producing Studio AI Song with Google Lyria 3…'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Music className="w-4 h-4" />
                      <span>
                        {songEngine === 'lyria_pro'
                          ? 'Generate Full AI Song (Google Lyria 3 Pro)'
                          : songEngine === 'lyria_clip'
                          ? 'Generate 30s AI Track (Google Lyria 3 Clip)'
                          : 'Generate Offline Synth Track (.wav)'}
                      </span>
                    </>
                  )}
                </button>
              </form>

              {/* Lyria 3 Studio Song Result Player */}
              {lyriaSong && lyriaAudioUrl && (
                <div className="rounded-2xl border border-[#2E7BFF]/35 bg-slate-50/80 dark:bg-[#0D152B] p-4 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-bold font-display text-slate-950 dark:text-white">
                          {lyriaSong.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                            lyriaSong.licenseType === 'commercial_sovereign_max'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {lyriaSong.licenseType === 'commercial_sovereign_max'
                            ? 'Commercial Rights · Sovereign Max'
                            : 'Personal Use Only'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                        {lyriaSong.genre} · {lyriaSong.mood} · {lyriaSong.bpm} BPM · {lyriaSong.modelUsed}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {lyriaAudioBlob && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlobFile(
                              lyriaAudioBlob,
                              `${safeSlug(lyriaSong.title, 'apexnova-song')}.mp3`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold hover:bg-[#1E6BFF]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download MP3</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadSongLicenseAndLyrics(lyriaSong)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-semibold text-slate-700 dark:text-[#D3DEF2] hover:border-[#2E7BFF]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Lyrics &amp; License</span>
                      </button>
                    </div>
                  </div>

                  <audio src={lyriaAudioUrl} controls className="w-full" />

                  <div className="rounded-xl border border-slate-200/80 dark:border-[#1C2742] bg-white/80 dark:bg-[#080E1D] p-3 text-[11px] text-slate-600 dark:text-[#A9B9D6] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>{lyriaSong.licenseNotice}</span>
                    {lyriaSong.licenseType !== 'commercial_sovereign_max' && onOpenShop && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenShop();
                        }}
                        className="text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline whitespace-nowrap shrink-0"
                      >
                        Unlock Commercial Rights →
                      </button>
                    )}
                  </div>

                  {lyriaSong.lyrics && (
                    <div className="rounded-xl border border-slate-200/80 dark:border-[#1C2742] bg-white/70 dark:bg-[#080E1D] p-3.5 text-xs text-slate-700 dark:text-[#C5D2E8] whitespace-pre-line">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-semibold text-[#2E7BFF] uppercase tracking-wider">
                          Song Lyrics
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(lyriaSong.lyrics).catch(() => {});
                            setCopiedLyrics(true);
                            setTimeout(() => setCopiedLyrics(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#2E7BFF]"
                        >
                          {copiedLyrics ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedLyrics ? 'Copied' : 'Copy Lyrics'}</span>
                        </button>
                      </div>
                      {lyriaSong.lyrics}
                    </div>
                  )}

                  {songHistory.length > 1 && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-[#1A2540]">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-[#7E90B0] mb-2">
                        Recent Tracks in This Session ({songHistory.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {songHistory.map((item, idx) => (
                          <button
                            key={`${item.song.createdAt}-${idx}`}
                            type="button"
                            onClick={() => {
                              setLyriaSong(item.song);
                              setLyriaAudioUrl(item.url);
                              setLyriaAudioBlob(item.blob);
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                              lyriaSong.createdAt === item.song.createdAt
                                ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF]'
                                : 'border-slate-200 dark:border-[#243358] text-slate-600 dark:text-[#94A3C2]'
                            }`}
                          >
                            {item.song.title} ({item.song.genre})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Offline Synth WAV Result Player */}
              {musicUrl && musicScore && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-bold font-display">{musicScore.title}</div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                        Offline Synth · {musicScore.genre} · {musicScore.bpm} BPM · Key: {musicScore.keySignature} · Mood: {musicScore.mood}
                      </div>
                    </div>
                    {musicBlob && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlobFile(
                            musicBlob,
                            `${safeSlug(musicScore.title, 'apexnova-track')}.wav`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold hover:bg-[#1E6BFF] shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download WAV Audio</span>
                      </button>
                    )}
                  </div>
                  <audio src={musicUrl} controls className="w-full" />
                  {musicScore.lyrics && (
                    <div className="rounded-xl border border-slate-200/80 dark:border-[#1C2742] bg-white/70 dark:bg-[#080E1D] p-3 text-xs text-slate-700 dark:text-[#C5D2E8] whitespace-pre-line">
                      <div className="text-[11px] font-semibold text-[#2E7BFF] uppercase tracking-wider mb-1">
                        Vocal Hook / Lyrics Concept
                      </div>
                      {musicScore.lyrics}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 4: PRESENTATIONS ===================== */}
          {tab === 'presentations' && (
            <div className="space-y-4">
              {renderQuotaBar('presentation')}

              <form onSubmit={handleGenerateDeck} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                      Presentation Topic *
                    </label>
                    <input
                      type="text"
                      value={deckTopic}
                      onChange={(e) => setDeckTopic(e.target.value)}
                      placeholder="e.g., Series A Pitch Deck for a Renewable Micro-Grid Startup"
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                      Slides ({deckCount})
                    </label>
                    <select
                      value={deckCount}
                      onChange={(e) => setDeckCount(Number(e.target.value))}
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3 text-xs"
                    >
                      <option value={5}>5 Slides (Quick Pitch)</option>
                      <option value={7}>7 Slides (Standard Deck)</option>
                      <option value={10}>10 Slides (Full Keynote)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={deckAudience}
                    onChange={(e) => setDeckAudience(e.target.value)}
                    placeholder="Audience (e.g., Investors, Classmates, Executive Board)"
                    className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 text-xs focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={deckLoading || deckTopic.trim().length < 3}
                    className="h-10 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {deckLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Building Slides...</span>
                      </>
                    ) : (
                      <>
                        <Presentation className="w-4 h-4" />
                        <span>Generate Presentation</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {deck && activeSlide && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold font-display">{deck.title}</div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">{deck.subtitle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const html = buildStandalonePresentationHtml(deck);
                        downloadBlobFile(
                          new Blob([html], { type: 'text/html;charset=utf-8' }),
                          `${safeSlug(deck.title, 'apexnova-deck')}.html`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold hover:bg-[#1E6BFF]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Interactive Deck (.html)</span>
                    </button>
                  </div>

                  {/* Live 16:9 Slide Stage */}
                  <div className="rounded-2xl border border-[#2E7BFF]/35 bg-[#060913] text-[#F4F7FC] p-6 sm:p-9 min-h-[290px] flex flex-col justify-between shadow-lg">
                    <div className="space-y-4">
                      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#68A2FF]">
                        Slide {activeSlideIdx + 1} of {deck.slides.length} · {activeSlide.layout}
                      </div>
                      <div>
                        <h3 className="text-xl sm:text-2xl font-bold font-display leading-tight">
                          {activeSlide.heading}
                        </h3>
                        {activeSlide.subheading && (
                          <p className="text-xs sm:text-sm text-[#9AA9C6] mt-1">
                            {activeSlide.subheading}
                          </p>
                        )}
                      </div>

                      {activeSlide.metrics && activeSlide.metrics.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                          {activeSlide.metrics.map((m, idx) => (
                            <div
                              key={idx}
                              className="rounded-xl border border-[#2E7BFF]/30 bg-[#0D162C] p-3.5"
                            >
                              <div className="text-xl font-bold text-[#68A2FF] font-display">
                                {m.value}
                              </div>
                              <div className="text-xs font-semibold text-white mt-0.5">
                                {m.label}
                              </div>
                              {m.note && (
                                <div className="text-[11px] text-[#8E9FBE] mt-0.5">{m.note}</div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {activeSlide.bullets && activeSlide.bullets.length > 0 && (
                        <ul className="space-y-2 text-xs sm:text-sm text-[#DCE6F7] list-disc pl-5">
                          {activeSlide.bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="pt-5 mt-5 border-t border-[#1A2644] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={activeSlideIdx === 0}
                        onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                        className="min-h-[34px] px-3 rounded-lg border border-[#243459] text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <div className="flex items-center gap-1.5 overflow-x-auto">
                        {deck.slides.map((s, idx) => (
                          <button
                            key={s.slideNumber}
                            type="button"
                            onClick={() => setActiveSlideIdx(idx)}
                            className={`w-2.5 h-2.5 rounded-full transition-colors ${
                              idx === activeSlideIdx ? 'bg-[#2E7BFF]' : 'bg-[#25355B]'
                            }`}
                            aria-label={`Slide ${idx + 1}`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={activeSlideIdx >= deck.slides.length - 1}
                        onClick={() =>
                          setActiveSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1))
                        }
                        className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {activeSlide.speakerNotes && (
                    <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0D152B] p-3 text-xs text-slate-600 dark:text-[#A5B4CF]">
                      <strong className="text-slate-900 dark:text-white">Speaker Notes:</strong>{' '}
                      {activeSlide.speakerNotes}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 5: REPORTS ===================== */}
          {tab === 'reports' && (
            <div className="space-y-4">
              {renderQuotaBar('report')}

              <form onSubmit={handleGenerateReport} className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {REPORT_TYPES.map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setReportType(rt.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        reportType === rt.id
                          ? 'bg-[#2E7BFF] text-white'
                          : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                      }`}
                    >
                      {rt.label}
                    </button>
                  ))}
                  <label className="ml-auto inline-flex items-center gap-2 text-xs text-slate-600 dark:text-[#A5B4CF] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reportWebSearch}
                      onChange={(e) => setReportWebSearch(e.target.checked)}
                    />
                    <span>Live Google Search Grounding</span>
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={reportTopic}
                    onChange={(e) => setReportTopic(e.target.value)}
                    placeholder="e.g., Global Solid-State Battery Market Outlook 2026–2030"
                    className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={reportLoading || reportTopic.trim().length < 3}
                    className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {reportLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Drafting Report...</span>
                      </>
                    ) : (
                      <>
                        <FileText className="w-4 h-4" />
                        <span>Generate Report</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {report && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152B] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1C2742]">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#2E7BFF]">
                        {report.reportType} Report · {new Date(report.generatedAt).toLocaleDateString()}
                      </div>
                      <h3 className="text-base sm:text-lg font-bold font-display">{report.title}</h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handlePrintReport}
                        className="px-3 py-1.5 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print / PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlobFile(
                            new Blob([buildStandaloneReportHtml(report)], {
                              type: 'text/html;charset=utf-8',
                            }),
                            `${safeSlug(report.title, 'apexnova-report')}.html`
                          )
                        }
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>HTML</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlobFile(
                            new Blob([report.markdownBody], {
                              type: 'text/markdown;charset=utf-8',
                            }),
                            `${safeSlug(report.title, 'apexnova-report')}.md`
                          )
                        }
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Markdown</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-h-[340px] overflow-y-auto whitespace-pre-wrap text-xs sm:text-sm text-slate-700 dark:text-[#D1DCF0] leading-relaxed font-sans">
                    {report.markdownBody}
                  </div>

                  {report.sources.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 dark:border-[#1C2742] space-y-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Verified Web Sources ({report.sources.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {report.sources.map((src, i) => (
                          <a
                            key={i}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#090F1E] text-[11px] text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                          >
                            <span className="max-w-[200px] truncate">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 6: GOOGLE MAPS GROUNDING ===================== */}
          {tab === 'maps' && (
            <div className="space-y-4">
              {renderQuotaBar('maps')}

              <form onSubmit={handleMapsSearch} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={mapsQuery}
                    onChange={(e) => setMapsQuery(e.target.value)}
                    placeholder="e.g., Best specialty coffee shops and coworking spaces near Bengaluru Indiranagar"
                    className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="button"
                    onClick={handleRequestLocation}
                    disabled={locating}
                    className={`h-11 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      userCoords
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-[#1E2B4A] text-slate-700 dark:text-[#C5D2E8]'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>
                      {locating
                        ? 'Locating...'
                        : userCoords
                        ? 'Location Ready'
                        : 'Use My Location'}
                    </span>
                  </button>
                  <button
                    type="submit"
                    disabled={mapsLoading || mapsQuery.trim().length < 2}
                    className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {mapsLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MapPin className="w-4 h-4" />
                    )}
                    <span>Explore Places</span>
                  </button>
                </div>
              </form>

              {mapsResult && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#2E7BFF]">
                      Grounded with {mapsResult.groundedWith === 'google_maps' ? 'Google Maps Live Data' : 'Live Search'}
                    </div>
                    <div className="text-xs sm:text-sm text-slate-700 dark:text-[#D1DCF0] whitespace-pre-wrap leading-relaxed">
                      {mapsResult.answer}
                    </div>
                  </div>

                  {mapsResult.places.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {mapsResult.places.map((place, idx) => (
                        <a
                          key={idx}
                          href={place.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D1426] hover:border-[#2E7BFF] p-4 space-y-2 transition-colors group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <MapPin className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                              <span className="text-sm font-bold font-display truncate group-hover:text-[#2E7BFF]">
                                {place.title}
                              </span>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          </div>
                          {place.reviewSnippets.length > 0 && (
                            <p className="text-xs text-slate-600 dark:text-[#9EB0CE] line-clamp-2">
                              &ldquo;{place.reviewSnippets[0]}&rdquo;
                            </p>
                          )}
                          <div className="text-[11px] font-medium text-[#1D64E8] dark:text-[#68A2FF]">
                            Open in Google Maps →
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 7: 3D SCENES & GAMES ===================== */}
          {tab === 'studio3d' && (
            <ThreeSceneStudio
              onLaunchGameInStudio={(gamePrompt) => {
                if (onLaunchGameInStudio) {
                  onLaunchGameInStudio(gamePrompt);
                }
              }}
            />
          )}

          {/* ===================== TAB 8: BRAINSTORM ===================== */}
          {tab === 'brainstorm' && (
            <div className="space-y-5">
              <form onSubmit={handleBrainstorm} className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {BRAINSTORM_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setBsCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        bsCategory === cat
                          ? 'bg-[#2E7BFF] text-white'
                          : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={bsPrompt}
                    onChange={(e) => setBsPrompt(e.target.value)}
                    placeholder={`Describe your ${bsCategory.toLowerCase()} spark...`}
                    className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={bsLoading || bsPrompt.trim().length < 2}
                    className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {bsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    <span>Spark 4 Concepts</span>
                  </button>
                </div>
              </form>

              {bsIdeas.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {bsIdeas.map((idea, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D152B] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="font-display text-sm sm:text-base font-bold">
                          {idea.title}
                        </div>
                        <p className="text-xs font-medium text-[#1D64E8] dark:text-[#68A2FF]">
                          {idea.hook}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                          {idea.concept}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPrompt(idea.imagePrompt);
                            setVisualMode('create');
                            setTab('visual');
                            void runVisualGenerate({
                              prompt: idea.imagePrompt,
                              aspectRatio: '16:9',
                              style: 'Modern editorial vector',
                            });
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Visualize</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVideoPrompt(`${idea.title}: ${idea.hook}. ${idea.visualDirection}`);
                            setTab('video');
                          }}
                          className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>Make Video</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 8: SPREADSHEETS (.xlsx / .csv) ===================== */}
          {tab === 'spreadsheets' && (
            <div className="space-y-4">
              {renderQuotaBar('spreadsheet')}
              <form onSubmit={handleGenerateSpreadsheet} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    What spreadsheet workbook should APEXNOVA build?
                  </label>
                  <textarea
                    rows={3}
                    value={sheetTopic}
                    onChange={(e) => setSheetTopic(e.target.value)}
                    placeholder="e.g., 12-Month SaaS Startup Budget & Revenue Forecast, Personal Monthly Expense Tracker, or Gym Workout & Macro Log..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-[#8E9FBE] font-medium">Sheets:</span>
                    {[1, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSheetCount(n)}
                        className={`min-w-[36px] min-h-[34px] rounded-lg text-xs font-semibold ${
                          sheetCount === n
                            ? 'bg-[#2E7BFF] text-white'
                            : 'border border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#A5B4CF]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={sheetLoading || sheetTopic.trim().length < 3}
                    className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                  >
                    {sheetLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4" />
                    )}
                    <span>{sheetLoading ? 'Building Workbook…' : 'Generate Excel Workbook'}</span>
                  </button>
                </div>
              </form>

              {workbook && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold">{workbook.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                        {workbook.summary}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const blob = buildWorkbookXlsxBlob(workbook);
                          downloadBlobFile(blob, `${safeSlug(workbook.title, 'apexnova-workbook')}.xlsx`);
                        }}
                        className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Excel (.xlsx)</span>
                      </button>
                      {activeSheet && (
                        <button
                          type="button"
                          onClick={() => {
                            const csv = buildSheetCsvString(activeSheet);
                            downloadBlobFile(
                              new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                              `${safeSlug(activeSheet.name, 'sheet')}.csv`
                            );
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {workbook.highlights.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {workbook.highlights.map((h, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1122] px-3 py-2.5"
                        >
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                            {h.label}
                          </div>
                          <div className="text-sm font-bold text-[#2E7BFF] mt-0.5 truncate">
                            {h.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Sheet Switcher */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {workbook.sheets.map((sh, idx) => (
                      <button
                        key={sh.name + idx}
                        type="button"
                        onClick={() => setActiveSheetIdx(idx)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                          activeSheetIdx === idx
                            ? 'bg-[#2E7BFF] text-white'
                            : 'bg-white dark:bg-[#0A1122] border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF]'
                        }`}
                      >
                        {sh.name}
                      </button>
                    ))}
                  </div>

                  {activeSheet && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#080E1E]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 dark:bg-[#111B33] border-b border-slate-200 dark:border-[#1E2B4A]">
                            {activeSheet.columns.map((col, ci) => (
                              <th key={ci} className="px-3 py-2 font-bold whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activeSheet.rows.map((row, ri) => (
                            <tr
                              key={ri}
                              className="border-b border-slate-100 dark:border-[#14203C] last:border-0 hover:bg-slate-50 dark:hover:bg-[#0E1830]"
                            >
                              {row.map((cell, ci) => (
                                <td key={ci} className="px-3 py-2 whitespace-nowrap tabular-nums">
                                  {String(cell)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 9: DOCUMENTS (.doc / .html / .md / PDF) ===================== */}
          {tab === 'documents' && (
            <div className="space-y-4">
              {renderQuotaBar('document')}
              <form onSubmit={handleGenerateDocument} className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                  {(
                    [
                      { id: 'proposal', label: 'Proposal' },
                      { id: 'resume', label: 'Resume / CV' },
                      { id: 'business_plan', label: 'Business Plan' },
                      { id: 'study_guide', label: 'Study Guide' },
                      { id: 'spec', label: 'Product Spec' },
                      { id: 'letter', label: 'Formal Letter' },
                    ] as const
                  ).map((dt) => (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => setDocType(dt.id)}
                      className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold transition-colors ${
                        docType === dt.id
                          ? 'bg-[#2E7BFF] text-white'
                          : 'border border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#A5B4CF]'
                      }`}
                    >
                      {dt.label}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Describe the document you want APEXNOVA to write
                  </label>
                  <textarea
                    rows={3}
                    value={docTopic}
                    onChange={(e) => setDocTopic(e.target.value)}
                    placeholder="e.g., Client web development proposal for an e-commerce store with timeline and pricing, or Full-Stack Engineer Resume..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={docTone}
                    onChange={(e) => setDocTone(e.target.value)}
                    placeholder="Tone (e.g., Executive, Friendly, Academic)"
                    className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={docLoading || docTopic.trim().length < 3}
                    className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {docLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                    <span>{docLoading ? 'Drafting Document…' : 'Generate Document'}</span>
                  </button>
                </div>
              </form>

              {richDoc && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D152B] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-[#1C2742] pb-4">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#2E7BFF]">
                        {richDoc.docType.replace('_', ' ')} · {richDoc.generatedAt}
                      </div>
                      <h3 className="font-display text-lg font-bold mt-0.5">{richDoc.title}</h3>
                      {richDoc.subtitle && (
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                          {richDoc.subtitle}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const html = buildStandaloneDocumentHtml(richDoc);
                          downloadBlobFile(
                            new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' }),
                            `${safeSlug(richDoc.title, 'apexnova-document')}.doc`
                          );
                        }}
                        className="min-h-[36px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Word (.doc)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const html = buildStandaloneDocumentHtml(richDoc);
                          downloadBlobFile(
                            new Blob([html], { type: 'text/html;charset=utf-8' }),
                            `${safeSlug(richDoc.title, 'apexnova-document')}.html`
                          );
                        }}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>HTML</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadBlobFile(
                            new Blob([richDoc.markdown], { type: 'text/markdown;charset=utf-8' }),
                            `${safeSlug(richDoc.title, 'apexnova-document')}.md`
                          );
                        }}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>MD</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintRichDoc}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print / PDF</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4 text-sm leading-relaxed">
                    {richDoc.sections.map((sec, idx) => (
                      <div key={idx} className="space-y-2">
                        <h4 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                          {sec.heading}
                        </h4>
                        {sec.paragraphs.map((p, pi) => (
                          <p key={pi} className="text-slate-700 dark:text-[#C5D2E8] text-xs sm:text-sm">
                            {p}
                          </p>
                        ))}
                        {sec.bullets.length > 0 && (
                          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700 dark:text-[#C5D2E8]">
                            {sec.bullets.map((b, bi) => (
                              <li key={bi}>{b}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

