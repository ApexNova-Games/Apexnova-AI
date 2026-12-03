import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUp,
  AudioLines,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  ClipboardList,
  Code2,
  Cpu,
  Crown,
  FileSpreadsheet,
  FileText,
  Film,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Paperclip,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  Tv,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { CameraSnapModal, type CameraSnapResult } from './CameraSnapModal';
import {
  StickerCardRenderer,
  StickerGifStudio,
  embedStickerInText,
  type StickerPayloadData,
} from './StickerGifStudio';
import {
  AI_MODES,
  RESPONSE_STYLE_OPTIONS,
  type AIModeId,
  type AttachmentPayload,
  type PerformanceMode,
  type PromptAssistAction,
  type PromptAssistResult,
  type ResponseStyleId,
} from '../types/apex';
import {
  prewarmTurboConnection,
  requestPromptAssist,
  transcribeVoiceBlob,
  uploadAttachments,
} from '../lib/aiClient';
import { subscribeGlobalMicToggle } from '../lib/audioPlaybackBus';
import { redactSensitiveInput } from '../lib/piiShield';
import { playUiSound } from '../lib/soundEffects';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence?: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const LANGUAGE_BCP47_MAP: Record<string, string> = {
  English: 'en-US',
  Hindi: 'hi-IN',
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Japanese: 'ja-JP',
  Portuguese: 'pt-BR',
  Arabic: 'ar-SA',
  Mandarin: 'zh-CN',
};

interface ChatComposerProps {
  value: string;
  onChange: (val: string) => void;
  attachments: AttachmentPayload[];
  onAddAttachments: (items: AttachmentPayload[]) => void;
  onRemoveAttachment: (id: string) => void;
  mode: AIModeId;
  onModeChange: (mode: AIModeId) => void;
  responseStyle: ResponseStyleId;
  onResponseStyleChange: (style: ResponseStyleId) => void;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  mapsEnabled?: boolean;
  onToggleMaps?: () => void;
  onOpenVisualStudio: () => void;
  onOpenCreatorStudio?: () => void;
  onOpenMapsExplorer?: () => void;
  onOpenWaitingArcade?: () => void;
  preferredLanguage?: string;
  onSubmit: (overrideText?: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  fileTriggerSignal?: number;
  focusTriggerSignal?: number;
  onNotify?: (message: string) => void;
  piiShieldEnabled?: boolean;
  onTogglePiiShield?: () => void;
  autoRouteEnabled?: boolean;
  onToggleAutoRoute?: () => void;
  performanceMode?: PerformanceMode;
  onPerformanceModeChange?: (mode: PerformanceMode) => void;
  onOpenConversationalVoice?: () => void;
  onOpenCouncil?: () => void;
  onExportPdf?: () => void;
  onOpenShop?: () => void;
  activeModelLabel?: string;
  onOpenModelSelector?: () => void;
}

interface SlashCommandItem {
  cmd: string;
  title: string;
  description: string;
  icon: 'photo' | 'video' | 'game' | 'research' | 'code' | 'pdf' | 'boost' | 'map' | 'studio' | 'snap';
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  { cmd: '/map', title: 'Google Maps Live in Chat', description: 'Find places, restaurants, hotels & routes on a live map', icon: 'map' },
  { cmd: '/studio', title: 'Open ApexNova Studio', description: 'Upload anything, watch & advanced-search safe creator uploads', icon: 'studio' },
  { cmd: '/snap', title: 'Click Live Camera Photo', description: 'Snap a photo right from your camera and ask APEXNOVA', icon: 'snap' },
  { cmd: '/photo', title: 'Create Image / Photo', description: 'Generate crisp AI artwork or photorealistic scenes', icon: 'photo' },
  { cmd: '/video', title: 'Create Motion Video', description: 'Produce a cinematic AI video sequence', icon: 'video' },
  { cmd: '/game', title: 'Build Playable Game', description: 'Launch coding mode & generate a complete HTML5 game', icon: 'game' },
  { cmd: '/research', title: 'Deep Fact-Checked Research', description: 'Enable live web grounding & source citations', icon: 'research' },
  { cmd: '/code', title: 'Engineering & Code Mode', description: 'Switch to full-stack verified code mode', icon: 'code' },
  { cmd: '/pdf', title: 'Export Chat to PDF', description: 'Download this conversation as a structured PDF archive', icon: 'pdf' },
  { cmd: '/boost', title: 'Free Boost / Pro Plans', description: 'Claim optional rewarded boosts or go 100% ad-free', icon: 'boost' },
];

export const ChatComposer: React.FC<ChatComposerProps> = ({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  mode,
  onModeChange,
  responseStyle,
  onResponseStyleChange,
  webSearchEnabled,
  onToggleWebSearch,
  mapsEnabled = false,
  onToggleMaps,
  onOpenVisualStudio,
  onOpenCreatorStudio,
  onOpenMapsExplorer,
  onOpenWaitingArcade,
  preferredLanguage,
  onSubmit,
  onStop,
  isStreaming,
  placeholder = 'Ask APEXNOVA AI anything...',
  autoFocus = false,
  fileTriggerSignal = 0,
  focusTriggerSignal = 0,
  onNotify,
  piiShieldEnabled = true,
  onTogglePiiShield,
  autoRouteEnabled = true,
  onToggleAutoRoute,
  performanceMode = 'balanced',
  onPerformanceModeChange,
  onOpenConversationalVoice,
  onOpenCouncil,
  onExportPdf,
  onOpenShop,
  activeModelLabel,
  onOpenModelSelector,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const dictationPrefixRef = useRef<string>('');
  const dictationFinalRef = useRef<string>('');
  const dictationIntentStopRef = useRef<boolean>(false);

  const [toolsOpen, setToolsOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pickerInitialTab, setPickerInitialTab] = useState<'emojis' | 'gifs'>('emojis');
  const [pendingGif, setPendingGif] = useState<StickerPayloadData | null>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const quickActionsRef = useRef<HTMLDivElement>(null);
  const [thinkingSeconds, setThinkingSeconds] = useState(0);
  const [assistOpen, setAssistOpen] = useState(false);
  const [assistLoading, setAssistLoading] = useState(false);
  const [assistResult, setAssistResult] = useState<PromptAssistResult | null>(null);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);

  const slashQuery = useMemo(() => {
    if (slashDismissed) return null;
    if (!value.startsWith('/')) return null;
    if (/\s/.test(value)) return null;
    return value.slice(1).toLowerCase();
  }, [value, slashDismissed]);

  const filteredSlashCommands = useMemo(() => {
    if (slashQuery === null) return [];
    if (!slashQuery) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (item) =>
        item.cmd.slice(1).includes(slashQuery) ||
        item.title.toLowerCase().includes(slashQuery)
    );
  }, [slashQuery]);

  const slashMenuOpen = filteredSlashCommands.length > 0 && !isStreaming;

