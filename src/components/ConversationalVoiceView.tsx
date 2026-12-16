import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Captions,
  CaptionsOff,
  Check,
  Command,
  Flame,
  Heart,
  History,
  Languages,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  cleanSpokenTranscript,
  type VoiceCleanupMode,
} from '../lib/voiceCleanup';
import {
  requestConversationSummary,
  streamChatCompletion,
  synthesizeVoiceAudio,
  transcribeVoiceBlob,
} from '../lib/aiClient';
import {
  normalizePlaybackSpeed,
  registerAudioElementPlayback,
  registerSpeechSynthesisPlayback,
  setGlobalPlaybackSpeed,
  stopAllAudioPlayback,
  subscribeGlobalMicToggle,
} from '../lib/audioPlaybackBus';
import {
  VOICE_PLAYBACK_SPEEDS,
  type ThemePresetId,
  type VoiceMood,
  type VoiceName,
  type VoicePlaybackSpeed,
} from '../types/apex';
import { upsertVoiceSessionArchive } from '../lib/voiceArchive';

export interface VoiceExchangeTurn {
  role: 'user' | 'assistant';
  content: string;
}

export type VoiceCommandActionId =
  | 'summarize'
  | 'new_chat'
  | 'open_settings'
  | 'open_council'
  | 'theme_dark'
  | 'theme_light'
  | 'save_chat'
  | 'toggle_captions'
  | 'close_voice'
  | 'custom_prompt';

export interface CustomVoiceTrigger {
  id: string;
  phrase: string; // e.g., "morning briefing" -> triggered by "Apex, morning briefing"
  action: VoiceCommandActionId;
  customPrompt?: string;
}

export interface RecentVoiceEntry {
  id: string;
  type: 'command' | 'query';
  spokenText: string;
  actionLabel?: string;
  mood: VoiceMood;
  timestamp: number;
}

const CUSTOM_TRIGGERS_STORAGE_KEY = 'apexnova_voice_triggers_v1';
const RECENT_VOICE_HISTORY_KEY = 'apexnova_recent_voice_history_v1';

function loadRecentVoiceHistory(): RecentVoiceEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_VOICE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is RecentVoiceEntry =>
          Boolean(
            x &&
              typeof x.id === 'string' &&
              (x.type === 'command' || x.type === 'query') &&
              typeof x.spokenText === 'string' &&
              typeof x.timestamp === 'number'
          )
      )
      .slice(0, 25);
  } catch {
    return [];
  }
}

function saveRecentVoiceHistory(list: RecentVoiceEntry[]): void {
  try {
    localStorage.setItem(RECENT_VOICE_HISTORY_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // ignore
  }
}

function formatRelativeVoiceTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function loadCustomVoiceTriggers(): CustomVoiceTrigger[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TRIGGERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is CustomVoiceTrigger =>
          Boolean(x && typeof x.id === 'string' && typeof x.phrase === 'string' && typeof x.action === 'string')
      )
      .slice(0, 15);
  } catch {
    return [];
  }
}

function saveCustomVoiceTriggers(list: CustomVoiceTrigger[]): void {
  try {
    localStorage.setItem(CUSTOM_TRIGGERS_STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
  } catch {
    // ignore
  }
}

interface ConversationalVoiceViewProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveTranscriptToChat: (turns: VoiceExchangeTurn[], personaLabel: string) => void;
  defaultVoice: VoiceName;
  preferredLanguage: string;
  voiceMood?: VoiceMood;
  onChangeVoiceMood?: (mood: VoiceMood) => void;
  voicePlaybackSpeed?: VoicePlaybackSpeed;
  onChangeVoicePlaybackSpeed?: (speed: VoicePlaybackSpeed) => void;
  initialHistory?: VoiceExchangeTurn[];
  initialSessionId?: string | null;
  initialArchivedTurns?: VoiceExchangeTurn[];
  scopeKey?: string;
  onVoiceArchiveUpdated?: () => void;
  onVoiceNewChat?: () => void;
  onVoiceSummarizeChat?: () => Promise<string | void>;
  onVoiceOpenSettings?: () => void;
  onVoiceOpenCouncil?: () => void;
  onVoiceSwitchTheme?: (preset: ThemePresetId) => void;
  onNotify?: (msg: string) => void;
  voiceCleanupMode?: VoiceCleanupMode;
  voicePersonalDictionary?: string[];
}

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';

interface VoiceMoodConfig {
  id: VoiceMood;
  label: string;
  description: string;
  promptDirective: string;
  pitch: number;
  activeClass: string;
}

const VOICE_MOOD_CONFIGS: VoiceMoodConfig[] = [
  {
    id: 'warm',
    label: 'Warm',
    description: 'Empathetic, friendly & relaxed',
    promptDirective:
      'VOICE MOOD — WARM: Speak with genuine warmth, kindness, empathy, and an approachable conversational rhythm.',
    pitch: 1.0,
    activeClass: 'border-amber-400/60 bg-amber-500/20 text-amber-200',
  },
  {
    id: 'energetic',
    label: 'Energetic',
    description: 'Upbeat, lively & motivating',
    promptDirective:
      'VOICE MOOD — ENERGETIC: Speak with high energy, enthusiasm, vivid momentum, and upbeat encouraging phrasing.',
    pitch: 1.12,
    activeClass: 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200',
  },
  {
    id: 'formal',
    label: 'Formal',
    description: 'Poised, executive & precise',
    promptDirective:
      'VOICE MOOD — FORMAL: Speak with poised, courteous, articulate, executive-level clarity and well-structured phrasing. Avoid slang.',
    pitch: 0.92,
    activeClass: 'border-sky-400/60 bg-sky-500/20 text-sky-200',
  },
];

interface VoicePersona {
  id: string;
  label: string;
  tagline: string;
  instruction: string;
  voiceStyle: 'warm' | 'energetic' | 'calm';
}

