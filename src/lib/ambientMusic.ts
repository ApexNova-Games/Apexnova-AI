// Pure Web Audio API ambient soundtrack synthesizer — zero audio file bloat, instant playback,
// automatic voice/TTS ducking, global mute awareness, and subscription-tiered soundscapes.
import { useEffect, useState } from 'react';
import type { EntitlementTier } from '../types/apex';
import { isSoundMuted } from './soundEffects';
import { subscribeAudioPlayback } from './audioPlaybackBus';

export type AmbientTrackId =
  | 'calm_drift'
  | 'lofi_pulse'
  | 'cosmic_pad'
  | 'alpha_focus'
  | 'sovereign_horizon';

export interface AmbientTrackDef {
  id: AmbientTrackId;
  name: string;
  subtitle: string;
  requiredTier: EntitlementTier;
  tempoLabel: string;
  accentColor: string;
  baseFreqs: number[];
  waveform: OscillatorType;
  filterCutoffHz: number;
  chordStepSec: number;
}

export const AMBIENT_TRACKS: AmbientTrackDef[] = [
  {
    id: 'calm_drift',
    name: 'Studio Drift',
    subtitle: 'Free warm pastel pad for calm everyday focus',
    requiredTier: 'free',
    tempoLabel: 'Subtle · Free',
    accentColor: '#2E7BFF',
    baseFreqs: [130.81, 164.81, 196.0, 246.94],
    waveform: 'sine',
    filterCutoffHz: 520,
    chordStepSec: 6.5,
  },
  {
    id: 'lofi_pulse',
    name: 'Midnight Lo-Fi Pulse',
    subtitle: 'Warm Rhodes harmonic drift for late-night building',
    requiredTier: 'starter',
    tempoLabel: 'Starter+',
    accentColor: '#06B6D4',
    baseFreqs: [146.83, 174.61, 220.0, 261.63],
    waveform: 'triangle',
    filterCutoffHz: 460,
    chordStepSec: 5.2,
  },
  {
    id: 'cosmic_pad',
    name: 'Cosmic Nebula Pad',
    subtitle: 'Airy space fifths & celestial harmonic shimmer',
    requiredTier: 'plus',
    tempoLabel: 'Plus+',
    accentColor: '#8B5CF6',
    baseFreqs: [110.0, 164.81, 220.0, 329.63],
    waveform: 'sine',
    filterCutoffHz: 680,
    chordStepSec: 7.4,
  },
  {
    id: 'alpha_focus',
    name: 'Alpha Deep Focus',
    subtitle: 'Binaural-inspired deep reasoning ambiance',
    requiredTier: 'pro',
    tempoLabel: 'Pro+',
    accentColor: '#10B981',
    baseFreqs: [174.61, 184.61, 261.63, 349.23],
    waveform: 'sine',
    filterCutoffHz: 410,
    chordStepSec: 8.0,
  },
  {
    id: 'sovereign_horizon',
    name: 'Golden Sovereign Horizon',
    subtitle: 'Lush studio-grade flagship orchestral pad evolution',
    requiredTier: 'sovereign',
    tempoLabel: 'Sovereign Max',
    accentColor: '#F59E0B',
    baseFreqs: [130.81, 196.0, 246.94, 293.66],
    waveform: 'triangle',
    filterCutoffHz: 760,
    chordStepSec: 6.0,
  },
];

export interface AmbientMusicState {
  enabled: boolean;
  volume: number; // 0..1 (capped internally for subtle background level)
  trackId: AmbientTrackId;
  playingNow: boolean;
}

const STORAGE_ENABLED_KEY = 'apexnova_ambient_music_enabled_v1';
const STORAGE_VOL_KEY = 'apexnova_ambient_music_volume_v1';
const STORAGE_TRACK_KEY = 'apexnova_ambient_music_track_v1';

const TIER_RANK: Record<EntitlementTier, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  pro: 3,
  ultra: 4,
  sovereign: 5,
  founder: 6,
};