  useEffect(() => {
    if (!value.startsWith('/')) {
      setSlashDismissed(false);
    }
    setSlashIndex(0);
  }, [value]);

  const executeSlashCommand = (item: SlashCommandItem) => {
    setSlashDismissed(false);
    if (item.cmd === '/map') {
      if (!mapsEnabled && onToggleMaps) onToggleMaps();
      onChange('Show on Google Maps: ');
    } else if (item.cmd === '/studio') {
      onChange('');
      if (onOpenCreatorStudio) {
        onOpenCreatorStudio();
      } else {
        onNotify?.('Open ApexNova Studio from More Tools in the sidebar.');
      }
      return;
    } else if (item.cmd === '/snap') {
      onChange('');
      setCameraOpen(true);
      return;
    } else if (item.cmd === '/photo') {
      onModeChange('creative');
      onChange('Create a detailed photorealistic image of ');
    } else if (item.cmd === '/video') {
      onModeChange('creative');
      onChange('Create a cinematic 10-second motion video of ');
    } else if (item.cmd === '/game') {
      onModeChange('coding');
      onChange('Build a complete, immediately playable HTML5 Canvas game with keyboard & touch controls: ');
    } else if (item.cmd === '/research') {
      onModeChange('research');
      if (!webSearchEnabled) onToggleWebSearch();
      onChange('Research and fact-check with verified sources: ');
    } else if (item.cmd === '/code') {
      onModeChange('coding');
      onChange('Write clean, tested, production-ready code for: ');
    } else if (item.cmd === '/pdf') {
      onChange('');
      if (onExportPdf) {
        onExportPdf();
      } else {
        onNotify?.('Use the Export PDF option in the chat menu to download your archive.');
      }
      return;
    } else if (item.cmd === '/boost') {
      onChange('');
      if (onOpenShop) {
        onOpenShop();
      } else {
        onNotify?.('Open the APEXNOVA Shop to claim boosts or upgrade.');
      }
      return;
    }
    textareaRef.current?.focus();
  };

  // Trigger file picker externally (e.g. "Analyse a Document" card)
  useEffect(() => {
    if (fileTriggerSignal > 0) {
      fileInputRef.current?.click();
    }
  }, [fileTriggerSignal]);

