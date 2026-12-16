import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Code2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flag,
  FolderGit2,
  Globe,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Users,
  Volume2,
} from 'lucide-react';
import {
  MODE_MAP,
  type AIAvatarId,
  type ChatMessage,
  type StudioFile,
  type VoiceName,
  type VoicePlaybackSpeed,
  type VoiceStyleId,
} from '../types/apex';
import { ApexLogo } from './ApexLogo';
import { CompanionAvatar } from './CompanionAvatar';
import { MarkdownRenderer } from './MarkdownRenderer';
import { InlineChatMediaCard } from './InlineChatMediaCard';
import { InlineChatMapsCard } from './InlineChatMapsCard';
import { StickerCardRenderer, extractEmbeddedStickerFromText } from './StickerGifStudio';
import {
  reportAiSafetyFlag,
  runApexTruthShield,
  synthesizeVoiceAudio,
  type SafetyReportCategory,
  type TruthShieldReport,
} from '../lib/aiClient';
import {
  normalizePlaybackSpeed,
  registerAudioElementPlayback,
  registerSpeechSynthesisPlayback,
  stopAllAudioPlayback,
  subscribeAudioPlayback,
  togglePauseGlobalAudio,
} from '../lib/audioPlaybackBus';
import { motion } from 'framer-motion';
import { MOTION_MESSAGE_ITEM } from './MotionPrimitives';
import { playUiSound } from '../lib/soundEffects';
import { extractCodeFilesFromMarkdown } from '../lib/codeExtractor';
import { extractMainDeliverable, stripMarkdownToPlainText } from '../lib/deliverableExtractor';
import { highlightTextNode } from '../lib/textHighlight';

const TTS_AUDIO_CACHE = new Map<string, string>();
const MAX_TTS_CACHE_ENTRIES = 25;

function setCachedTtsAudio(key: string, dataUrl: string) {
  if (TTS_AUDIO_CACHE.has(key)) TTS_AUDIO_CACHE.delete(key);
  TTS_AUDIO_CACHE.set(key, dataUrl);
  if (TTS_AUDIO_CACHE.size > MAX_TTS_CACHE_ENTRIES) {
    const oldest = TTS_AUDIO_CACHE.keys().next().value;
    if (oldest) TTS_AUDIO_CACHE.delete(oldest);
  }
}

function sanitizeTextForInstantSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`>|~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3500);
}

function pickBestNativeVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  const preferredLang = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US')
    .toLowerCase()
    .split('-')[0];
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(preferredLang));
  const pool = sameLang.length > 0 ? sameLang : voices;
  return (
    pool.find((v) => /natural|neural|samantha|aria|jenny|guy|google us english|daniel|zira/i.test(v.name)) ||
    pool.find((v) => v.localService) ||
    pool[0] ||
    null
  );
}

interface MessageItemProps {
  message: ChatMessage;
  isDark: boolean;
  voiceName: VoiceName;
  voicePlaybackSpeed?: VoicePlaybackSpeed;
  voiceStyle?: VoiceStyleId;
  avatarId?: AIAvatarId;
  companionName?: string;
  isLastAssistant: boolean;
  isStreaming: boolean;
  showFollowUps?: boolean;
  animationsEnabled?: boolean;
  highlightQuery?: string;
  isActiveSearchMatch?: boolean;
  onRegenerate: () => void;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  onSaveMemory: (content: string) => void;
  onSaveAnswer?: (message: ChatMessage) => void;
  onQuickFollowUp?: (prompt: string) => void;
  onPushCodeToGitHub?: (files: StudioFile[], commitHint: string) => void;
  onOpenCodeInStudio?: (files: StudioFile[]) => void;
  feedbackRating?: 'up' | 'down' | null;
  onRateMessage?: (messageId: string, rating: 'up' | 'down') => void;
  showFreeUpgradeNudge?: boolean;
  regionalStarterPrice?: string;
  onOpenShop?: (initialTab?: 'store' | 'compare') => void;
  onDebateInCouncil?: (topic: string) => void;
  previousUserPrompt?: string;
  preferredLanguage?: string;
  onApplyTruthCorrection?: (messageId: string, correctedContent: string) => void;
  onOpenInCreatorLab?: (tab: 'visual' | 'video', prompt: string) => void;
  onOpenPaidKeyUpgrade?: () => void;
  onOpenMapsExplorer?: () => void;
  onNotify?: (msg: string) => void;
}

function extractTopicSnippet(content: string): string | null {
  const headingMatch = content.match(/^#{1,3}\s+([^\n#*`]{3,48})/m);
  if (headingMatch?.[1]) {
    return headingMatch[1].replace(/[:.?!]+$/, '').trim();
  }
  const boldMatch = content.match(/\*\*([^*\n]{3,42})\*\*/);
  if (boldMatch?.[1] && !/^(note|tip|warning|summary|important|step\s*\d)$/i.test(boldMatch[1].trim())) {
    return boldMatch[1].replace(/[:.?!]+$/, '').trim();
  }
  return null;
}

