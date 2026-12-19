import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Film,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  fetchMediaCapabilities,
  pollRealVideoJobStatus,
  requestRealImageGeneration,
  requestRealVideoGeneration,
  requestVideoProductionPlan,
  type GeneratedImageItem,
  type ImageAspectRatio,
  type ImageProviderId,
  type ImageQualityTier,
  type ImageStylePreset,
  type MediaCapabilities,
  type VideoAspectRatio,
  type VideoJobState,
  type VideoProductionPlan,
  type VideoResolution,
} from '../lib/mediaApiClient';
import {
  generateVectorVisual,
  requestVideoStoryboard,
  type VideoStoryboard,
} from '../lib/aiClient';
import {
  createUnlockedAudioContext,
  drawCinemaFrame,
  prepareCinemaAssets,
  renderStoryboardToWebm,
  startCinemaSoundtrackStream,
  type CinemaVideoStyle,
  type CinemaVisualMode,
  type PreparedCinemaAssets,
} from '../lib/mediaRenderers';
import { getActivePersonalKey } from '../lib/byokGeminiClient';
import { getActivePersonalOpenAIKey } from '../lib/byokOpenaiClient';

interface MediaCreationStudioModalProps {
  open: boolean;
  initialTab?: 'image' | 'video';
  initialPrompt?: string;
  authToken?: string | null;
  onClose: () => void;
  onOpenApiKeySettings?: () => void;
  onInsertPromptIntoChat?: (text: string) => void;
  onNotify?: (msg: string) => void;
  onOpenAdvancedCreateTool?: (tab: 'visual' | 'video') => void;
}

interface FreeVisualItem {
  id: string;
  prompt: string;
  title: string;
  description: string;
  svg: string;
  aspectRatio: '16:9' | '1:1' | '4:3' | '3:4';
  style: string;
  realPhotoUrl?: string;
  realPhotoCredit?: string;
  createdAt: number;
}

const IMAGE_HISTORY_KEY = 'apexnova_real_image_history_v1';

const FREE_IMAGE_STYLES = [
  'Cinematic neon poster illustration',
  'Modern editorial vector',
  'Isometric sci-fi concept',
  'Minimalist geometric brand artwork',
  'Technical architecture diagram',
  'Scientific infographic',
];

const FLOW_CINEMA_STYLES: Array<{ id: CinemaVideoStyle; label: string }> = [
  { id: 'blockbuster', label: 'Blockbuster Cinema' },
  { id: 'cyberpunk', label: 'Cyberpunk Neon' },
  { id: 'documentary', label: 'Documentary Film' },
  { id: 'anime', label: 'Anime Motion' },
  { id: 'luxury', label: 'Minimal Luxury' },
  { id: 'viral_reel', label: 'Viral Reel Motion' },
];

function loadSavedImageHistory(): GeneratedImageItem[] {
  try {
    const raw = localStorage.getItem(IMAGE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 6);
  } catch {
    return [];
  }
}

function saveImageHistory(items: GeneratedImageItem[]): void {
  try {
    localStorage.setItem(IMAGE_HISTORY_KEY, JSON.stringify(items.slice(0, 4)));
  } catch {
    // Ignore quota overflow silently; session state still preserves full history
  }
}

function safeSlug(input: string, fallback: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || fallback
  );
}