const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'natural',
    label: 'Natural Friend',
    tagline: 'Warm, relaxed, back-and-forth talk',
    instruction:
      'You are having a real-time spoken voice conversation. Keep answers natural, conversational, warm, and concise (2-4 spoken sentences max unless asked for detail). Avoid markdown symbols, bullet lists, or asterisks so speech sounds effortless. End naturally so the user can keep talking.',
    voiceStyle: 'warm',
  },
  {
    id: 'tutor',
    label: 'Curious Tutor',
    tagline: 'Explains clearly & asks smart checks',
    instruction:
      'You are an encouraging live voice tutor. Explain concepts simply in 2-4 crisp spoken sentences with no markdown formatting, and occasionally ask a quick check-in question to keep the dialogue flowing.',
    voiceStyle: 'calm',
  },
  {
    id: 'interview',
    label: 'Interview Coach',
    tagline: 'Sharp mock interviews & instant tips',
    instruction:
      'You are a supportive live voice interview coach. Give quick, actionable feedback in plain spoken language (no markdown), then ask the next realistic interview question.',
    voiceStyle: 'calm',
  },
  {
    id: 'debate',
    label: 'Debate Partner',
    tagline: 'Playful pushback & sharper ideas',
    instruction:
      'You are a sharp, friendly live debate partner. Challenge assumptions thoughtfully in 2-4 punchy spoken sentences with zero markdown formatting, then invite the user’s counter-point.',
    voiceStyle: 'energetic',
  },
  {
    id: 'calm',
    label: 'Calm Guide',
    tagline: 'Grounded, clear-headed reflection',
    instruction:
      'You are a calm, grounding voice companion. Speak gently in 2-3 clear sentences without markdown or lists, helping the user think clearly and feel heard.',
    voiceStyle: 'calm',
  },
];

