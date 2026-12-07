import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GeneratedChatMedia, GeneratedChatPhotoMedia, GeneratedChatVideoMedia } from '../types/apex';
import {
  createUnlockedAudioContext,
  drawCinemaFrame,
  prepareCinemaAssets,
  renderStoryboardToWebm,
  startCinemaSoundtrackStream,
  type PreparedCinemaAssets,
} from '../lib/mediaRenderers';

interface InlineChatMediaCardProps {
  media: GeneratedChatMedia;
  onOpenInCreatorLab?: (tab: 'visual' | 'video', prompt: string) => void;
  onOpenPaidKeyUpgrade?: () => void;
  onNotify?: (msg: string) => void;
}

const InlinePhotoCard: React.FC<{
  media: GeneratedChatPhotoMedia;
  onOpenInCreatorLab?: (tab: 'visual' | 'video', prompt: string) => void;
  onOpenPaidKeyUpgrade?: () => void;
  onNotify?: (msg: string) => void;
}> = ({ media, onOpenInCreatorLab, onOpenPaidKeyUpgrade, onNotify }) => {
  const prefersArtDefault = /\b(draw|sketch|illustrat|anime|cartoon|logo|icon|poster|banner|cyberpunk|neon|dragon|alien|fantasy|futuristic|sci-fi|3d|pixel|minimalist|vector|art|painting|watercolor)\b/i.test(
    media.prompt
  );
  const [viewMode, setViewMode] = useState<'photo' | 'art'>(
    media.realPhotoUrl && !prefersArtDefault ? 'photo' : 'art'
  );
  const [photoLoadFailed, setPhotoLoadFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const svgBlobUrl = useMemo(() => {
    if (!media.svg) return '';
    const blob = new Blob([media.svg], { type: 'image/svg+xml;charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [media.svg]);

  useEffect(() => {
    return () => {
      if (svgBlobUrl) URL.revokeObjectURL(svgBlobUrl);
    };
  }, [svgBlobUrl]);

  const showRealPhoto = Boolean(media.realPhotoUrl && !photoLoadFailed && viewMode === 'photo');
  const activeImageSrc = showRealPhoto ? media.realPhotoUrl! : svgBlobUrl;

  const aspectClass =
    media.aspectRatio === '1:1'
      ? 'aspect-square max-w-md'
      : media.aspectRatio === '3:4'
      ? 'aspect-[3/4] max-w-sm'
      : media.aspectRatio === '4:3'
      ? 'aspect-[4/3]'
      : 'aspect-video';

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = activeImageSrc;
      });
      const w = img.naturalWidth || 1280;
      const h = img.naturalHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${(media.title || 'apexnova-image').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.png`;
      a.click();
      onNotify?.('Image downloaded as PNG.');
    } catch {
      // Fallback: download SVG directly
      if (svgBlobUrl) {
        const a = document.createElement('a');
        a.href = svgBlobUrl;
        a.download = 'apexnova-artwork.svg';
        a.click();
        onNotify?.('Downloaded artwork file.');
      }
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="mt-2.5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] overflow-hidden shadow-lg">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-[#16223D]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2E7BFF]/14 text-[#2E7BFF]">
            <ImageIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-[#F4F7FC] truncate">
              {media.title}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#8697B6] truncate">
              {showRealPhoto
                ? `Real Photo Match · ${media.realPhotoCredit || 'Verified Source'}`
                : `APEXNOVA Creator Artwork · ${media.aspectRatio}`}
            </p>
          </div>
        </div>

        {media.realPhotoUrl && !photoLoadFailed && (
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-100 dark:bg-[#080E1E] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('photo')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                viewMode === 'photo'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Photo
            </button>
            <button
              type="button"
              onClick={() => setViewMode('art')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                viewMode === 'art'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              AI Art
            </button>
          </div>
        )}
      </div>

      {/* Image Viewport */}
      <div className="p-3 bg-slate-50/70 dark:bg-[#060913]/80 flex justify-center">
        <div
          className={`relative w-full ${aspectClass} overflow-hidden rounded-xl border border-slate-200/80 dark:border-[#1A2642] bg-[#070B16] group`}
        >
          <img
            src={activeImageSrc}
            alt={media.title || media.prompt}
            referrerPolicy="no-referrer"
            onError={() => {
              if (showRealPhoto) {
                setPhotoLoadFailed(true);
                setViewMode('art');
              }
            }}
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Open image fullscreen"
            className="absolute top-2.5 right-2.5 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-black/60 text-white hover:bg-black/80 backdrop-blur-xs transition-colors"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-t border-slate-200/80 dark:border-[#16223D]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingPng}
            onClick={() => void handleDownloadPng()}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1D6BFF] px-3.5 text-xs font-semibold text-white transition-colors disabled:opacity-60"
          >
            {downloadingPng ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Download PNG</span>
          </button>
          {onOpenInCreatorLab && (
            <button
              type="button"
              onClick={() => onOpenInCreatorLab('visual', media.prompt)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#22335A] px-3 text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#2E7BFF]" />
              <span>Edit in Creator Lab</span>
            </button>
          )}
          {onOpenPaidKeyUpgrade && (
            <button
              type="button"
              onClick={onOpenPaidKeyUpgrade}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/18 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-500" />
              <span>Photorealistic (Enter Paid Key)</span>
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] line-clamp-1 max-w-xs">
          {media.description}
        </p>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image fullscreen preview"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close fullscreen preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={activeImageSrc}
            alt={media.title}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};

const InlineVideoCard: React.FC<{
  media: GeneratedChatVideoMedia;
  onOpenInCreatorLab?: (tab: 'visual' | 'video', prompt: string) => void;
  onOpenPaidKeyUpgrade?: () => void;
  onNotify?: (msg: string) => void;
}> = ({ media, onOpenInCreatorLab, onOpenPaidKeyUpgrade, onNotify }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioStopRef = useRef<(() => void) | null>(null);
  const timeRef = useRef<number>(0);

  const [assets, setAssets] = useState<PreparedCinemaAssets | null>(null);
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);

  const storyboard = media.storyboard;

  // Prepare cinema frames (photos + scene SVGs) immediately when message renders
  useEffect(() => {
    let cancelled = false;
    let prepared: PreparedCinemaAssets | null = null;
    setLoadingAssets(true);

    void prepareCinemaAssets({
      storyboard,
      sourceImageUrl: media.sourceImageUrl ?? null,
      visualMode: 'hybrid',
    })
      .then((res) => {
        if (cancelled) {
          res.cleanup();
          return;
        }
        prepared = res;
        setAssets(res);
        setLoadingAssets(false);
        // Draw crisp poster frame immediately at t=0.4s
        if (canvasRef.current) {
          canvasRef.current.width = res.dims.w;
          canvasRef.current.height = res.dims.h;
          const ctx = canvasRef.current.getContext('2d');
          if (ctx) {
            drawCinemaFrame(ctx, res, storyboard, 0.4, {
              style: 'blockbuster',
              letterbox: storyboard.aspectRatio === '16:9',
              frameTick: 12,
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingAssets(false);
      });

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioStopRef.current?.();
      prepared?.cleanup();
    };
  }, [storyboard, media.sourceImageUrl]);

  // Live 60fps animation loop when playing
  useEffect(() => {
    if (!playing || !assets || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = assets.dims.w;
    canvas.height = assets.dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let lastWall = performance.now();
    let tick = 0;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastWall) / 1000);
      lastWall = now;
      tick += 1;

      let nextT = timeRef.current + dt;
      if (nextT >= assets.totalSec) {
        nextT = 0;
        timeRef.current = 0;
        setCurrentSec(0);
        audioStopRef.current?.();
        audioStopRef.current = null;
        setPlaying(false);
        drawCinemaFrame(ctx, assets, storyboard, 0.25, {
          style: 'blockbuster',
          letterbox: storyboard.aspectRatio === '16:9',
          frameTick: tick,
        });
        return;
      }

      timeRef.current = nextT;
      if (tick % 4 === 0) {
        setCurrentSec(nextT);
      }
      drawCinemaFrame(ctx, assets, storyboard, nextT, {
        style: 'blockbuster',
        letterbox: storyboard.aspectRatio === '16:9',
        frameTick: tick,
      });
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [playing, assets, storyboard]);

  const handleTogglePlay = () => {
    if (!assets) return;
    if (playing) {
      audioStopRef.current?.();
      audioStopRef.current = null;
      setPlaying(false);
      return;
    }

    if (timeRef.current >= assets.totalSec - 0.15) {
      timeRef.current = 0;
      setCurrentSec(0);
    }

    if (!muted) {
      const audioCtx = createUnlockedAudioContext();
      const sound = startCinemaSoundtrackStream({
        totalSec: assets.totalSec,
        sceneStartTimes: assets.sceneStartTimes,
        style: 'blockbuster',
        audioCtx,
        connectToSpeakers: true,
        startOffsetSec: timeRef.current,
      });
      audioStopRef.current = sound.cleanup;
    }

    setPlaying(true);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (nextMuted) {
      audioStopRef.current?.();
      audioStopRef.current = null;
    } else if (playing && assets) {
      const audioCtx = createUnlockedAudioContext();
      const sound = startCinemaSoundtrackStream({
        totalSec: assets.totalSec,
        sceneStartTimes: assets.sceneStartTimes,
        style: 'blockbuster',
        audioCtx,
        connectToSpeakers: true,
        startOffsetSec: timeRef.current,
      });
      audioStopRef.current = sound.cleanup;
    }
  };

  const handleSeek = (nextSec: number) => {
    if (!assets || !canvasRef.current) return;
    const clamped = Math.max(0, Math.min(assets.totalSec, nextSec));
    timeRef.current = clamped;
    setCurrentSec(clamped);
    const ctx = canvasRef.current.getContext('2d');
    if (ctx) {
      drawCinemaFrame(ctx, assets, storyboard, clamped, {
        style: 'blockbuster',
        letterbox: storyboard.aspectRatio === '16:9',
        frameTick: Math.floor(clamped * 30),
      });
    }
  };

  const handleExportWebm = async () => {
    if (!assets || exporting) return;
    setExporting(true);
    setExportPct(5);
    audioStopRef.current?.();
    audioStopRef.current = null;
    setPlaying(false);

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = assets.dims.w;
      exportCanvas.height = assets.dims.h;
      const unlockedCtx = muted ? null : createUnlockedAudioContext();

      const exported = await renderStoryboardToWebm({
        storyboard,
        preparedAssets: assets,
        unlockedAudioCtx: unlockedCtx,
        canvas: exportCanvas,
        style: 'blockbuster',
        includeAudio: !muted,
        letterbox: storyboard.aspectRatio === '16:9',
        onProgress: (pct) => setExportPct(pct),
      });

      const a = document.createElement('a');
      a.href = exported.url;
      a.download = `${(storyboard.title || 'apexnova-video').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(exported.url), 10_000);
      onNotify?.('HD WebM video exported and downloaded!');
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : 'WebM export is unsupported in this browser — watch directly in the player.'
      );
    } finally {
      setExporting(false);
      setExportPct(0);
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const aspectClass =
    storyboard.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-w-[300px]'
      : storyboard.aspectRatio === '1:1'
      ? 'aspect-square max-w-md'
      : 'aspect-video';

  const totalSec = assets?.totalSec ?? 8;

  return (
    <div
      ref={containerRef}
      className="mt-2.5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] overflow-hidden shadow-lg"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-[#16223D]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
            <Film className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-[#F4F7FC] truncate">
              {storyboard.title}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#8697B6] truncate">
              {storyboard.scenes.length} scenes · {totalSec.toFixed(0)}s · {storyboard.aspectRatio} · Live Cinema Engine
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleFullscreen}
          aria-label="Toggle video fullscreen"
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#2E7BFF] hover:bg-slate-100 dark:hover:bg-[#141F3A]"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>

      {/* Live Video Canvas */}
      <div className="p-3 bg-[#050812] flex justify-center">
        <div className={`relative w-full ${aspectClass} overflow-hidden rounded-xl bg-black border border-white/10`}>
          <canvas
            ref={canvasRef}
            onClick={handleTogglePlay}
            className="h-full w-full object-contain cursor-pointer"
          />
          {loadingAssets && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#060913]/85 text-white">
              <Loader2 className="h-6 w-6 animate-spin text-[#2E7BFF]" />
              <span className="text-xs font-medium text-slate-300">Rendering cinema frames…</span>
            </div>
          )}
          {!loadingAssets && !playing && (
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label="Play generated video"
              className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#2E7BFF] text-white shadow-xl">
                <Play className="h-6 w-6 fill-current ml-0.5" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Playback Controls & Scrubber */}
      <div className="px-3.5 py-2.5 space-y-2.5 border-t border-slate-200/80 dark:border-[#16223D]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={loadingAssets}
            onClick={handleTogglePlay}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl bg-[#2E7BFF] hover:bg-[#1D6BFF] text-white transition-colors disabled:opacity-50"
            aria-label={playing ? 'Pause video' : 'Play video'}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          </button>

          <input
            type="range"
            min={0}
            max={totalSec}
            step={0.05}
            value={Math.min(currentSec, totalSec)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Video playback timeline"
            className="flex-1 accent-[#2E7BFF] cursor-pointer"
          />

          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#8E9FBE] shrink-0">
            {currentSec.toFixed(1)}s / {totalSec.toFixed(0)}s
          </span>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute video soundtrack' : 'Mute video soundtrack'}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#22335A] text-slate-600 dark:text-[#B5C4DE] hover:border-[#2E7BFF]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingAssets || exporting}
              onClick={() => void handleExportWebm()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-[#162547] hover:bg-[#2E7BFF] dark:hover:bg-[#2E7BFF] px-3.5 text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Exporting {exportPct}%…</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Video (.webm)</span>
                </>
              )}
            </button>

            {onOpenInCreatorLab && (
              <button
                type="button"
                onClick={() => onOpenInCreatorLab('video', media.prompt)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#22335A] px-3 text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]"
              >
                <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                <span>Customize in Flow Studio</span>
              </button>
            )}
            {onOpenPaidKeyUpgrade && (
              <button
                type="button"
                onClick={onOpenPaidKeyUpgrade}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/18 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                <span>Native MP4 (Enter Paid Key)</span>
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
            Mood: {storyboard.mood}
          </span>
        </div>
      </div>
    </div>
  );
};

export const InlineChatMediaCard: React.FC<InlineChatMediaCardProps> = ({
  media,
  onOpenInCreatorLab,
  onOpenPaidKeyUpgrade,
  onNotify,
}) => {
  if (media.kind === 'photo') {
    return (
      <InlinePhotoCard
        media={media}
        onOpenInCreatorLab={onOpenInCreatorLab}
        onOpenPaidKeyUpgrade={onOpenPaidKeyUpgrade}
        onNotify={onNotify}
      />
    );
  }
  return (
    <InlineVideoCard
      media={media}
      onOpenInCreatorLab={onOpenInCreatorLab}
      onOpenPaidKeyUpgrade={onOpenPaidKeyUpgrade}
      onNotify={onNotify}
    />
  );
};