export const MediaCreationStudioModal: React.FC<MediaCreationStudioModalProps> = ({
  open,
  initialTab = 'image',
  initialPrompt = '',
  authToken = null,
  onClose,
  onOpenApiKeySettings,
  onNotify,
  onOpenAdvancedCreateTool,
}) => {
  const hasPersonalGeminiKey = Boolean(getActivePersonalKey());
  const hasPersonalOpenaiKey = Boolean(getActivePersonalOpenAIKey());

  const [activeTab, setActiveTab] = useState<'image' | 'video'>(initialTab);
  const [imageEngineMode, setImageEngineMode] = useState<'free' | 'paid'>(
    hasPersonalGeminiKey || hasPersonalOpenaiKey ? 'paid' : 'free'
  );
  const [videoEngineMode, setVideoEngineMode] = useState<'flow_free' | 'paid_mp4'>(
    hasPersonalGeminiKey ? 'paid_mp4' : 'flow_free'
  );

  const [capabilities, setCapabilities] = useState<MediaCapabilities | null>(null);
  const [capLoading, setCapLoading] = useState(false);
  const [capError, setCapError] = useState<string | null>(null);

  // ---------------- FREE INSTANT IMAGE STATE ----------------
  const [imagePrompt, setImagePrompt] = useState(initialPrompt);
  const [freeImageStyle, setFreeImageStyle] = useState(FREE_IMAGE_STYLES[0]);
  const [freeImageRatio, setFreeImageRatio] = useState<'16:9' | '1:1' | '4:3' | '3:4'>('16:9');
  const [freeImageLoading, setFreeImageLoading] = useState(false);
  const [freeImageError, setFreeImageError] = useState<string | null>(null);
  const [selectedFreeImage, setSelectedFreeImage] = useState<FreeVisualItem | null>(null);
  const [freeImageHistory, setFreeImageHistory] = useState<FreeVisualItem[]>([]);
  const [freeDisplayMode, setFreeDisplayMode] = useState<'art' | 'photo'>('art');
  const [freePhotoFailed, setFreePhotoFailed] = useState(false);
  const [freeSvgBlobUrl, setFreeSvgBlobUrl] = useState<string | null>(null);
  const [freeLightboxOpen, setFreeLightboxOpen] = useState(false);

  // ---------------- PAID PHOTOREALISTIC IMAGE STATE ----------------
  const [imageProvider, setImageProvider] = useState<ImageProviderId>('gemini');
  const [imageQuality, setImageQuality] = useState<ImageQualityTier>('standard');
  const [imageRatio, setImageRatio] = useState<ImageAspectRatio>('1:1');
  const [imageStyle, setImageStyle] = useState<ImageStylePreset>('auto');
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState<{
    message: string;
    requiresPaidKey?: boolean;
    setupHint?: string;
  } | null>(null);
  const [imageHistory, setImageHistory] = useState<GeneratedImageItem[]>(() =>
    loadSavedImageHistory()
  );
  const [selectedImage, setSelectedImage] = useState<GeneratedImageItem | null>(null);
  const refFileInputRef = useRef<HTMLInputElement>(null);

  // ---------------- APEXNOVA FLOW (FREE VIDEO) STATE ----------------
  const [videoPrompt, setVideoPrompt] = useState(initialPrompt);
  const [flowStyle, setFlowStyle] = useState<CinemaVideoStyle>('blockbuster');
  const [flowVisualMode, setFlowVisualMode] = useState<CinemaVisualMode>('hybrid');
  const [flowRatio, setFlowRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [flowDurationSec, setFlowDurationSec] = useState<number>(8);
  const [flowIncludeAudio, setFlowIncludeAudio] = useState<boolean>(true);
  const [flowLetterbox, setFlowLetterbox] = useState<boolean>(true);
  const [flowSourceFrame, setFlowSourceFrame] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [flowLoading, setFlowLoading] = useState(false);
  const [flowStageLabel, setFlowStageLabel] = useState('');
  const [flowError, setFlowError] = useState<string | null>(null);
  const [flowStoryboard, setFlowStoryboard] = useState<VideoStoryboard | null>(null);
  const [flowAssets, setFlowAssets] = useState<PreparedCinemaAssets | null>(null);
  const [flowPlaying, setFlowPlaying] = useState(false);
  const [flowMuted, setFlowMuted] = useState(false);
  const [flowTimeSec, setFlowTimeSec] = useState(0);
  const [flowExporting, setFlowExporting] = useState(false);
  const [flowExportPct, setFlowExportPct] = useState(0);
  const [flowExportedBlob, setFlowExportedBlob] = useState<Blob | null>(null);

  const flowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const flowPlayerBoxRef = useRef<HTMLDivElement | null>(null);
  const flowAudioCtxRef = useRef<AudioContext | null>(null);
  const flowAudioStopRef = useRef<(() => void) | null>(null);
  const flowTimeRef = useRef<number>(0);
  const flowRafRef = useRef<number | null>(null);
  const flowFrameInputRef = useRef<HTMLInputElement>(null);

  // ---------------- PAID NATIVE MP4 VIDEO STATE ----------------
  const [videoRatio, setVideoRatio] = useState<VideoAspectRatio>('16:9');
  const [videoDuration, setVideoDuration] = useState<string>('6s');
  const [videoResolution, setVideoResolution] = useState<VideoResolution>('720p');
  const [videoPlanLoading, setVideoPlanLoading] = useState(false);
  const [videoPlanError, setVideoPlanError] = useState<string | null>(null);
  const [videoPlan, setVideoPlan] = useState<VideoProductionPlan | null>(null);
  const [videoStartFrame, setVideoStartFrame] = useState<string | null>(null);
  const [videoCostConfirmed, setVideoCostConfirmed] = useState(false);
  const [videoSubmitting, setVideoSubmitting] = useState(false);
  const [videoError, setVideoError] = useState<{
    message: string;
    requiresPaidKey?: boolean;
    setupHint?: string;
  } | null>(null);
  const [activeVideoJob, setActiveVideoJob] = useState<VideoJobState | null>(null);
  const [videoHistory, setVideoHistory] = useState<VideoJobState[]>([]);
  const videoFrameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    if (initialPrompt.trim()) {
      if (initialTab === 'video') {
        setVideoPrompt(initialPrompt.trim());
      } else {
        setImagePrompt(initialPrompt.trim());
      }
    }
  }, [open, initialTab, initialPrompt]);

  // Keep SVG object URL clean for Free Image Studio
  useEffect(() => {
    if (!selectedFreeImage?.svg) {
      setFreeSvgBlobUrl(null);
      return;
    }
    const blob = new Blob([selectedFreeImage.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setFreeSvgBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFreeImage?.svg]);

  // Cleanup prepared Flow cinema assets
  useEffect(() => {
    return () => {
      flowAssets?.cleanup();
    };
  }, [flowAssets]);

  // Stop Flow playback when modal closes or switches tab/engine
  useEffect(() => {
    if (!open || activeTab !== 'video' || videoEngineMode !== 'flow_free') {
      setFlowPlaying(false);
      flowAudioStopRef.current?.();
      flowAudioStopRef.current = null;
    }
  }, [open, activeTab, videoEngineMode]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (freeLightboxOpen) {
          setFreeLightboxOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, freeLightboxOpen, onClose]);

  // Fetch live server capabilities on open
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCapLoading(true);
    setCapError(null);
    fetchMediaCapabilities()
      .then((data) => {
        if (!cancelled) setCapabilities(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setCapError(err instanceof Error ? err.message : 'Unable to check provider status.');
        }
      })
      .finally(() => {
        if (!cancelled) setCapLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Drive live 60fps ApexNova Flow Cinema Canvas Player
  useEffect(() => {
    if (!open || activeTab !== 'video' || videoEngineMode !== 'flow_free') return;
    if (!flowAssets || !flowStoryboard || !flowCanvasRef.current) return;

    const canvas = flowCanvasRef.current;
    canvas.width = flowAssets.dims.w;
    canvas.height = flowAssets.dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const effectiveLetterbox = flowLetterbox && flowStoryboard.aspectRatio === '16:9';

    if (!flowPlaying) {
      flowAudioStopRef.current?.();
      flowAudioStopRef.current = null;
      drawCinemaFrame(ctx, flowAssets, flowStoryboard, flowTimeRef.current, {
        style: flowStyle,
        letterbox: effectiveLetterbox,
      });
      return;
    }

    flowAudioStopRef.current?.();
    flowAudioStopRef.current = null;
    if (flowIncludeAudio && !flowMuted) {
      if (!flowAudioCtxRef.current || flowAudioCtxRef.current.state === 'closed') {
        flowAudioCtxRef.current = createUnlockedAudioContext();
      } else if (flowAudioCtxRef.current.state === 'suspended') {
        void flowAudioCtxRef.current.resume().catch(() => {});
      }
      const handle = startCinemaSoundtrackStream({
        totalSec: flowAssets.totalSec,
        sceneStartTimes: flowAssets.sceneStartTimes,
        style: flowStyle,
        audioCtx: flowAudioCtxRef.current,
        connectToSpeakers: true,
        startOffsetSec: flowTimeRef.current,
      });
      flowAudioStopRef.current = handle.cleanup;
    }

    let lastWallMs = performance.now();
    let frameTick = Math.round(flowTimeRef.current * 30);
    let lastUiSyncMs = 0;

    const tick = (nowMs: number) => {
      const dt = Math.min(0.1, Math.max(0, (nowMs - lastWallMs) / 1000));
      lastWallMs = nowMs;

      let nextT = flowTimeRef.current + dt;
      if (nextT >= flowAssets.totalSec) {
        nextT = 0;
        flowTimeRef.current = 0;
        if (flowIncludeAudio && !flowMuted) {
          flowAudioStopRef.current?.();
          const handle = startCinemaSoundtrackStream({
            totalSec: flowAssets.totalSec,
            sceneStartTimes: flowAssets.sceneStartTimes,
            style: flowStyle,
            audioCtx: flowAudioCtxRef.current,
            connectToSpeakers: true,
            startOffsetSec: 0,
          });
          flowAudioStopRef.current = handle.cleanup;
        }
      } else {
        flowTimeRef.current = nextT;
      }

      drawCinemaFrame(ctx, flowAssets, flowStoryboard, nextT, {
        style: flowStyle,
        letterbox: effectiveLetterbox,
        frameTick: frameTick++,
      });

      if (nowMs - lastUiSyncMs > 70) {
        lastUiSyncMs = nowMs;
        setFlowTimeSec(nextT);
      }

      flowRafRef.current = window.requestAnimationFrame(tick);
    };

    flowRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (flowRafRef.current !== null) {
        window.cancelAnimationFrame(flowRafRef.current);
        flowRafRef.current = null;
      }
      flowAudioStopRef.current?.();
      flowAudioStopRef.current = null;
    };
  }, [
    open,
    activeTab,
    videoEngineMode,
    flowAssets,
    flowStoryboard,
    flowPlaying,
    flowStyle,
    flowLetterbox,
    flowIncludeAudio,
    flowMuted,
  ]);

  // Poll active paid MP4 video job with honest provider status
  useEffect(() => {
    if (!open || !activeVideoJob) return;
    if (activeVideoJob.status === 'completed' || activeVideoJob.status === 'failed') return;

    let cancelled = false;
    const interval = window.setInterval(async () => {
      const res = await pollRealVideoJobStatus(activeVideoJob.jobId, authToken);
      if (cancelled) return;
      if (!res.ok) {
        setVideoError({
          message: res.error,
          requiresPaidKey: res.requiresPaidKey,
          setupHint: res.setupHint,
        });
        setActiveVideoJob((prev) =>
          prev ? { ...prev, status: 'failed', error: res.error } : null
        );
        return;
      }
      setActiveVideoJob(res.job);
      if (res.job.status === 'completed') {
        setVideoHistory((prev) =>
          [res.job, ...prev.filter((j) => j.jobId !== res.job.jobId)].slice(0, 6)
        );
        onNotify?.('AI video finished rendering and is ready to play.');
      } else if (res.job.status === 'failed') {
        setVideoError({
          message: res.job.error || 'Video generation failed on the provider.',
        });
      }
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [open, activeVideoJob, authToken, onNotify]);

  const activeImageProviderStatus = useMemo(() => {
    if (imageProvider === 'openai') {
      return {
        ready: hasPersonalOpenaiKey || Boolean(capabilities?.image.openaiAvailable),
        keyLabel: hasPersonalOpenaiKey
          ? 'Your Personal OpenAI Key Active'
          : capabilities?.image.openaiAvailable
            ? 'Server OpenAI Ready'
            : 'Enter Your Paid OpenAI Key',
      };
    }
    return {
      ready: hasPersonalGeminiKey,
      keyLabel: hasPersonalGeminiKey
        ? 'Your Personal Google AI Studio Key Active'
        : 'Enter Your Paid Google AI Studio API Key for Photorealistic Mode',
    };
  }, [imageProvider, hasPersonalGeminiKey, hasPersonalOpenaiKey, capabilities]);

  const activeFlowSceneIndex = useMemo(() => {
    if (!flowAssets || !flowStoryboard) return 0;
    let idx = 0;
    for (let i = 0; i < flowAssets.sceneStartTimes.length; i++) {
      if (flowTimeSec >= flowAssets.sceneStartTimes[i] - 0.05) {
        idx = i;
      }
    }
    return idx;
  }, [flowAssets, flowStoryboard, flowTimeSec]);

  const readImageFileToDataUrl = (file: File, onLoaded: (url: string, base64: string, mimeType: string) => void) => {
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      onNotify?.('Please choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      onNotify?.('Reference image must be under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        const comma = dataUrl.indexOf(',');
        const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
        onLoaded(dataUrl, base64, file.type || 'image/png');
      }
    };
    reader.readAsDataURL(file);
  };

  const triggerDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // ---------------- HANDLERS: FREE INSTANT IMAGE ----------------
  const runFreeImageGenerate = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? imagePrompt).trim();
    if (trimmed.length < 3) {
      setFreeImageError('Describe the image you want to create (at least 3 characters).');
      return;
    }
    setFreeImageLoading(true);
    setFreeImageError(null);
    try {
      const res = await generateVectorVisual({
        prompt: trimmed,
        aspectRatio: freeImageRatio,
        style: freeImageStyle,
      });
      const item: FreeVisualItem = {
        id: `free_img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        prompt: trimmed,
        title: res.title,
        description: res.description,
        svg: res.svg,
        aspectRatio: res.aspectRatio || freeImageRatio,
        style: freeImageStyle,
        realPhotoUrl: res.realPhotoUrl,
        realPhotoCredit: res.realPhotoCredit,
        createdAt: Date.now(),
      };
      setSelectedFreeImage(item);
      setFreePhotoFailed(false);
      const prefersArt =
        /\b(draw|sketch|illustrat|anime|cartoon|logo|icon|poster|banner|cyberpunk|neon|dragon|alien|fantasy|futuristic|sci-fi|3d|pixel|minimalist|vector|art|painting|watercolor)\b/i.test(
          trimmed
        );
      setFreeDisplayMode(res.realPhotoUrl && !prefersArt ? 'photo' : 'art');
      setFreeImageHistory((prev) => [item, ...prev].slice(0, 8));
      onNotify?.('Free image generated! Download as HD PNG or SVG below.');
    } catch (err) {
      setFreeImageError(
        err instanceof Error ? err.message : 'Could not generate free visual right now.'
      );
    } finally {
      setFreeImageLoading(false);
    }
  };

  const handleDownloadFreePng = () => {
    if (!selectedFreeImage) return;
    const usePhoto = Boolean(
      selectedFreeImage.realPhotoUrl && !freePhotoFailed && freeDisplayMode === 'photo'
    );
    const svgBlob = usePhoto
      ? null
      : new Blob([selectedFreeImage.svg], { type: 'image/svg+xml;charset=utf-8' });
    const srcUrl = usePhoto ? selectedFreeImage.realPhotoUrl! : URL.createObjectURL(svgBlob!);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const dims = usePhoto
        ? { w: img.naturalWidth || 1280, h: img.naturalHeight || 720 }
        : selectedFreeImage.aspectRatio === '16:9'
          ? { w: 1920, h: 1080 }
          : selectedFreeImage.aspectRatio === '4:3'
            ? { w: 1600, h: 1200 }
            : selectedFreeImage.aspectRatio === '3:4'
              ? { w: 1200, h: 1600 }
              : { w: 1440, h: 1440 };
      const canvas = document.createElement('canvas');
      canvas.width = dims.w;
      canvas.height = dims.h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, dims.w, dims.h);
        triggerDownload(
          canvas.toDataURL('image/png'),
          `${safeSlug(selectedFreeImage.title, 'apexnova-image')}.png`
        );
        onNotify?.('HD PNG downloaded.');
      }
      if (!usePhoto) URL.revokeObjectURL(srcUrl);
    };
    img.onerror = () => {
      if (!usePhoto) URL.revokeObjectURL(srcUrl);
      onNotify?.('Download SVG instead if cross-origin photo export is blocked.');
    };
    img.src = srcUrl;
  };

  const handleDownloadFreeSvg = () => {
    if (!selectedFreeImage) return;
    const blob = new Blob([selectedFreeImage.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `${safeSlug(selectedFreeImage.title, 'apexnova-art')}.svg`);
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  };

  // ---------------- HANDLERS: PAID PHOTOREALISTIC IMAGE ----------------
  const handleGeneratePaidImage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = imagePrompt.trim();
    if (trimmed.length < 3) {
      setImageError({ message: 'Describe the image you want to create (at least 3 characters).' });
      return;
    }
    setImageLoading(true);
    setImageError(null);

    const res = await requestRealImageGeneration({
      prompt: trimmed,
      provider: imageProvider,
      quality: imageQuality,
      aspectRatio: imageRatio,
      style: imageStyle,
      sourceImageDataUrl: imageProvider === 'gemini' ? referenceImageUrl || undefined : undefined,
      authToken,
    });

    setImageLoading(false);

    if (!res.ok) {
      setImageError({
        message: res.error,
        requiresPaidKey: res.requiresPaidKey,
        setupHint: res.setupHint,
      });
      return;
    }

    setSelectedImage(res.item);
    setImageHistory((prev) => {
      const next = [res.item, ...prev].slice(0, 8);
      saveImageHistory(next);
      return next;
    });
    onNotify?.('Photorealistic AI image generated.');
  };

  // ---------------- HANDLERS: APEXNOVA FLOW (FREE VIDEO) ----------------
  const runFlowFreeVideo = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? videoPrompt).trim();
    if (trimmed.length < 3 || flowLoading || flowExporting) {
      if (trimmed.length < 3) {
        setFlowError('Describe the video scene you want to direct (at least 3 characters).');
      }
      return;
    }

    if (!flowAudioCtxRef.current || flowAudioCtxRef.current.state === 'closed') {
      flowAudioCtxRef.current = createUnlockedAudioContext();
    } else if (flowAudioCtxRef.current.state === 'suspended') {
      void flowAudioCtxRef.current.resume().catch(() => {});
    }

    setFlowError(null);
    setFlowPlaying(false);
    flowAudioStopRef.current?.();
    flowAudioStopRef.current = null;
    setFlowExportedBlob(null);
    setFlowLoading(true);
    setFlowStageLabel('Directing multi-scene Flow storyboard & camera shots...');

    try {
      const sb = await requestVideoStoryboard({
        prompt: `[Cinema Style: ${flowStyle.replace('_', ' ')}] ${trimmed}`,
        aspectRatio: flowRatio,
        durationSec: flowDurationSec,
        visualMode: flowVisualMode,
        imageBase64: flowSourceFrame?.base64,
        imageMimeType: flowSourceFrame?.mimeType,
      });

      setFlowStageLabel('Loading high-resolution scene photography & AI artwork...');
      const prepared = await prepareCinemaAssets({
        storyboard: sb,
        sourceImageUrl: flowSourceFrame?.dataUrl || null,
        visualMode: flowVisualMode,
      });

      flowTimeRef.current = 0;
      setFlowTimeSec(0);
      setFlowStoryboard(sb);
      setFlowAssets(prepared);
      setFlowMuted(!flowIncludeAudio);
      setFlowPlaying(true);
      onNotify?.('ApexNova Flow video is ready — playing with live soundtrack!');
    } catch (err) {
      setFlowError(
        err instanceof Error ? err.message : 'ApexNova Flow video creation failed.'
      );
    } finally {
      setFlowLoading(false);
      setFlowStageLabel('');
    }
  };

  const handleSeekFlow = (targetSec: number) => {
    if (!flowAssets || !flowStoryboard) return;
    const clamped = Math.max(0, Math.min(flowAssets.totalSec, targetSec));
    flowTimeRef.current = clamped;
    setFlowTimeSec(clamped);

    if (flowPlaying && flowIncludeAudio && !flowMuted) {
      flowAudioStopRef.current?.();
      const handle = startCinemaSoundtrackStream({
        totalSec: flowAssets.totalSec,
        sceneStartTimes: flowAssets.sceneStartTimes,
        style: flowStyle,
        audioCtx: flowAudioCtxRef.current,
        connectToSpeakers: true,
        startOffsetSec: clamped,
      });
      flowAudioStopRef.current = handle.cleanup;
    } else if (flowCanvasRef.current) {
      const ctx = flowCanvasRef.current.getContext('2d');
      if (ctx) {
        drawCinemaFrame(ctx, flowAssets, flowStoryboard, clamped, {
          style: flowStyle,
          letterbox: flowLetterbox && flowStoryboard.aspectRatio === '16:9',
        });
      }
    }
  };

  const handleExportFlowWebm = async () => {
    if (!flowStoryboard || !flowAssets || flowExporting) return;
    if (flowExportedBlob) {
      const url = URL.createObjectURL(flowExportedBlob);
      triggerDownload(url, `${safeSlug(flowStoryboard.title, 'apexnova-flow')}.webm`);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      return;
    }

    if (!flowAudioCtxRef.current || flowAudioCtxRef.current.state === 'closed') {
      flowAudioCtxRef.current = createUnlockedAudioContext();
    } else if (flowAudioCtxRef.current.state === 'suspended') {
      void flowAudioCtxRef.current.resume().catch(() => {});
    }

    setFlowError(null);
    setFlowPlaying(false);
    flowAudioStopRef.current?.();
    flowAudioStopRef.current = null;
    setFlowExporting(true);
    setFlowExportPct(4);

    try {
      const exportCanvas = document.createElement('canvas');
      const rendered = await renderStoryboardToWebm({
        storyboard: flowStoryboard,
        sourceImageUrl: flowSourceFrame?.dataUrl || null,
        visualMode: flowVisualMode,
        preparedAssets: flowAssets,
        unlockedAudioCtx: flowAudioCtxRef.current,
        canvas: exportCanvas,
        style: flowStyle,
        includeAudio: flowIncludeAudio,
        letterbox: flowLetterbox && flowStoryboard.aspectRatio === '16:9',
        onProgress: (pct) => setFlowExportPct(pct),
      });

      setFlowExportedBlob(rendered.blob);
      triggerDownload(rendered.url, `${safeSlug(flowStoryboard.title, 'apexnova-flow')}.webm`);
      window.setTimeout(() => URL.revokeObjectURL(rendered.url), 10_000);
      onNotify?.('HD Flow video (.webm) exported and downloaded!');
    } catch (err) {
      setFlowError(
        err instanceof Error
          ? err.message
          : 'WebM export is unsupported in this browser — play directly above.'
      );
    } finally {
      setFlowExporting(false);
    }
  };

  const handleFlowFullscreen = () => {
    const el = flowPlayerBoxRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  // ---------------- HANDLERS: PAID NATIVE MP4 VIDEO ----------------
  const handleStartPaidVideo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = videoPrompt.trim();
    if (trimmed.length < 4) {
      setVideoError({ message: 'Describe the video scene (at least 4 characters).' });
      return;
    }
    if (!videoCostConfirmed) {
      setVideoError({
        message: 'Please confirm provider API billing/usage consent before submitting a native MP4 job.',
      });
      return;
    }

    setVideoSubmitting(true);
    setVideoError(null);

    const res = await requestRealVideoGeneration({
      prompt: trimmed,
      aspectRatio: videoRatio,
      duration: videoDuration,
      resolution: videoResolution,
      confirmProviderCost: true,
      startFrameDataUrl: videoStartFrame || undefined,
      authToken,
    });

    setVideoSubmitting(false);

    if (!res.ok) {
      setVideoError({
        message: res.error,
        requiresPaidKey: res.requiresPaidKey,
        setupHint: res.setupHint,
      });
      return;
    }

    setActiveVideoJob(res.job);
    if (res.job.status === 'completed') {
      setVideoHistory((prev) => [res.job, ...prev].slice(0, 6));
      onNotify?.('Native MP4 video generated and ready to watch.');
    } else {
      onNotify?.('Native MP4 video job submitted to Google Gemini Omni Flash.');
    }
  };

  const handleGenerateVideoPlan = async () => {
    const trimmed = videoPrompt.trim();
    if (trimmed.length < 4) {
      setVideoPlanError('Describe your video idea (at least 4 characters) to build a scene plan.');
      return;
    }
    setVideoPlanLoading(true);
    setVideoPlanError(null);
    const res = await requestVideoProductionPlan({
      prompt: trimmed,
      aspectRatio: videoRatio,
      sceneCount: 4,
      visualStyle: flowStyle,
      authToken,
    });
    setVideoPlanLoading(false);
    if (!res.ok) {
      setVideoPlanError(res.error);
      return;
    }
    setVideoPlan(res.plan);
    onNotify?.(`Structured ${res.plan.scenes.length}-scene production plan ready.`);
  };

  if (!open) return null;

  const freeShowPhoto = Boolean(
    selectedFreeImage?.realPhotoUrl && !freePhotoFailed && freeDisplayMode === 'photo'
  );
  const freeActiveSrc = freeShowPhoto ? selectedFreeImage?.realPhotoUrl || '' : freeSvgBlobUrl || '';
  const freeAspectClass =
    selectedFreeImage?.aspectRatio === '1:1'
      ? 'aspect-square max-w-md'
      : selectedFreeImage?.aspectRatio === '3:4'
        ? 'aspect-[3/4] max-w-sm'
        : selectedFreeImage?.aspectRatio === '4:3'
          ? 'aspect-[4/3]'
          : 'aspect-video';

  const flowAspectClass =
    flowStoryboard?.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-w-[300px]'
      : flowStoryboard?.aspectRatio === '1:1'
        ? 'aspect-square max-w-md'
        : 'aspect-video';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-studio-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-4xl max-h-[94dvh] sm:max-h-[91dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#0B1224] border border-slate-200 dark:border-[#1E2C4D] shadow-2xl overflow-hidden text-slate-900 dark:text-[#ECF2FC]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-[#1B2744] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2E7BFF] to-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-sm">
              {activeTab === 'image' ? (
                <ImageIcon className="w-5 h-5" />
              ) : (
                <Film className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="media-studio-title" className="text-sm sm:text-base font-bold truncate">
                ApexNova Flow &amp; AI Media Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                Free Instant Images &amp; Flow Cinema Videos · Add your Paid API Key for Photorealistic &amp; Native MP4
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenAdvancedCreateTool && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdvancedCreateTool(activeTab === 'video' ? 'video' : 'visual');
                }}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2C4D] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>{activeTab === 'video' ? 'Cinema Reel Storyboard' : 'Photo Filter & SVG Editor'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#15203A]"
              aria-label="Close AI Media Studio"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Modality Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-200/80 dark:border-[#1B2744] shrink-0">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#111B33]">
            <button
              type="button"
              onClick={() => setActiveTab('image')}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                activeTab === 'image'
                  ? 'bg-white dark:bg-[#1D2D52] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#96A7C6] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>Generate Image</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('video')}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                activeTab === 'video'
                  ? 'bg-white dark:bg-[#1D2D52] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#96A7C6] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Film className="w-4 h-4 shrink-0" />
              <span>ApexNova Flow Video</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto apex-scroll p-4 space-y-4">
          {capLoading && !capabilities && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking connected media engines...</span>
            </div>
          )}
          {capError && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              {capError}
            </div>
          )}

          {/* ===================== IMAGE TAB ===================== */}
          {activeTab === 'image' ? (
            <div className="space-y-4">
              {/* Free vs Paid Engine Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setImageEngineMode('free')}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    imageEngineMode === 'free'
                      ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-[#1E2C4D] hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                      Free Instant Studio
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      No Paid Key Needed
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#96A7C6] mt-1 leading-relaxed">
                    Works immediately for free — custom AI vector artwork + real web photo match with HD PNG &amp; SVG export.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setImageEngineMode('paid')}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    imageEngineMode === 'paid'
                      ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 ring-1 ring-[#2E7BFF]/30'
                      : 'border-slate-200 dark:border-[#1E2C4D] hover:border-[#2E7BFF]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      Pro Photorealistic AI
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Your Paid API Key
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#96A7C6] mt-1 leading-relaxed">
                    Better photorealism, 1K HD &amp; photo editing/variations using your own Paid Google AI Studio or OpenAI key.
                  </p>
                </button>
              </div>

              {imageEngineMode === 'free' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runFreeImageGenerate();
                  }}
                  className="space-y-4"
                >
                  {/* Prompt */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="free-media-image-prompt"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
                    >
                      Image Prompt (Free — Works Instantly Without Paid API Key)
                    </label>
                    <textarea
                      id="free-media-image-prompt"
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="e.g., Futuristic cyberpunk skyline at sunset with neon reflections, or Golden retriever running on a sunny beach..."
                      className="w-full rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  {/* Style & Aspect Ratio */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Visual Style
                      </label>
                      <select
                        value={freeImageStyle}
                        onChange={(e) => setFreeImageStyle(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        {FREE_IMAGE_STYLES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Aspect Ratio
                      </label>
                      <select
                        value={freeImageRatio}
                        onChange={(e) =>
                          setFreeImageRatio(e.target.value as '16:9' | '1:1' | '4:3' | '3:4')
                        }
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="16:9">16:9 Widescreen (1920×1080 PNG)</option>
                        <option value="1:1">1:1 Square (1440×1440 PNG)</option>
                        <option value="4:3">4:3 Classic (1600×1200 PNG)</option>
                        <option value="3:4">3:4 Portrait (1200×1600 PNG)</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={freeImageLoading || imagePrompt.trim().length < 3}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    {freeImageLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating Free Artwork &amp; Photo Match...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        <span>Generate Image Free (Instant)</span>
                      </>
                    )}
                  </button>

                  {freeImageError && (
                    <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                      <span>{freeImageError}</span>
                    </div>
                  )}

                  {/* Free Image Output Preview */}
                  {selectedFreeImage && (
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0E172D] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {selectedFreeImage.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                            {freeShowPhoto
                              ? `Real Photo Match · ${selectedFreeImage.realPhotoCredit || 'Verified Source'}`
                              : `ApexNova Free Studio · ${selectedFreeImage.aspectRatio}`}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {selectedFreeImage.realPhotoUrl && !freePhotoFailed && (
                            <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#080E1E] p-0.5 text-[11px] font-semibold">
                              <button
                                type="button"
                                onClick={() => setFreeDisplayMode('photo')}
                                className={`px-2.5 py-1 rounded-md ${
                                  freeDisplayMode === 'photo'
                                    ? 'bg-[#2E7BFF] text-white'
                                    : 'text-slate-600 dark:text-[#96A7C6]'
                                }`}
                              >
                                Photo
                              </button>
                              <button
                                type="button"
                                onClick={() => setFreeDisplayMode('art')}
                                className={`px-2.5 py-1 rounded-md ${
                                  freeDisplayMode === 'art'
                                    ? 'bg-[#2E7BFF] text-white'
                                    : 'text-slate-600 dark:text-[#96A7C6]'
                                }`}
                              >
                                AI Art
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={handleDownloadFreePng}
                            className="min-h-[36px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>HD PNG</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleDownloadFreeSvg}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-200/70 dark:hover:bg-[#172544]"
                          >
                            <span>SVG</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex justify-center">
                        <div
                          className={`relative w-full ${freeAspectClass} rounded-xl overflow-hidden bg-[#070B16] border border-slate-200 dark:border-[#24345A]`}
                        >
                          {freeActiveSrc && (
                            <img
                              src={freeActiveSrc}
                              alt={selectedFreeImage.title}
                              referrerPolicy="no-referrer"
                              onError={() => {
                                if (freeShowPhoto) {
                                  setFreePhotoFailed(true);
                                  setFreeDisplayMode('art');
                                }
                              }}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => setFreeLightboxOpen(true)}
                            aria-label="Open image fullscreen"
                            className="absolute top-2.5 right-2.5 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-black/60 text-white hover:bg-black/80"
                          >
                            <Maximize2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-[#96A7C6]">
                        {selectedFreeImage.description}
                      </p>
                    </div>
                  )}

                  {/* Free Session History */}
                  {freeImageHistory.length > 1 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                        Session Free Images ({freeImageHistory.length})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {freeImageHistory.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedFreeImage(item);
                              setFreePhotoFailed(false);
                              setFreeDisplayMode(item.realPhotoUrl ? 'photo' : 'art');
                            }}
                            className={`rounded-xl border p-2 text-left text-xs transition-all ${
                              selectedFreeImage?.id === item.id
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-slate-200 dark:border-[#1E2C4D] hover:border-[#2E7BFF]/60'
                            }`}
                          >
                            <div className="font-semibold truncate">{item.title}</div>
                            <div className="text-[10px] text-slate-500 dark:text-[#8E9FBE] truncate mt-0.5">
                              {item.aspectRatio} · {item.style}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Honest Paid API Key Upgrade Banner */}
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
                      <div className="font-bold flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Want Even Better Photorealistic AI Images &amp; Edits?</span>
                      </div>
                      <p className="opacity-90 leading-relaxed">
                        Enter your own <strong>Paid Google AI Studio API Key</strong> (or OpenAI key) for Nano Banana 2.1 HD photorealism, reference-image editing, and maximum speed across all ApexNova models.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {onOpenApiKeySettings && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenApiKeySettings();
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Enter Paid API Key</span>
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              ) : (
                /* ---------------- PRO PHOTOREALISTIC IMAGE FORM ---------------- */
                <form onSubmit={handleGeneratePaidImage} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0F182F] px-3 py-2.5">
                    <div className="flex items-center gap-2 text-xs min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          activeImageProviderStatus.ready ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="font-medium truncate">
                        {activeImageProviderStatus.keyLabel}
                      </span>
                    </div>
                    {onOpenApiKeySettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenApiKeySettings();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline shrink-0"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{hasPersonalGeminiKey ? 'Change API Key' : 'Enter Your Paid API Key'}</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="media-image-prompt"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
                    >
                      Photorealistic Image Prompt
                    </label>
                    <textarea
                      id="media-image-prompt"
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="Describe the photorealistic scene, lighting, lens, subject, and details..."
                      className="w-full rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Provider
                      </label>
                      <select
                        value={imageProvider}
                        onChange={(e) => setImageProvider(e.target.value as ImageProviderId)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="gemini">Google Gemini Image</option>
                        <option value="openai">OpenAI gpt-image-1</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Quality Model
                      </label>
                      <select
                        value={imageQuality}
                        onChange={(e) => setImageQuality(e.target.value as ImageQualityTier)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="standard">
                          {imageProvider === 'gemini' ? 'Fast (Flash Image)' : 'Standard'}
                        </option>
                        <option value="hd">
                          {imageProvider === 'gemini'
                            ? 'High Detail (Nano Banana 2.1)'
                            : 'High Quality'}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Art Direction Style
                      </label>
                      <select
                        value={imageStyle}
                        onChange={(e) => setImageStyle(e.target.value as ImageStylePreset)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="auto">Auto (Prompt Driven)</option>
                        <option value="photorealistic">Photorealistic</option>
                        <option value="digital_art">Digital Concept Art</option>
                        <option value="illustration">Editorial Illustration</option>
                        <option value="anime">Anime Key-Frame</option>
                        <option value="poster_infographic">Poster / Infographic</option>
                        <option value="diagram">Educational Diagram</option>
                        <option value="product_design">Product Design</option>
                        <option value="game_asset">Game Art Asset</option>
                        <option value="logo_concept">Logo Concept</option>
                        <option value="architecture">Architecture &amp; Interior</option>
                        <option value="character_concept">Character Concept</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Aspect Ratio
                      </label>
                      <select
                        value={imageRatio}
                        onChange={(e) => setImageRatio(e.target.value as ImageAspectRatio)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="1:1">1:1 Square</option>
                        <option value="16:9">16:9 Widescreen</option>
                        <option value="9:16">9:16 Vertical</option>
                        <option value="4:3">4:3 Classic</option>
                        <option value="3:4">3:4 Portrait</option>
                      </select>
                    </div>
                  </div>

                  {imageProvider === 'gemini' && (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#263861] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-600 dark:text-[#9AAAD0]">
                          Optional reference image for variations or edits (PNG/JPG/WebP, max 6 MB)
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            ref={refFileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) readImageFileToDataUrl(file, (url) => setReferenceImageUrl(url));
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => refFileInputRef.current?.click()}
                            className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#152240]"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{referenceImageUrl ? 'Replace Image' : 'Upload Reference'}</span>
                          </button>
                          {referenceImageUrl && (
                            <button
                              type="button"
                              onClick={() => setReferenceImageUrl(null)}
                              className="min-h-[38px] px-2.5 rounded-lg text-xs text-red-500 hover:bg-red-500/10"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                      {referenceImageUrl && (
                        <div className="mt-2.5 flex items-center gap-3">
                          <img
                            src={referenceImageUrl}
                            alt="Reference upload preview"
                            className="w-16 h-16 object-cover rounded-lg border border-slate-200 dark:border-[#263861]"
                          />
                          <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                            Your prompt will edit or generate a variation of this image.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={imageLoading || imagePrompt.trim().length < 3}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {imageLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating Photorealistic Image...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        <span>Generate Photorealistic Image</span>
                      </>
                    )}
                  </button>

                  {imageError && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5 text-xs text-amber-950 dark:text-amber-200">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                        <div className="space-y-1">
                          <p className="font-semibold">{imageError.message}</p>
                          {imageError.setupHint && (
                            <p className="opacity-90">{imageError.setupHint}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenApiKeySettings && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenApiKeySettings();
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold inline-flex items-center gap-1.5"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Enter My Paid API Key</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setImageError(null);
                            setImageEngineMode('free');
                            void runFreeImageGenerate(imagePrompt);
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Generate Instantly in Free Mode Instead</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedImage && (
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0E172D] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 dark:text-[#D9E3F5]">
                          {selectedImage.provider === 'openai' ? 'OpenAI' : 'Google Gemini'} ·{' '}
                          {selectedImage.model} ({selectedImage.aspectRatio})
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReferenceImageUrl(selectedImage.imageDataUrl);
                              setImageProvider('gemini');
                              onNotify?.('Loaded as reference image — adjust your prompt to create a variation.');
                            }}
                            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-200/70 dark:hover:bg-[#172544]"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Variation</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerDownload(
                                selectedImage.imageDataUrl,
                                `apexnova-image-${selectedImage.createdAt}.png`
                              )
                            }
                            className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                      <div className="rounded-xl overflow-hidden bg-slate-900/60 border border-slate-200 dark:border-[#24345A]">
                        <img
                          src={selectedImage.imageDataUrl}
                          alt={selectedImage.prompt}
                          className="w-full max-h-[55vh] object-contain mx-auto"
                        />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#96A7C6] break-words">
                        {selectedImage.prompt}
                      </p>
                    </div>
                  )}

                  {imageHistory.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                        Recent Photorealistic Images ({imageHistory.length})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {imageHistory.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedImage(item)}
                            className={`rounded-xl overflow-hidden border text-left transition-all ${
                              selectedImage?.id === item.id
                                ? 'border-[#2E7BFF] ring-2 ring-[#2E7BFF]/30'
                                : 'border-slate-200 dark:border-[#1E2C4D] hover:border-[#2E7BFF]/60'
                            }`}
                          >
                            <img
                              src={item.imageDataUrl}
                              alt={item.prompt}
                              className="w-full aspect-square object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          ) : (
            /* ===================== VIDEO TAB (APEXNOVA FLOW + PRO MP4) ===================== */
            <div className="space-y-4">
              {/* Free Flow vs Paid MP4 Switcher */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setVideoEngineMode('flow_free')}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    videoEngineMode === 'flow_free'
                      ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-[#1E2C4D] hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-emerald-500" />
                      ApexNova Flow — Free Cinema
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      No Paid Key Needed
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#96A7C6] mt-1 leading-relaxed">
                    Google Flow-style multi-scene AI filmmaking: live 60fps camera motion, scene timeline, soundtrack &amp; HD .webm download — 100% free!
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setVideoEngineMode('paid_mp4')}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    videoEngineMode === 'paid_mp4'
                      ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 ring-1 ring-[#2E7BFF]/30'
                      : 'border-slate-200 dark:border-[#1E2C4D] hover:border-[#2E7BFF]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      Pro Native MP4 AI Video
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Your Paid API Key
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#96A7C6] mt-1 leading-relaxed">
                    Neural 1080p MP4 generation via Gemini Omni Flash — enter your own Paid Google AI Studio API Key for next-level realism.
                  </p>
                </button>
              </div>

              {videoEngineMode === 'flow_free' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runFlowFreeVideo();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="flow-video-prompt"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
                    >
                      Direct Your Scene (ApexNova Flow — Free, No Paid API Key Needed)
                    </label>
                    <textarea
                      id="flow-video-prompt"
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="e.g., A cinematic flyover of a glowing neon futuristic Tokyo at night with rain reflections and soaring flying cars..."
                      className="w-full rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  {/* Flow Controls */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Cinema Style
                      </label>
                      <select
                        value={flowStyle}
                        onChange={(e) => setFlowStyle(e.target.value as CinemaVideoStyle)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-2.5 text-xs"
                      >
                        {FLOW_CINEMA_STYLES.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Visual Engine
                      </label>
                      <select
                        value={flowVisualMode}
                        onChange={(e) => setFlowVisualMode(e.target.value as CinemaVisualMode)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-2.5 text-xs"
                      >
                        <option value="hybrid">Hybrid (Photo + AI Art)</option>
                        <option value="photo">Real Photo Cinema</option>
                        <option value="illustrated">Illustrated AI Art</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Aspect Ratio
                      </label>
                      <select
                        value={flowRatio}
                        onChange={(e) => setFlowRatio(e.target.value as '16:9' | '9:16' | '1:1')}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-2.5 text-xs"
                      >
                        <option value="16:9">16:9 Cinema</option>
                        <option value="9:16">9:16 Reels / Shorts</option>
                        <option value="1:1">1:1 Square</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Length
                      </label>
                      <select
                        value={flowDurationSec}
                        onChange={(e) => setFlowDurationSec(Number(e.target.value))}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-2.5 text-xs"
                      >
                        <option value={6}>6s (3 Scenes)</option>
                        <option value={10}>10s (4 Scenes)</option>
                        <option value={15}>15s (5 Scenes)</option>
                      </select>
                    </div>
                  </div>

                  {/* Audio / Letterbox toggles + Optional Animate Photo */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 dark:border-[#263861] p-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={flowIncludeAudio}
                          onChange={(e) => setFlowIncludeAudio(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#2E7BFF]"
                        />
                        <span>Live Soundtrack</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={flowLetterbox}
                          onChange={(e) => setFlowLetterbox(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#2E7BFF]"
                        />
                        <span>Cinema Letterbox</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={flowFrameInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            readImageFileToDataUrl(file, (dataUrl, base64, mimeType) =>
                              setFlowSourceFrame({ dataUrl, base64, mimeType })
                            );
                          }
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => flowFrameInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#152240]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{flowSourceFrame ? 'Replace Photo' : 'Animate a Photo'}</span>
                      </button>
                      {flowSourceFrame && (
                        <button
                          type="button"
                          onClick={() => setFlowSourceFrame(null)}
                          className="min-h-[36px] px-2 rounded-lg text-xs text-red-500 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {flowSourceFrame && (
                    <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-[#8E9FBE]">
                      <img
                        src={flowSourceFrame.dataUrl}
                        alt="Flow source frame"
                        className="w-20 h-12 object-cover rounded-lg border border-slate-200 dark:border-[#263861]"
                      />
                      <span>ApexNova Flow will animate this photo with camera pan, zoom &amp; lighting cues.</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={flowLoading || flowExporting || videoPrompt.trim().length < 3}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-[#2E7BFF] hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm"
                  >
                    {flowLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{flowStageLabel || 'Directing Flow Cinema Video...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Create Free Flow Video (Instant)</span>
                      </>
                    )}
                  </button>

                  {flowError && (
                    <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                      <span>{flowError}</span>
                    </div>
                  )}

                  {/* LIVE GOOGLE FLOW-STYLE CINEMA PLAYER & SCENE TIMELINE */}
                  {flowStoryboard && flowAssets && (
                    <div
                      ref={flowPlayerBoxRef}
                      className="rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0D162C] overflow-hidden shadow-lg"
                    >
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200 dark:border-[#1B2744]">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {flowStoryboard.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                            {flowStoryboard.scenes.length} Flow Shots · {flowAssets.totalSec.toFixed(0)}s ·{' '}
                            {flowStoryboard.aspectRatio} · Mood: {flowStoryboard.mood}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleFlowFullscreen}
                          aria-label="Fullscreen Flow player"
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#172544]"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* 60fps Cinema Viewport */}
                      <div className="p-3 bg-[#050812] flex justify-center">
                        <div
                          className={`relative w-full ${flowAspectClass} rounded-xl overflow-hidden bg-black border border-white/10`}
                        >
                          <canvas
                            ref={flowCanvasRef}
                            onClick={() => setFlowPlaying((p) => !p)}
                            className="w-full h-full object-contain cursor-pointer"
                          />
                          {!flowPlaying && (
                            <button
                              type="button"
                              onClick={() => setFlowPlaying(true)}
                              aria-label="Play Flow video"
                              className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors"
                            >
                              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#2E7BFF] text-white shadow-xl">
                                <Play className="w-6 h-6 fill-current ml-0.5" />
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Playback Controls */}
                      <div className="px-3.5 py-2.5 space-y-3 border-t border-slate-200 dark:border-[#1B2744]">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setFlowPlaying((p) => !p)}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white"
                            aria-label={flowPlaying ? 'Pause' : 'Play'}
                          >
                            {flowPlaying ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={flowAssets.totalSec}
                            step={0.05}
                            value={Math.min(flowTimeSec, flowAssets.totalSec)}
                            onChange={(e) => handleSeekFlow(Number(e.target.value))}
                            aria-label="Flow video timeline"
                            className="flex-1 accent-[#2E7BFF] cursor-pointer"
                          />
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#8E9FBE] shrink-0">
                            {flowTimeSec.toFixed(1)}s / {flowAssets.totalSec.toFixed(0)}s
                          </span>
                          <button
                            type="button"
                            onClick={() => setFlowMuted((m) => !m)}
                            aria-label={flowMuted ? 'Unmute' : 'Mute'}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#24345A] text-slate-600 dark:text-[#B5C4DE]"
                          >
                            {flowMuted ? (
                              <VolumeX className="w-4 h-4" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {/* Google Flow Interactive Scene Timeline Strip */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                            Flow Scene Timeline (click any shot to jump)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                            {flowStoryboard.scenes.map((scene, idx) => {
                              const isCurrent = idx === activeFlowSceneIndex;
                              const startSec = flowAssets.sceneStartTimes[idx] ?? 0;
                              return (
                                <button
                                  key={scene.id}
                                  type="button"
                                  onClick={() => handleSeekFlow(startSec + 0.05)}
                                  className={`text-left rounded-xl border p-2 transition-all ${
                                    isCurrent
                                      ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 ring-1 ring-[#2E7BFF]/40'
                                      : 'border-slate-200 dark:border-[#1E2C4D] bg-white/70 dark:bg-[#091020] hover:border-[#2E7BFF]/60'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-[#2E7BFF]">
                                    <span>SHOT {idx + 1}</span>
                                    <span className="text-slate-400">{scene.durationSec}s</span>
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                                    {scene.headline}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-[#8E9FBE] capitalize truncate">
                                    {scene.motion.replace('_', ' ')}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={flowExporting}
                            onClick={() => void handleExportFlowWebm()}
                            className="min-h-[38px] px-4 rounded-xl bg-slate-900 dark:bg-[#2E7BFF] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
                          >
                            {flowExporting ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Exporting HD Video ({flowExportPct}%)...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5" />
                                <span>Download HD Video (.webm)</span>
                              </>
                            )}
                          </button>
                          <span className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                            100% Free Flow Engine · Zero Paid Key Needed
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Honest Upgrade Callout for Paid Native MP4 */}
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
                      <div className="font-bold flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Want Native Neural 1080p MP4 Video?</span>
                      </div>
                      <p className="opacity-90 leading-relaxed">
                        Enter your own <strong>Paid Google AI Studio API Key</strong> to unlock Gemini Omni Flash native MP4 video rendering, photorealistic AI images, and pinnacle Sovereign speed.
                      </p>
                    </div>
                    {onOpenApiKeySettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenApiKeySettings();
                        }}
                        className="min-h-[38px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Enter Paid API Key</span>
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                /* ---------------- PRO NATIVE MP4 VIDEO FORM ---------------- */
                <form onSubmit={handleStartPaidVideo} className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0F182F] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            hasPersonalGeminiKey ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        <span>Google Gemini Omni Flash (gemini-omni-1.2-flash)</span>
                      </div>
                      {onOpenApiKeySettings && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenApiKeySettings();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{hasPersonalGeminiKey ? 'Change Key' : 'Enter Your Paid API Key'}</span>
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#96A7C6] leading-relaxed">
                      Native MP4 neural video generation runs on Google Gemini Omni Flash and requires your own billing-enabled Paid Google AI Studio API Key. Don’t have a paid key? Switch to{' '}
                      <button
                        type="button"
                        onClick={() => setVideoEngineMode('flow_free')}
                        className="font-semibold text-emerald-600 dark:text-emerald-400 underline"
                      >
                        ApexNova Flow — Free Cinema
                      </button>{' '}
                      to make videos right now for free!
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="media-video-prompt"
                        className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
                      >
                        Native MP4 Video Scene Prompt
                      </label>
                      <button
                        type="button"
                        disabled={videoPlanLoading || videoPrompt.trim().length < 4}
                        onClick={() => void handleGenerateVideoPlan()}
                        className="min-h-[32px] px-2.5 rounded-lg border border-indigo-400/50 bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-50 text-indigo-700 dark:text-indigo-200 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {videoPlanLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{videoPlanLoading ? 'Planning Scenes...' : 'AI Scene Production Plan'}</span>
                      </button>
                    </div>
                    <textarea
                      id="media-video-prompt"
                      value={videoPrompt}
                      onChange={(e) => setVideoPrompt(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="Describe the motion, camera movement, lighting, and subject..."
                      className="w-full rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                    />
                    {videoPlanError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">{videoPlanError}</p>
                    )}
                    {videoPlan && (
                      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {videoPlan.title} · {videoPlan.scenes.length} Scenes ({videoPlan.totalDurationSec}s)
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-[#98A9C8]">
                              {videoPlan.logline} · Style: {videoPlan.visualStyle} · Palette: {videoPlan.colorPalette}
                            </p>
                          </div>
                          <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-300">
                            Planned via {videoPlan.model}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {videoPlan.scenes.map((sc) => (
                            <div
                              key={sc.sceneNumber}
                              className="rounded-lg border border-slate-200 dark:border-[#1E2C4D] bg-white dark:bg-[#0B1224] p-2.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                                <span>
                                  Scene {sc.sceneNumber}: {sc.title}
                                </span>
                                <span className="text-slate-500 tabular-nums">{sc.durationSec}s</span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-[#9AAAD0] leading-snug">
                                <strong>Camera:</strong> {sc.cameraMove} · <strong>Lighting:</strong> {sc.lighting}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] leading-snug">
                                <strong>Audio:</strong> {sc.audioCue}
                              </p>
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVideoPrompt(sc.videoPrompt);
                                    onNotify?.(`Loaded Scene ${sc.sceneNumber} prompt into Video Studio.`);
                                  }}
                                  className="px-2 py-1 rounded-md bg-[#2E7BFF]/15 hover:bg-[#2E7BFF]/25 text-[#1D64E8] dark:text-[#7EB0FF] text-[10px] font-semibold"
                                >
                                  Load Video Prompt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setImagePrompt(sc.referenceFramePrompt);
                                    setImageEngineMode('paid');
                                    setActiveTab('image');
                                    onNotify?.(`Loaded Scene ${sc.sceneNumber} reference frame into Image Studio.`);
                                  }}
                                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#24345A] hover:bg-slate-100 dark:hover:bg-[#14203C] text-[10px] font-semibold"
                                >
                                  Generate Ref Frame
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Aspect Ratio
                      </label>
                      <select
                        value={videoRatio}
                        onChange={(e) => setVideoRatio(e.target.value as VideoAspectRatio)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="16:9">16:9 Landscape</option>
                        <option value="9:16">9:16 Vertical</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Duration
                      </label>
                      <select
                        value={videoDuration}
                        onChange={(e) => setVideoDuration(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="4s">4 seconds</option>
                        <option value="6s">6 seconds</option>
                        <option value="8s">8 seconds</option>
                        <option value="10s">10 seconds</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE] mb-1">
                        Resolution
                      </label>
                      <select
                        value={videoResolution}
                        onChange={(e) => setVideoResolution(e.target.value as VideoResolution)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3 text-xs sm:text-sm"
                      >
                        <option value="360p">360p (Fastest)</option>
                        <option value="720p">720p HD</option>
                        <option value="1080p">1080p Full HD</option>
                      </select>
                    </div>
                  </div>

                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#263861] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 dark:text-[#9AAAD0]">
                        Optional starting frame (image-to-video)
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          ref={videoFrameInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) readImageFileToDataUrl(file, (url) => setVideoStartFrame(url));
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => videoFrameInputRef.current?.click()}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{videoStartFrame ? 'Replace Frame' : 'Upload Frame'}</span>
                        </button>
                        {videoStartFrame && (
                          <button
                            type="button"
                            onClick={() => setVideoStartFrame(null)}
                            className="min-h-[38px] px-2.5 rounded-lg text-xs text-red-500 hover:bg-red-500/10"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    {videoStartFrame && (
                      <img
                        src={videoStartFrame}
                        alt="Starting frame preview"
                        className="mt-2 w-24 h-16 object-cover rounded-lg border border-slate-200 dark:border-[#263861]"
                      />
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={videoCostConfirmed}
                      onChange={(e) => setVideoCostConfirmed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-[#2E7BFF] shrink-0"
                    />
                    <span className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                      I understand native MP4 video generation uses my Paid Google AI Studio API key
                      (Google Gemini Omni Flash) and explicitly confirm submitting this job.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={
                      videoSubmitting ||
                      !videoCostConfirmed ||
                      videoPrompt.trim().length < 4 ||
                      activeVideoJob?.status === 'queued' ||
                      activeVideoJob?.status === 'in_progress'
                    }
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {videoSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting to Provider...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Start Native MP4 Video Generation</span>
                      </>
                    )}
                  </button>

                  {videoError && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5 text-xs text-amber-950 dark:text-amber-200">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                        <div className="space-y-1">
                          <p className="font-semibold">{videoError.message}</p>
                          {videoError.setupHint && (
                            <p className="opacity-90">{videoError.setupHint}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenApiKeySettings && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenApiKeySettings();
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white font-semibold inline-flex items-center gap-1.5"
                          >
                            <Settings className="w-3.5 h-3.5" />
                            <span>Enter My Paid API Key</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setVideoError(null);
                            setVideoEngineMode('flow_free');
                            void runFlowFreeVideo(videoPrompt);
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>Make Free Flow Video Instead</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {activeVideoJob && (
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0E172D] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          {activeVideoJob.status === 'completed' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : activeVideoJob.status === 'failed' ? (
                            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 text-[#2E7BFF] animate-pulse shrink-0" />
                          )}
                          <span className="capitalize">
                            Status: {activeVideoJob.status.replace('_', ' ')}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                          {activeVideoJob.duration} · {activeVideoJob.resolution} ·{' '}
                          {activeVideoJob.aspectRatio}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#96A7C6]">
                        {activeVideoJob.statusMessage}
                      </p>

                      {activeVideoJob.videoDataUrl && (
                        <div className="space-y-2.5">
                          <video
                            controls
                            playsInline
                            src={activeVideoJob.videoDataUrl}
                            className="w-full max-h-[52vh] rounded-xl bg-black border border-slate-200 dark:border-[#24345A]"
                          />
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                triggerDownload(
                                  activeVideoJob.videoDataUrl!,
                                  `apexnova-video-${activeVideoJob.createdAt}.mp4`
                                )
                              }
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Download className="w-4 h-4" />
                              <span>Download MP4</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {videoHistory.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                        Completed Session Videos ({videoHistory.length})
                      </div>
                      <div className="space-y-2">
                        {videoHistory.map((job) => (
                          <button
                            key={job.jobId}
                            type="button"
                            onClick={() => setActiveVideoJob(job)}
                            className="w-full text-left rounded-xl border border-slate-200 dark:border-[#1E2C4D] p-2.5 hover:border-[#2E7BFF] text-xs flex items-center justify-between gap-2"
                          >
                            <span className="truncate font-medium">{job.prompt}</span>
                            <span className="text-[11px] text-slate-500 shrink-0">
                              {job.duration} · {job.resolution}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox for Free Image Studio */}
      {freeLightboxOpen && selectedFreeImage && freeActiveSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen image preview"
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setFreeLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setFreeLightboxOpen(false)}
            aria-label="Close fullscreen preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={freeActiveSrc}
            alt={selectedFreeImage.title}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