export function isAmbientTrackUnlocked(
  trackId: AmbientTrackId,
  userTier: EntitlementTier = 'free'
): boolean {
  const track = AMBIENT_TRACKS.find((t) => t.id === trackId);
  if (!track) return false;
  return (TIER_RANK[userTier] ?? 0) >= (TIER_RANK[track.requiredTier] ?? 0);
}

function readStoredEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(STORAGE_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredVolume(): number {
  try {
    if (typeof window === 'undefined') return 0.35;
    const raw = Number(window.localStorage.getItem(STORAGE_VOL_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
    return 0.35;
  } catch {
    return 0.35;
  }
}

function readStoredTrackId(): AmbientTrackId {
  try {
    if (typeof window === 'undefined') return 'calm_drift';
    const raw = window.localStorage.getItem(STORAGE_TRACK_KEY) as AmbientTrackId | null;
    if (raw && AMBIENT_TRACKS.some((t) => t.id === raw)) return raw;
    return 'calm_drift';
  } catch {
    return 'calm_drift';
  }
}

let musicState: AmbientMusicState = {
  enabled: readStoredEnabled(),
  volume: readStoredVolume(),
  trackId: readStoredTrackId(),
  playingNow: false,
};

let duckingForVoice = false;
const listeners = new Set<() => void>();
let playbackBusBound = false;

interface ActiveSynthGraph {
  ctx: AudioContext;
  masterGain: GainNode;
  filter: BiquadFilterNode;
  oscs: OscillatorNode[];
  lfoOsc: OscillatorNode;
  chordTimer: number;
  trackId: AmbientTrackId;
}

let activeGraph: ActiveSynthGraph | null = null;

function notifyListeners() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  }
}

function computeTargetGain(state: AmbientMusicState): number {
  if (!state.enabled || isSoundMuted()) return 0;
  // Subtle ambient ceiling (max ~0.075 raw amplitude so it never overpowers UI or speech)
  const base = Math.max(0, Math.min(1, state.volume)) * 0.075;
  return duckingForVoice ? base * 0.22 : base;
}

function bindPlaybackBus() {
  if (playbackBusBound || typeof window === 'undefined') return;
  playbackBusBound = true;
  subscribeAudioPlayback((active) => {
    const nextDuck = Boolean(active && active.active && !active.paused);
    if (nextDuck !== duckingForVoice) {
      duckingForVoice = nextDuck;
      syncSynthGain();
    }
  });
}

function syncSynthGain() {
  if (!activeGraph) return;
  const { ctx, masterGain } = activeGraph;
  try {
    const target = computeTargetGain(musicState);
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.28);
  } catch {
    // ignore closed AudioContext
  }
}

export function stopAmbientMusic(): void {
  if (activeGraph) {
    const g = activeGraph;
    activeGraph = null;
    try {
      window.clearInterval(g.chordTimer);
    } catch {
      // ignore
    }
    try {
      g.masterGain.gain.setTargetAtTime(0.0001, g.ctx.currentTime, 0.15);
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      for (const osc of g.oscs) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        g.lfoOsc.stop();
        g.lfoOsc.disconnect();
        g.filter.disconnect();
        g.masterGain.disconnect();
        void g.ctx.close();
      } catch {
        // ignore
      }
    }, 240);
  }
  if (musicState.playingNow) {
    musicState = { ...musicState, playingNow: false };
    notifyListeners();
  }
}

