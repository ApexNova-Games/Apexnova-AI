import * as XLSX from 'xlsx';
import type {
  MusicTrackScore,
  PresentationDeck,
  ExecutiveReportResult,
  RichDocumentResult,
  SpreadsheetSheet,
  SpreadsheetWorkbookResult,
  VideoStoryboard,
} from './aiClient';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const samples = buffer.length;
  const blockAlign = numChannels * (bitDepth / 8);
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < samples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Synthesizes a structured AI musical score offline via Web Audio API into a real downloadable WAV Blob.
 */
export async function renderMusicScoreToWav(
  score: MusicTrackScore,
  durationSec = 20
): Promise<{ blob: Blob; url: string; durationSec: number }> {
  const sampleRate = 44100;
  const totalDuration = Math.max(12, Math.min(35, durationSec));
  const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * totalDuration), sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.82, 0);
  master.gain.setValueAtTime(0.82, Math.max(0.5, totalDuration - 1.5));
  master.gain.linearRampToValueAtTime(0.001, totalDuration);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.ratio.value = 4;
  master.connect(compressor);
  compressor.connect(ctx.destination);

  // Create reusable white noise buffer for snare & hi-hat
  const noiseBuffer = ctx.createBuffer(1, sampleRate, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const bpm = Math.max(70, Math.min(150, score.bpm || 104));
  const stepDur = 60 / bpm / 4; // 16th note
  const totalSteps = Math.floor(totalDuration / stepDur);

  const leadWave: OscillatorType =
    score.synthType === 'arcade_chip'
      ? 'square'
      : score.synthType === 'cyber_synth'
      ? 'sawtooth'
      : score.synthType === 'lofi_keys'
      ? 'triangle'
      : 'sine';

  const padWave: OscillatorType =
    score.synthType === 'cyber_synth'
      ? 'sawtooth'
      : score.synthType === 'arcade_chip'
      ? 'triangle'
      : 'triangle';

  for (let step = 0; step < totalSteps; step++) {
    const t = step * stepDur;
    const step16 = step % 16;
    const step32 = step % 32;
    const barIndex = Math.floor(step / 16) % Math.max(1, score.chords.length);

    // 1. Chord pad on start of each bar (or every 8 steps)
    if (step16 === 0) {
      const chord = score.chords[barIndex] || [48, 55, 60];
      const chordDur = stepDur * 16;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(score.synthType === 'lofi_keys' ? 1100 : 1850, t);
      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.0001, t);
      padGain.gain.linearRampToValueAtTime(0.11, t + 0.14);
      padGain.gain.exponentialRampToValueAtTime(0.001, t + chordDur);
      filter.connect(padGain);
      padGain.connect(master);

      for (const midi of chord) {
        if (!midi) continue;
        const osc = ctx.createOscillator();
        osc.type = padWave;
        osc.frequency.setValueAtTime(midiToFreq(midi), t);
        osc.detune.setValueAtTime((Math.random() - 0.5) * 8, t);
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + chordDur + 0.05);
      }
    }

    // 2. Bassline
    const bassMidi = score.bass[step16] || 0;
    if (bassMidi > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = score.synthType === 'cyber_synth' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(bassMidi), t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 2.2);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + stepDur * 2.4);
    }

    // 3. Lead melody
    const melMidi = score.melody[step32] || 0;
    if (melMidi > 0) {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = leadWave;
      osc2.type = 'sine';
      const freq = midiToFreq(melMidi);
      osc.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 2, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(score.synthType === 'orchestral_bell' ? 4200 : 2600, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 2.6);

      const g2 = ctx.createGain();
      g2.gain.value = score.synthType === 'orchestral_bell' ? 0.35 : 0.14;

      osc.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + stepDur * 2.8);
      osc2.stop(t + stepDur * 2.8);
    }

    // 4. Kick drum
    if (score.kickPattern[step16]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      gain.gain.setValueAtTime(0.38, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    // 5. Snare
    if (score.snarePattern[step16]) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1700, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
      src.stop(t + 0.14);
    }

    // 6. Hi-hat
    if (score.hatPattern[step16]) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(7500, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
      src.stop(t + 0.055);
    }
  }

  const rendered = await ctx.startRendering();
  const blob = encodeAudioBufferToWav(rendered);
  const url = URL.createObjectURL(blob);
  return { blob, url, durationSec: totalDuration };
}

export type CinemaVideoStyle =
  | 'blockbuster'
  | 'viral_reel'
  | 'cyberpunk'
  | 'luxury'
  | 'anime'
  | 'documentary';

