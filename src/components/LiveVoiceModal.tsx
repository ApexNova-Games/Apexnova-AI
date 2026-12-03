import React, { useCallback, useEffect, useRef, useState } from 'react';
import { wsUrl as resolveWsUrl } from '../lib/apiBase';
import {
  AudioLines,
  Copy,
  Check,
  Download,
  FileAudio,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AIPersonality,
  EntitlementTier,
  ExperiencePreferences,
  UserSettings,
  VoiceName,
  VoiceStyleId,
} from '../types/apex';
import {
  streamChatCompletion,
  synthesizeVoiceAudio,
  transcribeVoiceBlob,
} from '../lib/aiClient';
import { getQuotaStatus, incrementMonthlyUsage } from '../lib/usageLimits';

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

interface LiveVoiceModalProps {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  experiencePrefs: ExperiencePreferences;
  onUpdateExperiencePrefs: (next: ExperiencePreferences) => void;
  memories: string[];
  projectInstructions?: string;
  onSendTranscriptToChat: (transcriptText: string) => void;
  scopeKey?: string;
  currentTier?: EntitlementTier;
  isOwnerAdmin?: boolean;
  onOpenShop?: () => void;
}

const VOICES: Array<{ id: VoiceName; label: string; desc: string }> = [
  { id: 'Kore', label: 'Kore', desc: 'Warm & balanced' },
  { id: 'Puck', label: 'Puck', desc: 'Bright & lively' },
  { id: 'Charon', label: 'Charon', desc: 'Deep & steady' },
  { id: 'Fenrir', label: 'Fenrir', desc: 'Crisp & focused' },
  { id: 'Zephyr', label: 'Zephyr', desc: 'Calm & gentle' },
];

const VOICE_STYLES: Array<{ id: VoiceStyleId; label: string }> = [
  { id: 'warm', label: 'Warm' },
  { id: 'crisp', label: 'Crisp' },
  { id: 'energetic', label: 'Energetic' },
  { id: 'calm', label: 'Calm' },
];

type VoiceModeTab = 'live_api' | 'push_to_talk' | 'transcribe';
type VoiceState = 'idle' | 'connecting' | 'live' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