function getContextualFollowUps(message: ChatMessage): Array<{ label: string; prompt: string }> {
  const lower = message.content.toLowerCase();
  const hasLiveHtmlBuild = /```html/i.test(message.content) || /<!doctype\s+html/i.test(message.content);
  const topic = extractTopicSnippet(message.content);
  const codeLangMatch = message.content.match(/```(python|typescript|javascript|tsx|jsx|sql|rust|go|java|cpp|c\+\+|bash|sh)\b/i);
  const codeLang = codeLangMatch?.[1]?.toLowerCase() ?? null;
  const hasMath = /\$\$[\s\S]+?\$\$|\\frac\{|\\sqrt\{|\\\(|\\sum|\\int/.test(message.content);
  const hasSources = (message.sources?.length ?? 0) > 0;

  if (hasLiveHtmlBuild) {
    const isGameBuild = /\b(canvas|score|game|player|enemy|snake|arcade|level|boss)\b/.test(lower);
    if (isGameBuild) {
      return [
        {
          label: 'Add Web Audio sound effects & particles',
          prompt: 'Upgrade the complete HTML game above with synthesized Web Audio API sound effects, particle explosions, screen shake, and combo multipliers. Return the full updated single-file ```html document.',
        },
        {
          label: 'Add boss waves, power-ups & high scores',
          prompt: 'Upgrade the complete HTML game above by adding collectible power-ups, escalating boss waves, and persistent localStorage high scores. Return the full updated single-file ```html document.',
        },
        {
          label: 'Polish mobile touch controls & visuals',
          prompt: 'Upgrade the complete HTML game above with responsive mobile touch/swipe controls, sharper neon visuals, and a pause/settings menu. Return the full updated single-file ```html document.',
        },
      ];
    }
    return [
      {
        label: 'Upgrade visual polish & animations',
        prompt: 'Upgrade the complete HTML website/app above with richer typography, smooth micro-interactions, glass/depth polish, and refined spacing. Return the full updated single-file ```html document.',
      },
      {
        label: 'Add more interactive features & persistence',
        prompt: 'Enhance the complete HTML website/app above with extra interactive controls, live filtering or modals, and localStorage state persistence. Return the full updated single-file ```html document.',
      },
      {
        label: 'Add dark/light toggle & mobile perfection',
        prompt: 'Upgrade the complete HTML website/app above with a smooth dark/light theme switcher and rock-solid mobile responsiveness. Return the full updated single-file ```html document.',
      },
    ];
  }

  if (codeLang) {
    const langDisplay =
      codeLang === 'cpp' || codeLang === 'c++'
        ? 'C++'
        : codeLang === 'sql'
        ? 'SQL'
        : codeLang.charAt(0).toUpperCase() + codeLang.slice(1);
    return [
      {
        label: `Walk through this ${langDisplay} code line by line`,
        prompt: `Walk through the ${langDisplay} code above line by line and explain the key design decisions and trade-offs.`,
      },
      {
        label: `Add edge-case checks & unit tests`,
        prompt: `Harden the ${langDisplay} code above with complete edge-case error handling and runnable unit tests.`,
      },
      {
        label: `Optimize speed & memory complexity`,
        prompt: `Review the ${langDisplay} solution above, report its time/space complexity, and provide a faster, cleaner optimized version.`,
      },
    ];
  }

  if (hasMath) {
    return [
      {
        label: 'Double-check every step & units',
        prompt: 'Verify the mathematical solution above using an independent method (substitution or sanity check) and confirm every unit and sign.',
      },
      {
        label: 'Explain the intuition behind this formula',
        prompt: 'Explain the intuitive meaning behind the equations above in plain everyday language.',
      },
      {
        label: 'Try a harder follow-up problem',
        prompt: 'Give me one slightly harder practice problem based on this exact concept and wait for my answer before revealing the solution.',
      },
    ];
  }

  if (hasSources && message.mode !== 'research') {
    return [
      {
        label: 'Compare sources & check counterpoints',
        prompt: 'Compare the retrieved sources above, highlight any disagreements or caveats, and summarize what is most strongly verified.',
      },
      {
        label: topic ? `Give a 5-bullet brief on ${topic}` : 'Distill into a 5-bullet brief',
        prompt: 'Distill the verified findings above into 5 crisp, scannable bullet points with the key dates and numbers.',
      },
      {
        label: 'What should I watch or do next?',
        prompt: 'Based on the current information above, what are the most practical next steps or upcoming milestones to watch?',
      },
    ];
  }

  if (/\b(game|gameplay|mechanics|studio|player|level|boss|quest)\b/.test(lower)) {
    return [
      {
        label: 'Build a playable HTML5 prototype right now',
        prompt: 'Build a complete, immediately playable single-file ```html browser prototype of this game with HTML5 Canvas, smooth controls, scoring, and restart screen.',
      },
      {
        label: 'Write the core gameplay loop & progression',
        prompt: 'Expand that game concept with the minute-to-minute core gameplay loop, progression hook, and player retention mechanics.',
      },
      {
        label: 'Create a 1-page publisher pitch deck',
        prompt: 'Turn this game idea into a sharp 1-page publisher pitch deck with target audience, unique selling hook, and roadmap.',
      },
    ];
  }

  switch (message.mode) {
    case 'coding':
      return [
        {
          label: 'Explain how this works step by step',
          prompt: 'Walk through the code above line by line and explain the key design decisions.',
        },
        {
          label: 'Add edge-case handling & tests',
          prompt: 'Harden the code above with full edge-case error handling and unit tests.',
        },
        {
          label: 'Optimize for maximum speed',
          prompt: 'Review the solution above and optimize it for maximum performance and cleaner architecture.',
        },
      ];
    case 'research':
      return [
        {
          label: 'Compare pros & cons in a table',
          prompt: 'Summarize the main options, trade-offs, and key numbers from above in a clean comparison table.',
        },
        {
          label: 'Give me the 5-bullet executive brief',
          prompt: 'Distill your findings above into a crisp 5-bullet executive summary with clear next actions.',
        },
        {
          label: 'What are the biggest risks or unknowns?',
          prompt: 'Dig deeper into the key risks, counter-arguments, and open uncertainties on this topic.',
        },
      ];
    case 'study':
      return [
        {
          label: 'Explain it even simpler with an analogy',
          prompt: 'Re-explain the core idea above in super simple everyday language with a memorable analogy.',
        },
        {
          label: 'Quiz me with 3 practice questions',
          prompt: 'Give me 3 quick practice questions (easy, medium, hard) to test my mastery of what you just explained — wait for my answers before showing solutions.',
        },
        {
          label: 'Show a worked real-world example',
          prompt: 'Walk me through one concrete real-world worked example applying this concept from start to finish.',
        },
      ];
    case 'thinking':
      return [
        {
          label: 'Challenge the assumptions & edge cases',
          prompt: 'Stress-test the reasoning above: what assumptions could fail, and how do we handle edge cases?',
        },
        {
          label: 'Turn this into an action plan',
          prompt: 'Convert the conclusions above into a concrete, prioritized step-by-step action plan.',
        },
        {
          label: 'Give me a shorter takeaway',
          prompt: 'Summarize the core reasoning and final answer in 4 crisp bullet points.',
        },
      ];
    case 'creative':
      return [
        {
          label: 'Make it bolder & more unexpected',
          prompt: 'Push this concept 2x further — give me a bolder, more original twist that immediately hooks people.',
        },
        {
          label: 'Give me 3 totally different angles',
          prompt: 'Give me 3 completely different creative directions for this with distinct moods and hooks.',
        },
        {
          label: 'Expand the best part in full detail',
          prompt: 'Take the strongest element from above and expand it into a polished, production-ready version.',
        },
      ];
    case 'data':
      return [
        {
          label: 'Visualize this as an interactive chart',
          prompt: 'Create a clean interactive apexnova-chart visualization highlighting the most important insight from this analysis.',
        },
        {
          label: 'Spot hidden anomalies & opportunities',
          prompt: 'What non-obvious anomalies, levers, or high-impact recommendations stand out from these numbers?',
        },
        {
          label: 'Draft an executive summary',
          prompt: 'Write a concise stakeholder summary of these data findings with 3 concrete decisions to make next.',
        },
      ];
    default:
      return [
        {
          label: topic ? `Give a concrete example of ${topic}` : 'Give me a concrete example',
          prompt: 'Give me a clear, practical real-world example that demonstrates how this works.',
        },
        {
          label: topic ? `Compare alternatives to ${topic}` : 'Compare the alternatives',
          prompt: 'Compare the main alternatives and trade-offs to the approach above in a clean table.',
        },
        {
          label: 'Turn this into a step-by-step checklist',
          prompt: 'Turn your answer above into a clean, numbered step-by-step guide I can follow right away.',
        },
      ];
  }
}

const LONG_RESPONSE_CHAR_LIMIT = 2600;

export const MessageItem: React.FC<MessageItemProps> = React.memo(({
  message,
  isDark,
  voiceName,
  voicePlaybackSpeed = 1,
  voiceStyle = 'warm',
  avatarId = 'apex-core',
  companionName = 'ApexNova AI',
  isLastAssistant,
  isStreaming,
  showFollowUps = true,
  animationsEnabled = true,
  highlightQuery = '',
  isActiveSearchMatch = false,
  onRegenerate,
  onEditUserMessage,
  onSaveMemory,
  onSaveAnswer,
  onQuickFollowUp,
  onPushCodeToGitHub,
  onOpenCodeInStudio,
  feedbackRating = null,
  onRateMessage,
  showFreeUpgradeNudge = false,
  regionalStarterPrice,
  onOpenShop,
  onDebateInCouncil,
  previousUserPrompt,
  preferredLanguage,
  onApplyTruthCorrection,
  onOpenInCreatorLab,
  onOpenPaidKeyUpgrade,
  onOpenMapsExplorer,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const moreActionsRef = useRef<HTMLDivElement>(null);
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [reportedCategory, setReportedCategory] = useState<string | null>(null);
  const [reportingFlag, setReportingFlag] = useState(false);
  const [truthLoading, setTruthLoading] = useState(false);
  const [truthReport, setTruthReport] = useState<TruthShieldReport | null>(null);
  const [truthError, setTruthError] = useState<string | null>(null);
  const [truthApplied, setTruthApplied] = useState(false);
  const [copiedDeliverable, setCopiedDeliverable] = useState(false);
  const [deliverableFormat, setDeliverableFormat] = useState<'plain' | 'markdown'>('plain');
  const [copyBoxExpanded, setCopyBoxExpanded] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const copyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content);
  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [savedMem, setSavedMem] = useState(false);
  const [savedAnswer, setSavedAnswer] = useState(false);
  const [traceExpanded, setTraceExpanded] = useState(false);
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const [answerCollapsed, setAnswerCollapsed] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  // Close More actions menu on outside click
  useEffect(() => {
    if (!moreActionsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreActionsRef.current && !moreActionsRef.current.contains(e.target as Node)) {
        setMoreActionsOpen(false);
        setReportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [moreActionsOpen]);

  // Sync per-message Read Aloud state with the global audio playback bus (Alt+P pause/resume or other message starting)
  useEffect(() => {
    if (message.role !== 'assistant') return;
    return subscribeAudioPlayback((snap) => {
      if (snap.active && snap.ownerId === message.id) {
        setTtsState(snap.paused ? 'paused' : 'playing');
      } else {
        setTtsState((prev) => (prev === 'playing' || prev === 'paused' ? 'idle' : prev));
      }
    });
  }, [message.id, message.role]);

  useEffect(() => {
    if (!message.isStreaming) return;
    const start = message.createdAt || Date.now();
    setElapsedMs(Math.max(0, Date.now() - start));
    const timer = window.setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - start));
    }, 100);
    return () => window.clearInterval(timer);
  }, [message.isStreaming, message.createdAt]);

  const isLongAnswer =
    !message.isStreaming &&
    !message.error &&
    message.content.length > LONG_RESPONSE_CHAR_LIMIT;

  const extractedFiles = useMemo(
    () =>
      message.role === 'assistant' && !message.isStreaming && message.content && !message.error
        ? extractCodeFilesFromMarkdown(message.content)
        : [],
    [message.role, message.isStreaming, message.content, message.error]
  );

  const mainDeliverable = useMemo(
    () =>
      message.role === 'assistant' && !message.isStreaming && message.content && !message.error
        ? extractMainDeliverable(message.content)
        : null,
    [message.role, message.isStreaming, message.content, message.error]
  );

  const deliverableCopyText = useMemo(() => {
    if (!mainDeliverable) return '';
    return deliverableFormat === 'plain'
      ? mainDeliverable.plainText
      : mainDeliverable.markdownText;
  }, [mainDeliverable, deliverableFormat]);

  const visibleWebImages = useMemo(
    () => (message.webImages ?? []).filter((img) => !failedImageIds[img.imageUrl]),
    [message.webImages, failedImageIds]
  );

  const followUps = useMemo(
    () =>
      showFollowUps && isLastAssistant && !message.isStreaming && message.content && !message.error
        ? getContextualFollowUps(message)
        : [],
    [showFollowUps, isLastAssistant, message]
  );

  const handleCopyDeliverable = async () => {
    if (!deliverableCopyText) return;
    try {
      await navigator.clipboard.writeText(deliverableCopyText);
      playUiSound('copy');
      setCopiedDeliverable(true);
      window.setTimeout(() => setCopiedDeliverable(false), 2000);
    } catch {
      setCopyBoxExpanded(true);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      playUiSound('copy');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const resolvedSpeed = normalizePlaybackSpeed(voicePlaybackSpeed);

  const handleReadAloud = async () => {
    setTtsError(null);
    if (ttsState === 'playing' || ttsState === 'paused') {
      togglePauseGlobalAudio();
      return;
    }
    if (ttsState === 'loading') return;

    const speed = resolvedSpeed;
    const cleanSpeechText = sanitizeTextForInstantSpeech(message.content);
    if (!cleanSpeechText) {
      setTtsError('Nothing to read aloud in this message.');
      return;
    }

    const cacheKey = `${voiceName}:${voiceStyle}:${cleanSpeechText.slice(0, 320)}:${cleanSpeechText.length}`;
    const playNeuralFallback = async () => {
      setTtsState('loading');
      try {
        let dataUrl = TTS_AUDIO_CACHE.get(cacheKey);
        if (!dataUrl) {
          dataUrl = await synthesizeVoiceAudio(message.content, voiceName, voiceStyle);
          setCachedTtsAudio(cacheKey, dataUrl);
        }
        const audio = new Audio(dataUrl);
        registerAudioElementPlayback(audio, `Read Aloud · ${voiceName}`, {
          speed,
          ownerId: message.id,
          onEnd: () => setTtsState('idle'),
          onError: () => {
            setTtsState('idle');
            setTtsError('Audio playback failed on this device.');
          },
        });
        await audio.play();
        setTtsState('playing');
      } catch {
        setTtsState('idle');
        setTtsError('Speech synthesis is unavailable on this browser.');
      }
    };

    // If neural audio was already cached for this message, play it instantaneously
    if (TTS_AUDIO_CACHE.has(cacheKey)) {
      await playNeuralFallback();
      return;
    }

    // Instant zero-latency playback via native browser Speech Synthesis (<50ms start)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(cleanSpeechText);
        const bestVoice = pickBestNativeVoice();
        if (bestVoice) utterance.voice = bestVoice;

        let started = false;
        let fellBack = false;
        let watchdog: number | null = null;

        const clearWatchdog = () => {
          if (watchdog !== null) {
            window.clearTimeout(watchdog);
            watchdog = null;
          }
        };

        utterance.onstart = () => {
          started = true;
          clearWatchdog();
          setTtsState('playing');
        };

        registerSpeechSynthesisPlayback(utterance, `Read Aloud · ${voiceName}`, {
          speed,
          ownerId: message.id,
          onEnd: () => {
            clearWatchdog();
            if (!fellBack) setTtsState('idle');
          },
          onError: () => {
            clearWatchdog();
            if (!started && !fellBack) {
              fellBack = true;
              void playNeuralFallback();
            } else if (!fellBack) {
              setTtsState('idle');
            }
          },
        });

        setTtsState('playing');
        window.speechSynthesis.speak(utterance);

        // 450ms watchdog: if native speech fails to begin on a headless/muted voice engine, fall back seamlessly
        watchdog = window.setTimeout(() => {
          if (!started && !window.speechSynthesis.speaking && !fellBack) {
            fellBack = true;
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            void playNeuralFallback();
          }
        }, 450);
        return;
      } catch {
        // fall through to neural fallback
      }
    }

    await playNeuralFallback();
  };

  const handleStopReadAloud = () => {
    stopAllAudioPlayback();
    setTtsState('idle');
  };

  const handleCommitEdit = () => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setIsEditing(false);
    onEditUserMessage(message.id, trimmed);
  };

  const handleSaveToMemory = () => {
    const excerpt = message.content.replace(/[#*`]/g, '').trim().slice(0, 220);
    if (!excerpt) return;
    onSaveMemory(excerpt);
    setSavedMem(true);
    setTimeout(() => setSavedMem(false), 2000);
  };

  const modeLabel = MODE_MAP[message.mode]?.shortLabel ?? 'Instant';
  const currentActiveStep =
    message.activitySteps && message.activitySteps.length > 0
      ? message.activitySteps[message.activitySteps.length - 1]
      : null;

  if (message.role === 'user') {
    return (
      <motion.div
        layout="position"
        initial={animationsEnabled ? MOTION_MESSAGE_ITEM.initial : false}
        animate={MOTION_MESSAGE_ITEM.animate}
        exit={MOTION_MESSAGE_ITEM.exit}
        transition={MOTION_MESSAGE_ITEM.transition}
        data-message-id={message.id}
        className={`flex flex-col items-end gap-1.5 group apex-msg-virtual ${
          isActiveSearchMatch ? 'rounded-2xl ring-2 ring-amber-400/75 bg-amber-400/[0.06] p-2 -m-2' : ''
        }`}
      >
        {message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[88%] sm:max-w-[78%]">
            {message.attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172B] px-3 py-1.5 text-xs text-slate-700 dark:text-[#C5D2E8]"
              >
                {att.kind === 'spreadsheet' ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : att.kind === 'image' ? (
                  <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-[#7C5CFF] shrink-0" />
                )}
                <span className="truncate max-w-[180px] font-medium">{att.name}</span>
              </div>
            ))}
          </div>
        )}

        {isEditing ? (
          <div className="w-full max-w-[92%] sm:max-w-[80%] rounded-2xl border border-[#2E7BFF] bg-white dark:bg-[#0E162B] p-3 space-y-2.5">
            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              rows={3}
              className="w-full resize-y bg-transparent text-[15px] text-slate-900 dark:text-white focus:outline-none"
              autoFocus
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditDraft(message.content);
                  setIsEditing(false);
                }}
                className="px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#172340]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCommitEdit}
                className="px-4 py-2 min-h-[38px] rounded-xl text-xs font-medium bg-[#2E7BFF] text-white hover:bg-[#1E6BFF]"
              >
                Save & Re-run
              </button>
            </div>
          </div>
        ) : (
          (() => {
            const { cleanText, sticker } = extractEmbeddedStickerFromText(message.content);
            return (
              <div className="max-w-[90%] sm:max-w-[76%] flex flex-col items-end gap-2">
                {sticker && <StickerCardRenderer payload={sticker} />}
                {cleanText && (
                  <div className="rounded-3xl rounded-tr-lg bg-[#E8F1FF] text-slate-900 dark:bg-[#162B54] dark:text-[#F4F7FC] dark:border dark:border-[#2E7BFF]/30 px-4.5 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                    {highlightQuery.trim()
                      ? highlightTextNode(cleanText, highlightQuery, isActiveSearchMatch)
                      : cleanText}
                  </div>
                )}
              </div>
            );
          })()
        )}

        {!isEditing && !isStreaming && (
          <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => {
                setEditDraft(message.content);
                setIsEditing(true);
              }}
              className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
              title="Edit message"
              aria-label="Edit message"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
              title="Copy prompt"
              aria-label="Copy prompt"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <motion.div
      layout="position"
      initial={animationsEnabled ? MOTION_MESSAGE_ITEM.initial : false}
      animate={MOTION_MESSAGE_ITEM.animate}
      exit={MOTION_MESSAGE_ITEM.exit}
      transition={MOTION_MESSAGE_ITEM.transition}
      data-message-id={message.id}
      className={`flex items-start gap-3 sm:gap-4 group ${!message.isStreaming ? 'apex-msg-virtual' : ''} ${
        isActiveSearchMatch ? 'rounded-2xl ring-2 ring-amber-400/75 bg-amber-400/[0.05] p-2.5 -m-2.5' : ''
      }`}
    >
      <div className="shrink-0 mt-0.5">
        <CompanionAvatar
          avatarId={avatarId}
          size={32}
          state={
            message.isStreaming
              ? !message.content
                ? 'thinking'
                : 'speaking'
              : ttsState === 'playing'
              ? 'speaking'
              : 'idle'
          }
          reducedMotion={!animationsEnabled}
        />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {/* AI Overview-inspired header with prismatic 4-point sparkle star */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#7E90B0]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-[#F4F7FC] font-display">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              aria-hidden="true"
              className={animationsEnabled ? 'apex-star-spin shrink-0' : 'shrink-0'}
            >
              <defs>
                <linearGradient id={`apex-star-${message.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="50%" stopColor="#2E7BFF" />
                  <stop offset="100%" stopColor="#8B5CF6" />
                </linearGradient>
              </defs>
              <path
                fill={`url(#apex-star-${message.id})`}
                d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"
              />
            </svg>
            <span>{companionName.trim() || 'ApexNova AI'}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{modeLabel}</span>
          {message.model && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">{message.model}</span>
            </>
          )}
        </div>

        {/* Lightweight Shimmering "Thinking" State (before first token arrives) */}
        {message.isStreaming && !message.content && !message.error && (
          <div className="py-1 space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 flex items-center justify-center animate-pulse shrink-0">
                <ApexLogo size={18} />
              </div>
              <span className="text-[15px] font-medium apex-thinking-shimmer tracking-tight">
                Thinking
              </span>
              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                <span className="w-1 h-1 rounded-full bg-[#2E7BFF] animate-bounce [animation-delay:0ms]" />
                <span className="w-1 h-1 rounded-full bg-[#2E7BFF] animate-bounce [animation-delay:150ms]" />
                <span className="w-1 h-1 rounded-full bg-[#2E7BFF] animate-bounce [animation-delay:300ms]" />
              </span>
              <span className="text-xs font-mono text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                {(elapsedMs / 1000).toFixed(1)}s
              </span>
            </div>

            {/* Clean live activity lines showing exactly what ApexNova AI is doing */}
            <div className="space-y-1 pl-0.5">
              {(message.activitySteps && message.activitySteps.length > 0
                ? message.activitySteps
                : [
                    {
                      id: 'init',
                      label:
                        message.mode === 'research'
                          ? 'Searching live web sources & verifying facts'
                          : message.mode === 'thinking'
                          ? 'Reasoning through the problem step by step'
                          : message.mode === 'coding'
                          ? 'Designing architecture & checking edge cases'
                          : 'Analyzing your request & crafting the best answer',
                      status: 'active' as const,
                      timestamp: message.createdAt,
                    },
                  ]
              ).map((step) => (
                <div
                  key={step.id}
                  className={`flex items-start gap-2 text-xs leading-snug ${
                    step.status === 'active'
                      ? 'text-slate-700 dark:text-[#C5D2E8] font-medium'
                      : 'text-slate-400 dark:text-[#66789A]'
                  }`}
                >
                  {step.status === 'done' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <Loader2 className="w-3.5 h-3.5 text-[#2E7BFF] animate-spin shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0 break-words">
                    {step.label}
                    {step.detail && (
                      <span className="text-slate-400 dark:text-[#66789A] font-normal">
                        {' '}· {step.detail}
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main response body (with expandable/collapsible long answer support) */}
        {message.error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300 leading-relaxed">
            {message.error}
          </div>
        ) : message.content ? (
          <div className="relative">
            <div className={answerCollapsed ? 'max-h-72 overflow-hidden' : ''}>
              <MarkdownRenderer
                content={message.content}
                isDark={isDark}
                onAskAiToFix={onQuickFollowUp}
                highlightQuery={highlightQuery}
                isActiveSearchMatch={isActiveSearchMatch}
              />
            </div>
            {answerCollapsed && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#F7F9FC] dark:from-[#060913] to-transparent" />
            )}
            {isLongAnswer && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setAnswerCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                >
                  {answerCollapsed ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Expand full answer</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Collapse long answer</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : null}

        {/* Inline Generated Photo / Playable Cinema Video Card */}
        {message.generatedMedia && !message.error && (
          <InlineChatMediaCard
            media={message.generatedMedia}
            onOpenInCreatorLab={onOpenInCreatorLab}
            onOpenPaidKeyUpgrade={onOpenPaidKeyUpgrade}
            onNotify={onNotify}
          />
        )}

        {/* Inline Live Google Maps Card linked directly inside AI Chat */}
        {!message.error &&
          (message.mapsQuery || (message.mapsPlaces && message.mapsPlaces.length > 0)) && (
            <InlineChatMapsCard
              query={message.mapsQuery || message.mapsPlaces?.[0]?.title || 'Places nearby'}
              groundedPlaces={message.mapsPlaces}
              onOpenFullExplorer={onOpenMapsExplorer}
            />
          )}

        {/* Web Visuals Photo Cards (Non-blocking real Wikimedia/Wikipedia photos) */}
        {visibleWebImages.length > 0 && !message.generatedMedia && !message.error && (
          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
              <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF]" />
              <span>Visuals from the web</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleWebImages.map((img) => (
                <a
                  key={img.imageUrl}
                  href={img.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/photo flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1224] hover:border-[#2E7BFF]/70 p-2 pr-3 transition-colors min-w-0"
                >
                  <img
                    src={img.imageUrl}
                    alt={img.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImageIds((prev) => ({ ...prev, [img.imageUrl]: true }))
                    }
                    className="w-20 h-20 rounded-xl object-cover bg-slate-100 dark:bg-[#141E36] shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-[#F4F7FC] line-clamp-2 group-hover/photo:text-[#2E7BFF] transition-colors">
                      {img.title}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#7E90B0]">
                      <span className="truncate">{img.source}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* One-Click Copy-Paste Area for Long Stories, Essays, Scripts & Documents */}
        {mainDeliverable && (
          <div className="mt-2.5 rounded-2xl border border-[#2E7BFF]/30 bg-slate-50/90 dark:bg-[#0B1326] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-[#F4F7FC] truncate">
                    Quick Copy · {mainDeliverable.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                    {mainDeliverable.wordCount.toLocaleString()} words · Ready to paste cleanly
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#080E1D] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDeliverableFormat('plain')}
                    className={`px-2 py-1 rounded-md font-medium transition-colors ${
                      deliverableFormat === 'plain'
                        ? 'bg-[#2E7BFF] text-white'
                        : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Plain
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliverableFormat('markdown')}
                    className={`px-2 py-1 rounded-md font-medium transition-colors ${
                      deliverableFormat === 'markdown'
                        ? 'bg-[#2E7BFF] text-white'
                        : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Markdown
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyDeliverable()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {copiedDeliverable ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Main Text</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setCopyBoxExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#0E162B] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF] transition-colors whitespace-nowrap"
                >
                  <span>{copyBoxExpanded ? 'Hide Box' : 'Copy Box'}</span>
                  {copyBoxExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {copyBoxExpanded && (
              <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-[#1A2542]">
                <textarea
                  ref={copyTextareaRef}
                  readOnly
                  value={deliverableCopyText}
                  rows={8}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#070C18] p-3 text-xs sm:text-[13px] leading-relaxed text-slate-800 dark:text-[#E4ECFA] font-sans resize-y focus:outline-none focus:border-[#2E7BFF]"
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#7E90B0]">
                  <span>Tap inside or press Select All to copy on any device.</span>
                  <button
                    type="button"
                    onClick={() => {
                      copyTextareaRef.current?.focus();
                      copyTextareaRef.current?.select();
                    }}
                    className="font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline whitespace-nowrap"
                  >
                    Select All
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Subtle Live Status Line Beneath Streaming Answer (once tokens are flowing) */}
        {message.isStreaming && message.content && (
          <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#7E90B0]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2E7BFF] shrink-0" />
            <span className="apex-thinking-shimmer font-medium">
              {currentActiveStep?.label || 'Writing response'}
            </span>
            {currentActiveStep?.detail && (
              <>
                <span aria-hidden="true">·</span>
                <span>{currentActiveStep.detail}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">
              {(elapsedMs / 1000).toFixed(1)}s
            </span>
          </div>
        )}

        {/* Collapsible "Thought for X.Xs" Activity Trace Beneath Completed Answer */}
        {!message.isStreaming &&
          !message.error &&
          ((message.activitySteps && message.activitySteps.length > 0) ||
            Boolean(message.thinkingNotes?.trim()) ||
            typeof message.responseTimeMs === 'number') && (
            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => setTraceExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#7E90B0] hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <span className="tabular-nums font-medium">
                  {typeof message.responseTimeMs === 'number'
                    ? `Thought for ${(message.responseTimeMs / 1000).toFixed(1)}s`
                    : 'View thinking steps'}
                </span>
                {message.activitySteps && message.activitySteps.length > 0 && (
                  <span className="text-slate-400 dark:text-[#5F7194]">
                    · {message.activitySteps.length} step{message.activitySteps.length === 1 ? '' : 's'}
                  </span>
                )}
                {traceExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {traceExpanded && (
                <div className="mt-2 pl-3 ml-1 border-l border-slate-200 dark:border-[#1E2B4A] space-y-1.5 text-xs text-slate-600 dark:text-[#8E9FBE]">
                  {message.activitySteps?.map((step) => (
                    <div key={step.id} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        {step.label}
                        {step.detail ? ` · ${step.detail}` : ''}
                      </span>
                    </div>
                  ))}
                  {message.thinkingNotes?.trim() && (
                    <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-[#1A2540] whitespace-pre-wrap text-[11px] text-slate-500 dark:text-[#7E90B0] max-h-44 overflow-y-auto">
                      {message.thinkingNotes.trim()}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        {/* Verified Web Sources & Citations (AI Overview Card Rail + Show all toggle) */}
        {message.sources && message.sources.length > 0 && (
          <div className="pt-3 border-t border-slate-200/80 dark:border-[#1A2540] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Sources ({message.sources.length})</span>
              </span>
              {message.sources.length > 3 && (
                <button
                  type="button"
                  onClick={() => setSourcesExpanded((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D162C] text-[11px] font-semibold text-slate-700 dark:text-[#CBD6EC] hover:border-[#2E7BFF] transition-colors"
                >
                  {sourcesExpanded ? 'Show fewer' : `Show all (${message.sources.length})`}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(sourcesExpanded ? message.sources : message.sources.slice(0, 3)).map((src, idx) => {
                let host = src.domain || '';
                if (!host && src.uri) {
                  try {
                    host = new URL(src.uri).hostname.replace(/^www\./, '');
                  } catch {
                    host = '';
                  }
                }
                const faviconUrl = host
                  ? `https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(host)}`
                  : '';
                return (
                  <a
                    key={`${src.uri}-${idx}`}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group/src flex items-start justify-between gap-2.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/80 dark:bg-[#0B1120] hover:border-[#2E7BFF]/70 p-2.5 text-xs transition-colors min-w-0"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#7E90B0]">
                        {faviconUrl ? (
                          <img
                            src={faviconUrl}
                            alt=""
                            width={14}
                            height={14}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-3.5 h-3.5 rounded-sm shrink-0 bg-white/80"
                          />
                        ) : (
                          <Globe className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                        )}
                        <span className="truncate font-medium">{host || `Source ${idx + 1}`}</span>
                      </div>
                      <div className="font-semibold text-slate-800 dark:text-[#E2EAF7] group-hover/src:text-[#2E7BFF] line-clamp-2 leading-snug">
                        {src.title}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover/src:text-[#2E7BFF] shrink-0 mt-0.5" />
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {ttsError && (
          <p className="text-xs text-red-500 dark:text-red-400">{ttsError}</p>
        )}

        {/* APEX TRUTH SHIELD — Live Claim-by-Claim Verification Radar Card */}
        {(truthLoading || truthReport || truthError) && !message.isStreaming && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-[#091826]/95 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {truthLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-500 shrink-0" />
                ) : truthReport?.verdict === 'needs_correction' ? (
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
                <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-white">
                  APEX TRUTH SHIELD
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  Live Grounded Audit
                </span>
              </div>

              {truthReport && (
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                      truthReport.truthScore >= 88
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : truthReport.truthScore >= 65
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {truthReport.truthScore}% Verified
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                    {(truthReport.durationMs / 1000).toFixed(1)}s
                  </span>
                </div>
              )}
            </div>

            {truthLoading && (
              <p className="text-xs text-slate-600 dark:text-[#9AB0D2]">
                Auditing key factual &amp; numeric claims against live Google Search evidence…
              </p>
            )}

            {truthError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{truthError}</p>
            )}

            {truthReport && !truthLoading && (
              <>
                <p className="text-xs text-slate-700 dark:text-[#D3E0F5] leading-relaxed">
                  {truthReport.summary}
                </p>

                {truthReport.claims.length > 0 && (
                  <div className="space-y-1.5">
                    {truthReport.claims.map((c, idx) => (
                      <div
                        key={`${idx}-${c.claim.slice(0, 20)}`}
                        className="rounded-xl border border-slate-200/80 dark:border-[#172844] bg-white/80 dark:bg-[#0D1A2D] px-3 py-2 text-xs space-y-0.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white leading-snug">
                            {c.claim}
                          </span>
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              c.status === 'verified'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : c.status === 'caution'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {c.status === 'verified' ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            <span>{c.status}</span>
                          </span>
                        </div>
                        {c.evidence && (
                          <p className="text-[11px] text-slate-600 dark:text-[#9AB0D2] leading-relaxed">
                            {c.evidence}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {truthReport.sources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {truthReport.sources.map((s, i) => (
                      <a
                        key={`${s.uri}-${i}`}
                        href={s.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3354] bg-white/90 dark:bg-[#0B1424] px-2 py-1 text-[11px] font-medium text-[#1D64E8] dark:text-[#7EB0FF] hover:border-[#2E7BFF] transition-colors"
                      >
                        <Globe className="w-3 h-3 shrink-0" />
                        <span className="max-w-[160px] truncate">{s.domain || s.title}</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                      </a>
                    ))}
                  </div>
                )}

                {truthReport.correctedAnswer && onApplyTruthCorrection && (
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/20">
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      A verified precision correction is ready for this answer.
                    </span>
                    <button
                      type="button"
                      disabled={truthApplied}
                      onClick={() => {
                        onApplyTruthCorrection(message.id, truthReport.correctedAnswer!);
                        setTruthApplied(true);
                        onNotify?.('APEX Truth Shield applied the verified correction.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{truthApplied ? 'Correction Applied' : 'Apply Verified Fix'}</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Clean, Non-Overlapping Response Action Bar */}
        {!message.isStreaming && message.content && (
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 pt-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs text-slate-600 dark:text-[#9AB0D2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors whitespace-nowrap"
              title="Copy response"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            {ttsState === 'playing' || ttsState === 'paused' ? (
              <div className="inline-flex items-center rounded-lg border border-[#2E7BFF]/40 bg-[#2E7BFF]/12 overflow-hidden">
                <button
                  type="button"
                  onClick={() => void handleReadAloud()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-[#2E7BFF]/15 transition-colors whitespace-nowrap"
                  title={ttsState === 'paused' ? 'Resume Read Aloud (Alt+P)' : 'Pause Read Aloud (Alt+P)'}
                  aria-label={ttsState === 'paused' ? 'Resume Read Aloud' : 'Pause Read Aloud'}
                >
                  {ttsState === 'paused' ? (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>{ttsState === 'paused' ? 'Resume' : 'Pause'}</span>
                  <span className="font-mono text-[10px] opacity-80">{resolvedSpeed}x</span>
                </button>
                <button
                  type="button"
                  onClick={handleStopReadAloud}
                  className="px-2 py-1.5 min-h-[36px] border-l border-[#2E7BFF]/30 text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-rose-500/15 hover:text-rose-500 transition-colors"
                  title="Stop Read Aloud"
                  aria-label="Stop Read Aloud"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={ttsState === 'loading'}
                onClick={() => void handleReadAloud()}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium text-slate-600 dark:text-[#A5B4CF] bg-slate-100/80 dark:bg-[#111B33] hover:text-[#1D64E8] dark:hover:text-[#7EB0FF] hover:bg-[#2E7BFF]/12 transition-colors whitespace-nowrap disabled:opacity-65"
                title={`Read this response aloud at ${resolvedSpeed}x speed (${voiceName})`}
                aria-label="Read Aloud"
              >
                {ttsState === 'loading' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2E7BFF]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
                )}
                <span>{ttsState === 'loading' ? 'Preparing…' : 'Listen'}</span>
              </button>
            )}

            {isLastAssistant && !isStreaming && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs text-slate-600 dark:text-[#9AB0D2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors whitespace-nowrap"
                title="Regenerate response"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Regenerate</span>
              </button>
            )}

            <button
              type="button"
              disabled={truthLoading}
              onClick={async () => {
                setTruthLoading(true);
                setTruthError(null);
                setTruthApplied(false);
                try {
                  const rep = await runApexTruthShield({
                    question: previousUserPrompt,
                    answer: message.content,
                    preferredLanguage,
                  });
                  setTruthReport(rep);
                  onNotify?.(`Truth Shield: ${rep.truthScore}% verified across ${rep.claims.length} claims.`);
                } catch (err) {
                  setTruthError(err instanceof Error ? err.message : 'Verification failed.');
                } finally {
                  setTruthLoading(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                truthReport
                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15'
                  : 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20'
              }`}
              title="Run APEX TRUTH SHIELD live claim-by-claim fact check & 1-click auto-fix"
            >
              {truthLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>
                {truthLoading
                  ? 'Verifying…'
                  : truthReport
                  ? `Truth ${truthReport.truthScore}%`
                  : 'Verify'}
              </span>
            </button>

            {extractedFiles.length > 0 && onOpenCodeInStudio && (
              <button
                type="button"
                onClick={() => onOpenCodeInStudio(extractedFiles)}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF] bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/18 transition-colors whitespace-nowrap"
                title="Open extracted code files in ApexNova Studio IDE"
              >
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                <span>Studio</span>
              </button>
            )}

            {onRateMessage && (
              <div className="inline-flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-[#1E2B4A]">
                <button
                  type="button"
                  onClick={() => onRateMessage(message.id, 'up')}
                  className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors ${
                    feedbackRating === 'up'
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12'
                      : 'text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]'
                  }`}
                  title="Helpful answer"
                  aria-label="Rate answer helpful"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRateMessage(message.id, 'down')}
                  className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors ${
                    feedbackRating === 'down'
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12'
                      : 'text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]'
                  }`}
                  title="Needs improvement"
                  aria-label="Rate answer needs improvement"
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Tidy More (...) Menu for Secondary Message Actions */}
            <div className="relative" ref={moreActionsRef}>
              <button
                type="button"
                onClick={() => {
                  setMoreActionsOpen((v) => !v);
                  setReportMenuOpen(false);
                }}
                className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors ${
                  moreActionsOpen
                    ? 'bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#7EB0FF]'
                    : 'text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]'
                }`}
                title="More actions (Shorter, Deeper, Save, GitHub, Council, Flag)"
                aria-label="More message actions"
                aria-expanded={moreActionsOpen}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {moreActionsOpen && (
                <div className="absolute bottom-full right-0 sm:left-0 sm:right-auto mb-2 w-[min(224px,calc(100vw-32px))] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] p-1.5 shadow-2xl z-50 space-y-0.5">
                  {isLastAssistant && !isStreaming && onQuickFollowUp && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onQuickFollowUp(
                            'Rewrite your previous answer to be half as long, ultra-crisp, and scannable while keeping the best parts.'
                          );
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#172340]"
                      >
                        <Minimize2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>Make Shorter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onQuickFollowUp(
                            'Go much deeper on your previous answer with richer detail, concrete examples, and pro-level specifics.'
                          );
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#172340]"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>Go Deeper</span>
                      </button>
                    </>
                  )}

                  {onSaveAnswer && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveAnswer(message);
                        setSavedAnswer(true);
                        setMoreActionsOpen(false);
                        window.setTimeout(() => setSavedAnswer(false), 2000);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#172340]"
                    >
                      {savedAnswer ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{savedAnswer ? 'Saved to Workspace' : 'Save Answer'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      handleSaveToMemory();
                      setMoreActionsOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#172340]"
                  >
                    {savedMem ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{savedMem ? 'Remembered' : 'Save to Memory'}</span>
                  </button>

                  {extractedFiles.length > 0 && onPushCodeToGitHub && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        const headline =
                          message.content
                            .replace(/```[\s\S]*?```/g, '')
                            .replace(/[#*`_>]/g, '')
                            .split(/\r?\n/)
                            .map((l) => l.trim())
                            .find(Boolean)
                            ?.slice(0, 64) || 'Push generated code from APEXNOVA Chat';
                        onPushCodeToGitHub(extractedFiles, headline);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-slate-100 dark:hover:bg-[#172340]"
                    >
                      <FolderGit2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Push to GitHub
                        {extractedFiles.length > 1 ? ` (${extractedFiles.length})` : ''}
                      </span>
                    </button>
                  )}

                  {isLastAssistant && !isStreaming && onDebateInCouncil && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        const cleanTopic = stripMarkdownToPlainText(message.content).slice(0, 260);
                        onDebateInCouncil(cleanTopic);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-violet-600 dark:text-violet-300 hover:bg-slate-100 dark:hover:bg-[#172340]"
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>Debate in Apex Council</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-200/80 dark:border-[#1B2742]" />

                  <button
                    type="button"
                    onClick={() => setReportMenuOpen((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Flag className="w-3.5 h-3.5" />
                      <span>{reportedCategory ? 'Response Reported' : 'Report / Flag Response'}</span>
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${reportMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {reportMenuOpen && (
                    <div className="pl-2 pt-1 space-y-0.5 border-t border-slate-200/70 dark:border-[#1A2644]">
                      {(
                        [
                          { id: 'inaccurate', label: 'Factually inaccurate' },
                          { id: 'harmful', label: 'Harmful or unsafe' },
                          { id: 'offensive', label: 'Offensive or abusive' },
                          { id: 'privacy', label: 'Privacy concern' },
                          { id: 'other', label: 'Other safety issue' },
                        ] as Array<{ id: SafetyReportCategory; label: string }>
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={reportingFlag}
                          onClick={async () => {
                            setReportingFlag(true);
                            try {
                              const res = await reportAiSafetyFlag({
                                category: item.id,
                                messageId: message.id,
                              });
                              setReportedCategory(item.label);
                              setReportMenuOpen(false);
                              setMoreActionsOpen(false);
                              onNotify?.(
                                `Safety report logged (${res.reportId}). Thank you for helping keep ApexNova AI safe.`
                              );
                            } catch {
                              onNotify?.('Could not submit report right now.');
                            } finally {
                              setReportingFlag(false);
                            }
                          }}
                          className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100 dark:hover:bg-[#172340] transition-colors disabled:opacity-50"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Instant 1-Click Response Refinements (Shorter · Simpler · Deeper · Action Plan) */}
        {isLastAssistant && !message.isStreaming && !isStreaming && message.content && !message.error && onQuickFollowUp && (
          <div
            className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-1 text-xs"
            role="group"
            aria-label="Refine this answer"
          >
            <span className="text-[11px] font-medium text-slate-400 dark:text-[#66789A] mr-0.5 whitespace-nowrap">
              Refine:
            </span>
            {(
              [
                {
                  id: 'shorter',
                  label: 'Shorter',
                  prompt:
                    'Rewrite your previous answer to be half as long, ultra-crisp, and scannable while keeping every essential fact.',
                },
                {
                  id: 'simpler',
                  label: 'Simpler',
                  prompt:
                    'Explain your previous answer in super clear everyday language with a simple real-world analogy and zero jargon.',
                },
                {
                  id: 'deeper',
                  label: 'Deeper',
                  prompt:
                    'Expand your previous answer with deeper technical detail, concrete examples, edge cases, and expert insights.',
                },
                {
                  id: 'action_plan',
                  label: 'Action Plan',
                  prompt:
                    'Convert your previous answer into a clear, prioritized step-by-step action plan I can start right away.',
                },
              ] as const
            ).map((refOpt) => (
              <button
                key={refOpt.id}
                type="button"
                onClick={() => {
                  playUiSound('click');
                  onQuickFollowUp(refOpt.prompt);
                }}
                className="px-2.5 py-1 min-h-[30px] rounded-lg text-[11px] font-medium text-slate-600 dark:text-[#A5B4CF] bg-slate-100/75 dark:bg-[#0E172E] hover:bg-[#2E7BFF]/12 hover:text-[#1D64E8] dark:hover:text-[#7EB0FF] transition-colors whitespace-nowrap shrink-0"
              >
                {refOpt.label}
              </button>
            ))}
          </div>
        )}

        {/* Quiet, non-intrusive Free-Plan upgrade cue (shown periodically, never blocks reading) */}
        {!message.isStreaming && showFreeUpgradeNudge && onOpenShop && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500 dark:text-[#8E9FBE] border-t border-slate-200/70 dark:border-[#16213D]">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
              <span>
                Unlock ApexNova 4 Reasoning, Split-Screen Builder &amp; a{' '}
                <strong className="text-slate-800 dark:text-[#E4ECFA]">30-Day Free Trial</strong>
                {regionalStarterPrice ? ` (from ${regionalStarterPrice}/mo)` : ''}.
              </span>
            </span>
            <button
              type="button"
              onClick={() => onOpenShop('compare')}
              className="text-[#1D64E8] dark:text-[#68A2FF] font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              Compare plans →
            </button>
          </div>
        )}

        {/* Smart 1-Click Next-Step Follow-Ups (keeps users in an effortless flow) */}
        {followUps.length > 0 && onQuickFollowUp && !isStreaming && (
          <div className="pt-2.5 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-400 dark:text-[#66789A]">
              Continue exploring
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
              {followUps.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    playUiSound('click');
                    onQuickFollowUp(item.prompt);
                  }}
                  className="group/fu text-left inline-flex items-center justify-between sm:justify-start gap-2 px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-[#1B2744] bg-white dark:bg-[#0B1224] hover:border-[#2E7BFF]/70 hover:bg-slate-50 dark:hover:bg-[#101A34] text-xs font-medium text-slate-700 dark:text-[#D3DEF0] transition-colors"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover/fu:text-[#2E7BFF] group-hover/fu:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
});

MessageItem.displayName = 'MessageItem';