export type CinemaVisualMode = 'hybrid' | 'illustrated' | 'photo';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(46, 123, 255, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Creates and synchronously resumes a Web AudioContext inside a user gesture handler
 * so Chrome/Android Safari never suspend audio during async storyboard fetches.
 */
export function createUnlockedAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

export interface PreparedSceneVisual {
  img: HTMLImageElement | null;
  sourceType: 'upload' | 'photo' | 'svg' | 'backdrop';
  thumbUrl: string | null;
}

export interface PreparedCinemaAssets {
  dims: { w: number; h: number };
  totalSec: number;
  sceneStartTimes: number[];
  sceneVisuals: PreparedSceneVisual[];
  stars: Array<{ x: number; y: number; z: number; size: number; phase: number }>;
  bokehOrbs: Array<{
    x: number;
    y: number;
    radius: number;
    driftX: number;
    driftY: number;
    phase: number;
  }>;
  grainCanvas: HTMLCanvasElement;
  cleanup: () => void;
}

function loadImageWithTimeout(
  src: string,
  timeoutMs = 6500,
  useCors = true
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          resolve(null);
        }
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

async function rasterizeSvgMarkup(
  svgMarkup: string,
  objectUrlsToRevoke: string[]
): Promise<{ img: HTMLImageElement | null; objectUrl: string | null }> {
  const trimmed = (svgMarkup || '').trim();
  if (!trimmed.startsWith('<svg')) return { img: null, objectUrl: null };
  try {
    const blob = new Blob([trimmed], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    objectUrlsToRevoke.push(url);
    const img = await loadImageWithTimeout(url, 4000, false);
    return { img, objectUrl: url };
  } catch {
    return { img: null, objectUrl: null };
  }
}

/**
 * Preloads every scene's visual asset (uploaded photo, proxied real photography, or AI scene SVG)
 * plus shared particle/grain caches so BOTH the Live 60fps Cinema Player and HD WebM Export
 * render prompt-accurate visuals immediately without frame drops or Canvas CORS taints.
 */
export async function prepareCinemaAssets(params: {
  storyboard: VideoStoryboard;
  sourceImageUrl?: string | null;
  visualMode?: CinemaVisualMode;
}): Promise<PreparedCinemaAssets> {
  const { storyboard, sourceImageUrl, visualMode = 'hybrid' } = params;
  const dims =
    storyboard.aspectRatio === '9:16'
      ? { w: 720, h: 1280 }
      : storyboard.aspectRatio === '1:1'
      ? { w: 840, h: 840 }
      : { w: 1280, h: 720 };

  const scenes = storyboard.scenes || [];
  const sceneStartTimes: number[] = [];
  let runningStart = 0;
  for (const s of scenes) {
    sceneStartTimes.push(runningStart);
    runningStart += Math.max(1.5, Number(s.durationSec) || 2.5);
  }
  const totalSec = Math.max(4, runningStart);

  const objectUrlsToRevoke: string[] = [];

  // Load optional user-uploaded photo once
  const uploadedImg = sourceImageUrl
    ? await loadImageWithTimeout(sourceImageUrl, 6000, false)
    : null;

  // Load each scene's real photograph and/or AI-illustrated SVG in parallel
  const sceneVisuals: PreparedSceneVisual[] = await Promise.all(
    scenes.map(async (scene) => {
      if (uploadedImg) {
        return {
          img: uploadedImg,
          sourceType: 'upload' as const,
          thumbUrl: sourceImageUrl || null,
        };
      }

      const photoUrl = scene.imageUrl && scene.imageUrl.trim() ? scene.imageUrl.trim() : null;
      const svgMarkup = scene.sceneSvg && scene.sceneSvg.trim() ? scene.sceneSvg.trim() : null;

      if (visualMode === 'illustrated') {
        if (svgMarkup) {
          const svgRes = await rasterizeSvgMarkup(svgMarkup, objectUrlsToRevoke);
          if (svgRes.img) {
            return { img: svgRes.img, sourceType: 'svg' as const, thumbUrl: svgRes.objectUrl };
          }
        }
        if (photoUrl) {
          const photoImg = await loadImageWithTimeout(photoUrl, 6000, true);
          if (photoImg) {
            return { img: photoImg, sourceType: 'photo' as const, thumbUrl: photoUrl };
          }
        }
        return { img: null, sourceType: 'backdrop' as const, thumbUrl: null };
      }

      // 'hybrid' or 'photo': try real scene photography first, seamlessly fall back to prompt-accurate AI SVG
      if (photoUrl) {
        const photoImg = await loadImageWithTimeout(photoUrl, 6500, true);
        if (photoImg) {
          return { img: photoImg, sourceType: 'photo' as const, thumbUrl: photoUrl };
        }
      }

      if (svgMarkup) {
        const svgRes = await rasterizeSvgMarkup(svgMarkup, objectUrlsToRevoke);
        if (svgRes.img) {
          return { img: svgRes.img, sourceType: 'svg' as const, thumbUrl: svgRes.objectUrl };
        }
      }

      return { img: null, sourceType: 'backdrop' as const, thumbUrl: null };
    })
  );

  const stars = Array.from({ length: 72 }, (_, i) => ({
    x: ((i * 73 + 19) % 1000) / 1000 - 0.5,
    y: ((i * 137 + 41) % 1000) / 1000 - 0.5,
    z: ((i * 29 + 7) % 100) / 100 + 0.08,
    size: 1 + (i % 4) * 0.65,
    phase: i * 0.63,
  }));

  const bokehOrbs = Array.from({ length: 10 }, (_, i) => ({
    x: ((i * 83 + 11) % 100) / 100,
    y: ((i * 47 + 23) % 100) / 100,
    radius: 30 + (i % 5) * 24,
    driftX: (i % 2 === 0 ? 1 : -1) * (0.014 + (i % 4) * 0.005),
    driftY: (i % 3 === 0 ? -1 : 1) * (0.01 + (i % 3) * 0.004),
    phase: i * 1.17,
  }));

  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 128;
  grainCanvas.height = 128;
  const gCtx = grainCanvas.getContext('2d');
  if (gCtx) {
    const imgData = gCtx.createImageData(128, 128);
    for (let i = 0; i < imgData.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      imgData.data[i] = v;
      imgData.data[i + 1] = v;
      imgData.data[i + 2] = v;
      imgData.data[i + 3] = 10;
    }
    gCtx.putImageData(imgData, 0, 0);
  }

  const cleanup = () => {
    for (const u of objectUrlsToRevoke) {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  return {
    dims,
    totalSec,
    sceneStartTimes,
    sceneVisuals,
    stars,
    bokehOrbs,
    grainCanvas,
    cleanup,
  };
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
}

function drawCoverVisual(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dims: { w: number; h: number },
  motion: string,
  localT: number,
  alpha: number
) {
  ctx.save();
  const baseScale = Math.max(dims.w / img.width, dims.h / img.height);
  const easedT = easeOutCubic(localT);
  let zoom = 1.06;
  let dx = 0;
  let dy = 0;

  if (motion === 'zoom_in') {
    zoom = 1.03 + easedT * 0.14;
  } else if (motion === 'zoom_out') {
    zoom = 1.17 - easedT * 0.12;
  } else if (motion === 'pan_left') {
    zoom = 1.14;
    dx = (0.5 - easedT) * dims.w * 0.09;
  } else if (motion === 'pan_right') {
    zoom = 1.14;
    dx = (easedT - 0.5) * dims.w * 0.09;
  } else if (motion === 'orbit') {
    zoom = 1.13;
    dx = Math.sin(localT * Math.PI * 2) * dims.w * 0.032;
    dy = Math.cos(localT * Math.PI * 2) * dims.h * 0.024;
  } else {
    zoom = 1.06 + Math.sin(localT * Math.PI) * 0.06;
  }

  const drawW = img.width * baseScale * zoom;
  const drawH = img.height * baseScale * zoom;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(img, (dims.w - drawW) / 2 + dx, (dims.h - drawH) / 2 + dy, drawW, drawH);
  ctx.restore();
}

/**
 * Draws a single cinema frame at timestamp `tSec` onto `ctx`.
 * Showcases each scene's real photo or AI-illustrated SVG full-bleed with Ken Burns motion,
 * crossfade dissolves between scenes, subtle atmospheric grade, and sleek lower-third titles.
 */
export function drawCinemaFrame(
  ctx: CanvasRenderingContext2D,
  assets: PreparedCinemaAssets,
  storyboard: VideoStoryboard,
  tSec: number,
  opts: {
    style: CinemaVideoStyle;
    letterbox: boolean;
    frameTick?: number;
  }
) {
  const { dims, totalSec, sceneVisuals, stars, bokehOrbs, grainCanvas } = assets;
  const scenes = storyboard.scenes || [];
  if (scenes.length === 0) return;

  const clampedT = Math.max(0, Math.min(totalSec, tSec));
  let accum = 0;
  let sceneIdx = 0;
  let localSec = 0;
  let localT = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(1.5, Number(scenes[i].durationSec) || 2.5);
    if (clampedT <= accum + dur || i === scenes.length - 1) {
      sceneIdx = i;
      localSec = Math.max(0, clampedT - accum);
      localT = Math.min(1, localSec / dur);
      break;
    }
    accum += dur;
  }

  const sc = scenes[sceneIdx];
  const activeVisual = sceneVisuals[sceneIdx];
  const hasRealVisual = Boolean(activeVisual?.img);
  const frameTick = opts.frameTick ?? Math.round(clampedT * 30);

  const wrapLines = (text: string, maxW: number, maxLines: number): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width <= maxW) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  };

  // 1. Base directional gradient backdrop
  const angleShift = Math.sin(clampedT * 0.4 + sceneIdx) * dims.w * 0.14;
  const grad = ctx.createLinearGradient(angleShift, 0, dims.w - angleShift, dims.h);
  grad.addColorStop(0, sc.bgStart || '#09142B');
  grad.addColorStop(0.55, sc.bgEnd || '#050A18');
  grad.addColorStop(1, '#030612');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, dims.w, dims.h);

  // 2. Full-bleed Prompt-Accurate Scene Visual (Photo or AI SVG) with 0.55s Crossfade Dissolve
  const crossfadeDur = 0.55;
  if (sceneIdx > 0 && localSec < crossfadeDur) {
    const prevVisual = sceneVisuals[sceneIdx - 1];
    const prevSc = scenes[sceneIdx - 1];
    const fadeProgress = easeOutCubic(localSec / crossfadeDur);
    if (prevVisual?.img) {
      drawCoverVisual(ctx, prevVisual.img, dims, prevSc.motion, 1, 1 - fadeProgress);
    }
    if (activeVisual?.img) {
      drawCoverVisual(ctx, activeVisual.img, dims, sc.motion, localT, fadeProgress);
    }
  } else if (activeVisual?.img) {
    drawCoverVisual(ctx, activeVisual.img, dims, sc.motion, localT, 1);
  }

  // 3. Cinema Color Grade & Contrast Scrim (preserves subject clarity in upper 75% of frame)
  const scrim = ctx.createLinearGradient(0, 0, 0, dims.h);
  if (hasRealVisual) {
    scrim.addColorStop(0, 'rgba(3, 6, 18, 0.28)');
    scrim.addColorStop(0.28, 'rgba(3, 6, 18, 0.04)');
    scrim.addColorStop(0.62, 'rgba(3, 6, 18, 0.14)');
    scrim.addColorStop(0.84, 'rgba(3, 6, 18, 0.72)');
    scrim.addColorStop(1, 'rgba(3, 6, 18, 0.92)');
  } else {
    scrim.addColorStop(0, 'rgba(3, 6, 18, 0.16)');
    scrim.addColorStop(0.55, 'rgba(3, 6, 18, 0.12)');
    scrim.addColorStop(1, 'rgba(3, 6, 18, 0.84)');
  }
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, dims.w, dims.h);

  // 4. Subtle Atmospheric Lighting & Style Accents (restrained when real photo/SVG is shown)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const fxWeight = hasRealVisual ? 0.34 : 1;

  // Ambient corner bloom
  const orbX = dims.w * (0.24 + Math.sin(clampedT * 0.55 + sceneIdx) * 0.12);
  const orbY = dims.h * (0.26 + Math.cos(clampedT * 0.45) * 0.08);
  const bloom = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, dims.w * 0.48);
  bloom.addColorStop(0, hexToRgba(sc.accent, 0.24 * fxWeight));
  bloom.addColorStop(0.55, hexToRgba(sc.accent, 0.07 * fxWeight));
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, dims.w, dims.h);

  // Style-matched subtle motion overlay (stronger only when pure backdrop)
  if (!hasRealVisual && (sc.visualMotif === 'grid' || opts.style === 'cyberpunk')) {
    const horizonY = dims.h * 0.56;
    ctx.strokeStyle = hexToRgba(sc.accent, 0.26);
    ctx.lineWidth = 1.4;
    for (let i = -10; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(dims.w / 2 + i * 26, horizonY);
      ctx.lineTo(dims.w / 2 + i * 195, dims.h);
      ctx.stroke();
    }
    const speedShift = (clampedT * 1.4) % 1;
    for (let r = 0; r < 10; r++) {
      const depth = Math.pow((r + speedShift) / 10, 2.2);
      const y = horizonY + depth * (dims.h - horizonY);
      ctx.globalAlpha = 0.08 + depth * 0.28;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(dims.w, y);
      ctx.stroke();
    }
  } else if (!hasRealVisual && sc.visualMotif === 'rings') {
    const cx = dims.w * 0.5;
    const cy = dims.h * 0.44;
    for (let r = 0; r < 4; r++) {
      const rad = Math.min(dims.w, dims.h) * (0.16 + r * 0.085) + Math.sin(clampedT * 2 + r) * 10;
      const rot = clampedT * (r % 2 === 0 ? 0.55 : -0.4) + r;
      ctx.strokeStyle = hexToRgba(sc.accent, 0.22);
      ctx.lineWidth = r === 2 ? 2.4 : 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, rot, rot + Math.PI * 1.35);
      ctx.stroke();
    }
  } else if (!hasRealVisual && (sc.visualMotif === 'aurora' || sc.visualMotif === 'waves')) {
    for (let w = 0; w < 3; w++) {
      ctx.beginPath();
      const baseWaveY = dims.h * (0.38 + w * 0.09);
      for (let x = 0; x <= dims.w; x += 24) {
        const y =
          baseWaveY +
          Math.sin(x * 0.0055 + clampedT * (1.5 + w * 0.4) + w * 1.4) * 44;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hexToRgba(sc.accent, 0.32 - w * 0.06);
      ctx.lineWidth = 5 - w;
      ctx.stroke();
    }
  }

  // Subtle floating dust / star bokeh
  if (!hasRealVisual || opts.style === 'cyberpunk' || opts.style === 'anime' || opts.style === 'blockbuster') {
    const starStep = hasRealVisual ? 2 : 1;
    for (let i = 0; i < stars.length; i += starStep) {
      const s = stars[i];
      const z =
        (((s.z - clampedT * (opts.style === 'anime' || opts.style === 'viral_reel' ? 0.2 : 0.1)) %
          1) +
          1) %
        1;
      const depth = Math.max(0.08, z);
      const px = dims.w * 0.5 + (s.x / depth) * dims.w * 0.48;
      const py = dims.h * 0.48 + (s.y / depth) * dims.h * 0.48;
      if (px < -10 || px > dims.w + 10 || py < -10 || py > dims.h + 10) continue;
      const radius = Math.min(3.5, (1 - depth) * s.size * 1.7);
      ctx.fillStyle = depth < 0.35 ? '#FFFFFF' : sc.accent;
      ctx.globalAlpha = Math.min(0.65, (1 - depth) * 0.65) * fxWeight;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const orb of bokehOrbs) {
    const bx = ((orb.x + clampedT * orb.driftX + 10) % 1) * dims.w;
    const by = ((orb.y + clampedT * orb.driftY + 10) % 1) * dims.h;
    const bGrad = ctx.createRadialGradient(bx, by, 2, bx, by, orb.radius);
    bGrad.addColorStop(0, hexToRgba(sc.accent, 0.14 * fxWeight));
    bGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bGrad;
    ctx.globalAlpha = (0.4 + 0.3 * Math.sin(clampedT * 1.3 + orb.phase)) * fxWeight;
    ctx.beginPath();
    ctx.arc(bx, by, orb.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 5. Sleek Lower-Third Cinema Typography (keeps top ~72% clean for the actual scene imagery!)
  const enterEase = easeOutCubic(Math.min(1, localT / 0.16));
  const exitAlpha = localT > 0.88 ? Math.max(0, (1 - localT) / 0.12) : 1;
  const textAlpha = Math.max(0, Math.min(1, enterEase * exitAlpha));
  const slideY = (1 - enterEase) * 20;
  const isVertical = storyboard.aspectRatio === '9:16';

  ctx.save();
  ctx.globalAlpha = textAlpha;

  const padX = Math.round(dims.w * (isVertical ? 0.075 : 0.06));
  const bottomMargin = opts.letterbox ? Math.round(dims.h * 0.115) : Math.round(dims.h * 0.07);
  const headlineSize = Math.round(
    dims.w * (isVertical ? 0.058 : opts.style === 'luxury' ? 0.036 : 0.041)
  );
  const capSize = Math.round(dims.w * (isVertical ? 0.029 : 0.0175));

  ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const headlineText =
    opts.style === 'blockbuster' || opts.style === 'cyberpunk'
      ? sc.headline.toUpperCase()
      : sc.headline;
  const headlineLines = wrapLines(headlineText, dims.w - padX * 2, 2);

  ctx.font = `500 ${capSize}px "Inter", system-ui, sans-serif`;
  const capLines = sc.caption ? wrapLines(sc.caption, dims.w - padX * 2, 2) : [];

  const capBlockH = capLines.length > 0 ? capLines.length * (capSize * 1.38) + 8 : 0;
  const headlineBlockH = headlineLines.length * (headlineSize * 1.14);
  const baseHeadlineY =
    dims.h - bottomMargin - capBlockH - headlineBlockH + headlineSize * 0.85 + slideY;

  // Accent vertical/horizontal lower-third kicker
  const kickerY = baseHeadlineY - headlineSize * 1.05;
  const kickerFontSize = Math.round(dims.w * (isVertical ? 0.021 : 0.0125));
  ctx.textAlign = 'left';
  ctx.fillStyle = sc.accent;
  ctx.fillRect(padX, kickerY - kickerFontSize * 0.75, 28 * enterEase, 3);
  ctx.font = `700 ${kickerFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(241, 246, 255, 0.92)';
  ctx.fillText(
    `SCENE 0${sceneIdx + 1} / 0${scenes.length}  ·  ${storyboard.title.slice(0, 38).toUpperCase()}`,
    padX + 38,
    kickerY - 1
  );

  // Main Headline
  ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#FFFFFF';
  headlineLines.forEach((line, idx) => {
    ctx.fillText(line, padX, baseHeadlineY + idx * (headlineSize * 1.14));
  });

  // Caption line
  if (capLines.length > 0) {
    ctx.font = `500 ${capSize}px "Inter", system-ui, sans-serif`;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(229, 238, 255, 0.94)';
    const capStartY = baseHeadlineY + headlineLines.length * (headlineSize * 1.14) + 6;
    capLines.forEach((line, idx) => {
      ctx.fillText(line, padX, capStartY + idx * (capSize * 1.38));
    });
  }
  ctx.restore();

  // 6. Subtle Cinema Light-Leak on Scene Cuts
  if (localSec < 0.22) {
    const flashAlpha = (1 - localSec / 0.22) * (sceneIdx === 0 ? 0.3 : 0.22);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const leakGrad = ctx.createLinearGradient(0, 0, dims.w, dims.h);
    leakGrad.addColorStop(0, hexToRgba(sc.accent, flashAlpha));
    leakGrad.addColorStop(0.5, `rgba(255,255,255,${flashAlpha * 0.4})`);
    leakGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leakGrad;
    ctx.fillRect(0, 0, dims.w, dims.h);
    ctx.restore();
  }

  // 7. Cinema Vignette & Light Film Grain
  const vig = ctx.createRadialGradient(
    dims.w / 2,
    dims.h / 2,
    dims.w * 0.32,
    dims.w / 2,
    dims.h / 2,
    dims.w * 0.76
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2, 4, 12, 0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, dims.w, dims.h);

  ctx.save();
  ctx.globalAlpha = 0.26;
  const gx = -((frameTick * 37) % 128);
  const gy = -((frameTick * 53) % 128);
  for (let x = gx; x < dims.w; x += 128) {
    for (let y = gy; y < dims.h; y += 128) {
      ctx.drawImage(grainCanvas, x, y);
    }
  }
  ctx.restore();

  // 8. Optional 2.39:1 Cinema Letterbox Bars + Sleek Progress Rail
  if (opts.letterbox) {
    const barH = Math.round(dims.h * 0.075);
    ctx.fillStyle = '#02040A';
    ctx.fillRect(0, 0, dims.w, barH);
    ctx.fillRect(0, dims.h - barH, dims.w, barH);
  }

  const railY = opts.letterbox ? dims.h - Math.round(dims.h * 0.036) : dims.h - 14;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(padX, railY, dims.w - padX * 2, 3);
  ctx.fillStyle = sc.accent || '#2E7BFF';
  ctx.fillRect(padX, railY, (dims.w - padX * 2) * (clampedT / Math.max(0.1, totalSec)), 3);
}

/**
 * Schedules a synchronized cinematic Web Audio score + transition risers.
 * Can route to a MediaStreamAudioDestinationNode (for WebM export) and/or speakers (for Live Cinema Player).
 */
export function startCinemaSoundtrackStream(params: {
  totalSec: number;
  sceneStartTimes: number[];
  style: CinemaVideoStyle;
  audioCtx?: AudioContext | null;
  connectToSpeakers?: boolean;
  startOffsetSec?: number;
}): { audioTrack: MediaStreamTrack | null; cleanup: () => void } {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return { audioTrack: null, cleanup: () => {} };

    const ownsCtx = !params.audioCtx;
    const audioCtx = params.audioCtx || new AudioCtx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }

    // If capturing for MediaRecorder and AudioContext is still suspended, skip audio track
    // so MediaRecorder never stalls waiting for audio frames.
    if (!params.connectToSpeakers && audioCtx.state !== 'running') {
      if (ownsCtx) {
        void audioCtx.close().catch(() => {});
      }
      return { audioTrack: null, cleanup: () => {} };
    }

    const offset = Math.max(0, params.startOffsetSec ?? 0);
    const remainingSec = Math.max(0.5, params.totalSec - offset);
    const dest = params.connectToSpeakers ? null : audioCtx.createMediaStreamDestination();
    const master = audioCtx.createGain();
    const now = audioCtx.currentTime + 0.03;

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(params.connectToSpeakers ? 0.38 : 0.52, now + 0.35);
    master.gain.setValueAtTime(
      params.connectToSpeakers ? 0.38 : 0.52,
      Math.max(now + 0.45, now + remainingSec - 0.85)
    );
    master.gain.linearRampToValueAtTime(0.001, now + remainingSec + 0.12);

    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp);
    if (dest) comp.connect(dest);
    if (params.connectToSpeakers) comp.connect(audioCtx.destination);

    const activeOscs: OscillatorNode[] = [];

    const chordsByStyle: Record<CinemaVideoStyle, number[][]> = {
      blockbuster: [
        [38, 50, 57, 62, 65],
        [34, 46, 53, 58, 62],
        [36, 48, 55, 60, 64],
        [33, 45, 52, 57, 61],
      ],
      viral_reel: [
        [45, 57, 60, 64, 67],
        [41, 53, 57, 60, 64],
        [36, 48, 55, 60, 64],
        [43, 55, 59, 62, 67],
      ],
      cyberpunk: [
        [36, 48, 51, 55, 60],
        [32, 44, 51, 56, 60],
        [34, 46, 53, 58, 62],
        [31, 43, 50, 55, 59],
      ],
      luxury: [
        [40, 52, 55, 59, 62],
        [36, 48, 52, 55, 59],
        [38, 50, 54, 57, 62],
        [35, 47, 50, 54, 59],
      ],
      anime: [
        [42, 54, 57, 61, 66],
        [38, 50, 54, 57, 62],
        [40, 52, 56, 59, 64],
        [45, 57, 61, 64, 69],
      ],
      documentary: [
        [36, 48, 55, 60, 62],
        [41, 53, 57, 60, 65],
        [45, 57, 60, 64, 69],
        [43, 55, 59, 62, 67],
      ],
    };

    const chords = chordsByStyle[params.style] || chordsByStyle.blockbuster;
    const barSec = Math.max(2.0, params.totalSec / Math.max(2, chords.length));

    chords.forEach((chord, idx) => {
      const chordStart = idx * barSec;
      const chordEnd = chordStart + barSec + 0.25;
      if (chordEnd <= offset || chordStart >= params.totalSec) return;
      const relStart = Math.max(0, chordStart - offset);
      const t0 = now + relStart;
      const dur = Math.max(0.25, Math.min(chordEnd - Math.max(offset, chordStart), remainingSec - relStart + 0.1));

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(params.style === 'cyberpunk' ? 1350 : 1050, t0);
      filter.frequency.linearRampToValueAtTime(params.style === 'blockbuster' ? 1950 : 1550, t0 + dur * 0.7);

      const padGain = audioCtx.createGain();
      padGain.gain.setValueAtTime(0.001, t0);
      padGain.gain.linearRampToValueAtTime(0.1, t0 + Math.min(0.3, dur * 0.3));
      padGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      filter.connect(padGain);
      padGain.connect(master);

      chord.forEach((midi, noteIdx) => {
        const osc = audioCtx.createOscillator();
        osc.type = noteIdx === 0 ? 'sine' : params.style === 'cyberpunk' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);
        osc.detune.setValueAtTime((noteIdx - 2) * 5, t0);
        osc.connect(filter);
        osc.start(t0);
        osc.stop(t0 + dur + 0.04);
        activeOscs.push(osc);
      });
    });

    const pulseStep = params.style === 'viral_reel' || params.style === 'anime' ? 0.25 : 0.375;
    const totalSteps = Math.floor(params.totalSec / pulseStep);
    for (let s = 0; s < totalSteps; s++) {
      const absSec = s * pulseStep;
      if (absSec < offset) continue;
      const t = now + (absSec - offset);
      const chord = chords[Math.floor(absSec / barSec) % chords.length];

      if (s % 2 === 0 && params.style !== 'documentary') {
        const kickOsc = audioCtx.createOscillator();
        const kickGain = audioCtx.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(116, t);
        kickOsc.frequency.exponentialRampToValueAtTime(36, t + 0.14);
        kickGain.gain.setValueAtTime(0.22, t);
        kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        kickOsc.connect(kickGain);
        kickGain.connect(master);
        kickOsc.start(t);
        kickOsc.stop(t + 0.2);
        activeOscs.push(kickOsc);
      }

      const arpNote = chord[1 + (s % (chord.length - 1))] + 12;
      const arpOsc = audioCtx.createOscillator();
      const arpGain = audioCtx.createGain();
      arpOsc.type = params.style === 'luxury' ? 'sine' : 'triangle';
      arpOsc.frequency.setValueAtTime(midiToFreq(arpNote), t);
      arpGain.gain.setValueAtTime(0.001, t);
      arpGain.gain.linearRampToValueAtTime(0.05, t + 0.015);
      arpGain.gain.exponentialRampToValueAtTime(0.001, t + pulseStep * 1.35);
      arpOsc.connect(arpGain);
      arpGain.connect(master);
      arpOsc.start(t);
      arpOsc.stop(t + pulseStep * 1.45);
      activeOscs.push(arpOsc);
    }

    for (const cutTime of params.sceneStartTimes) {
      if (cutTime < offset) continue;
      const t = now + (cutTime - offset);
      const boomOsc = audioCtx.createOscillator();
      const boomGain = audioCtx.createGain();
      boomOsc.type = 'sine';
      boomOsc.frequency.setValueAtTime(90, t);
      boomOsc.frequency.exponentialRampToValueAtTime(28, t + 0.4);
      boomGain.gain.setValueAtTime(0.28, t);
      boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      boomOsc.connect(boomGain);
      boomGain.connect(master);
      boomOsc.start(t);
      boomOsc.stop(t + 0.5);
      activeOscs.push(boomOsc);
    }

    const audioTrack = dest ? dest.stream.getAudioTracks()[0] || null : null;
    const cleanup = () => {
      try {
        master.gain.cancelScheduledValues(audioCtx.currentTime);
        master.gain.setValueAtTime(0.0001, audioCtx.currentTime);
        for (const osc of activeOscs) {
          try {
            osc.stop();
          } catch {
            // already stopped
          }
        }
        master.disconnect();
        comp.disconnect();
        audioTrack?.stop();
        if (ownsCtx) {
          void audioCtx.close().catch(() => {});
        }
      } catch {
        // Ignore cleanup errors
      }
    };
    return { audioTrack, cleanup };
  } catch {
    return { audioTrack: null, cleanup: () => {} };
  }
}

/**
 * Exports a prepared AI-directed multi-scene cinema storyboard to a real downloadable WebM video
 * using accurate real-time clock pacing, timesliced MediaRecorder chunks, and safe audio muxing.
 */
export async function renderStoryboardToWebm(params: {
  storyboard: VideoStoryboard;
  sourceImageUrl?: string | null;
  visualMode?: CinemaVisualMode;
  preparedAssets?: PreparedCinemaAssets | null;
  unlockedAudioCtx?: AudioContext | null;
  canvas: HTMLCanvasElement;
  style?: CinemaVideoStyle;
  includeAudio?: boolean;
  letterbox?: boolean;
  onProgress?: (pct: number) => void;
}): Promise<{ blob: Blob; url: string; mimeType: string; hasAudio: boolean }> {
  const {
    storyboard,
    sourceImageUrl,
    visualMode = 'hybrid',
    preparedAssets,
    unlockedAudioCtx,
    canvas,
    style = 'blockbuster',
    includeAudio = true,
    letterbox = storyboard.aspectRatio === '16:9',
    onProgress,
  } = params;

  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error(
      'Direct WebM video export is not supported in this browser, but you can watch your film in the Live Cinema Player above.'
    );
  }

  const ownsAssets = !preparedAssets;
  const assets =
    preparedAssets ||
    (await prepareCinemaAssets({ storyboard, sourceImageUrl, visualMode }));

  try {
    canvas.width = assets.dims.w;
    canvas.height = assets.dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is not available.');

    const fps = 30;
    const totalSec = assets.totalSec;

    // Draw initial frame before starting captureStream so frame 0 is never black
    drawCinemaFrame(ctx, assets, storyboard, 0, { style, letterbox, frameTick: 0 });

    const videoStream = canvas.captureStream(fps);
    let audioHandle: { audioTrack: MediaStreamTrack | null; cleanup: () => void } = {
      audioTrack: null,
      cleanup: () => {},
    };

    if (includeAudio) {
      audioHandle = startCinemaSoundtrackStream({
        totalSec,
        sceneStartTimes: assets.sceneStartTimes,
        style,
        audioCtx: unlockedAudioCtx,
        connectToSpeakers: false,
      });
    }

    const combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...(audioHandle.audioTrack ? [audioHandle.audioTrack] : []),
    ]);

    const mimeCandidates = audioHandle.audioTrack
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ]
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

    let recorder: MediaRecorder;
    let hasAudio = Boolean(audioHandle.audioTrack);
    try {
      recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 5_500_000,
        ...(hasAudio ? { audioBitsPerSecond: 128_000 } : {}),
      });
    } catch {
      hasAudio = false;
      audioHandle.cleanup();
      recorder = new MediaRecorder(videoStream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : '',
        videoBitsPerSecond: 4_500_000,
      });
    }

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const recordingFinished = new Promise<Blob>((resolve, reject) => {
      recorder.onerror = () => {
        audioHandle.cleanup();
        reject(new Error('Video encoder encountered an error on this device.'));
      };
      recorder.onstop = () => {
        audioHandle.cleanup();
        videoStream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        if (blob.size < 512) {
          reject(new Error('Exported video file was empty. Use the Live Cinema Player above or try Chrome desktop.'));
          return;
        }
        resolve(blob);
      };
    });

    // Timeslice chunks every 250ms for reliable memory & flush behavior on Android/Chrome
    recorder.start(250);

    const startTimeMs = performance.now();
    let frameTick = 0;
    let lastReportedPct = -1;

    await new Promise<void>((resolve) => {
      const step = () => {
        const elapsedSec = (performance.now() - startTimeMs) / 1000;
        if (elapsedSec >= totalSec) {
          drawCinemaFrame(ctx, assets, storyboard, totalSec, { style, letterbox, frameTick });
          onProgress?.(100);
          resolve();
          return;
        }

        drawCinemaFrame(ctx, assets, storyboard, elapsedSec, {
          style,
          letterbox,
          frameTick: frameTick++,
        });

        const pct = Math.min(99, Math.round((elapsedSec / totalSec) * 100));
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          onProgress?.(pct);
        }

        window.setTimeout(step, Math.round(1000 / fps));
      };
      step();
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    const blob = await recordingFinished;
    const url = URL.createObjectURL(blob);
    return { blob, url, mimeType: mimeType || 'video/webm', hasAudio };
  } finally {
    if (ownsAssets) {
      assets.cleanup();
    }
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeSafeHttpUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or dangerous URL schemes (javascript:, data:, vbscript:, etc.)
  }
  return null;
}

export function buildStandalonePresentationHtml(deck: PresentationDeck): string {
  const isLight = deck.theme === 'editorial';
  const bg = isLight ? '#F8FAFD' : deck.theme === 'slate' ? '#0D1322' : '#060913';
  const card = isLight ? '#FFFFFF' : '#0D152B';
  const fg = isLight ? '#0F172A' : '#F4F7FC';
  const muted = isLight ? '#475569' : '#9AA9C6';

  const slidesJson = JSON.stringify(deck.slides)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\//g, '\\u002f');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(deck.title)} — APEXNOVA Presentation</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: ${bg}; color: ${fg}; min-height: 100vh; display: flex; flex-direction: column; }
  .stage { flex: 1; display: grid; place-items: center; padding: 32px; }
  .slide { width: min(1040px, 100%); aspect-ratio: 16/9; background: ${card}; border: 1px solid rgba(46,123,255,0.28); border-radius: 22px; padding: 48px 56px; display: flex; flex-direction: column; justify-content: center; box-shadow: 0 24px 64px rgba(0,0,0,0.35); position: relative; }
  .kicker { font-size: 12px; letter-spacing: 0.16em; text-transform: uppercase; color: #2E7BFF; font-weight: 700; margin-bottom: 12px; }
  h1 { font-size: clamp(28px, 4vw, 48px); margin: 0 0 12px; line-height: 1.12; }
  .sub { font-size: 18px; color: ${muted}; margin: 0 0 24px; }
  ul { margin: 8px 0 0; padding-left: 22px; display: grid; gap: 12px; font-size: 18px; line-height: 1.45; }
  .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-top: 20px; }
  .metric { padding: 18px; border-radius: 14px; border: 1px solid rgba(46,123,255,0.25); background: rgba(46,123,255,0.06); }
  .metric-val { font-size: 30px; font-weight: 800; color: #2E7BFF; }
  .metric-lbl { font-size: 13px; font-weight: 700; margin-top: 4px; }
  .metric-note { font-size: 12px; color: ${muted}; margin-top: 4px; }
  .bar { padding: 14px 24px; border-top: 1px solid rgba(148,163,184,0.18); display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  button { background: #2E7BFF; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 600; cursor: pointer; }
  button.sec { background: transparent; color: ${fg}; border: 1px solid rgba(148,163,184,0.35); }
  .notes { max-width: 1040px; width: 100%; margin: 16px auto 0; font-size: 13px; color: ${muted}; }
  @media print { .bar { display: none; } }
</style>
</head>
<body>
<div class="stage">
  <div id="slide" class="slide"></div>
  <div id="notes" class="notes"></div>
</div>
<div class="bar">
  <div style="font-size:13px;color:${muted}">${escapeHtml(deck.title)} · Use ← / → keys</div>
  <div style="display:flex;gap:8px;align-items:center">
    <button class="sec" onclick="prev()">Prev</button>
    <span id="counter" style="font-size:13px;font-weight:700"></span>
    <button onclick="next()">Next</button>
    <button class="sec" onclick="window.print()">Print / PDF</button>
  </div>
</div>
<script>
const slides = ${slidesJson};
let idx = 0;
function esc(t){return String(t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function render(){
  const s = slides[idx];
  const el = document.getElementById('slide');
  let body = '';
  if (s.metrics && s.metrics.length) {
    body += '<div class="metrics">' + s.metrics.map(m => '<div class="metric"><div class="metric-val">'+esc(m.value)+'</div><div class="metric-lbl">'+esc(m.label)+'</div><div class="metric-note">'+esc(m.note)+'</div></div>').join('') + '</div>';
  }
  if (s.bullets && s.bullets.length) {
    body += '<ul>' + s.bullets.map(b => '<li>'+esc(b)+'</li>').join('') + '</ul>';
  }
  el.innerHTML = '<div class="kicker">Slide ' + (idx+1) + ' of ' + slides.length + ' · ' + esc(s.layout) + '</div><h1>' + esc(s.heading) + '</h1>' + (s.subheading ? '<p class="sub">' + esc(s.subheading) + '</p>' : '') + body;
  document.getElementById('notes').textContent = s.speakerNotes ? 'Speaker Notes: ' + s.speakerNotes : '';
  document.getElementById('counter').textContent = (idx+1) + ' / ' + slides.length;
}
function prev(){ idx = Math.max(0, idx-1); render(); }
function next(){ idx = Math.min(slides.length-1, idx+1); render(); }
window.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === ' ') next(); if (e.key === 'ArrowLeft') prev(); });
render();
</script>
</body>
</html>`;
}

export function buildStandaloneReportHtml(report: ExecutiveReportResult): string {
  const htmlBody = escapeHtml(report.markdownBody)
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/\n{2,}/g, '</p><p>');

  const sourcesHtml =
    report.sources.length > 0
      ? `<h2>Verified Sources</h2><ul>${report.sources
          .map((s) => {
            const safeHref = sanitizeSafeHttpUrl(s.uri);
            if (!safeHref) {
              return `<li>${escapeHtml(s.title)}</li>`;
            }
            return `<li><a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title)}</a> (${escapeHtml(s.domain || safeHref)})</li>`;
          })
          .join('')}</ul>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(report.title)} — APEXNOVA Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0F172A; background: #F8FAFD; margin: 0; padding: 32px 18px; line-height: 1.65; }
  main { max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #E2E8F0; border-radius: 16px; padding: 40px 44px; }
  .meta { font-size: 12px; text-transform: uppercase; letter-spacing: 0.14em; color: #2E7BFF; font-weight: 700; }
  h1 { font-size: 30px; margin: 8px 0 18px; line-height: 1.2; }
  h2 { font-size: 20px; margin-top: 28px; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; }
  h3 { font-size: 16px; margin-top: 18px; }
  li { margin-bottom: 6px; }
  a { color: #1D64E8; }
  @media print { body { background: #fff; padding: 0; } main { border: 0; padding: 0; } }
</style>
</head>
<body>
<main>
  <div class="meta">ApexNova AI · ${escapeHtml(report.reportType)} Report · ${escapeHtml(report.generatedAt)}</div>
  <p>${htmlBody}</p>
  ${sourcesHtml}
</main>
</body>
</html>`;
}

