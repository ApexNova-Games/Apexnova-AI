import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { playUiSound } from '../lib/soundEffects';

export interface CameraSnapResult {
  file: File;
  dataUrl: string;
  caption: string;
}

interface CameraSnapModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (result: CameraSnapResult) => void;
  title?: string;
  submitLabel?: string;
  showCaptionInput?: boolean;
}

const CAMERA_FILTERS = [
  { id: 'normal', label: 'Original', css: 'none' },
  { id: 'neon', label: 'Blue-Purple', css: 'contrast(1.12) saturate(1.38) hue-rotate(-14deg)' },
  { id: 'vivid', label: 'Vivid Pop', css: 'contrast(1.15) saturate(1.45) brightness(1.05)' },
  { id: 'mono', label: 'Studio B&W', css: 'grayscale(1) contrast(1.22)' },
  { id: 'warm', label: 'Golden Glow', css: 'sepia(0.28) saturate(1.3) brightness(1.04)' },
] as const;

export const CameraSnapModal: React.FC<CameraSnapModalProps> = ({
  open,
  onClose,
  onCapture,
  title = 'APEXNOVA Camera Snap',
  submitLabel = 'Send Photo',
  showCaptionInput = true,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [filterId, setFilterId] = useState<(typeof CAMERA_FILTERS)[number]['id']>('normal');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');

  const activeFilter = CAMERA_FILTERS.find((f) => f.id === filterId) || CAMERA_FILTERS[0];

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedDataUrl(null);
      setCapturedFile(null);
      setCaption('');
      setCameraError(null);
      setIsReady(false);
      return;
    }

    if (capturedDataUrl) {
      stopStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setIsReady(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Live camera access is unavailable in this browser. You can still upload a photo below.');
        return;
      }
      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setIsReady(true);
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error && err.name === 'NotAllowedError'
              ? 'Camera permission was blocked. Allow camera access or choose a photo from your device below.'
              : 'Could not start camera preview. Choose a photo from your device below.';
          setCameraError(msg);
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, capturedDataUrl]);

  const handleSnap = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.filter = activeFilter.css;
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    playUiSound('pop');
    setCapturedDataUrl(dataUrl);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `apexnova-snap-${Date.now()}.jpg`, {
            type: 'image/jpeg',
          });
          setCapturedFile(file);
        }
      },
      'image/jpeg',
      0.9
    );
  };

  const handleFallbackPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedDataUrl(reader.result);
        setCapturedFile(file);
        playUiSound('pop');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConfirm = () => {
    if (!capturedDataUrl || !capturedFile) return;
    playUiSound('success');
    onCapture({
      file: capturedFile,
      dataUrl: capturedDataUrl,
      caption: caption.trim(),
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl overflow-hidden border border-indigo-400/35 bg-[#090D1F] text-white shadow-[0_24px_80px_rgba(79,70,229,0.45)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-indigo-500/20 bg-gradient-to-r from-[#2E7BFF]/20 via-[#6D4AFF]/20 to-[#9333EA]/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] flex items-center justify-center shadow-lg">
                  <Camera className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">{title}</h3>
                  <p className="text-[11px] text-indigo-200/80">
                    Click a live photo like WhatsApp & Instagram
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                aria-label="Close camera"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Viewport */}
            <div className="relative aspect-[4/3] bg-[#040712] flex items-center justify-center overflow-hidden">
              {capturedDataUrl ? (
                <img
                  src={capturedDataUrl}
                  alt="Captured snapshot"
                  className="w-full h-full object-cover"
                />
              ) : cameraError ? (
                <div className="p-6 text-center max-w-sm space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                    <Camera className="w-7 h-7" />
                  </div>
                  <p className="text-sm text-indigo-100/90 leading-relaxed">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => fallbackInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white text-xs font-semibold shadow-lg hover:brightness-110 transition"
                  >
                    <Upload className="w-4 h-4" />
                    Choose or Take Photo
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                    style={{
                      filter: activeFilter.css,
                      transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
                    }}
                  />
                  {!isReady && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#040712]/70 text-xs text-indigo-200">
                      Starting camera lens...
                    </div>
                  )}
                </>
              )}

              {/* Filter selector overlay when live */}
              {!capturedDataUrl && !cameraError && (
                <div className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5 flex-wrap">
                  {CAMERA_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterId(f.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md border transition ${
                        filterId === f.id
                          ? 'bg-gradient-to-r from-[#2E7BFF] to-[#9333EA] text-white border-white/40 shadow'
                          : 'bg-black/45 text-white/80 border-white/15 hover:bg-black/65'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              <canvas ref={canvasRef} className="hidden" />
              <input
                ref={fallbackInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFallbackPick}
                className="hidden"
              />
            </div>

            {/* Footer Controls */}
            <div className="p-4 space-y-3 bg-[#0C1228] border-t border-indigo-500/20">
              {capturedDataUrl ? (
                <>
                  {showCaptionInput && (
                    <input
                      type="text"
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Add a caption, question, or @mention..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-indigo-400/25 text-sm text-white placeholder:text-indigo-200/45 focus:outline-none focus:border-indigo-400"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCapturedDataUrl(null);
                        setCapturedFile(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retake
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirm}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-xs font-bold text-white shadow-[0_6px_24px_rgba(109,74,255,0.45)] hover:brightness-110 transition"
                    >
                      <Check className="w-4 h-4" />
                      {submitLabel}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => fallbackInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-indigo-100 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Gallery
                  </button>

                  <button
                    type="button"
                    disabled={!isReady}
                    onClick={handleSnap}
                    className="w-14 h-14 rounded-full p-1 bg-gradient-to-tr from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] shadow-[0_0_28px_rgba(109,74,255,0.65)] hover:scale-105 active:scale-95 transition disabled:opacity-40"
                    aria-label="Capture photo"
                  >
                    <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-[#5B3BFF]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-indigo-100 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Flip
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
