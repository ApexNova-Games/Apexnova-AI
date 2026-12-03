import { VOICE_PLAYBACK_SPEEDS, type VoicePlaybackSpeed } from '../types/apex';

export interface AudioPlaybackSnapshot {
  active: boolean;
  paused: boolean;
  speed: VoicePlaybackSpeed;
  sourceLabel: string;
  ownerId: string | null;
}

type AudioBusListener = (snapshot: AudioPlaybackSnapshot) => void;
type MicToggleListener = () => void;

let activeAudioEl: HTMLAudioElement | null = null;
let activeSpeechActive = false;
let activePaused = false;
let activeSourceLabel = '';
let activeOwnerId: string | null = null;
let activeStopCallback: (() => void) | null = null;
let globalSpeed: VoicePlaybackSpeed = 1;

const busListeners = new Set<AudioBusListener>();
const micToggleListeners = new Set<MicToggleListener>();

export function normalizePlaybackSpeed(rate?: number): VoicePlaybackSpeed {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return 1;
  let closest: VoicePlaybackSpeed = 1;
  let minDiff = Infinity;
  for (const s of VOICE_PLAYBACK_SPEEDS) {
    const diff = Math.abs(s - rate);
    if (diff < minDiff) {
      minDiff = diff;
      closest = s;
    }
  }
  return closest;
}

export function getAudioPlaybackSnapshot(): AudioPlaybackSnapshot {
  return {
    active: Boolean(activeAudioEl) || activeSpeechActive,
    paused: activePaused,
    speed: globalSpeed,
    sourceLabel: activeSourceLabel,
    ownerId: activeOwnerId,
  };
}

function notifyBus() {
  const snap = getAudioPlaybackSnapshot();
  busListeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeAudioPlayback(listener: AudioBusListener): () => void {
  busListeners.add(listener);
  listener(getAudioPlaybackSnapshot());
  return () => {
    busListeners.delete(listener);
  };
}

export function setGlobalPlaybackSpeed(rate: number): VoicePlaybackSpeed {
  const normalized = normalizePlaybackSpeed(rate);
  globalSpeed = normalized;
  if (activeAudioEl) {
    try {
      activeAudioEl.playbackRate = normalized;
    } catch {
      // ignore
    }
  }
  notifyBus();
  return normalized;
}

export function getGlobalPlaybackSpeed(): VoicePlaybackSpeed {
  return globalSpeed;
}

export function stopAllAudioPlayback(): void {
  const prevCallback = activeStopCallback;
  activeStopCallback = null;

  if (activeAudioEl) {
    const el = activeAudioEl;
    activeAudioEl = null;
    try {
      el.onended = null;
      el.onerror = null;
      el.pause();
      el.currentTime = 0;
    } catch {
      // ignore
    }
  }

  if (activeSpeechActive || (typeof window !== 'undefined' && 'speechSynthesis' in window)) {
    activeSpeechActive = false;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }

  activePaused = false;
  activeSourceLabel = '';
  activeOwnerId = null;
  notifyBus();

  if (prevCallback) {
    try {
      prevCallback();
    } catch {
      // ignore
    }
  }
}

export function registerAudioElementPlayback(
  audio: HTMLAudioElement,
  sourceLabel: string,
  options?: {
    speed?: number;
    ownerId?: string;
    onEnd?: () => void;
    onError?: () => void;
  }
): void {
  stopAllAudioPlayback();

  const speed = options?.speed !== undefined ? normalizePlaybackSpeed(options.speed) : globalSpeed;
  globalSpeed = speed;
  audio.playbackRate = speed;

  activeAudioEl = audio;
  activeSpeechActive = false;
  activePaused = false;
  activeSourceLabel = sourceLabel;
  activeOwnerId = options?.ownerId ?? null;
  activeStopCallback = options?.onEnd ?? null;

  const finalize = (isError: boolean) => {
    if (activeAudioEl === audio) {
      activeAudioEl = null;
      activePaused = false;
      activeSourceLabel = '';
      activeOwnerId = null;
      activeStopCallback = null;
      notifyBus();
    }
    if (isError) {
      options?.onError?.();
    } else {
      options?.onEnd?.();
    }
  };

  audio.onended = () => finalize(false);
  audio.onerror = () => finalize(true);
  notifyBus();
}

export function registerSpeechSynthesisPlayback(
  utterance: SpeechSynthesisUtterance,
  sourceLabel: string,
  options?: {
    speed?: number;
    ownerId?: string;
    onEnd?: () => void;
    onError?: () => void;
  }
): void {
  stopAllAudioPlayback();

  const speed = options?.speed !== undefined ? normalizePlaybackSpeed(options.speed) : globalSpeed;
  globalSpeed = speed;
  utterance.rate = speed;

  activeAudioEl = null;
  activeSpeechActive = true;
  activePaused = false;
  activeSourceLabel = sourceLabel;
  activeOwnerId = options?.ownerId ?? null;
  activeStopCallback = options?.onEnd ?? null;

  const finalize = (isError: boolean) => {
    if (activeSpeechActive) {
      activeSpeechActive = false;
      activePaused = false;
      activeSourceLabel = '';
      activeOwnerId = null;
      activeStopCallback = null;
      notifyBus();
    }
    if (isError) {
      options?.onError?.();
    } else {
      options?.onEnd?.();
    }
  };

  utterance.onend = () => finalize(false);
  utterance.onerror = () => finalize(true);
  notifyBus();
}

/**
 * Globally pauses or resumes whichever AI audio output is currently playing.
 * Returns 'paused' | 'resumed' | 'idle'.
 */
export function togglePauseGlobalAudio(): 'paused' | 'resumed' | 'idle' {
  if (activeAudioEl) {
    if (activeAudioEl.paused) {
      activePaused = false;
      activeAudioEl.playbackRate = globalSpeed;
      activeAudioEl.play().catch(() => {});
      notifyBus();
      return 'resumed';
    }
    activeAudioEl.pause();
    activePaused = true;
    notifyBus();
    return 'paused';
  }

  if (activeSpeechActive && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (activePaused || window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        activePaused = false;
        notifyBus();
        return 'resumed';
      }
      window.speechSynthesis.pause();
      activePaused = true;
      notifyBus();
      return 'paused';
    } catch {
      stopAllAudioPlayback();
      return 'paused';
    }
  }

  return 'idle';
}

export function subscribeGlobalMicToggle(listener: MicToggleListener): () => void {
  micToggleListeners.add(listener);
  return () => {
    micToggleListeners.delete(listener);
  };
}

export function dispatchGlobalMicToggle(): boolean {
  if (micToggleListeners.size === 0) return false;
  // Trigger the most recently mounted listener (e.g. ConversationalVoiceView takes priority over ChatComposer when open)
  const arr = Array.from(micToggleListeners);
  const topListener = arr[arr.length - 1];
  try {
    topListener();
    return true;
  } catch {
    return false;
  }
}