export function startAmbientMusic(): boolean {
  if (typeof window === 'undefined') return false;
  bindPlaybackBus();
  if (!musicState.enabled || isSoundMuted()) {
    stopAmbientMusic();
    return false;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  if (activeGraph && activeGraph.trackId === musicState.trackId) {
    if (activeGraph.ctx.state === 'suspended') {
      void activeGraph.ctx.resume().catch(() => {});
    }
    syncSynthGain();
    if (!musicState.playingNow) {
      musicState = { ...musicState, playingNow: true };
      notifyListeners();
    }
    return true;
  }

  stopAmbientMusic();

  try {
    const track = AMBIENT_TRACKS.find((t) => t.id === musicState.trackId) || AMBIENT_TRACKS[0];
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = track.filterCutoffHz;
    filter.Q.value = 0.7;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    const oscs: OscillatorNode[] = [];
    const chordRatios = [
      [1, 1, 1, 1],
      [0.8909, 1, 1.1225, 1],
      [0.9439, 1.0595, 1, 0.9439],
    ];
    let step = 0;

    track.baseFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = track.waveform;
      osc.frequency.value = freq;
      osc.detune.value = (idx % 2 === 0 ? -1 : 1) * (3 + idx * 1.5);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 0.24 / track.baseFreqs.length;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start();
      oscs.push(osc);
    });

    // Slow warm breathing LFO on the lowpass cutoff
    const lfoOsc = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 0.09;
    lfoGain.gain.value = 110;
    lfoOsc.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfoOsc.start();

    const chordTimer = window.setInterval(() => {
      step = (step + 1) % chordRatios.length;
      const mults = chordRatios[step];
      oscs.forEach((osc, i) => {
        try {
          const base = track.baseFreqs[i] ?? 220;
          osc.frequency.setTargetAtTime(base * (mults[i] ?? 1), ctx.currentTime, 1.2);
        } catch {
          // ignore
        }
      });
    }, Math.round(track.chordStepSec * 1000));

    activeGraph = {
      ctx,
      masterGain,
      filter,
      oscs,
      lfoOsc,
      chordTimer,
      trackId: track.id,
    };

    musicState = { ...musicState, playingNow: true };
    syncSynthGain();
    notifyListeners();
    return true;
  } catch {
    return false;
  }
}

export function setAmbientMusicEnabled(enabled: boolean): void {
  musicState = { ...musicState, enabled };
  try {
    window.localStorage.setItem(STORAGE_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  if (enabled) {
    startAmbientMusic();
  } else {
    stopAmbientMusic();
  }
  notifyListeners();
}

export function setAmbientMusicVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.35));
  musicState = { ...musicState, volume: clamped };
  try {
    window.localStorage.setItem(STORAGE_VOL_KEY, String(clamped));
  } catch {
    // ignore
  }
  syncSynthGain();
  notifyListeners();
}

export function setAmbientMusicTrack(
  trackId: AmbientTrackId,
  userTier: EntitlementTier = 'free'
): { ok: boolean; reason?: string } {
  if (!isAmbientTrackUnlocked(trackId, userTier)) {
    const track = AMBIENT_TRACKS.find((t) => t.id === trackId);
    return {
      ok: false,
      reason: `Upgrade to ${track?.tempoLabel || 'a paid plan'} in the Shop to unlock "${track?.name || trackId}".`,
    };
  }
  musicState = { ...musicState, trackId };
  try {
    window.localStorage.setItem(STORAGE_TRACK_KEY, trackId);
  } catch {
    // ignore
  }
  if (musicState.enabled) {
    startAmbientMusic();
  }
  notifyListeners();
  return { ok: true };
}

export function ensureUnlockedAmbientTrackForTier(userTier: EntitlementTier): void {
  if (!isAmbientTrackUnlocked(musicState.trackId, userTier)) {
    musicState = { ...musicState, trackId: 'calm_drift' };
    try {
      window.localStorage.setItem(STORAGE_TRACK_KEY, 'calm_drift');
    } catch {
      // ignore
    }
    if (musicState.enabled) startAmbientMusic();
    notifyListeners();
  }
}

export function getAmbientMusicState(): AmbientMusicState {
  return musicState;
}

export function useAmbientMusicSettings(): AmbientMusicState {
  const [snap, setSnap] = useState<AmbientMusicState>(musicState);
  useEffect(() => {
    const sync = () => setSnap({ ...musicState });
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return snap;
}
