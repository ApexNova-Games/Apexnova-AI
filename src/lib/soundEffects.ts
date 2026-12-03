import { useEffect, useState } from 'react';

const MUTE_STORAGE_KEY = 'apexnova_sound_muted';
const MUTE_EVENT = 'apexnova:sound-mute-changed';

export type UiSoundKind =
  | 'send'
  | 'receive'
  | 'ai_ding'
  | 'announcement'
  | 'open'
  | 'close'
  | 'click'
  | 'pop'
  | 'copy'
  | 'notify'
  | 'ring'
  | 'success'
  | 'error';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(MUTE_EVENT, { detail: { muted } }));
  } catch {
    // ignore storage errors
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  if (!next) {
    playUiSound('success');
  }
  return next;
}

export function useSoundMuted(): [boolean, (muted: boolean) => void] {
  const [muted, setMutedState] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    const onCustom = (evt: Event) => {
      const detail = (evt as CustomEvent<{ muted: boolean }>).detail;
      if (detail && typeof detail.muted === 'boolean') {
        setMutedState(detail.muted);
      } else {
        setMutedState(isSoundMuted());
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === MUTE_STORAGE_KEY) {
        setMutedState(evt.newValue === 'true');
      }
    };
    window.addEventListener(MUTE_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MUTE_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return [muted, setSoundMuted];
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
  slideToFreq?: number
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideToFreq) {
    osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Synthesizes crisp, subtle, pleasant UI chimes using Web Audio API.
 * Strictly respects the global Settings Mute toggle.
 */
export function playUiSound(kind: UiSoundKind): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (kind) {
      case 'send':
        playTone(ctx, 440, 0, 0.09, 0.06, 'sine', 660);
        playTone(ctx, 660, 0.04, 0.11, 0.045, 'triangle', 880);
        break;
      case 'receive':
        playTone(ctx, 523.25, 0, 0.11, 0.05, 'sine');
        playTone(ctx, 659.25, 0.07, 0.13, 0.05, 'sine');
        playTone(ctx, 783.99, 0.14, 0.16, 0.045, 'triangle');
        break;
      case 'ai_ding':
        // Crystal-clear celebratory bell ding when AI finishes answering or building a game
        playTone(ctx, 880, 0, 0.18, 0.085, 'sine');
        playTone(ctx, 1318.5, 0.06, 0.28, 0.075, 'sine');
        playTone(ctx, 1760, 0.12, 0.34, 0.04, 'triangle');
        break;
      case 'announcement':
        // Resonant cosmic broadcast fanfare chime
        playTone(ctx, 523.25, 0, 0.16, 0.07, 'triangle');
        playTone(ctx, 659.25, 0.1, 0.16, 0.07, 'triangle');
        playTone(ctx, 783.99, 0.2, 0.18, 0.07, 'sine');
        playTone(ctx, 1046.5, 0.3, 0.36, 0.08, 'sine');
        break;
      case 'open':
        playTone(ctx, 320, 0, 0.12, 0.04, 'sine', 520);
        break;
      case 'close':
        playTone(ctx, 480, 0, 0.1, 0.035, 'sine', 280);
        break;
      case 'click':
        playTone(ctx, 600, 0, 0.045, 0.035, 'triangle', 740);
        break;
      case 'pop':
        playTone(ctx, 480, 0, 0.06, 0.05, 'sine', 920);
        break;
      case 'copy':
        playTone(ctx, 740, 0, 0.07, 0.045, 'sine');
        playTone(ctx, 987.77, 0.055, 0.12, 0.05, 'sine');
        break;
      case 'notify':
        playTone(ctx, 587.33, 0, 0.11, 0.055, 'sine');
        playTone(ctx, 880, 0.09, 0.16, 0.055, 'sine');
        break;
      case 'ring':
        playTone(ctx, 587.33, 0, 0.16, 0.08, 'sine');
        playTone(ctx, 739.99, 0.17, 0.16, 0.08, 'sine');
        playTone(ctx, 880, 0.34, 0.26, 0.085, 'triangle');
        playTone(ctx, 1174.66, 0.54, 0.32, 0.07, 'sine');
        break;
      case 'success':
        playTone(ctx, 523.25, 0, 0.09, 0.05, 'triangle');
        playTone(ctx, 659.25, 0.07, 0.09, 0.05, 'triangle');
        playTone(ctx, 1046.5, 0.14, 0.18, 0.05, 'sine');
        break;
      case 'error':
        playTone(ctx, 260, 0, 0.12, 0.055, 'sawtooth', 190);
        playTone(ctx, 190, 0.1, 0.16, 0.045, 'sawtooth', 150);
        break;
    }
  } catch {
    // Non-fatal if browser blocks autoplay before user gesture
  }
}

let activeRingtoneInterval: number | null = null;

/**
 * Starts a melodic repeating phone ringtone + mobile vibration for incoming calls.
 */
export function startIncomingCallRingtone(): void {
  stopIncomingCallRingtone();
  if (typeof window === 'undefined') return;
  const ringOnce = () => {
    playUiSound('ring');
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([400, 180, 400, 180, 500]);
      }
    } catch {
      // ignore
    }
  };
  ringOnce();
  activeRingtoneInterval = window.setInterval(ringOnce, 2400);
}

export function stopIncomingCallRingtone(): void {
  if (activeRingtoneInterval !== null && typeof window !== 'undefined') {
    window.clearInterval(activeRingtoneInterval);
    activeRingtoneInterval = null;
  }
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
  } catch {
    // ignore
  }
}