function floatTo16BitPCMBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples = input;
  if (inputSampleRate !== targetRate && inputSampleRate > 0) {
    const ratio = inputSampleRate / targetRate;
    const newLen = Math.max(1, Math.floor(input.length / ratio));
    const resampled = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) {
      const idx = Math.min(input.length - 1, Math.floor(i * ratio));
      resampled[i] = input[idx];
    }
    samples = resampled;
  }
  const pcm16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  experiencePrefs,
  onUpdateExperiencePrefs,
  memories,
  projectInstructions,
  onSendTranscriptToChat,
  scopeKey = 'guest',
  currentTier = 'free',
  isOwnerAdmin = false,
  onOpenShop,
}) => {
  const [modeTab, setModeTab] = useState<VoiceModeTab>('live_api');
  const [phase, setPhase] = useState<VoiceState>('idle');
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [liveReply, setLiveReply] = useState('');
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [typedVoiceInput, setTypedVoiceInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [showSettings, setShowSettings] = useState(false);

  // Audio File Transcriber tab state
  const [transcribeBusy, setTranscribeBusy] = useState(false);
  const [transcribedText, setTranscribedText] = useState('');
  const [transcribedFileName, setTranscribedFileName] = useState('');
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [usageTick, setUsageTick] = useState(0);

  // Push-to-talk refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnsRef = useRef<VoiceTurn[]>([]);
  const mountedRef = useRef(true);

  // Gemini Live API WebSocket refs
  const wsRef = useRef<WebSocket | null>(null);
  const liveCaptureCtxRef = useRef<AudioContext | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const livePlaybackCtxRef = useRef<AudioContext | null>(null);
  const liveNextStartRef = useRef<number>(0);
  const liveActiveSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const liveUserAccRef = useRef('');
  const liveModelAccRef = useRef('');

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  const stopLivePlayback = useCallback(() => {
    for (const src of liveActiveSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    liveActiveSourcesRef.current = [];
    if (livePlaybackCtxRef.current) {
      liveNextStartRef.current = livePlaybackCtxRef.current.currentTime;
    }
  }, []);

  const stopAudioPlayback = useCallback(() => {
    stopLivePlayback();
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [stopLivePlayback]);

  const stopMeterAndStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAudioLevel(0);
    if (liveProcessorRef.current) {
      try {
        liveProcessorRef.current.disconnect();
      } catch {
        // ignore
      }
      liveProcessorRef.current = null;
    }
    if (liveCaptureCtxRef.current) {
      void liveCaptureCtxRef.current.close().catch(() => {});
      liveCaptureCtxRef.current = null;
    }
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopLiveSession = useCallback(() => {
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    stopLivePlayback();
    if (livePlaybackCtxRef.current) {
      void livePlaybackCtxRef.current.close().catch(() => {});
      livePlaybackCtxRef.current = null;
    }
    liveUserAccRef.current = '';
    liveModelAccRef.current = '';
    setLiveUserDraft('');
    setLiveReply('');
  }, [stopLivePlayback]);

  const stopAll = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopLiveSession();
    stopAudioPlayback();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    stopMeterAndStream();
    setPhase('idle');
    setLiveReply('');
    setLiveUserDraft('');
  }, [stopAudioPlayback, stopLiveSession, stopMeterAndStream]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAll();
    };
  }, [stopAll]);

  useEffect(() => {
    if (!open) {
      stopAll();
    }
  }, [open, stopAll]);

  // Gapless 24kHz PCM playback for Gemini Live API audio chunks
  const enqueueLivePcmChunk = useCallback((base64Data: string) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!livePlaybackCtxRef.current) {
        livePlaybackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
        liveNextStartRef.current = livePlaybackCtxRef.current.currentTime;
      }
      const ctx = livePlaybackCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const bin = atob(base64Data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const int16 = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.getChannelData(0).set(float32);

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.max(0.85, Math.min(1.3, experiencePrefs.voiceRate || 1));
      src.connect(ctx.destination);

      const startAt = Math.max(ctx.currentTime + 0.01, liveNextStartRef.current);
      src.start(startAt);
      liveNextStartRef.current = startAt + buffer.duration / src.playbackRate.value;

      liveActiveSourcesRef.current.push(src);
      src.onended = () => {
        liveActiveSourcesRef.current = liveActiveSourcesRef.current.filter((s) => s !== src);
      };
    } catch {
      // ignore decode glitch
    }
  }, [experiencePrefs.voiceRate]);

  // Real-time Gemini Live API WebSocket session
  const startRealtimeLiveSession = useCallback(async () => {
    setError(null);
    stopAll();
    setPhase('connecting');

    const wsUrl = resolveWsUrl('/ws/live');

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const systemPrompt = [
        `You are ${experiencePrefs.companionName || 'APEXNOVA AI'} in real-time Live Voice mode.`,
        'Respond naturally like a warm, sharp human collaborator in 2–4 concise spoken sentences.',
        experiencePrefs.preferredLanguage && experiencePrefs.preferredLanguage !== 'auto'
          ? `Speak in ${experiencePrefs.preferredLanguage}.`
          : '',
        projectInstructions ? `Project context: ${projectInstructions.slice(0, 600)}` : '',
        !experiencePrefs.memoryPaused && memories.length > 0
          ? `User memories: ${memories.slice(0, 8).join('; ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            voiceName: settings.voiceName,
            systemInstruction: systemPrompt,
          })
        );
      };

      ws.onmessage = async (event) => {
        if (!mountedRef.current) return;
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (payload.type === 'ready') {
          setPhase('live');
          // Attach live microphone stream if available (non-fatal if no mic: user can still type!)
          if (navigator.mediaDevices?.getUserMedia) {
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
              });
              if (!mountedRef.current || ws.readyState !== WebSocket.OPEN) {
                stream.getTracks().forEach((t) => t.stop());
                return;
              }
              mediaStreamRef.current = stream;
              const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
              const capCtx = new AudioCtx();
              liveCaptureCtxRef.current = capCtx;
              const source = capCtx.createMediaStreamSource(stream);
              const processor = capCtx.createScriptProcessor(4096, 1, 1);
              liveProcessorRef.current = processor;

              processor.onaudioprocess = (e) => {
                if (ws.readyState !== WebSocket.OPEN) return;
                const input = e.inputBuffer.getChannelData(0);
                // Compute RMS for visual orb meter
                let sum = 0;
                for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
                const rms = Math.sqrt(sum / input.length);
                setAudioLevel(Math.min(1, rms * 5.5));

                const b64 = floatTo16BitPCMBase64(input, capCtx.sampleRate);
                ws.send(JSON.stringify({ type: 'audio', data: b64 }));
              };

              source.connect(processor);
              processor.connect(capCtx.destination);
            } catch {
              setError(
                'Live session connected without microphone access — allow microphone permission or type below to talk with voice.'
              );
            }
          }
        } else if (payload.type === 'audio' && typeof payload.data === 'string') {
          setPhase('speaking');
          enqueueLivePcmChunk(payload.data);
        } else if (payload.type === 'interrupted') {
          stopLivePlayback();
          setPhase('live');
        } else if (payload.type === 'input_transcript' && typeof payload.text === 'string') {
          liveUserAccRef.current += payload.text;
          setLiveUserDraft(liveUserAccRef.current.trim());
        } else if (payload.type === 'output_transcript' && typeof payload.text === 'string') {
          liveModelAccRef.current += payload.text;
          setLiveReply(liveModelAccRef.current.trim());
        } else if (payload.type === 'model_text' && typeof payload.text === 'string') {
          if (!liveModelAccRef.current) {
            liveModelAccRef.current += payload.text;
            setLiveReply(liveModelAccRef.current.trim());
          }
        } else if (payload.type === 'turn_complete') {
          const userFinal = liveUserAccRef.current.trim();
          const modelFinal = liveModelAccRef.current.trim();
          liveUserAccRef.current = '';
          liveModelAccRef.current = '';
          setLiveUserDraft('');
          setLiveReply('');
          if (userFinal || modelFinal) {
            setTurns((prev) => {
              const next = [...prev];
              if (userFinal) {
                next.push({
                  id: `vt_u_${Date.now()}_a`,
                  role: 'user',
                  text: userFinal,
                  timestamp: Date.now(),
                });
              }
              if (modelFinal) {
                next.push({
                  id: `vt_a_${Date.now()}_b`,
                  role: 'assistant',
                  text: modelFinal,
                  timestamp: Date.now(),
                });
              }
              return next;
            });
          }
          setPhase('live');
        } else if (payload.type === 'error') {
          const msg = String(payload.message || 'Live voice stream failed.');
          setError(`${msg} — Switching to Push-to-Talk Voice mode works immediately as backup.`);
          stopAll();
        } else if (payload.type === 'closed') {
          if (mountedRef.current) {
            stopMeterAndStream();
            setPhase('idle');
          }
        }
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        setError('Could not open Live WebSocket stream. Try Push-to-Talk Voice tab for guaranteed audio.');
        stopAll();
      };

      ws.onclose = () => {
        if (mountedRef.current && wsRef.current === ws) {
          wsRef.current = null;
          stopMeterAndStream();
          setPhase('idle');
        }
      };
    } catch {
      setError('Unable to initialize Live Voice connection. Please use Push-to-Talk Voice mode.');
      setPhase('idle');
    }
  }, [
    enqueueLivePcmChunk,
    experiencePrefs.companionName,
    experiencePrefs.memoryPaused,
    experiencePrefs.preferredLanguage,
    memories,
    projectInstructions,
    settings.voiceName,
    stopAll,
    stopLivePlayback,
    stopMeterAndStream,
  ]);

  // Fixed TTS synthesis + resilient browser fallback
  const speakResponse = useCallback(
    async (text: string, onFinished: () => void) => {
      if (!mountedRef.current || !text.trim()) {
        onFinished();
        return;
      }
      setPhase('speaking');
      try {
        const dataUrl = await synthesizeVoiceAudio(
          text,
          settings.voiceName,
          experiencePrefs.voiceStyle
        );
        if (!mountedRef.current) return;
        const audio = new Audio(dataUrl);
        audio.playbackRate = Math.max(0.8, Math.min(1.4, experiencePrefs.voiceRate || 1));
        activeAudioRef.current = audio;
        audio.onended = () => {
          activeAudioRef.current = null;
          if (mountedRef.current) onFinished();
        };
        audio.onerror = () => {
          activeAudioRef.current = null;
          if (mountedRef.current) onFinished();
        };
        await audio.play();
      } catch {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(text.replace(/[#*_`]/g, ' '));
          utter.rate = Math.max(0.8, Math.min(1.4, experiencePrefs.voiceRate || 1));
          utter.onend = () => {
            if (mountedRef.current) onFinished();
          };
          utter.onerror = () => {
            if (mountedRef.current) onFinished();
          };
          window.speechSynthesis.speak(utter);
        } else {
          onFinished();
        }
      }
    },
    [settings.voiceName, experiencePrefs.voiceStyle, experiencePrefs.voiceRate]
  );

  // Send a voice turn (from Push-to-Talk transcript OR typed text prompt)
  const processTurnWithAIAndSpeak = useCallback(
    async (spokenText: string, autoLoopAfter: boolean) => {
      const clean = spokenText.trim();
      if (!clean) {
        setPhase('idle');
        return;
      }

      const userTurn: VoiceTurn = {
        id: `vt_u_${Date.now()}`,
        role: 'user',
        text: clean,
        timestamp: Date.now(),
      };
      const updatedTurns = [...turnsRef.current, userTurn];
      setTurns(updatedTurns);
      setPhase('thinking');
      setLiveReply('');

      const controller = new AbortController();
      abortRef.current = controller;
      let fullReply = '';

      await streamChatCompletion({
        model: 'apexnova-turbo',
        mode: 'instant',
        message: clean,
        history: updatedTurns.slice(-8, -1).map((t) => ({ role: t.role, content: t.text })),
        attachments: [],
        webSearchEnabled: false,
        personality: settings.personality as AIPersonality,
        responseLength: 'concise',
        responseStyle: 'simple',
        preferredLanguage: experiencePrefs.preferredLanguage,
        toneMirroring: experiencePrefs.toneMirroring,
        companionName: experiencePrefs.companionName,
        customInstructions:
          `${settings.customInstructions || ''}\nLIVE VOICE MODE: Reply naturally as spoken conversation in 2–4 crisp, warm sentences without markdown tables, bullet lists, or code blocks unless strictly needed.`.trim(),
        projectInstructions,
        memories: experiencePrefs.memoryPaused ? [] : memories,
        signal: controller.signal,
        onDelta: (delta) => {
          fullReply += delta;
          if (mountedRef.current) setLiveReply(fullReply);
        },
        onSources: () => {},
        onDone: () => {
          if (!mountedRef.current || controller.signal.aborted) return;
          const finalText = fullReply.trim();
          if (!finalText) {
            setPhase('idle');
            return;
          }
          setTurns((prev) => [
            ...prev,
            {
              id: `vt_a_${Date.now()}`,
              role: 'assistant',
              text: finalText,
              timestamp: Date.now(),
            },
          ]);
          setLiveReply('');
          void speakResponse(finalText, () => {
            if (!mountedRef.current) return;
            if (autoLoopAfter && experiencePrefs.voiceAutoListen) {
              void startPushToTalk();
            } else {
              setPhase('idle');
            }
          });
        },
        onError: (msg) => {
          if (!mountedRef.current) return;
          setError(msg);
          setPhase('idle');
        },
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      experiencePrefs.companionName,
      experiencePrefs.memoryPaused,
      experiencePrefs.preferredLanguage,
      experiencePrefs.toneMirroring,
      experiencePrefs.voiceAutoListen,
      memories,
      projectInstructions,
      settings.customInstructions,
      settings.personality,
      speakResponse,
    ]
  );

  // Push-to-Talk microphone capture -> Fixed /api/ai/transcribe -> Stream -> Fixed /api/ai/tts
  const startPushToTalk = useCallback(async () => {
    setError(null);
    abortRef.current?.abort();
    abortRef.current = null;
    stopAudioPlayback();
    setLiveReply('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not available in this browser — type a message below to hear APEXNOVA speak.');
      setPhase('idle');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      try {
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioContextCtor();
        meterCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          setAudioLevel(Math.min(1, sum / data.length / 128));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // meter optional
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stopMeterAndStream();
        const cleanMime = (mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        if (!mountedRef.current || blob.size < 400) {
          setPhase('idle');
          return;
        }
        setPhase('transcribing');
        try {
          const transcript = (await transcribeVoiceBlob(blob)).trim();
          if (!mountedRef.current) return;
          if (!transcript) {
            setError('No clear speech detected. Tap the mic and speak closer, or type below.');
            setPhase('idle');
            return;
          }
          await processTurnWithAIAndSpeak(transcript, true);
        } catch (err) {
          if (!mountedRef.current) return;
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
          setPhase('idle');
        }
      };

      recorder.start();
      setPhase('listening');
    } catch {
      setError('Microphone permission was denied. Allow mic access or type below to talk with neural voice.');
      setPhase('idle');
    }
  }, [processTurnWithAIAndSpeak, stopAudioPlayback, stopMeterAndStream]);

  const stopPushToTalkAndSend = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const handleSendTypedVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = typedVoiceInput.trim();
    if (!text) return;
    setTypedVoiceInput('');
    setError(null);

    if (modeTab === 'live_api' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setTurns((prev) => [
        ...prev,
        { id: `vt_u_${Date.now()}`, role: 'user', text, timestamp: Date.now() },
      ]);
      wsRef.current.send(JSON.stringify({ type: 'text', text }));
      return;
    }

    await processTurnWithAIAndSpeak(text, false);
  };

  // Dedicated Audio File Transcriber
  const handleAudioFileUpload = async (file: File) => {
    setError(null);
    const quota = getQuotaStatus(scopeKey, currentTier, 'transcribe', isOwnerAdmin);
    if (quota.exceeded) {
      setError(
        `Monthly Audio Transcription limit reached (${quota.used}/${quota.limit} on ${currentTier.toUpperCase()}). Upgrade in Shop to expand limits.`
      );
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Audio file must be under 12 MB.');
      return;
    }
    setTranscribeBusy(true);
    setTranscribedFileName(file.name);
    try {
      const text = await transcribeVoiceBlob(file);
      incrementMonthlyUsage(scopeKey, 'transcribe');
      setUsageTick((v) => v + 1);
      setTranscribedText(text || '(No speech detected in this recording.)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not transcribe this audio file.');
    } finally {
      setTranscribeBusy(false);
    }
  };

  if (!open) return null;

  void usageTick;
  const transcribeQuota = getQuotaStatus(scopeKey, currentTier, 'transcribe', isOwnerAdmin);

  const statusLabel =
    phase === 'connecting'
      ? 'Connecting to APEXNOVA Live Voice…'
      : phase === 'live'
      ? 'Live & Listening — speak naturally anytime (barge-in enabled)'
      : phase === 'listening'
      ? 'Recording — tap Done Speaking to send'
      : phase === 'transcribing'
      ? 'Transcribing your voice…'
      : phase === 'thinking'
      ? `${experiencePrefs.companionName || 'APEXNOVA AI'} is thinking…`
      : phase === 'speaking'
      ? 'Speaking — speak or tap Interrupt anytime'
      : modeTab === 'live_api'
      ? 'Tap Start Live Stream for real-time two-way voice'
      : 'Tap Speak (or type below) for neural voice conversation';

  const orbScale =
    phase === 'listening' || phase === 'live'
      ? 1 + audioLevel * 0.25
      : phase === 'speaking'
      ? 1.09
      : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Live Voice & Audio Studio"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-white dark:bg-[#070C18] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[#16213D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#68A2FF] flex items-center justify-center shrink-0">
              <AudioLines className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                ApexNova Live Voice &amp; Audio
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {settings.voiceName} · {experiencePrefs.voiceRate.toFixed(2)}x · Real-time APEXNOVA Live Voice &amp; Audio Transcription
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                showSettings
                  ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-100 dark:hover:bg-[#121D36]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voice Settings</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAll();
                onClose();
              }}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A]"
              aria-label="Close Live Voice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="shrink-0 px-5 py-2.5 border-b border-slate-200 dark:border-[#16213D] bg-slate-50/70 dark:bg-[#091022] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'live_api' as const, label: 'Real-Time Live Stream', icon: Radio },
              { id: 'push_to_talk' as const, label: 'Push-to-Talk & Neural TTS', icon: Mic },
              { id: 'transcribe' as const, label: 'Transcribe Audio File', icon: FileAudio },
            ]
          ).map((t) => {
            const Icon = t.icon;
            const active = modeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  stopAll();
                  setError(null);
                  setModeTab(t.id);
                }}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#9AA9C6] hover:bg-slate-200/70 dark:hover:bg-[#141F3A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Adjustable Voice Settings Drawer */}
        {showSettings && (
          <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[#16213D] bg-slate-50 dark:bg-[#0B1224] space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] mb-2">
                  Voice Persona
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, voiceName: v.id })}
                      className={`px-2 py-2 rounded-xl border text-xs font-medium transition-colors ${
                        settings.voiceName === v.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                          : 'border-slate-200 dark:border-[#1E2B4A] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] mb-2">
                  Speaking Style
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {VOICE_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        onUpdateExperiencePrefs({ ...experiencePrefs, voiceStyle: st.id })
                      }
                      className={`px-2 py-2 rounded-xl border text-xs font-medium transition-colors ${
                        experiencePrefs.voiceStyle === st.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                          : 'border-slate-200 dark:border-[#1E2B4A] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex-1 flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] whitespace-nowrap">
                  Speed ({experiencePrefs.voiceRate.toFixed(2)}x)
                </span>
                <input
                  type="range"
                  min={0.85}
                  max={1.35}
                  step={0.05}
                  value={experiencePrefs.voiceRate}
                  onChange={(e) =>
                    onUpdateExperiencePrefs({
                      ...experiencePrefs,
                      voiceRate: Number(e.target.value),
                    })
                  }
                  className="flex-1 accent-[#2E7BFF]"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={experiencePrefs.voiceAutoListen}
                  onChange={(e) =>
                    onUpdateExperiencePrefs({
                      ...experiencePrefs,
                      voiceAutoListen: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#2E7BFF] rounded"
                />
                <span>Auto-listen after AI finishes speaking</span>
              </label>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {error && (
            <div className="w-full rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300 flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              {error.includes('limit reached') && onOpenShop && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShop();
                  }}
                  className="px-3 py-1 rounded-lg bg-[#2E7BFF] text-white font-semibold"
                >
                  Upgrade Plan
                </button>
              )}
            </div>
          )}

          {/* TAB 1 & TAB 2: VOICE CONVERSATIONS */}
          {modeTab !== 'transcribe' && (
            <div className="flex flex-col items-center gap-5">
              {/* Interactive Voice Visualizer */}
              <div className="flex flex-col items-center gap-4 pt-1">
                <div className="relative w-32 h-32 flex items-center justify-center">
                  <div
                    className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                      phase === 'live' || phase === 'listening'
                        ? 'bg-[#2E7BFF]/20 border border-[#2E7BFF]/55'
                        : phase === 'speaking'
                        ? 'bg-emerald-500/20 border border-emerald-500/55'
                        : phase === 'thinking' || phase === 'transcribing' || phase === 'connecting'
                        ? 'bg-violet-500/20 border border-violet-500/55'
                        : 'bg-slate-200/70 dark:bg-[#131F3A] border border-slate-300 dark:border-[#243459]'
                    }`}
                    style={{ transform: `scale(${orbScale})` }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (modeTab === 'live_api') {
                        if (phase === 'idle') void startRealtimeLiveSession();
                        else stopAll();
                      } else {
                        if (phase === 'listening') stopPushToTalkAndSend();
                        else void startPushToTalk();
                      }
                    }}
                    className={`relative z-10 w-22 h-22 rounded-full flex items-center justify-center shadow-lg transition-colors ${
                      phase === 'listening' || phase === 'live'
                        ? 'bg-red-500 hover:bg-red-600 text-white'
                        : phase === 'speaking'
                        ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                        : 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                    }`}
                    aria-label="Toggle live voice"
                  >
                    {phase === 'connecting' ? (
                      <Loader2 className="w-8 h-8 animate-spin" />
                    ) : phase === 'listening' || phase === 'live' ? (
                      <Square className="w-7 h-7 fill-current" />
                    ) : phase === 'speaking' ? (
                      <Volume2 className="w-8 h-8" />
                    ) : modeTab === 'live_api' ? (
                      <Radio className="w-8 h-8" />
                    ) : (
                      <Mic className="w-8 h-8" />
                    )}
                  </button>
                </div>

                <div className="text-center space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {statusLabel}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    {modeTab === 'live_api'
                      ? 'Two-way real-time APEXNOVA Live audio stream · Interrupt naturally while speaking'
                      : 'Studio neural TTS + speech-to-text · Works with mic or typed messages below'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {modeTab === 'live_api' ? (
                    phase === 'idle' ? (
                      <button
                        type="button"
                        onClick={() => void startRealtimeLiveSession()}
                        className="min-h-[40px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <Radio className="w-4 h-4" />
                        <span>Start Live Stream</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopAll}
                        className="min-h-[40px] px-5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <MicOff className="w-4 h-4" />
                        <span>End Live Stream</span>
                      </button>
                    )
                  ) : phase === 'listening' ? (
                    <button
                      type="button"
                      onClick={stopPushToTalkAndSend}
                      className="min-h-[40px] px-5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Done Speaking</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startPushToTalk()}
                      className="min-h-[40px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <Mic className="w-4 h-4" />
                      <span>{phase === 'speaking' ? 'Interrupt & Speak' : 'Start Talking'}</span>
                    </button>
                  )}

                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAll();
                        setTurns([]);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] hover:bg-slate-100 dark:hover:bg-[#131F3A] inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Interactive Voice Starters */}
              <div className="w-full max-w-xl flex flex-wrap items-center justify-center gap-1.5">
                {[
                  'Brainstorm 3 bold app ideas with me',
                  'Quiz me fast on space & physics',
                  'Help me practice a job interview',
                  'Give me a 20-second motivational boost',
                ].map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => {
                      if (
                        modeTab === 'live_api' &&
                        wsRef.current &&
                        wsRef.current.readyState === WebSocket.OPEN
                      ) {
                        setTurns((prev) => [
                          ...prev,
                          {
                            id: `vt_u_${Date.now()}`,
                            role: 'user',
                            text: starter,
                            timestamp: Date.now(),
                          },
                        ]);
                        wsRef.current.send(JSON.stringify({ type: 'text', text: starter }));
                      } else {
                        void processTurnWithAIAndSpeak(starter, false);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0D152B] hover:border-[#2E7BFF] text-[11px] font-medium text-slate-700 dark:text-[#C5D2E8] transition-colors"
                  >
                    {starter}
                  </button>
                ))}
              </div>

              {/* Quick Typed Input to Speak (works even without mic!) */}
              <form onSubmit={handleSendTypedVoice} className="w-full max-w-xl flex items-center gap-2">
                <input
                  type="text"
                  value={typedVoiceInput}
                  onChange={(e) => setTypedVoiceInput(e.target.value)}
                  placeholder="Or type a message to hear APEXNOVA reply out loud..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={!typedVoiceInput.trim() || phase === 'thinking'}
                  className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Speak</span>
                </button>
              </form>

              {/* Live Transcript */}
              {(turns.length > 0 || liveReply || liveUserDraft) && (
                <div className="w-full max-w-2xl space-y-2.5 border-t border-slate-200 dark:border-[#16213D] pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                      Live Voice Transcript
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const summary = turns
                          .map(
                            (t) =>
                              `${t.role === 'user' ? 'Me' : experiencePrefs.companionName || 'APEXNOVA AI'}: ${t.text}`
                          )
                          .join('\n\n');
                        stopAll();
                        onSendTranscriptToChat(summary);
                        onClose();
                      }}
                      className="text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline inline-flex items-center gap-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Continue in Chat</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {turns.map((turn) => (
                      <div
                        key={turn.id}
                        className={`rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                          turn.role === 'user'
                            ? 'bg-[#2E7BFF]/10 border border-[#2E7BFF]/25 text-slate-900 dark:text-white ml-8'
                            : 'bg-slate-50 dark:bg-[#0D152B] border border-slate-200 dark:border-[#1B2745] text-slate-800 dark:text-[#E2EAF7] mr-8'
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-[#7E90B0] mb-0.5">
                          {turn.role === 'user' ? 'You' : experiencePrefs.companionName || 'APEXNOVA AI'}
                        </div>
                        {turn.text}
                      </div>
                    ))}
                    {liveUserDraft && (
                      <div className="rounded-xl px-4 py-2.5 text-sm leading-relaxed bg-[#2E7BFF]/10 border border-[#2E7BFF]/25 text-slate-900 dark:text-white ml-8 opacity-85">
                        <div className="text-[11px] font-semibold text-[#2E7BFF] mb-0.5">You (live…)</div>
                        {liveUserDraft}
                      </div>
                    )}
                    {liveReply && (
                      <div className="rounded-xl px-4 py-2.5 text-sm leading-relaxed bg-slate-50 dark:bg-[#0D152B] border border-slate-200 dark:border-[#1B2745] text-slate-800 dark:text-[#E2EAF7] mr-8">
                        <div className="text-[11px] font-semibold text-[#2E7BFF] mb-0.5">
                          {experiencePrefs.companionName || 'APEXNOVA AI'}
                        </div>
                        {liveReply}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: AUDIO FILE TRANSCRIBER */}
          {modeTab === 'transcribe' && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
                <span>Upload MP3, WAV, WebM, M4A, or OGG recordings for accurate AI transcription</span>
                <span className="font-mono tabular-nums">
                  {transcribeQuota.used}/{transcribeQuota.limit} this month
                </span>
              </div>

              <label className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] bg-slate-50/70 dark:bg-[#0B1224] p-8 cursor-pointer transition-colors">
                {transcribeBusy ? (
                  <>
                    <Loader2 className="w-8 h-8 text-[#2E7BFF] animate-spin" />
                    <div className="text-sm font-semibold">Transcribing {transcribedFileName}…</div>
                  </>
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-[#2E7BFF]" />
                    <div className="text-sm font-semibold">Click to upload an audio file (up to 12 MB)</div>
                    <div className="text-xs text-slate-500 dark:text-[#7E90B0]">
                      Powered by APEXNOVA Neural Transcribe · Lectures, interviews, voice notes &amp; podcasts
                    </div>
                  </>
                )}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  disabled={transcribeBusy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAudioFileUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>

              {transcribedText && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Transcript — {transcribedFileName}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(transcribedText);
                          setCopiedTranscript(true);
                          setTimeout(() => setCopiedTranscript(false), 1800);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-medium inline-flex items-center gap-1"
                      >
                        {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedTranscript ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([transcribedText], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${transcribedFileName.replace(/\.[^.]+$/, '')}-transcript.txt`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Save .txt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSendTranscriptToChat(
                            `Summarize and extract key action items from this audio transcript (${transcribedFileName}):\n\n${transcribedText}`
                          );
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Analyze in Chat</span>
                      </button>
                    </div>
                  </div>
                  <div className="text-sm text-slate-800 dark:text-[#E2EAF7] whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                    {transcribedText}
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