  // Synchronously focus textarea before paint (zero frame delay & zero scroll jump on New Chat),
  // plus rAF + short post-transition verification so drawer/button click blur cannot steal focus back.
  useLayoutEffect(() => {
    if (focusTriggerSignal > 0 || autoFocus) {
      const applyFocus = (stage: string) => {
        const el = textareaRef.current;
        if (!el || el.disabled) {
          console.log('[APEXNOVA:ChatComposer] focus skipped (missing/disabled)', {
            stage,
            focusTriggerSignal,
            autoFocus,
            hasEl: Boolean(el),
          });
          return;
        }
        el.focus({ preventScroll: true });
        try {
          const end = el.value.length;
          el.setSelectionRange(end, end);
        } catch {
          // ignore on unsupported input states
        }
        setIsFocused(document.activeElement === el);
      };

      applyFocus('useLayoutEffect');

      let rafId = 0;
      let timerId: ReturnType<typeof setTimeout> | null = null;
      if (focusTriggerSignal > 0) {
        rafId = window.requestAnimationFrame(() => {
          if (textareaRef.current && document.activeElement !== textareaRef.current) {
            applyFocus('rAF');
          }
        });
        timerId = setTimeout(() => {
          if (textareaRef.current && document.activeElement !== textareaRef.current) {
            applyFocus('post-transition-timeout');
          }
        }, 60);
      }

      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        if (timerId !== null) clearTimeout(timerId);
      };
    }
  }, [focusTriggerSignal, autoFocus]);

  // Auto-resize textarea synchronously before paint (zero layout jump or flicker while typing)
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  // Live elapsed timer for the animated AI typing indicator
  useEffect(() => {
    if (!isStreaming) {
      setThinkingSeconds(0);
      return;
    }
    setThinkingSeconds(0);
    const id = window.setInterval(() => setThinkingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isStreaming]);

  // Close popovers on outside click
  useEffect(() => {
    if (!toolsOpen && !styleOpen && !emojiOpen && !quickActionsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (toolsOpen && toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
      if (styleOpen && styleRef.current && !styleRef.current.contains(e.target as Node)) {
        setStyleOpen(false);
      }
      if (emojiOpen && emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setEmojiOpen(false);
      }
      if (
        quickActionsOpen &&
        quickActionsRef.current &&
        !quickActionsRef.current.contains(e.target as Node)
      ) {
        setQuickActionsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && quickActionsOpen) {
        setQuickActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [toolsOpen, styleOpen, emojiOpen, quickActionsOpen]);

  const handleCameraCapture = (snap: CameraSnapResult) => {
    const commaIdx = snap.dataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? snap.dataUrl.slice(commaIdx + 1) : '';
    const snappedAttachment: AttachmentPayload = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: snap.file.name,
      mimeType: snap.file.type || 'image/jpeg',
      size: snap.file.size,
      kind: 'image',
      base64Data,
      previewUrl: snap.dataUrl,
      summary: 'Camera Snap · Ready',
    };
    onAddAttachments([snappedAttachment]);
    if (snap.caption) {
      onChange(value ? `${value.trim()} ${snap.caption}` : snap.caption);
    }
    onNotify?.('Photo snapped! Ask APEXNOVA anything about it or share it.');
    textareaRef.current?.focus();
  };

  const handleRunPromptAssist = async (action: PromptAssistAction) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setAssistError('Type a brief idea or question first, then pick how to improve it.');
      return;
    }
    setAssistOpen(true);
    setAssistLoading(true);
    setAssistError(null);
    try {
      const result = await requestPromptAssist({
        prompt: trimmed,
        action,
        mode,
      });
      setAssistResult(result);
    } catch (err) {
      setAssistError(err instanceof Error ? err.message : 'Prompt Assistant is temporarily unavailable.');
    } finally {
      setAssistLoading(false);
    }
  };

  const activeStyleObj =
    RESPONSE_STYLE_OPTIONS.find((opt) => opt.id === responseStyle) ?? RESPONSE_STYLE_OPTIONS[2];

  // Recording / live dictation elapsed seconds timer
  useEffect(() => {
    if (!isRecording && !isDictating) {
      setRecordSeconds(0);
      return;
    }
    const id = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording, isDictating]);

  // Clean up any active speech recognition session on unmount
  useEffect(() => {
    return () => {
      dictationIntentStopRef.current = true;
      try {
        speechRecRef.current?.abort();
      } catch {
        // ignore cleanup errors
      }
      speechRecRef.current = null;
    };
  }, []);

  const formatByteSize = (bytes: number): string => {
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${bytes} B`;
  };

  const buildLargeFileAttachment = async (file: File): Promise<AttachmentPayload> => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const mime = file.type || 'application/octet-stream';
    const isImage = mime.startsWith('image/');
    const isSpreadsheet = ['csv', 'xlsx', 'xls', 'tsv'].includes(ext);
    const isTextLike =
      mime.startsWith('text/') ||
      ['txt', 'md', 'csv', 'tsv', 'json', 'js', 'ts', 'tsx', 'py', 'html', 'css', 'xml', 'log', 'sql'].includes(ext);

    let extractedText = `Large file attached: ${file.name} (${formatByteSize(file.size)}, type: ${mime}).`;
    if (isTextLike) {
      try {
        const headSlice = file.slice(0, 196_608);
        const sample = await headSlice.text();
        extractedText = `Large file (${formatByteSize(file.size)}) — first 192KB sample:\n\n${sample.slice(0, 48_000)}`;
      } catch {
        // fall back to metadata summary
      }
    } else if (mime.startsWith('video/') || mime.startsWith('audio/')) {
      extractedText = `Large ${mime.startsWith('video/') ? 'video' : 'audio'} file attached: "${file.name}" (${formatByteSize(file.size)}, ${mime}). User wants assistance, analysis, script/captioning, or workflow advice for this media file.`;
    }

    const previewUrl = isImage ? URL.createObjectURL(file) : undefined;
    return {
      id: `large-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      mimeType: mime,
      size: file.size,
      kind: isImage ? 'image' : isSpreadsheet ? 'spreadsheet' : 'document',
      extractedText,
      previewUrl,
      summary: `${formatByteSize(file.size)} · Ready`,
    };
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    if (attachments.length + selected.length > 10) {
      setComposerError('You can attach up to 10 files per message.');
      return;
    }

    setComposerError(null);
    setIsUploading(true);
    try {
      const DIRECT_PARSE_LIMIT = 14 * 1024 * 1024; // 14 MB for full server parsing; larger MB/GB files use instant zero-lag slicing
      const standardFiles = selected.filter((f) => f.size <= DIRECT_PARSE_LIMIT);
      const largeFiles = selected.filter((f) => f.size > DIRECT_PARSE_LIMIT);

      const results: AttachmentPayload[] = [];
      if (standardFiles.length > 0) {
        try {
          const parsed = await uploadAttachments(standardFiles);
          results.push(...parsed);
        } catch {
          // Graceful fallback to local reader if server parser rejects an unusual extension
          for (const f of standardFiles) {
            results.push(await buildLargeFileAttachment(f));
          }
        }
      }

      for (const lf of largeFiles) {
        results.push(await buildLargeFileAttachment(lf));
      }

      onAddAttachments(results);
      if (largeFiles.length > 0) {
        onNotify?.(
          `Attached ${largeFiles.length} large file${largeFiles.length > 1 ? 's' : ''} (${largeFiles.map((f) => formatByteSize(f.size)).join(', ')}) with instant smart slicing.`
        );
      }
      if (results.some((p) => p.kind === 'spreadsheet') && mode === 'instant') {
        onModeChange('data');
      }
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not process the selected file.');
    } finally {
      setIsUploading(false);
    }
  };

  const stopLiveDictation = () => {
    dictationIntentStopRef.current = true;
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    speechRecRef.current = null;
    setIsDictating(false);
    setInterimTranscript('');
  };

  const startMediaRecorderFallback = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerError('Voice dictation is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        setIsTranscribing(true);
        try {
          const transcript = await transcribeVoiceBlob(blob);
          if (transcript.trim()) {
            onChange(value ? `${value.trim()} ${transcript.trim()}` : transcript.trim());
            textareaRef.current?.focus();
          }
        } catch (err) {
          setComposerError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setComposerError('Microphone access was denied. Enable microphone permission in browser settings to use voice input.');
    }
  };

  const handleVoiceToggle = async () => {
    setComposerError(null);

    if (isDictating) {
      stopLiveDictation();
      textareaRef.current?.focus();
      return;
    }

    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    // Prefer native browser SpeechRecognition API for instant live dictation
    const SpeechRecCtor = getSpeechRecognitionCtor();
    if (SpeechRecCtor) {
      try {
        const recognition = new SpeechRecCtor();
        const langCode =
          (preferredLanguage && LANGUAGE_BCP47_MAP[preferredLanguage]) ||
          (typeof navigator !== 'undefined' ? navigator.language : 'en-US') ||
          'en-US';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = langCode;

        dictationPrefixRef.current = value.trim();
        dictationFinalRef.current = '';
        dictationIntentStopRef.current = false;

        recognition.onstart = () => {
          setIsDictating(true);
          setInterimTranscript('');
        };

        recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
          let finalizedChunk = '';
          let liveInterim = '';

          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const res = event.results[i];
            const text = res[0]?.transcript || '';
            if (res.isFinal) {
              finalizedChunk += text;
            } else {
              liveInterim += text;
            }
          }

          if (finalizedChunk.trim()) {
            dictationFinalRef.current = `${dictationFinalRef.current} ${finalizedChunk.trim()}`.trim();
            const combined = [dictationPrefixRef.current, dictationFinalRef.current]
              .filter(Boolean)
              .join(' ');
            onChange(combined);
          }
          setInterimTranscript(liveInterim.trim());
        };

        recognition.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
          if (event.error === 'no-speech' || event.error === 'aborted') {
            return;
          }
          stopLiveDictation();
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setComposerError(
              'Microphone dictation permission was blocked. Allow Microphone access in browser settings or via Device Access.'
            );
            return;
          }
          // Network/service hiccup in browser speech engine -> seamlessly fall back to MediaRecorder + server transcription
          onNotify?.('Switching to studio voice transcription...');
          void startMediaRecorderFallback();
        };

        recognition.onend = () => {
          speechRecRef.current = null;
          setIsDictating(false);
          setInterimTranscript('');
          if (!dictationIntentStopRef.current && dictationFinalRef.current) {
            textareaRef.current?.focus();
          }
        };

        speechRecRef.current = recognition;
        recognition.start();
        return;
      } catch {
        // Fall through to MediaRecorder fallback if browser blocks SpeechRecognition instantiation
      }
    }

    await startMediaRecorderFallback();
  };

  const voiceToggleRef = useRef(handleVoiceToggle);
  voiceToggleRef.current = handleVoiceToggle;

  useEffect(() => {
    return subscribeGlobalMicToggle(() => {
      void voiceToggleRef.current();
    });
  }, []);

  const lastPrewarmAtRef = useRef<number>(0);
  const triggerSpeculativePrewarm = () => {
    const now = Date.now();
    if (now - lastPrewarmAtRef.current < 35_000) return;
    lastPrewarmAtRef.current = now;
    void prewarmTurboConnection();
  };

  const handleSubmitSafe = () => {
    console.log('[APEXNOVA:ChatComposer] handleSubmitSafe triggered', {
      valueLength: value.length,
      trimmedLength: value.trim().length,
      attachmentsCount: attachments.length,
      isStreaming,
      isUploading,
      isTranscribing,
      isDictating,
    });
    if (isDictating) {
      stopLiveDictation();
    }
    if (pendingGif) {
      const combined = embedStickerInText(value, pendingGif);
      setPendingGif(null);
      onSubmit(combined);
      return;
    }
    onSubmit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashMenuOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((idx) => (idx + 1) % filteredSlashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((idx) => (idx - 1 + filteredSlashCommands.length) % filteredSlashCommands.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const selected = filteredSlashCommands[slashIndex] ?? filteredSlashCommands[0];
        if (selected) executeSlashCommand(selected);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashDismissed(true);
        return;
      }
    }
    // On desktop, Enter sends while Shift+Enter inserts newline; on mobile touch keyboards keep natural newlines or send via button
    const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    if (e.key === 'Enter' && !e.shiftKey && !isCoarsePointer) {
      e.preventDefault();
      if (!isStreaming && (value.trim() || attachments.length > 0 || pendingGif)) {
        handleSubmitSafe();
      }
    }
  };

  const canSend =
    !isUploading && !isTranscribing && (value.trim().length > 0 || attachments.length > 0 || Boolean(pendingGif));
  const searchActive = webSearchEnabled || mode === 'research';
  const livePiiPreview = useMemo(() => {
    if (!value || value.length < 8) return null;
    const res = redactSensitiveInput(value, { maskContacts: false });
    return res.totalMasked > 0 ? res : null;
  }, [value]);

  return (
    <div className="w-full relative">
      {composerError && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-300">
          <span>{composerError}</span>
          <button
            type="button"
            onClick={() => setComposerError(null)}
            className="p-1 hover:opacity-80"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        onFocusCapture={() => setIsFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsFocused(false);
          }
        }}
        className={`relative rounded-2xl border bg-white dark:bg-[#0C1229] origin-bottom will-change-transform transition-all duration-200 ease-out ${
          isFocused
            ? 'scale-[1.012] -translate-y-0.5 border-[#6D4AFF] dark:border-[#7C5CFF] shadow-[0_14px_40px_rgba(109,74,255,0.22)] dark:shadow-[0_16px_48px_rgba(109,74,255,0.34)] ring-2 ring-[#6D4AFF]/25'
            : 'scale-100 translate-y-0 border-indigo-200/80 dark:border-[#242F59] shadow-sm dark:shadow-[0_8px_32px_rgba(17,12,48,0.45)]'
        }`}
      >
        {/* Zero-Latency Slash Command Palette (type /photo, /video, /game, /research, /code, /pdf, /boost) */}
        {slashMenuOpen && (
          <div
            role="listbox"
            aria-label="Quick slash commands"
            className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white/98 dark:bg-[#0B1224]/98 backdrop-blur-md shadow-2xl p-1.5 z-50 max-h-[300px] overflow-y-auto"
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-[#6E80A3] flex items-center justify-between">
              <span>Quick Slash Commands</span>
              <span className="hidden sm:inline">↑↓ navigate · Enter select · Esc close</span>
            </div>
            {filteredSlashCommands.map((item, idx) => {
              const active = idx === slashIndex;
              return (
                <button
                  key={item.cmd}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSlashIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    executeSlashCommand(item);
                  }}
                  className={`w-full min-h-[44px] px-2.5 py-2 rounded-xl flex items-center gap-3 text-left transition-colors ${
                    active
                      ? 'bg-[#2E7BFF]/14 text-slate-950 dark:text-white'
                      : 'text-slate-700 dark:text-[#CBD6EC] hover:bg-slate-100 dark:hover:bg-[#131E38]'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg bg-[#2E7BFF]/12 text-[#2E7BFF] flex items-center justify-center shrink-0">
                    {item.icon === 'map' && <MapPin className="w-4 h-4 text-pink-500" />}
                    {item.icon === 'studio' && <Tv className="w-4 h-4 text-purple-500" />}
                    {item.icon === 'snap' && <Camera className="w-4 h-4 text-blue-500" />}
                    {item.icon === 'photo' && <ImageIcon className="w-4 h-4" />}
                    {item.icon === 'video' && <Film className="w-4 h-4" />}
                    {item.icon === 'game' && <Gamepad2 className="w-4 h-4" />}
                    {item.icon === 'research' && <Globe className="w-4 h-4" />}
                    {item.icon === 'code' && <Code2 className="w-4 h-4" />}
                    {item.icon === 'pdf' && <FileText className="w-4 h-4" />}
                    {item.icon === 'boost' && <Crown className="w-4 h-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#1D64E8] dark:text-[#7EB0FF]">
                        {item.cmd}
                      </span>
                      <span className="text-xs font-semibold truncate">{item.title}</span>
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {/* Attached files preview row */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3.5 pt-3 pb-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 max-w-full rounded-xl border border-slate-200 dark:border-[#1F2D4D] bg-slate-50 dark:bg-[#131C33] px-2.5 py-1.5 text-xs"
              >
                {att.kind === 'image' && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-md object-cover shrink-0"
                  />
                ) : att.kind === 'spreadsheet' ? (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : att.kind === 'image' ? (
                  <ImageIcon className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-[#7C5CFF] shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="truncate max-w-[160px] font-medium text-slate-800 dark:text-[#E8EEF9]">
                    {att.name}
                  </div>
                  {att.summary && (
                    <div className="truncate max-w-[160px] text-[11px] text-slate-500 dark:text-[#7E90B0]">
                      {att.summary}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Smart Prompt Assistant Panel (Optional, never auto-overwrites user intent) */}
        {assistOpen && (
          <div className="mx-3 mt-3 rounded-xl border border-[#2E7BFF]/30 bg-slate-50/95 dark:bg-[#0A1328] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
                <Wand2 className="w-3.5 h-3.5" />
                <span>Smart Prompt Assistant</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssistOpen(false);
                  setAssistError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white"
                aria-label="Close Prompt Assistant"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'improve', label: 'Improve my prompt' },
                  { id: 'detailed', label: 'Make it more detailed' },
                  { id: 'simpler', label: 'Make it simpler' },
                  { id: 'examples', label: 'Add examples' },
                  { id: 'missing_info', label: 'What info is missing?' },
                ] as Array<{ id: PromptAssistAction; label: string }>
              ).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  disabled={assistLoading}
                  onClick={() => void handleRunPromptAssist(act.id)}
                  className={`px-2.5 py-1.5 min-h-[32px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    assistResult?.action === act.id
                      ? 'bg-[#2E7BFF] text-white'
                      : 'border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#0E1830] text-slate-700 dark:text-[#CBD6EC] hover:border-[#2E7BFF]'
                  }`}
                >
                  {act.label}
                </button>
              ))}
            </div>

            {assistLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE] py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2E7BFF]" />
                <span>Crafting a clearer version while preserving your exact goal…</span>
              </div>
            )}

            {assistError && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-2 text-xs text-red-600 dark:text-red-300">
                <span>{assistError}</span>
                <button
                  type="button"
                  disabled={assistLoading}
                  onClick={() => void handleRunPromptAssist(assistResult?.action ?? 'improve')}
                  className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-semibold text-[11px] shrink-0 transition-colors"
                >
                  Retry
                </button>
              </div>
            )}

            {!assistLoading && assistResult && (
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D162C] p-3 space-y-2">
                <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                  {assistResult.explanation}
                </div>
                <div className="text-xs sm:text-sm text-slate-900 dark:text-[#F4F7FC] whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-[#080F1E] rounded-lg p-2.5 border border-slate-200/70 dark:border-[#182340]">
                  {assistResult.improvedPrompt}
                </div>
                {assistResult.missingInfo.length > 0 && (
                  <div className="space-y-1 pt-0.5">
                    <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      Helpful details you could optionally add:
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-600 dark:text-[#A5B4CF]">
                      {assistResult.missingInfo.map((info, i) => (
                        <li key={i}>{info}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(assistResult.improvedPrompt);
                      setAssistOpen(false);
                      setAssistResult(null);
                      onNotify?.('Improved prompt applied — edit freely before sending.');
                      textareaRef.current?.focus();
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Use Improved Prompt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAssistOpen(false);
                      setAssistResult(null);
                    }}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-[#223152] text-xs font-medium text-slate-600 dark:text-[#9AA9C6] hover:text-slate-900 dark:hover:text-white"
                  >
                    Keep Original
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live SpeechRecognition Dictation Status Strip */}
        {(isDictating || isRecording) && (
          <div className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/8 px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 text-red-600 dark:text-red-300">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
              <span className="font-semibold shrink-0">
                {isDictating ? `Live Dictation · ${recordSeconds}s` : `Recording · ${recordSeconds}s`}
              </span>
              {interimTranscript && (
                <span className="truncate italic text-slate-600 dark:text-[#CBD6EC]">
                  &ldquo;{interimTranscript}&rdquo;
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleVoiceToggle}
              className="min-h-[30px] px-2.5 rounded-lg bg-red-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 hover:bg-red-600"
            >
              <MicOff className="w-3 h-3" />
              <span>Stop</span>
            </button>
          </div>
        )}

        {/* Real-Time Animated AI Typing / Thinking Indicator */}
        <AnimatePresence>
          {isStreaming && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              role="status"
              aria-live="polite"
              className="mx-3 mt-2.5 flex items-center justify-between gap-2.5 rounded-xl border border-indigo-400/35 bg-gradient-to-r from-[#2E7BFF]/10 via-[#7C3AED]/10 to-[#EC4899]/10 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                  {[
                    { color: 'bg-[#2E7BFF]', delay: 0 },
                    { color: 'bg-[#7C3AED]', delay: 0.16 },
                    { color: 'bg-[#EC4899]', delay: 0.32 },
                  ].map((dot, idx) => (
                    <motion.span
                      key={idx}
                      animate={{ y: [0, -4.5, 0], opacity: [0.45, 1, 0.45] }}
                      transition={{
                        duration: 0.9,
                        repeat: Infinity,
                        delay: dot.delay,
                        ease: 'easeInOut',
                      }}
                      className={`w-1.5 h-1.5 rounded-full ${dot.color}`}
                    />
                  ))}
                </div>
                <span className="font-semibold text-slate-800 dark:text-[#E7EEFC] truncate">
                  {searchActive
                    ? 'APEXNOVA AI is searching & thinking'
                    : mode === 'thinking'
                      ? 'APEXNOVA AI is deeply reasoning'
                      : mode === 'coding'
                        ? 'APEXNOVA AI is writing & verifying code'
                        : 'APEXNOVA AI is typing a response'}
                </span>
                {thinkingSeconds > 0 && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE] tabular-nums shrink-0">
                    {thinkingSeconds}s
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenWaitingArcade && (
                  <button
                    type="button"
                    onClick={onOpenWaitingArcade}
                    className="min-h-[30px] px-2.5 rounded-lg bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] hover:brightness-110 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Play Arcade</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pending Animated GIF / Custom Sticker Preview */}
        {pendingGif && (
          <div className="mx-3 mt-2.5 flex items-center justify-between gap-3 rounded-2xl border border-purple-500/30 bg-purple-500/8 px-3 py-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <StickerCardRenderer payload={pendingGif} compact />
              <span className="hidden sm:inline text-[11px] text-slate-600 dark:text-purple-200/80">
                Ready to send — add a message or tap Send!
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingGif(null)}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 shrink-0"
              aria-label="Remove GIF attachment"
              title="Remove GIF"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Always-Visible Chat Mode Bar: Default · Plan · Max · Hyper + Active Model + Studio Build App (Zero overflow on 320px-2560px) */}
        {onPerformanceModeChange && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 sm:px-3 pt-2 pb-1.5 border-b border-slate-100/90 dark:border-[#182341]/90">
            <div
              className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100/90 dark:bg-[#080E1E] p-0.5 border border-slate-200/80 dark:border-[#1B2747] max-w-full overflow-x-auto"
              role="group"
              aria-label="Chat mode selector"
            >
              {(
                [
                  {
                    id: 'balanced',
                    label: 'Default',
                    title: 'Default: Fast everyday speed with ChatGPT/Claude/Gemini-grade accuracy',
                  },
                  {
                    id: 'plan',
                    label: 'Plan',
                    title: 'Plan: Google AI Studio Architect blueprint & step-by-step roadmap first',
                  },
                  {
                    id: 'deep',
                    label: 'Max',
                    title: 'Max: Deepest verified reasoning, multi-check accuracy & full AI Studio app builder',
                  },
                  {
                    id: 'quick',
                    label: 'Hyper',
                    title: 'Hyper: Super-duper speed & instant razor-sharp accuracy',
                  },
                ] as Array<{ id: PerformanceMode; label: string; title: string }>
              ).map((opt) => {
                const active = performanceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      playUiSound('click');
                      onPerformanceModeChange(opt.id);
                    }}
                    title={opt.title}
                    className={`h-7 px-2 sm:px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? opt.id === 'quick'
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
                          : opt.id === 'deep'
                            ? 'bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] text-white shadow-xs'
                            : opt.id === 'plan'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-[#2E7BFF] text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-[#141F3A]'
                    }`}
                  >
                    {opt.id === 'balanced' && <Sparkles className="w-3 h-3 shrink-0" />}
                    {opt.id === 'plan' && <ClipboardList className="w-3 h-3 shrink-0" />}
                    {opt.id === 'deep' && <Rocket className="w-3 h-3 shrink-0" />}
                    {opt.id === 'quick' && <Zap className="w-3 h-3 shrink-0" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              {activeModelLabel && onOpenModelSelector && (
                <button
                  type="button"
                  data-model-selector-trigger="true"
                  onClick={() => {
                    playUiSound('click');
                    onOpenModelSelector();
                  }}
                  title={`Active AI model: ${activeModelLabel} — click to switch models (APEXNOVA Turbo, Max, Reasoning, Coding, etc.)`}
                  className="inline-flex items-center gap-1 h-7 px-2 sm:px-2.5 rounded-lg border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/18 text-[11px] font-semibold text-[#1D64E8] dark:text-[#86B6FF] transition-colors whitespace-nowrap max-w-[175px]"
                >
                  <Cpu className="w-3 h-3 shrink-0" />
                  <span className="truncate">{activeModelLabel}</span>
                  <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  playUiSound('click');
                  onModeChange('coding');
                  onPerformanceModeChange('deep');
                  if (!value.trim()) {
                    onChange('Build a complete, interactive, production-grade web app with Live Preview: ');
                  }
                  onNotify?.('Studio Builder active (Max + Coding) — describe any app, site, or game to build live!');
                  textareaRef.current?.focus();
                }}
                title="AI Studio Mode: Build complete interactive apps, websites & games with Live Preview"
                className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-indigo-200/80 dark:border-[#24345D] bg-indigo-50/70 dark:bg-[#121D38] hover:border-[#6D4AFF] text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                <span>Build App</span>
              </button>
            </div>
          </div>
        )}

        {/* Textarea input */}
        <textarea
          ref={textareaRef}
          value={value}
          onFocus={triggerSpeculativePrewarm}
          onChange={(e) => {
            if (!value && e.target.value) triggerSpeculativePrewarm();
            onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          rows={1}
          autoFocus={autoFocus}
          placeholder={
            isStreaming
              ? 'APEXNOVA AI is processing your request...'
              : isDictating
                ? `Listening live (${recordSeconds}s)... speak naturally`
                : isRecording
                  ? `Recording voice... ${recordSeconds}s (tap mic to transcribe)`
                  : isTranscribing
                    ? 'Transcribing your voice...'
                    : placeholder
          }
          className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-slate-900 dark:text-[#F4F7FC] placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none max-h-[180px]"
        />

        {/* Live PII Privacy Shield warning if sensitive keys/card/ID detected while typing */}
        {livePiiPreview && (
          <div className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {piiShieldEnabled
                  ? `PII Shield will auto-mask ${livePiiPreview.totalMasked} sensitive item${livePiiPreview.totalMasked === 1 ? '' : 's'} (${livePiiPreview.detections.map((f) => f.label).join(', ')}) before sending.`
                  : `Sensitive data detected (${livePiiPreview.detections.map((f) => f.label).join(', ')}). Turn on PII Shield to redact automatically.`}
              </span>
            </span>
            {onTogglePiiShield && (
              <button
                type="button"
                onClick={onTogglePiiShield}
                className="font-semibold underline whitespace-nowrap shrink-0"
              >
                {piiShieldEnabled ? 'Active' : 'Enable Shield'}
              </button>
            )}
          </div>
        )}

        {/* Composer Bottom Action Bar (zero overlap from 320px phone to 2560px desktop) */}
        <div className="flex items-center justify-between gap-1 sm:gap-2 px-1.5 sm:px-3 pb-2.5 pt-1">
          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 flex-1 overflow-visible">
            {/* File Attachment — Supports Any MB/GB Size & Any Format */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="w-8 h-8 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16203A] transition-colors shrink-0"
              title="Attach any file of any MB/GB size (Videos, Images, PDF, DOCX, ZIP, Code, Audio, Datasets)"
              aria-label="Attach files of any size"
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#6D4AFF]" />
              ) : (
                <Paperclip className="w-4 h-4" />
              )}
            </button>

            {/* WhatsApp/Instagram-Style Live Camera Snap right inside AI Chat */}
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="w-8 h-8 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl text-indigo-600 dark:text-indigo-300 hover:text-white hover:bg-gradient-to-br hover:from-[#2E7BFF] hover:to-[#9333EA] transition-all shrink-0"
              title="Click a live photo with Camera Snap (like WhatsApp)"
              aria-label="Open camera to click photo"
            >
              <Camera className="w-4 h-4" />
            </button>

            {/* WhatsApp/Instagram-Style Emoji, Slang & Animated GIF Picker */}
            <div className="relative flex items-center gap-0.5 shrink-0" ref={emojiRef}>
              <button
                type="button"
                onClick={() => {
                  if (emojiOpen && pickerInitialTab === 'emojis') {
                    setEmojiOpen(false);
                  } else {
                    setPickerInitialTab('emojis');
                    setEmojiOpen(true);
                  }
                }}
                className={`w-8 h-8 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl transition-all shrink-0 ${
                  emojiOpen && pickerInitialTab === 'emojis'
                    ? 'bg-gradient-to-br from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow'
                    : 'text-slate-500 dark:text-[#94A3C2] hover:text-indigo-600 dark:hover:text-indigo-200 hover:bg-indigo-500/10'
                }`}
                title="Add Emojis & Slang (WhatsApp / Instagram style)"
                aria-label="Open emoji picker"
              >
                <Smile className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (emojiOpen && pickerInitialTab === 'gifs') {
                    setEmojiOpen(false);
                  } else {
                    setPickerInitialTab('gifs');
                    setEmojiOpen(true);
                  }
                }}
                className={`h-8 sm:h-10 px-1.5 sm:px-2 inline-flex items-center justify-center rounded-xl text-[10px] sm:text-[11px] font-black tracking-tight transition-all shrink-0 ${
                  (emojiOpen && pickerInitialTab === 'gifs') || pendingGif
                    ? 'bg-gradient-to-br from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow'
                    : 'text-slate-500 dark:text-[#94A3C2] hover:text-purple-600 dark:hover:text-pink-300 hover:bg-purple-500/10'
                }`}
                title="Add Animated GIFs & Custom Stickers"
                aria-label="Open GIF and sticker picker"
              >
                GIF
              </button>
              {emojiOpen && (
                <div className="absolute bottom-full left-0 mb-2 z-[90]">
                  <StickerGifStudio
                    allowStickers
                    initialTab={pickerInitialTab}
                    onInsertText={(txt) => {
                      onChange(`${value}${txt}`);
                      textareaRef.current?.focus();
                    }}
                    onSendSticker={(payload) => {
                      setPendingGif(payload);
                      onNotify?.(`${payload.kind === 'gif' ? 'GIF' : 'Sticker'} attached — hit Send to drop it in chat!`);
                      textareaRef.current?.focus();
                    }}
                    onClose={() => setEmojiOpen(false)}
                  />
                </div>
              )}
            </div>

            {/* Tool & Mode Selection Popover (keeps mobile composer sleek like ChatGPT with zero overlap) */}
            <div className="relative shrink-0" ref={toolsRef}>
              <button
                type="button"
                onClick={() => setToolsOpen((v) => !v)}
                className={`h-8 sm:h-10 px-2 sm:px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  toolsOpen || searchActive
                    ? 'bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF]'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16203A]'
                }`}
                aria-label="Tools and AI Mode"
                aria-expanded={toolsOpen}
                title="Tools & AI Modes"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Tools</span>
                {searchActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2E7BFF] shrink-0" aria-hidden="true" />
                )}
              </button>

              {toolsOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-[min(300px,calc(100vw-24px))] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] shadow-2xl p-2 z-50 space-y-1 max-h-[68dvh] overflow-y-auto">
                  {/* Compact AI Mode Selector (shown inside Tools on phones so chat stays spacious) */}
                  <div className="sm:hidden px-1.5 pt-1 pb-2 border-b border-slate-200/80 dark:border-[#1B2742]">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#6E80A3] mb-1.5">
                      AI Mode
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {AI_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            onModeChange(m.id);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            mode === m.id
                              ? 'bg-[#2E7BFF] text-white'
                              : 'bg-slate-100 dark:bg-[#131D36] text-slate-600 dark:text-[#A5B4CF]'
                          }`}
                        >
                          {m.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact Chat Mode Selector inside Tools */}
                  {onPerformanceModeChange && (
                    <div className="px-1.5 pt-1 pb-2 border-b border-slate-200/80 dark:border-[#1B2742]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#6E80A3] mb-1.5">
                        Chat Mode (Speed &amp; Accuracy)
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-[#091020] p-1">
                        {(
                          [
                            { id: 'balanced', label: 'Default' },
                            { id: 'plan', label: 'Plan' },
                            { id: 'deep', label: 'Max' },
                            { id: 'quick', label: '⚡ Hyper' },
                          ] as Array<{ id: PerformanceMode; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onPerformanceModeChange(opt.id)}
                            className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                              performanceMode === opt.id
                                ? opt.id === 'quick'
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-[#2E7BFF] text-white'
                                : 'text-slate-600 dark:text-[#94A3C2] hover:bg-white/60 dark:hover:bg-[#141F38]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Compact Response Style Selector (shown inside Tools on narrow phones) */}
                  <div className="sm:hidden px-1.5 pt-1 pb-2 border-b border-slate-200/80 dark:border-[#1B2742]">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#6E80A3] mb-1.5">
                      Response Style
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {RESPONSE_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onResponseStyleChange(opt.id)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            opt.id === responseStyle
                              ? 'bg-[#2E7BFF] text-white'
                              : 'bg-slate-100 dark:bg-[#131D36] text-slate-600 dark:text-[#A5B4CF]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleWebSearch();
                      setToolsOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                      <Globe className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Web Search</span>
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        searchActive ? 'text-[#2E7BFF]' : 'text-slate-400 dark:text-[#66789A]'
                      }`}
                    >
                      {searchActive ? 'On' : 'Off'}
                    </span>
                  </button>

                  {onToggleMaps && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMaps();
                        setToolsOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                        <MapPin className="w-4 h-4 text-pink-500" />
                        <span>Google Maps in Chat</span>
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          mapsEnabled ? 'text-pink-500' : 'text-slate-400 dark:text-[#66789A]'
                        }`}
                      >
                        {mapsEnabled ? 'Live' : 'Auto'}
                      </span>
                    </button>
                  )}

                  {onOpenCreatorStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        onOpenCreatorStudio();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm bg-gradient-to-r from-blue-600/10 via-purple-600/10 to-pink-600/10 hover:from-blue-600/20 hover:to-pink-600/20 transition-colors"
                    >
                      <span className="flex items-center gap-2.5 font-semibold text-purple-700 dark:text-pink-200">
                        <Tv className="w-4 h-4 text-pink-500" />
                        <span>ApexNova Studio (Upload &amp; Watch)</span>
                      </span>
                    </button>
                  )}

                  {onOpenMapsExplorer && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        onOpenMapsExplorer();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                        <MapPin className="w-4 h-4 text-purple-500" />
                        <span>Open Full Google Maps Explorer</span>
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      setAssistOpen(true);
                      if (value.trim() && !assistResult) {
                        void handleRunPromptAssist('improve');
                      }
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                      <Wand2 className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Prompt Assistant</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onModeChange('research');
                      setToolsOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                      <Sparkles className="w-4 h-4 text-[#7C5CFF]" />
                      <span>Deep Research</span>
                    </span>
                    {mode === 'research' && <span className="text-xs text-[#2E7BFF] font-medium">Active</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onModeChange('data');
                      setToolsOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                      <BarChart3 className="w-4 h-4 text-emerald-500" />
                      <span>Data &amp; Charts</span>
                    </span>
                    {mode === 'data' && <span className="text-xs text-[#2E7BFF] font-medium">Active</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenVisualStudio();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                  >
                    <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                      <ImageIcon className="w-4 h-4 text-sky-500" />
                      <span>Create Studio (Video · Art · Music)</span>
                    </span>
                  </button>

                  {onOpenCouncil && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        onOpenCouncil();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                        <Users className="w-4 h-4 text-violet-500" />
                        <span>Apex Council (3-Mind Debate)</span>
                      </span>
                    </button>
                  )}

                  {onOpenWaitingArcade && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        onOpenWaitingArcade();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                        <Gamepad2 className="w-4 h-4 text-[#2E7BFF]" />
                        <span>Waiting Lounge Arcade</span>
                      </span>
                    </button>
                  )}

                  {onToggleAutoRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleAutoRoute();
                        setToolsOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                        <Cpu className="w-4 h-4 text-[#2E7BFF]" />
                        <span>Smart Auto-Router</span>
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          autoRouteEnabled ? 'text-[#2E7BFF]' : 'text-slate-400 dark:text-[#66789A]'
                        }`}
                      >
                        {autoRouteEnabled ? 'On' : 'Off'}
                      </span>
                    </button>
                  )}

                  {onTogglePiiShield && (
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePiiShield();
                        setToolsOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-slate-800 dark:text-[#E8EEF9]">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>PII Privacy Shield</span>
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          piiShieldEnabled ? 'text-emerald-500' : 'text-slate-400 dark:text-[#66789A]'
                        }`}
                      >
                        {piiShieldEnabled ? 'On' : 'Off'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Adaptive Response Style Picker (md+ inline; inside Tools on mobile) */}
            <div className="relative hidden md:block shrink-0" ref={styleRef}>
              <button
                type="button"
                onClick={() => setStyleOpen((v) => !v)}
                className={`h-10 px-2.5 inline-flex items-center gap-1 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  styleOpen
                    ? 'bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF]'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16203A]'
                }`}
                title="Choose how APEXNOVA AI structures its answer"
                aria-expanded={styleOpen}
              >
                <span>{activeStyleObj.label}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>

              {styleOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-60 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] shadow-xl p-1.5 z-50">
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 dark:text-[#6E80A3]">
                    Response Style
                  </div>
                  {RESPONSE_STYLE_OPTIONS.map((opt) => {
                    const selected = opt.id === responseStyle;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onResponseStyleChange(opt.id);
                          setStyleOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                          selected
                            ? 'bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF]'
                            : 'text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#172340]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
                            {opt.shortDesc}
                          </div>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Voice Dictation (Browser SpeechRecognition + Studio Fallback) */}
            <button
              type="button"
              onClick={handleVoiceToggle}
              disabled={isTranscribing}
              className={`w-8 h-8 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                isDictating || isRecording
                  ? 'bg-red-500 text-white hover:bg-red-600'
                  : 'text-slate-500 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16203A]'
              }`}
              title={
                isDictating
                  ? 'Stop live dictation (Alt+M / Ctrl+Shift+M)'
                  : isRecording
                  ? 'Stop recording and transcribe (Alt+M)'
                  : 'Voice dictation — speak your message (Alt+M / Ctrl+Shift+M)'
              }
              aria-label={isDictating || isRecording ? 'Stop voice dictation' : 'Start voice dictation'}
            >
              {isTranscribing ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
              ) : isDictating || isRecording ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            {/* Full-Screen Conversational Voice Mode (Hands-Free Talk) */}
            {onOpenConversationalVoice && !isStreaming && (
              <button
                type="button"
                onClick={onOpenConversationalVoice}
                className="w-8 h-8 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-[#2E7BFF]/24 transition-colors shrink-0"
                title="Conversational Voice Mode — talk naturally with APEXNOVA AI"
                aria-label="Open Conversational Voice Mode"
              >
                <AudioLines className="w-4 h-4" />
              </button>
            )}

            {/* Send / Stop Generation CTA */}
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="w-9 h-9 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-[#060913] hover:opacity-90 transition-opacity shrink-0"
                title="Stop generation"
                aria-label="Stop generation"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmitSafe}
                disabled={!canSend}
                className={`w-9 h-9 sm:w-10 sm:h-10 inline-flex items-center justify-center rounded-xl transition-all shrink-0 ${
                  canSend
                    ? 'bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-white shadow-[0_6px_20px_rgba(109,74,255,0.45)] active:scale-95'
                    : 'bg-slate-200 dark:bg-[#18233D] text-slate-400 dark:text-[#4F6082] cursor-not-allowed'
                }`}
                title="Send message"
                aria-label="Send message"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions Launcher cleanly positioned beneath the ChatComposer (zero overlap) */}
      <div className="mt-2 flex justify-end">
      <div ref={quickActionsRef} className="relative z-40">
        <AnimatePresence>
          {quickActionsOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              role="menu"
              aria-label="Quick Actions"
              className="absolute bottom-full right-0 mb-2 w-[236px] rounded-2xl border border-slate-200 dark:border-[#223055] bg-white/98 dark:bg-[#0B1226]/98 backdrop-blur-md shadow-[0_18px_48px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_rgba(79,70,229,0.35)] p-1.5 space-y-0.5"
            >
              <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                <span>Quick Actions</span>
                <button
                  type="button"
                  onClick={() => setQuickActionsOpen(false)}
                  className="p-0.5 rounded hover:text-slate-900 dark:hover:text-white"
                  aria-label="Close Quick Actions"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  playUiSound('click');
                  onToggleWebSearch();
                  setQuickActionsOpen(false);
                  onNotify?.(
                    searchActive
                      ? 'Live Web Search turned off.'
                      : 'Live Web Search enabled — ask anything current!'
                  );
                  textareaRef.current?.focus();
                }}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-[#E7EEFC] hover:bg-slate-100 dark:hover:bg-[#141F3D] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#2E7BFF]/14 text-[#2E7BFF] inline-flex items-center justify-center shrink-0">
                    <Globe className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">Search Web</span>
                </span>
                <span
                  className={`text-[10px] font-bold shrink-0 ${
                    searchActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {searchActive ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  playUiSound('open');
                  setQuickActionsOpen(false);
                  onOpenVisualStudio();
                }}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-[#E7EEFC] hover:bg-slate-100 dark:hover:bg-[#141F3D] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-purple-500/14 text-purple-600 dark:text-purple-400 inline-flex items-center justify-center shrink-0">
                    <ImageIcon className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">Generate Image</span>
                </span>
                <Sparkles className="w-3.5 h-3.5 text-pink-500 shrink-0" />
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  playUiSound('open');
                  setQuickActionsOpen(false);
                  if (onOpenConversationalVoice) {
                    onOpenConversationalVoice();
                  } else {
                    void handleVoiceToggle();
                  }
                }}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-[#E7EEFC] hover:bg-slate-100 dark:hover:bg-[#141F3D] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-pink-500/14 text-pink-600 dark:text-pink-400 inline-flex items-center justify-center shrink-0">
                    <AudioLines className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">Open Voice Mode</span>
                </span>
              </button>

              {onToggleMaps && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    playUiSound('click');
                    onToggleMaps();
                    setQuickActionsOpen(false);
                    textareaRef.current?.focus();
                  }}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-[#E7EEFC] hover:bg-slate-100 dark:hover:bg-[#141F3D] transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-indigo-500/14 text-indigo-600 dark:text-indigo-400 inline-flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">Google Maps in Chat</span>
                  </span>
                  <span
                    className={`text-[10px] font-bold shrink-0 ${
                      mapsEnabled ? 'text-pink-600 dark:text-pink-400' : 'text-slate-400'
                    }`}
                  >
                    {mapsEnabled ? 'ON' : 'AUTO'}
                  </span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  playUiSound('open');
                  setQuickActionsOpen(false);
                  setCameraOpen(true);
                }}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-[#E7EEFC] hover:bg-slate-100 dark:hover:bg-[#141F3D] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-sky-500/14 text-sky-600 dark:text-sky-400 inline-flex items-center justify-center shrink-0">
                    <Camera className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">Camera Snap Photo</span>
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => {
            playUiSound('click');
            setQuickActionsOpen((v) => !v);
          }}
          aria-expanded={quickActionsOpen}
          aria-haspopup="menu"
          aria-label="Quick Actions"
          title="Quick Actions — Search Web, Generate Image, Open Voice Mode"
          className={`h-8 px-3 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 shadow-md transition-all whitespace-nowrap ${
            quickActionsOpen
              ? 'border-transparent bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow-[0_8px_24px_rgba(124,58,237,0.45)]'
              : 'border-indigo-300/80 dark:border-purple-500/45 bg-white dark:bg-[#0F1733] text-slate-800 dark:text-[#E7EEFC] hover:border-purple-500 hover:shadow-lg'
          }`}
        >
          <Zap className={`w-3.5 h-3.5 shrink-0 ${quickActionsOpen ? 'text-white' : 'text-purple-500'}`} />
          <span>Quick Actions</span>
        </button>
      </div>
      </div>

      <CameraSnapModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
        title="Click Photo for APEXNOVA AI"
        submitLabel="Attach Photo to AI"
      />
    </div>
  );
};