const VOICE_OPTIONS: VoiceName[] = ['Zephyr', 'Kore', 'Puck', 'Fenrir', 'Charon'];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstanceLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as
    | (new () => SpeechRecognitionInstanceLike)
    | null;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' I shared a code example in the transcript. ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_#`~>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const ConversationalVoiceView: React.FC<ConversationalVoiceViewProps> = ({
  isOpen,
  onClose,
  onSaveTranscriptToChat,
  defaultVoice,
  preferredLanguage,
  voiceMood = 'warm',
  onChangeVoiceMood,
  voicePlaybackSpeed = 1,
  onChangeVoicePlaybackSpeed,
  initialHistory = [],
  initialSessionId = null,
  initialArchivedTurns = [],
  scopeKey = 'guest',
  onVoiceArchiveUpdated,
  onVoiceNewChat,
  onVoiceSummarizeChat,
  onVoiceOpenSettings,
  onVoiceOpenCouncil,
  onVoiceSwitchTheme,
  onNotify,
  voiceCleanupMode = 'smart_cleanup',
  voicePersonalDictionary = [],
}) => {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [personaId, setPersonaId] = useState<string>('natural');
  const [selectedVoice, setSelectedVoice] = useState<VoiceName>(defaultVoice || 'Zephyr');
  const [translateTargetLang, setTranslateTargetLang] = useState<string>('');
  const [localMood, setLocalMood] = useState<VoiceMood>(voiceMood);
  const [speechRate, setSpeechRate] = useState<VoicePlaybackSpeed>(() =>
    normalizePlaybackSpeed(voicePlaybackSpeed)
  );
  const [autoListen, setAutoListen] = useState<boolean>(true);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [isMutedOutput, setIsMutedOutput] = useState<boolean>(false);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [liveReply, setLiveReply] = useState<string>('');
  const [turns, setTurns] = useState<VoiceExchangeTurn[]>([]);
  const [typedInput, setTypedInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioEnergy, setAudioEnergy] = useState<number>(0);
  const [commandsOpen, setCommandsOpen] = useState<boolean>(false);
  const [recentOpen, setRecentOpen] = useState<boolean>(false);
  const [recentFilter, setRecentFilter] = useState<'all' | 'command' | 'query'>('all');
  const [recentHistory, setRecentHistory] = useState<RecentVoiceEntry[]>(() => loadRecentVoiceHistory());
  const [commandBanner, setCommandBanner] = useState<string | null>(null);
  const [customTriggers, setCustomTriggers] = useState<CustomVoiceTrigger[]>(() => loadCustomVoiceTriggers());
  const [newTriggerPhrase, setNewTriggerPhrase] = useState<string>('');
  const [newTriggerAction, setNewTriggerAction] = useState<VoiceCommandActionId>('new_chat');
  const [newTriggerPrompt, setNewTriggerPrompt] = useState<string>('');

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const finalBufferRef = useRef<string>('');
  const phaseRef = useRef<VoicePhase>('idle');
  const autoListenRef = useRef<boolean>(true);
  const turnsRef = useRef<VoiceExchangeTurn[]>([]);
  const isOpenRef = useRef<boolean>(isOpen);
  const archiveSessionIdRef = useRef<string>(
    `vsession_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );

  // Reset or resume Voice Archive session whenever the Conversational Voice modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (initialSessionId && initialArchivedTurns.length > 0) {
      archiveSessionIdRef.current = initialSessionId;
      setTurns(initialArchivedTurns);
      turnsRef.current = initialArchivedTurns;
    } else {
      archiveSessionIdRef.current = `vsession_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
  }, [isOpen, initialSessionId, initialArchivedTurns]);

  const activePersona = useMemo(
    () => VOICE_PERSONAS.find((p) => p.id === personaId) || VOICE_PERSONAS[0],
    [personaId]
  );

  const activeMoodConfig = useMemo(
    () => VOICE_MOOD_CONFIGS.find((m) => m.id === localMood) || VOICE_MOOD_CONFIGS[0],
    [localMood]
  );

  useEffect(() => {
    setLocalMood(voiceMood);
  }, [voiceMood]);

  useEffect(() => {
    setSpeechRate(normalizePlaybackSpeed(voicePlaybackSpeed));
  }, [voicePlaybackSpeed]);

  const handleSelectMood = useCallback(
    (mood: VoiceMood) => {
      setLocalMood(mood);
      onChangeVoiceMood?.(mood);
    },
    [onChangeVoiceMood]
  );

  const handleSelectSpeed = useCallback(
    (speed: VoicePlaybackSpeed) => {
      setSpeechRate(speed);
      setGlobalPlaybackSpeed(speed);
      onChangeVoicePlaybackSpeed?.(speed);
    },
    [onChangeVoicePlaybackSpeed]
  );

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    autoListenRef.current = autoListen;
  }, [autoListen]);

  useEffect(() => {
    turnsRef.current = turns;
    if (isOpen && turns.length > 0) {
      upsertVoiceSessionArchive(scopeKey, {
        sessionId: archiveSessionIdRef.current,
        voiceName: selectedVoice,
        mood: localMood,
        turns,
      });
      onVoiceArchiveUpdated?.();
    }
  }, [turns, isOpen, scopeKey, selectedVoice, localMood, onVoiceArchiveUpdated]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  // Subtle ambient orb animation while listening/speaking
  useEffect(() => {
    if (!isOpen) return;
    if (phase === 'idle') {
      setAudioEnergy(0.08);
      return;
    }
    let frame = 0;
    const id = window.setInterval(() => {
      frame += 1;
      const base = phase === 'speaking' ? 0.65 : phase === 'listening' ? 0.42 : 0.28;
      const wave = Math.sin(frame * 0.45) * 0.18 + Math.cos(frame * 0.23) * 0.1;
      setAudioEnergy(Math.max(0.12, Math.min(1, base + wave)));
    }, 90);
    return () => window.clearInterval(id);
  }, [isOpen, phase]);

  const stopAudioPlayback = useCallback(() => {
    audioElRef.current = null;
    stopAllAudioPlayback();
  }, []);

  const stopListening = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const startListeningRef = useRef<() => void>(() => {});

  const speakResponse = useCallback(
    async (text: string) => {
      const spoken = cleanTextForSpeech(text);
      if (!spoken || isMutedOutput || !isOpenRef.current) {
        setPhase('idle');
        if (autoListenRef.current && isOpenRef.current) {
          window.setTimeout(() => startListeningRef.current(), 320);
        }
        return;
      }

      setPhase('speaking');

      const onFinishedSpeaking = () => {
        if (!isOpenRef.current) return;
        setPhase('idle');
        if (autoListenRef.current) {
          window.setTimeout(() => {
            if (isOpenRef.current && phaseRef.current === 'idle') {
              startListeningRef.current();
            }
          }, 360);
        }
      };

      // Try server synthesized high-quality voice first, gracefully fall back to Web SpeechSynthesis
      try {
        const dataUrl = await synthesizeVoiceAudio(
          spoken.slice(0, 900),
          selectedVoice,
          activeMoodConfig.id
        );
        if (!isOpenRef.current || phaseRef.current !== 'speaking') return;
        const audio = new Audio(dataUrl);
        audioElRef.current = audio;
        registerAudioElementPlayback(audio, `Voice · ${selectedVoice} (${activeMoodConfig.label})`, {
          speed: speechRate,
          onEnd: () => {
            audioElRef.current = null;
            onFinishedSpeaking();
          },
          onError: () => {
            audioElRef.current = null;
            onFinishedSpeaking();
          },
        });
        await audio.play();
        return;
      } catch {
        // Fallback to instant browser SpeechSynthesis
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window && isOpenRef.current) {
        try {
          const utter = new SpeechSynthesisUtterance(spoken.slice(0, 900));
          utter.pitch = activeMoodConfig.pitch;
          registerSpeechSynthesisPlayback(utter, `Voice · ${selectedVoice} (${activeMoodConfig.label})`, {
            speed: speechRate,
            onEnd: onFinishedSpeaking,
            onError: onFinishedSpeaking,
          });
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }

      onFinishedSpeaking();
    },
    [activeMoodConfig.id, activeMoodConfig.label, activeMoodConfig.pitch, isMutedOutput, selectedVoice, speechRate]
  );

  const recordRecentVoice = useCallback(
    (entry: Omit<RecentVoiceEntry, 'id' | 'timestamp' | 'mood'>) => {
      const cleanedSpoken = entry.spokenText.trim();
      if (!cleanedSpoken) return;
      setRecentHistory((prev) => {
        const deduped = prev.filter(
          (item) =>
            !(
              item.type === entry.type &&
              item.spokenText.toLowerCase() === cleanedSpoken.toLowerCase()
            )
        );
        const next: RecentVoiceEntry[] = [
          {
            id: `vh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: entry.type,
            spokenText: cleanedSpoken.slice(0, 220),
            actionLabel: entry.actionLabel,
            mood: localMood,
            timestamp: Date.now(),
          },
          ...deduped,
        ].slice(0, 25);
        saveRecentVoiceHistory(next);
        return next;
      });
    },
    [localMood]
  );

  const flashCommandBanner = useCallback((label: string) => {
    setCommandBanner(label);
    window.setTimeout(() => {
      setCommandBanner((prev) => (prev === label ? null : prev));
    }, 3400);
  }, []);

  // Parse and execute hands-free wake-word voice commands ("Apex, summarize this", "Apex, start a new chat", etc.)
  const tryHandleVoiceCommand = useCallback(
    async (rawText: string): Promise<{ handled: boolean; redirectPrompt?: string; actionLabel?: string }> => {
      const normalized = rawText
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const wakeMatch = /^(?:hey\s+|ok\s+|okay\s+)?(?:apex\s*nova|apex)\s+(.+)$/i.exec(normalized);
      if (!wakeMatch) return { handled: false };
      const cmd = wakeMatch[1].trim();
      if (!cmd) return { handled: false };

      const executeAction = async (
        action: VoiceCommandActionId,
        customPrompt?: string
      ): Promise<{ handled: boolean; redirectPrompt?: string; actionLabel?: string }> => {
        if (action === 'custom_prompt' && customPrompt?.trim()) {
          flashCommandBanner(`Custom Trigger → Sending prompt`);
          return { handled: false, redirectPrompt: customPrompt.trim(), actionLabel: 'Custom Trigger' };
        }

        if (action === 'new_chat') {
          onVoiceNewChat?.();
          setTurns([]);
          turnsRef.current = [];
          flashCommandBanner('Command: Started a New Chat');
          const ack = 'Started a fresh new chat for you. What would you like to talk about?';
          setLiveReply(ack);
          void speakResponse(ack);
          return { handled: true, actionLabel: 'Started a New Chat' };
        }

        if (action === 'summarize') {
          flashCommandBanner('Command: Summarizing conversation…');
          setPhase('thinking');
          setLiveReply('Generating a crisp summary of our conversation…');
          try {
            const summaryTurns = [...initialHistory.slice(-8), ...turnsRef.current];
            let spokenSummary = '';
            if (onVoiceSummarizeChat) {
              const md = await onVoiceSummarizeChat();
              if (typeof md === 'string' && md.trim()) {
                spokenSummary = cleanTextForSpeech(md).slice(0, 420);
              }
            } else if (summaryTurns.length > 0) {
              const md = await requestConversationSummary({
                title: 'Voice Session',
                messages: summaryTurns,
                preferredLanguage: preferredLanguage || 'auto',
              });
              try {
                await navigator.clipboard.writeText(md);
              } catch {
                // ignore
              }
              spokenSummary = cleanTextForSpeech(md).slice(0, 420);
            }
            const reply =
              spokenSummary ||
              'There is not enough conversation yet to summarize. Ask me a question first.';
            flashCommandBanner('Command: Summary copied & spoken');
            setLiveReply(reply);
            void speakResponse(reply);
          } catch {
            const fallback = 'I could not summarize the chat right now, please try again in a moment.';
            setLiveReply(fallback);
            void speakResponse(fallback);
          }
          return { handled: true, actionLabel: 'Summarized Conversation' };
        }

        if (action === 'open_settings') {
          flashCommandBanner('Command: Opening Settings');
          stopListening();
          stopAudioPlayback();
          onClose();
          onVoiceOpenSettings?.();
          onNotify?.('Voice command: Opened Settings');
          return { handled: true, actionLabel: 'Opened Settings' };
        }

        if (action === 'open_council') {
          flashCommandBanner('Command: Summoning APEX COUNCIL');
          stopListening();
          stopAudioPlayback();
          onClose();
          onVoiceOpenCouncil?.();
          onNotify?.('Voice command: Opened APEX COUNCIL');
          return { handled: true, actionLabel: 'Opened APEX COUNCIL' };
        }

        if (action === 'theme_dark') {
          onVoiceSwitchTheme?.('midnight');
          flashCommandBanner('Command: Switched to Midnight Blue');
          const ack = 'Switched your workspace to Midnight Blue dark mode.';
          setLiveReply(ack);
          void speakResponse(ack);
          return { handled: true, actionLabel: 'Switched to Midnight Blue' };
        }

        if (action === 'theme_light') {
          onVoiceSwitchTheme?.('light');
          flashCommandBanner('Command: Switched to Daylight Clean');
          const ack = 'Switched your workspace to Daylight Clean light mode.';
          setLiveReply(ack);
          void speakResponse(ack);
          return { handled: true, actionLabel: 'Switched to Daylight Clean' };
        }

        if (action === 'save_chat') {
          if (turnsRef.current.length > 0) {
            onSaveTranscriptToChat(turnsRef.current, activePersona.label);
            flashCommandBanner('Command: Saved Voice Transcript to Chat');
            const ack = 'Saved our voice conversation into your chat.';
            setLiveReply(ack);
            void speakResponse(ack);
          } else {
            const ack = 'Nothing to save yet—say a few things first.';
            setLiveReply(ack);
            void speakResponse(ack);
          }
          return { handled: true, actionLabel: 'Saved Transcript to Chat' };
        }

        if (action === 'toggle_captions') {
          setShowCaptions((v) => !v);
          flashCommandBanner('Command: Toggled Captions');
          const ack = 'Toggled live captions.';
          setLiveReply(ack);
          void speakResponse(ack);
          return { handled: true, actionLabel: 'Toggled Captions' };
        }

        if (action === 'close_voice') {
          flashCommandBanner('Command: Closing Voice Mode');
          stopListening();
          stopAudioPlayback();
          onClose();
          return { handled: true, actionLabel: 'Closed Voice Mode' };
        }

        return { handled: false };
      };

      // 1. Check user-defined custom triggers first
      for (const trig of customTriggers) {
        const cleanPhrase = trig.phrase
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^(?:hey\s+|ok\s+|okay\s+)?(?:apex\s*nova|apex)\s+/i, '');
        if (cleanPhrase && (cmd === cleanPhrase || cmd.includes(cleanPhrase))) {
          return executeAction(trig.action, trig.customPrompt);
        }
      }

      // 2. Check built-in hands-free commands
      if (/\b(summarize|summary|sum up|recap)\b/.test(cmd)) {
        return executeAction('summarize');
      }
      if (/\b(new chat|start a new chat|fresh chat|reset chat|clear chat)\b/.test(cmd)) {
        return executeAction('new_chat');
      }
      if (/\b(open settings|go to settings|show settings|preferences)\b/.test(cmd)) {
        return executeAction('open_settings');
      }
      if (/\b(council|apex council|summon council|three minds|3 minds)\b/.test(cmd)) {
        return executeAction('open_council');
      }
      if (/\b(dark mode|midnight|midnight blue|night mode)\b/.test(cmd)) {
        return executeAction('theme_dark');
      }
      if (/\b(light mode|daylight|daylight clean|day mode)\b/.test(cmd)) {
        return executeAction('theme_light');
      }
      if (/\b(save this|save chat|save transcript)\b/.test(cmd)) {
        return executeAction('save_chat');
      }
      if (/\b(captions|subtitles)\b/.test(cmd)) {
        return executeAction('toggle_captions');
      }
      if (/\b(close voice|exit voice|goodbye|stop listening|shut down voice)\b/.test(cmd)) {
        return executeAction('close_voice');
      }
      if (/\b(switch|change).*(tutor|coach|interview|debate|calm|friend|natural)\b/.test(cmd)) {
        const target =
          cmd.includes('tutor')
            ? 'tutor'
            : cmd.includes('coach') || cmd.includes('interview')
            ? 'interview'
            : cmd.includes('debate')
            ? 'debate'
            : cmd.includes('calm')
            ? 'calm'
            : 'natural';
        setPersonaId(target);
        const label = VOICE_PERSONAS.find((p) => p.id === target)?.label || 'Natural Friend';
        flashCommandBanner(`Command: Persona → ${label}`);
        const ack = `Switched voice persona to ${label}. Ready when you are.`;
        setLiveReply(ack);
        void speakResponse(ack);
        return { handled: true, actionLabel: `Persona → ${label}` };
      }

      if (/\b(mood|tone|voice).*(warm|energetic|formal)\b|\b(be|sound)\s+(warm|energetic|formal)\b/.test(cmd)) {
        const nextMood: VoiceMood = cmd.includes('energetic')
          ? 'energetic'
          : cmd.includes('formal')
          ? 'formal'
          : 'warm';
        handleSelectMood(nextMood);
        const label = VOICE_MOOD_CONFIGS.find((m) => m.id === nextMood)?.label || 'Warm';
        flashCommandBanner(`Command: Voice Mood → ${label}`);
        const ack = `Switched my voice mood to ${label}. How can I help you?`;
        setLiveReply(ack);
        void speakResponse(ack);
        return { handled: true, actionLabel: `Voice Mood → ${label}` };
      }

      return { handled: false };
    },
    [
      activePersona.label,
      customTriggers,
      flashCommandBanner,
      handleSelectMood,
      initialHistory,
      onClose,
      onNotify,
      onSaveTranscriptToChat,
      onVoiceNewChat,
      onVoiceOpenCouncil,
      onVoiceOpenSettings,
      onVoiceSummarizeChat,
      onVoiceSwitchTheme,
      preferredLanguage,
      speakResponse,
      stopAudioPlayback,
      stopListening,
    ]
  );

  const sendUserUtterance = useCallback(
    async (rawText: string) => {
      const cleanedResult = cleanSpokenTranscript(rawText, {
        mode: voiceCleanupMode,
        personalDictionary: voicePersonalDictionary,
      });
      const cleaned = cleanedResult.cleaned.trim();
      if (!cleaned) {
        setPhase('idle');
        return;
      }

      stopListening();
      stopAudioPlayback();
      abortControllerRef.current?.abort();

      setErrorMsg(null);
      setLiveTranscript(cleaned);

      // Check hands-free "Apex, ..." voice command triggers before calling normal chat
      const cmdResult = await tryHandleVoiceCommand(cleaned);
      if (cmdResult.handled) {
        recordRecentVoice({
          type: 'command',
          spokenText: cleaned,
          actionLabel: cmdResult.actionLabel || 'Voice Command',
        });
        return;
      }
      const effectiveText = cmdResult.redirectPrompt || cleaned;
      recordRecentVoice({
        type: cmdResult.redirectPrompt ? 'command' : 'query',
        spokenText: cleaned,
        actionLabel: cmdResult.actionLabel,
      });

      setLiveReply('');
      setPhase('thinking');

      const nextTurns: VoiceExchangeTurn[] = [...turnsRef.current, { role: 'user', content: effectiveText }];
      setTurns(nextTurns);
      turnsRef.current = nextTurns;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const priorTurns = [...initialHistory.slice(-4), ...turnsRef.current.slice(0, -1).slice(-8)].map(
        (t) => ({
          role: t.role,
          content: t.content,
        })
      );

      const translateDirective = translateTargetLang
        ? `LIVE SPEECH TRANSLATOR ACTIVE (gemini-4-live-translate): Translate the user's spoken words accurately and naturally into ${translateTargetLang}. Respond with ONLY the natural spoken translation in ${translateTargetLang}, no brackets or meta commentary.`
        : `${activePersona.instruction}\n${activeMoodConfig.promptDirective}`;

      let fullReply = '';
      try {
        await streamChatCompletion({
          model: 'apexnova-turbo',
          mode: 'instant',
          performanceMode: 'quick',
          message: effectiveText,
          history: priorTurns,
          attachments: [],
          webSearchEnabled: false,
          personality: 'balanced',
          responseLength: 'concise',
          responseStyle: 'quick',
          preferredLanguage: translateTargetLang || preferredLanguage || 'auto',
          customInstructions: translateDirective,
          memories: [],
          signal: controller.signal,
          onDelta: (delta) => {
            fullReply += delta;
            setLiveReply(fullReply);
          },
          onSources: () => {},
          onDone: () => {
            if (controller.signal.aborted || !isOpenRef.current) return;
            const finalText = fullReply.trim() || 'I hear you. Tell me more about that.';
            setLiveReply(finalText);
            const updated: VoiceExchangeTurn[] = [
              ...turnsRef.current,
              { role: 'assistant', content: finalText },
            ];
            setTurns(updated);
            turnsRef.current = updated;
            void speakResponse(finalText);
          },
          onError: (msg) => {
            if (controller.signal.aborted) return;
            setErrorMsg(msg);
            setPhase('idle');
          },
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Voice response failed.');
          setPhase('idle');
        }
      }
    },
    [
      activeMoodConfig.promptDirective,
      activePersona.instruction,
      initialHistory,
      preferredLanguage,
      recordRecentVoice,
      speakResponse,
      stopAudioPlayback,
      stopListening,
      translateTargetLang,
      tryHandleVoiceCommand,
      voiceCleanupMode,
      voicePersonalDictionary,
    ]
  );

  const startMediaRecorderFallback = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      setPhase('listening');
      setLiveTranscript('Listening… tap the orb when you finish speaking.');

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400 || !isOpenRef.current) {
          setPhase('idle');
          return;
        }
        setPhase('thinking');
        setLiveTranscript('Transcribing your voice…');
        try {
          const text = await transcribeVoiceBlob(blob);
          if (text.trim()) {
            void sendUserUtterance(text);
          } else {
            setErrorMsg('Could not catch that—tap the orb and try again.');
            setPhase('idle');
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Transcription failed.');
          setPhase('idle');
        }
      };
      recorder.start();
    } catch {
      setErrorMsg('Microphone permission is needed to talk. You can also type below.');
      setPhase('idle');
    }
  }, [sendUserUtterance]);

  const startListening = useCallback(() => {
    if (!isOpenRef.current) return;
    stopAudioPlayback();
    stopListening();
    setErrorMsg(null);
    finalBufferRef.current = '';

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startMediaRecorderFallback();
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang =
        preferredLanguage && preferredLanguage !== 'auto' && preferredLanguage.length <= 8
          ? preferredLanguage
          : 'en-US';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const r = event.results[i];
          const text = r?.[0]?.transcript || '';
          if (r?.isFinal) {
            finalBufferRef.current = `${finalBufferRef.current} ${text}`.trim();
          } else {
            interim += text;
          }
        }
        const combined = `${finalBufferRef.current} ${interim}`.trim();
        setLiveTranscript(combined);

        if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
        if (combined.length > 0) {
          silenceTimerRef.current = window.setTimeout(() => {
            const toSend = finalBufferRef.current || combined;
            if (toSend.trim() && phaseRef.current === 'listening') {
              void sendUserUtterance(toSend);
            }
          }, 1350);
        }
      };

      rec.onerror = (ev) => {
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          setErrorMsg('Microphone access was blocked. Allow microphone permission or type below.');
          setPhase('idle');
          return;
        }
        if (ev?.error === 'no-speech' && phaseRef.current === 'listening') {
          setPhase('idle');
          return;
        }
        if (ev?.error && ev.error !== 'aborted') {
          void startMediaRecorderFallback();
        }
      };

      rec.onend = () => {
        if (phaseRef.current === 'listening') {
          const pending = finalBufferRef.current.trim();
          if (pending) {
            void sendUserUtterance(pending);
          } else {
            setPhase('idle');
          }
        }
      };

      recognitionRef.current = rec;
      setPhase('listening');
      setLiveTranscript('');
      rec.start();
    } catch {
      void startMediaRecorderFallback();
    }
  }, [preferredLanguage, sendUserUtterance, startMediaRecorderFallback, stopAudioPlayback, stopListening]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Reset & greet gently when opened; clean up completely when closed
  useEffect(() => {
    if (isOpen) {
      setTurns([]);
      turnsRef.current = [];
      setLiveTranscript('');
      setLiveReply('Tap the orb and start talking — I’m listening.');
      setErrorMsg(null);
      setPhase('idle');
    } else {
      abortControllerRef.current?.abort();
      stopListening();
      stopAudioPlayback();
      setPhase('idle');
    }
  }, [isOpen, stopAudioPlayback, stopListening]);

  // Subscribe to global Alt+M / Ctrl+Shift+M mic toggle shortcut while Voice Mode is open
  useEffect(() => {
    if (!isOpen) return;
    return subscribeGlobalMicToggle(() => {
      if (phaseRef.current === 'listening') {
        stopListening();
        setPhase('idle');
      } else {
        startListeningRef.current();
      }
    });
  }, [isOpen, stopListening]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopListening();
      stopAudioPlayback();
    };
  }, [stopAudioPlayback, stopListening]);

  if (!isOpen) return null;

  const handleOrbTap = () => {
    if (phase === 'speaking') {
      // Instant barge-in: interrupt AI speech and start listening immediately
      stopAudioPlayback();
      startListening();
      return;
    }
    if (phase === 'thinking') {
      abortControllerRef.current?.abort();
      setPhase('idle');
      return;
    }
    if (phase === 'listening') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
        return;
      }
      const pending = (finalBufferRef.current || liveTranscript).trim();
      stopListening();
      if (pending) {
        void sendUserUtterance(pending);
      } else {
        setPhase('idle');
      }
      return;
    }
    startListening();
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedInput.trim()) return;
    const text = typedInput.trim();
    setTypedInput('');
    void sendUserUtterance(text);
  };

  const handleExitAndSave = (saveToChat: boolean) => {
    abortControllerRef.current?.abort();
    stopListening();
    stopAudioPlayback();
    if (saveToChat && turns.length > 0) {
      onSaveTranscriptToChat(turns, activePersona.label);
    }
    onClose();
  };

  const phaseLabel =
    phase === 'listening'
      ? 'Listening to you…'
      : phase === 'thinking'
      ? 'Thinking…'
      : phase === 'speaking'
      ? 'Speaking — tap orb to interrupt'
      : 'Tap the orb to speak';

  const orbScale = 1 + audioEnergy * 0.18;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="APEXNOVA Conversational Voice Mode"
      className="fixed inset-0 z-[85] flex flex-col justify-between overflow-hidden bg-[#060A14] text-white"
    >
      {/* Ambient radial lighting */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            phase === 'listening'
              ? 'radial-gradient(circle at 50% 42%, rgba(46, 123, 255, 0.24), transparent 58%)'
              : phase === 'speaking'
              ? 'radial-gradient(circle at 50% 42%, rgba(139, 92, 246, 0.28), transparent 58%)'
              : phase === 'thinking'
              ? 'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.22), transparent 55%)'
              : 'radial-gradient(circle at 50% 42%, rgba(46, 123, 255, 0.12), transparent 52%)',
        }}
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
            <Sparkles className="h-4 w-4 text-sky-300" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">APEXNOVA Voice</p>
            <p className="text-[11px] text-slate-400">
              {activePersona.label} · {selectedVoice} · {activeMoodConfig.label} · {speechRate}x
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setRecentOpen((v) => !v);
              setCommandsOpen(false);
            }}
            title="Recent Voice Commands & Queries"
            aria-label="Open Recent Voice Commands"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
              recentOpen
                ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Recent</span>
            {recentHistory.length > 0 && (
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {recentHistory.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setCommandsOpen((v) => !v);
              setRecentOpen(false);
            }}
            title="Voice Commands & Custom Triggers"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
              commandsOpen
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Command className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Commands</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            title={showCaptions ? 'Hide captions' : 'Show captions'}
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            {showCaptions ? <Captions className="h-4 w-4" /> : <CaptionsOff className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsMutedOutput((m) => {
                if (!m) stopAudioPlayback();
                return !m;
              });
            }}
            title={isMutedOutput ? 'Unmute AI voice' : 'Mute AI voice'}
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            {isMutedOutput ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => handleExitAndSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-apex-blue px-3 py-2 text-xs font-semibold text-white transition hover:bg-apex-blue/90"
            >
              <Check className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save to Chat</span>
              <span className="sm:hidden">Save</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExitAndSave(false)}
            aria-label="Close Voice Mode"
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Executed Voice Command Toast Banner */}
      {commandBanner && (
        <div className="relative z-20 mx-auto -mt-1 mb-1 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-4 py-1.5 text-xs font-semibold text-emerald-200 shadow-lg backdrop-blur-md">
          <Check className="h-3.5 w-3.5 text-emerald-300" />
          <span>{commandBanner}</span>
        </div>
      )}

      {/* Recent Voice Commands & Queries Drawer */}
      {recentOpen && (
        <aside
          aria-label="Recent Voice Commands"
          className="absolute right-3 top-16 z-30 w-[calc(100%-1.5rem)] max-w-md max-h-[72vh] flex flex-col rounded-2xl border border-white/15 bg-[#0C1426]/95 p-4 text-left shadow-2xl backdrop-blur-xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-violet-300 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-white">Recent Voice Commands</h3>
                <p className="text-[11px] text-slate-400">
                  Tap Re-run to repeat any hands-free command or voice query
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecentOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close recent voice commands drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-0.5 text-[11px]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'command', label: 'Commands' },
                  { id: 'query', label: 'Queries' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRecentFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    recentFilter === tab.id
                      ? 'bg-violet-500/30 text-violet-100'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {recentHistory.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRecentHistory([]);
                  saveRecentVoiceHistory([]);
                }}
                className="text-[11px] font-medium text-slate-400 hover:text-rose-300 transition"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
            {(() => {
              const filtered = recentHistory.filter((item) =>
                recentFilter === 'all' ? true : item.type === recentFilter
              );
              if (filtered.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-6 text-center space-y-2">
                    <p className="text-xs font-medium text-slate-300">
                      {recentHistory.length === 0
                        ? 'No voice commands or queries yet'
                        : `No recent ${recentFilter === 'command' ? 'commands' : 'queries'} yet`}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Try saying &ldquo;Apex, summarize this&rdquo; or ask any question to build your quick-replay history.
                    </p>
                  </div>
                );
              }
              return filtered.map((entry) => (
                <div
                  key={entry.id}
                  className="group flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:border-violet-400/40 px-3 py-2.5 transition"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className={`rounded px-1.5 py-0.5 font-semibold uppercase tracking-wider ${
                          entry.type === 'command'
                            ? 'bg-sky-500/20 text-sky-200'
                            : 'bg-violet-500/20 text-violet-200'
                        }`}
                      >
                        {entry.type === 'command' ? 'Command' : 'Query'}
                      </span>
                      {entry.actionLabel && (
                        <span className="text-emerald-300 font-medium truncate">
                          {entry.actionLabel}
                        </span>
                      )}
                      <span className="text-slate-500 tabular-nums">
                        · {formatRelativeVoiceTime(entry.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-white leading-snug break-words">
                      &ldquo;{entry.spokenText}&rdquo;
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRecentOpen(false);
                        void sendUserUtterance(entry.spokenText);
                      }}
                      title="Re-run this voice command or query"
                      className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/20 px-2 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/35 transition"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Re-run</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentHistory((prev) => {
                          const next = prev.filter((item) => item.id !== entry.id);
                          saveRecentVoiceHistory(next);
                          return next;
                        });
                      }}
                      aria-label="Remove item from recent voice history"
                      className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ));
            })()}
          </div>
        </aside>
      )}

      {/* Voice Command Triggers Drawer */}
      {commandsOpen && (
        <div className="absolute right-3 top-16 z-30 w-[calc(100%-1.5rem)] max-w-md max-h-[70vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0C1426]/95 p-4 text-left shadow-2xl backdrop-blur-xl space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Hands-Free Voice Commands</h3>
              <p className="text-[11px] text-slate-400">
                Say <strong>&ldquo;Apex, …&rdquo;</strong> anytime while speaking (or tap to test)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCommandsOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close commands drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '“Apex, summarize this”', cmd: 'Apex, summarize this' },
              { label: '“Apex, start a new chat”', cmd: 'Apex, start a new chat' },
              { label: '“Apex, open council”', cmd: 'Apex, open council' },
              { label: '“Apex, switch to light mode”', cmd: 'Apex, switch to light mode' },
              { label: '“Apex, switch to dark mode”', cmd: 'Apex, switch to dark mode' },
              { label: '“Apex, open settings”', cmd: 'Apex, open settings' },
              { label: '“Apex, save this chat”', cmd: 'Apex, save this chat' },
            ].map((item) => (
              <button
                key={item.cmd}
                type="button"
                onClick={() => {
                  setCommandsOpen(false);
                  void sendUserUtterance(item.cmd);
                }}
                className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:border-sky-400/50 hover:bg-sky-500/15 transition"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* User Custom Voice Triggers */}
          <div className="border-t border-white/10 pt-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Your Custom Triggers ({customTriggers.length})
            </div>

            {customTriggers.length > 0 && (
              <div className="space-y-1.5">
                {customTriggers.map((tr) => (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCommandsOpen(false);
                        void sendUserUtterance(`Apex, ${tr.phrase}`);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="font-semibold text-white truncate">“Apex, {tr.phrase}”</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {tr.action === 'custom_prompt' ? tr.customPrompt : `Action: ${tr.action.replace('_', ' ')}`}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = customTriggers.filter((x) => x.id !== tr.id);
                        setCustomTriggers(next);
                        saveCustomVoiceTriggers(next);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-400"
                      aria-label="Delete custom voice trigger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const phrase = newTriggerPhrase.trim().replace(/^apex[,]?\s*/i, '');
                if (!phrase) return;
                if (newTriggerAction === 'custom_prompt' && !newTriggerPrompt.trim()) return;
                const entry: CustomVoiceTrigger = {
                  id: `vt_${Date.now()}`,
                  phrase: phrase.slice(0, 60),
                  action: newTriggerAction,
                  customPrompt:
                    newTriggerAction === 'custom_prompt' ? newTriggerPrompt.trim().slice(0, 240) : undefined,
                };
                const next = [entry, ...customTriggers].slice(0, 15);
                setCustomTriggers(next);
                saveCustomVoiceTriggers(next);
                setNewTriggerPhrase('');
                setNewTriggerPrompt('');
                flashCommandBanner(`Added trigger: “Apex, ${entry.phrase}”`);
              }}
              className="space-y-2 pt-1"
            >
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newTriggerPhrase}
                  onChange={(e) => setNewTriggerPhrase(e.target.value)}
                  placeholder="Phrase after 'Apex,' (e.g. wrap up)"
                  maxLength={60}
                  className="flex-1 rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
                />
                <select
                  value={newTriggerAction}
                  onChange={(e) => setNewTriggerAction(e.target.value as VoiceCommandActionId)}
                  className="rounded-xl border border-white/12 bg-[#0F172A] px-2 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="new_chat">New Chat</option>
                  <option value="summarize">Summarize</option>
                  <option value="open_council">Apex Council</option>
                  <option value="theme_light">Daylight Clean</option>
                  <option value="theme_dark">Midnight Blue</option>
                  <option value="open_settings">Open Settings</option>
                  <option value="save_chat">Save Transcript</option>
                  <option value="custom_prompt">Custom Prompt</option>
                </select>
              </div>
              {newTriggerAction === 'custom_prompt' && (
                <input
                  type="text"
                  value={newTriggerPrompt}
                  onChange={(e) => setNewTriggerPrompt(e.target.value)}
                  placeholder="Prompt to ask AI when triggered…"
                  maxLength={240}
                  className="w-full rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
                />
              )}
              <button
                type="submit"
                disabled={!newTriggerPhrase.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-apex-blue py-1.5 text-xs font-semibold text-white hover:bg-apex-blue/90 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Custom Voice Trigger</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Center Minimal Orb Stage */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 text-center">
        {/* Persona Pills */}
        <div className="mb-3 flex max-w-full flex-wrap items-center justify-center gap-1.5">
          {VOICE_PERSONAS.map((p) => {
            const active = p.id === personaId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPersonaId(p.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Voice Mood Selector: Warm | Energetic | Formal */}
        <div className="mb-6 flex flex-col items-center gap-1.5">
          <div
            role="radiogroup"
            aria-label="AI Voice Mood"
            className="inline-flex items-center gap-1 rounded-2xl border border-white/12 bg-white/5 p-1 backdrop-blur-md"
          >
            <span className="hidden sm:inline px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Mood
            </span>
            {VOICE_MOOD_CONFIGS.map((m) => {
              const active = m.id === localMood;
              const MoodIcon =
                m.id === 'warm' ? Heart : m.id === 'energetic' ? Flame : Briefcase;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleSelectMood(m.id)}
                  title={`${m.label}: ${m.description}`}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? m.activeClass
                      : 'border-transparent text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <MoodIcon className="h-3.5 w-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-400">{activeMoodConfig.description}</span>
        </div>

        {/* Interactive Pulsing Neural Orb */}
        <button
          type="button"
          onClick={handleOrbTap}
          aria-label={phaseLabel}
          className="group relative flex h-44 w-44 items-center justify-center rounded-full focus:outline-none sm:h-52 sm:w-52"
        >
          {/* Outer pulse ring */}
          <span
            className="absolute inset-0 rounded-full transition-transform duration-150"
            style={{
              transform: `scale(${orbScale * 1.12})`,
              background:
                phase === 'listening'
                  ? 'radial-gradient(circle, rgba(46,123,255,0.28) 0%, rgba(46,123,255,0) 70%)'
                  : phase === 'speaking'
                  ? 'radial-gradient(circle, rgba(168,85,247,0.34) 0%, rgba(168,85,247,0) 70%)'
                  : 'radial-gradient(circle, rgba(124,196,255,0.18) 0%, rgba(124,196,255,0) 70%)',
            }}
          />
          {/* Core glowing orb */}
          <span
            className="relative flex h-32 w-32 items-center justify-center rounded-full shadow-2xl transition-transform duration-150 sm:h-36 sm:w-36"
            style={{
              transform: `scale(${orbScale})`,
              background:
                phase === 'listening'
                  ? 'radial-gradient(circle at 30% 30%, #7CC4FF, #2E7BFF 55%, #1D4ED8 100%)'
                  : phase === 'speaking'
                  ? 'radial-gradient(circle at 30% 30%, #C4B5FD, #8B5CF6 55%, #4F46E5 100%)'
                  : phase === 'thinking'
                  ? 'radial-gradient(circle at 30% 30%, #BAE6FD, #0EA5E9 55%, #1E3A8A 100%)'
                  : 'radial-gradient(circle at 30% 30%, #60A5FA, #2563EB 60%, #0F172A 100%)',
              boxShadow:
                phase === 'speaking'
                  ? '0 0 60px rgba(139,92,246,0.55)'
                  : '0 0 55px rgba(46,123,255,0.45)',
            }}
          >
            {phase === 'listening' ? (
              <Mic className="h-9 w-9 text-white" />
            ) : phase === 'thinking' ? (
              <Square className="h-7 w-7 text-white/90" />
            ) : phase === 'speaking' ? (
              <Volume2 className="h-9 w-9 text-white" />
            ) : (
              <Mic className="h-9 w-9 text-white/95 transition-transform group-hover:scale-110" />
            )}
          </span>
        </button>

        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-sky-300/90">
          {phaseLabel}
        </p>

        {/* Live Captions */}
        {showCaptions && (
          <div className="mt-4 w-full max-w-xl space-y-2 px-2">
            {liveTranscript && (
              <p className="text-sm font-medium text-slate-300">
                <span className="mr-1.5 text-[11px] uppercase tracking-wider text-slate-500">You</span>
                “{liveTranscript}”
              </p>
            )}
            {liveReply && (
              <p className="max-h-32 overflow-y-auto text-base font-medium leading-relaxed text-white sm:text-lg">
                {liveReply}
              </p>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-950/60 px-3.5 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
      </main>

      {/* Bottom Minimal Controls & Quick-Type */}
      <footer className="relative z-10 mx-auto w-full max-w-xl px-4 pb-5 pt-2 sm:px-6">
        <form onSubmit={handleTypedSubmit} className="mb-3 flex items-center gap-2">
          <input
            type="text"
            value={typedInput}
            onChange={(e) => setTypedInput(e.target.value)}
            placeholder="Or type a quick question to hear the reply…"
            className="flex-1 rounded-2xl border border-white/12 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-sky-400/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!typedInput.trim() || phase === 'thinking'}
            aria-label="Send spoken message"
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-apex-blue text-white transition hover:bg-apex-blue/90 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoListen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-medium transition ${
                autoListen
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              {autoListen ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>Hands-Free: {autoListen ? 'ON' : 'OFF'}</span>
            </button>

            <select
              aria-label="Voice speaker"
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value as VoiceName)}
              className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white focus:outline-none"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v} value={v} className="bg-slate-900 text-white">
                  Voice: {v}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-1 text-xs">
              <Languages className="h-3.5 w-3.5 text-sky-300" />
              <select
                aria-label="Live Speech Translator language"
                value={translateTargetLang}
                onChange={(e) => setTranslateTargetLang(e.target.value)}
                className="bg-transparent text-xs text-white focus:outline-none"
              >
                <option value="" className="bg-slate-900 text-white">
                  Translate: Off
                </option>
                {['English', 'Hindi', 'Spanish', 'French', 'German', 'Japanese', 'Arabic', 'Portuguese'].map(
                  (lang) => (
                    <option key={lang} value={lang} className="bg-slate-900 text-white">
                      Translate → {lang}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {VOICE_PLAYBACK_SPEEDS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleSelectSpeed(r)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums transition ${
                  speechRate === r
                    ? 'bg-white/20 text-white'
                    : 'bg-white/5 text-slate-400 hover:bg-white/10'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