export function buildWorkbookXlsxBlob(workbook: SpreadsheetWorkbookResult): Blob {
  const wb = XLSX.utils.book_new();
  for (const sheet of workbook.sheets) {
    const aoa: Array<Array<string | number>> = [sheet.columns, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = sheet.columns.map((col, colIdx) => {
      const maxLen = Math.max(
        col.length,
        ...sheet.rows.map((r) => String(r[colIdx] ?? '').length)
      );
      return { wch: Math.min(42, Math.max(12, maxLen + 3)) };
    });
    const safeSheetName = sheet.name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet1';
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  }
  const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([arrayBuf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function buildSheetCsvString(sheet: SpreadsheetSheet): string {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    sheet.columns.map(escapeCell).join(','),
    ...sheet.rows.map((r) => r.map(escapeCell).join(',')),
  ];
  return lines.join('\r\n');
}

export function buildStandaloneDocumentHtml(doc: RichDocumentResult): string {
  const sectionsHtml = doc.sections
    .map((sec) => {
      const paras = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      const bullets =
        sec.bullets.length > 0
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
      return `<section><h2>${escapeHtml(sec.heading)}</h2>${paras}${bullets}</section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(doc.title)}</title>
<style>
  body { font-family: Georgia, "Times New Roman", system-ui, serif; color: #0F172A; background: #F8FAFD; margin: 0; padding: 36px 20px; line-height: 1.7; }
  main { max-width: 820px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 48px 54px; }
  .kicker { font-family: system-ui, -apple-system, sans-serif; font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #2E7BFF; font-weight: 700; }
  h1 { font-family: system-ui, -apple-system, sans-serif; font-size: 32px; margin: 8px 0 8px; line-height: 1.18; color: #060913; }
  .subtitle { font-family: system-ui, -apple-system, sans-serif; font-size: 16px; color: #475569; margin: 0 0 28px; }
  h2 { font-family: system-ui, -apple-system, sans-serif; font-size: 19px; margin: 28px 0 10px; color: #0F172A; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; }
  p { margin: 0 0 12px; font-size: 15px; }
  ul { margin: 8px 0 14px; padding-left: 22px; }
  li { margin-bottom: 6px; font-size: 15px; }
  @media print { body { background: #fff; padding: 0; } main { border: 0; padding: 0; } }
</style>
</head>
<body>
<main>
  <div class="kicker">ApexNova AI DOCUMENT · ${escapeHtml(doc.docType.replace('_', ' '))} · ${escapeHtml(doc.generatedAt)}</div>
  <h1>${escapeHtml(doc.title)}</h1>
  ${doc.subtitle ? `<p class="subtitle">${escapeHtml(doc.subtitle)}</p>` : ''}
  ${sectionsHtml}
</main>
</body>
</html>`;
}

