import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Brain,
  Check,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  IndianRupee,
  Info,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Moon,
  Music,
  Palette,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Shield,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCircle2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { playUiSound, useSoundMuted } from '../lib/soundEffects';
import {
  AMBIENT_TRACKS,
  isAmbientTrackUnlocked,
  setAmbientMusicEnabled,
  setAmbientMusicTrack,
  setAmbientMusicVolume,
  startAmbientMusic,
  stopAmbientMusic,
  useAmbientMusicSettings,
} from '../lib/ambientMusic';
import {
  enablePhonePushNotifications,
  getPushSupportStatus,
  sendTestPhonePushApi,
} from '../lib/pushNotifications';
import { FinancialsPanel } from './FinancialsPanel';
import { APEX_EASE, MOTION_MODAL_BACKDROP, MOTION_MODAL_PANEL } from './MotionPrimitives';
import {
  AI_AVATAR_PRESETS,
  DEFAULT_AUTO_THEME_SCHEDULE,
  PREFERRED_LANGUAGES,
  RESPONSE_STYLE_OPTIONS,
  THEME_PRESETS,
  VOICE_PLAYBACK_SPEEDS,
  type AIPersonality,
  type AutoThemeSchedule,
  type EntitlementTier,
  type ExperiencePreferences,
  type FontScaleId,
  type InterfaceDensity,
  type MemoryItem,
  type ModelDefinition,
  type PerformanceMode,
  type ProviderStatus,
  type ResponseLength,
  type ThemePresetId,
  type UserSettings,
  type VoiceName,
  type VoicePlaybackSpeed,
} from '../types/apex';
import { evaluateAutoThemeSchedule } from '../lib/sunSchedule';
import { hasOfflineFounderVerifier, synthesizeVoiceAudio } from '../lib/aiClient';
import {
  normalizePlaybackSpeed,
  registerAudioElementPlayback,
  registerSpeechSynthesisPlayback,
  setGlobalPlaybackSpeed,
  stopAllAudioPlayback,
} from '../lib/audioPlaybackBus';
import {
  PLAY_STORE_AGE_RATING_TEXT,
  PLAY_STORE_APP_VERSION,
  PLAY_STORE_CONTACT_EMAIL,
  PLAY_STORE_CONTACT_MAILTO,
  getPrivacyPolicyUrl,
  getTermsOfServiceUrl,
} from '../lib/playStoreCompliance';
import {
  ACCENT_SWATCHES,
  APP_ICON_STYLES,
  WALLPAPER_PRESETS,
  compressWallpaperImageFile,
  isValidHexColor,
} from '../lib/themeCustomizer';

interface SettingsModalProps {
  open: boolean;
  initialTab?: 'general' | 'memory' | 'models' | 'voice' | 'financials';
  onClose: () => void;
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  experiencePrefs: ExperiencePreferences;
  onUpdateExperiencePrefs: (next: ExperiencePreferences) => void;
  memories: MemoryItem[];
  onAddMemory: (content: string, category: MemoryItem['category']) => void;
  onEditMemory?: (id: string, content: string, category: MemoryItem['category']) => void;
  onDeleteMemory: (id: string) => void;
  onClearAllMemories: () => void;
  providers: ProviderStatus[];
  models: ModelDefinition[];
  onExportAllData: () => void;
  onClearLocalData: () => void;
  isSignedIn: boolean;
  userEmail?: string | null;
  userDisplayName?: string | null;
  onSignOut?: () => void;
  onOpenDiagnostics?: () => void;
  idToken?: string | null;
  isOwnerAdmin?: boolean;
  onRequireSignIn?: () => void;
  aiAccessMode?: 'unset' | 'personal_key' | 'guest';
  personalKeyMasked?: string;
  personalKeyRemembered?: boolean;
  guestQuota?: { limit: number; used: number; remaining: number } | null;
  onOpenChangeKey?: () => void;
  onRemovePersonalKey?: () => void;
  openrouterKeyMasked?: string;
  openrouterKeyRemembered?: boolean;
  openrouterAccessChoice?: 'unset' | 'personal_key' | 'guest';
  onOpenOpenRouterKeyModal?: () => void;
  onRemoveOpenRouterKey?: () => void;
  openaiKeyMasked?: string;
  openaiKeyRemembered?: boolean;
  openaiAccessChoice?: 'unset' | 'personal_key' | 'guest';
  onOpenOpenAIKeyModal?: () => void;
  onRemoveOpenAIKey?: () => void;
  onOpenFounderCodeModal?: () => void;
  onOpenDeleteMyData?: () => void;
  onOpenInAppPrivacyPolicy?: () => void;
  onOpenPlayStoreSelfTest?: () => void;
  onOpenWebsite?: () => void;
  onOpenGoogleWorkspace?: () => void;
  onOpenPlusBenefits?: () => void;
  onOpenShop?: (initialTab?: 'store' | 'compare' | 'plan') => void;
  onOpenHelpCenter?: () => void;
  userTier?: EntitlementTier;
  isOffline?: boolean;
}

const VOICES: Array<{ id: VoiceName; desc: string }> = [
  { id: 'Kore', desc: 'Warm, articulate, balanced' },
  { id: 'Puck', desc: 'Energetic, bright, conversational' },
  { id: 'Charon', desc: 'Deep, authoritative, composed' },
  { id: 'Fenrir', desc: 'Crisp, analytical, steady' },
  { id: 'Zephyr', desc: 'Calm, airy, gentle' },
];

const PERSONALITIES: Array<{ id: AIPersonality; label: string; desc: string }> = [
  { id: 'balanced', label: 'Balanced', desc: 'Warm, clear, intellectually honest' },
  { id: 'executive', label: 'Executive', desc: 'Bottom-line up front, concise bullets' },
  { id: 'academic', label: 'Academic', desc: 'Rigorous terminology & careful caveats' },
  { id: 'engineer', label: 'Engineer', desc: 'Systems thinking & trade-offs' },
  { id: 'creative', label: 'Creative', desc: 'Expressive & lateral ideation' },
  { id: 'socratic', label: 'Socratic', desc: 'Guides reasoning with thoughtful questions' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'general',
  onClose,
  settings,
  onUpdateSettings,
  experiencePrefs,
  onUpdateExperiencePrefs,
  memories,
  onAddMemory,
  onEditMemory,
  onDeleteMemory,
  onClearAllMemories,
  providers,
  models,
  onExportAllData,
  onClearLocalData,
  isSignedIn,
  userEmail = null,
  userDisplayName = null,
  onSignOut,
  onOpenDiagnostics,
  idToken = null,
  isOwnerAdmin = false,
  onRequireSignIn,
  aiAccessMode = 'unset',
  personalKeyMasked = '',
  personalKeyRemembered = false,
  guestQuota = null,
  onOpenChangeKey,
  onRemovePersonalKey,
  openrouterKeyMasked = '',
  openrouterKeyRemembered = false,
  openrouterAccessChoice = 'unset',
  onOpenOpenRouterKeyModal,
  onRemoveOpenRouterKey,
  openaiKeyMasked = '',
  openaiKeyRemembered = false,
  openaiAccessChoice = 'unset',
  onOpenOpenAIKeyModal,
  onRemoveOpenAIKey,
  onOpenFounderCodeModal,
  onOpenDeleteMyData,
  onOpenInAppPrivacyPolicy,
  onOpenPlayStoreSelfTest,
  onOpenWebsite,
  onOpenGoogleWorkspace,
  onOpenPlusBenefits,
  onOpenShop,
  onOpenHelpCenter,
  userTier = 'free',
  isOffline = false,
}) => {
  const [tab, setTab] = useState<'general' | 'memory' | 'models' | 'voice' | 'financials'>(initialTab);
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState<MemoryItem['category']>('preference');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState('');
  const [editingMemoryCategory, setEditingMemoryCategory] =
    useState<MemoryItem['category']>('preference');
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [detectingSunLocation, setDetectingSunLocation] = useState(false);
  const [sunLocationError, setSunLocationError] = useState<string | null>(null);
  const [testingVoiceSpeed, setTestingVoiceSpeed] = useState(false);
  const [soundsMuted, setSoundsMuted] = useSoundMuted();
  const ambientMusic = useAmbientMusicSettings();
  const [ambientTrackNotice, setAmbientTrackNotice] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [pushPerm, setPushPerm] = useState<'granted' | 'denied' | 'default' | 'unsupported'>('default');
  const [wallpaperBusy, setWallpaperBusy] = useState(false);
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);
  const [customHexDraft, setCustomHexDraft] = useState(experiencePrefs.customAccentHex || '#2E7BFF');
  const [dictTermDraft, setDictTermDraft] = useState('');

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setConfirmClearLocal(false);
      setEditingMemoryId(null);
      setSunLocationError(null);
      setPushStatusMsg(null);
      setWallpaperError(null);
      setCustomHexDraft(experiencePrefs.customAccentHex || '#2E7BFF');
      setPushPerm(getPushSupportStatus().permission);
    }
  }, [open, initialTab, experiencePrefs.customAccentHex]);

  const update = (patch: Partial<UserSettings>) => {
    onUpdateSettings({ ...settings, ...patch });
  };

  const updateExp = (patch: Partial<ExperiencePreferences>) => {
    onUpdateExperiencePrefs({ ...experiencePrefs, ...patch });
  };

  const activePlaybackSpeed: VoicePlaybackSpeed = normalizePlaybackSpeed(experiencePrefs.voiceRate);

  const handleSelectPlaybackSpeed = (speed: VoicePlaybackSpeed) => {
    updateExp({ voiceRate: speed });
    setGlobalPlaybackSpeed(speed);
  };

  const handlePreviewVoiceSpeed = async () => {
    if (testingVoiceSpeed) {
      stopAllAudioPlayback();
      setTestingVoiceSpeed(false);
      return;
    }
    setTestingVoiceSpeed(true);
    const sampleText = `Hello! This is ApexNova AI speaking at ${activePlaybackSpeed}x speed with ${settings.voiceName}.`;
    try {
      const dataUrl = await synthesizeVoiceAudio(
        sampleText,
        settings.voiceName,
        experiencePrefs.voiceMood || experiencePrefs.voiceStyle || 'warm'
      );
      const audio = new Audio(dataUrl);
      registerAudioElementPlayback(audio, `Preview · ${settings.voiceName}`, {
        speed: activePlaybackSpeed,
        onEnd: () => setTestingVoiceSpeed(false),
        onError: () => setTestingVoiceSpeed(false),
      });
      await audio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(sampleText);
        registerSpeechSynthesisPlayback(utter, `Preview · ${settings.voiceName}`, {
          speed: activePlaybackSpeed,
          onEnd: () => setTestingVoiceSpeed(false),
          onError: () => setTestingVoiceSpeed(false),
        });
        window.speechSynthesis.speak(utter);
      } else {
        setTestingVoiceSpeed(false);
      }
    }
  };

  const autoSchedule: AutoThemeSchedule = {
    ...DEFAULT_AUTO_THEME_SCHEDULE,
    ...(experiencePrefs.autoThemeSchedule || {}),
  };

  const scheduleEval = evaluateAutoThemeSchedule(autoSchedule);

  const updateAutoSchedule = (patch: Partial<AutoThemeSchedule>) => {
    const nextSchedule: AutoThemeSchedule = { ...autoSchedule, ...patch };
    const evalNext = evaluateAutoThemeSchedule(nextSchedule);
    if (nextSchedule.enabled) {
      const nextPreset = evalNext.activePreset;
      const presetObj = THEME_PRESETS.find((t) => t.id === nextPreset);
      if (presetObj && settings.theme !== presetObj.baseTheme) {
        update({ theme: presetObj.baseTheme });
      }
      updateExp({ autoThemeSchedule: nextSchedule, themePreset: nextPreset });
    } else {
      updateExp({ autoThemeSchedule: nextSchedule });
    }
  };

  const handleDetectLocalSun = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSunLocationError('Geolocation is not supported in this browser—using seasonal solar estimates.');
      return;
    }
    setDetectingSunLocation(true);
    setSunLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lng = Math.round(pos.coords.longitude * 100) / 100;
        updateAutoSchedule({
          mode: 'sun',
          latitude: lat,
          longitude: lng,
          locationLabel: `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(1)}°${lng >= 0 ? 'E' : 'W'}`,
        });
        setDetectingSunLocation(false);
      },
      () => {
        setSunLocationError('Location permission not granted—using seasonal local sunrise/sunset estimates.');
        setDetectingSunLocation(false);
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 3_600_000 }
    );
  };

  const handleAddMemorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryText.trim()) return;
    onAddMemory(newMemoryText.trim(), newMemoryCategory);
    setNewMemoryText('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          {...MOTION_MODAL_BACKDROP}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
        >
          <motion.div
            {...MOTION_MODAL_PANEL}
            className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
          >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-[#1C2742] shrink-0">
          <h2 className="text-base font-semibold font-display">Personalisation & Controls</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-4 py-2.5 border-b border-slate-200 dark:border-[#1C2742] overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'general', label: 'General', icon: Sliders },
            { id: 'memory', label: `Memory (${memories.length})`, icon: Brain },
            { id: 'models', label: 'Models & Tools', icon: Cpu },
            { id: 'voice', label: 'Voice, Music & Data', icon: Volume2 },
            ...(isOwnerAdmin ? [{ id: 'financials', label: 'Financials', icon: IndianRupee }] : []),
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: APEX_EASE }}
              className="space-y-6"
            >
          {tab === 'general' && (
            <>
              {/* Account Sign In / Sign Out Card */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0E162B] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/14 text-[#2E7BFF] flex items-center justify-center shrink-0">
                    <UserCircle2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {isSignedIn
                          ? userDisplayName || userEmail || 'Signed-in Account'
                          : 'Guest Session'}
                      </span>
                      {isOwnerAdmin && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                          FOUNDER
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                      {isSignedIn
                        ? userEmail || 'Synced across devices'
                        : 'Log in to sync chats, files, and settings across devices.'}
                    </div>
                  </div>
                </div>
                {isSignedIn && onSignOut ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-red-500/60 hover:text-red-600 dark:hover:text-red-300 text-slate-700 dark:text-[#DCE5F5] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                ) : onRequireSignIn ? (
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Log In</span>
                  </button>
                ) : null}
              </div>

              {/* Official 3D Website Quick Access Card */}
              {onOpenWebsite && (
                <div className="rounded-xl border border-[#2E7BFF]/35 bg-gradient-to-r from-[#2E7BFF]/10 via-[#6D4AFF]/10 to-[#ff2ad4]/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/18 text-[#2E7BFF] dark:text-[#5ce1ff] flex items-center justify-center shrink-0">
                      <Globe className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        Official 3D Website
                      </div>
                      <div className="text-xs text-slate-600 dark:text-[#9EB0CE]">
                        Explore the interactive 3D ApexNova mascot stage, 3D showcase tunnel, features &amp; plans.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playUiSound('open');
                      onClose();
                      onOpenWebsite();
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <span>Open 3D Website</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Google Workspace Integrations (All 14 Apps) Quick Access Card */}
              {onOpenGoogleWorkspace && (
                <div className="rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-indigo-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        Google Workspace Integrations (All 14 Apps)
                      </div>
                      <div className="text-xs text-slate-600 dark:text-[#9EB0CE]">
                        Connect Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker &amp; Classroom.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playUiSound('open');
                      onClose();
                      onOpenGoogleWorkspace();
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <span>Open Workspace Hub</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Gemini API Key & Access Mode */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0E162B] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isOwnerAdmin && aiAccessMode !== 'personal_key' ? (
                      <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <KeyRound className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                        {aiAccessMode === 'personal_key'
                          ? 'Using Your Gemini API Key'
                          : isOwnerAdmin
                          ? 'Founder Mode — Server Gemini & OpenAI APIs Active'
                          : `Guest Mode — ${guestQuota ? guestQuota.remaining : 100} of ${guestQuota ? guestQuota.limit : 100} questions remaining today`}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#8E9FBE] mt-0.5 leading-relaxed">
                        {aiAccessMode === 'personal_key'
                          ? 'Your chats use your personal Google AI Studio API quota. For best working, full Sovereign pinnacle models, and real AI Image & Video generation, a Paid Google AI Studio API Key is recommended.'
                          : isOwnerAdmin
                          ? 'Founder access is active across all models and studios. For best working and maximum Sovereign pinnacle power (including real AI Image & Video generation), connect a Paid Google AI Studio API Key on the server.'
                          : 'Guest requests share the 100-question daily allowance. For best working, maximum speed, Sovereign models, and real AI Image & Video generation, connect a Paid Google AI Studio API Key or subscribe in the Shop.'}
                      </p>
                      {aiAccessMode === 'personal_key' && (
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-1 font-mono tabular-nums">
                          Gemini: {personalKeyMasked || '••••••••'} ·{' '}
                          {personalKeyRemembered
                            ? 'Saved in this browser (apexnova_user_api_key)'
                            : 'Session memory only'}
                        </div>
                      )}
                      {!isOwnerAdmin && openrouterKeyMasked && (
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-1 font-mono tabular-nums">
                          OpenRouter: {openrouterKeyMasked} ·{' '}
                          {openrouterKeyRemembered ? 'Saved in this browser' : 'Session memory only'}
                        </div>
                      )}
                      {!isOwnerAdmin && openaiKeyMasked && (
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-1 font-mono tabular-nums">
                          OpenAI: {openaiKeyMasked} ·{' '}
                          {openaiKeyRemembered ? 'Saved in this browser' : 'Session memory only'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                {(!isOwnerAdmin || aiAccessMode === 'personal_key') && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!isOwnerAdmin && onOpenOpenRouterKeyModal && (
                      <button
                        type="button"
                        onClick={onOpenOpenRouterKeyModal}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold transition-colors"
                      >
                        {openrouterKeyMasked
                          ? 'Change OpenRouter Key'
                          : openrouterAccessChoice === 'guest'
                          ? 'OpenRouter: Guest Mode (Add Key)'
                          : 'Add OpenRouter Key (Primary)'}
                      </button>
                    )}
                    {!isOwnerAdmin && openrouterKeyMasked && onRemoveOpenRouterKey && (
                      <button
                        type="button"
                        onClick={onRemoveOpenRouterKey}
                        className="min-h-[38px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold transition-colors"
                      >
                        Remove OpenRouter Key
                      </button>
                    )}
                    {onOpenChangeKey && (
                      <button
                        type="button"
                        onClick={onOpenChangeKey}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-semibold transition-colors"
                      >
                        {aiAccessMode === 'personal_key' ? 'Change Gemini Key' : 'Add My Gemini Key'}
                      </button>
                    )}
                    {aiAccessMode === 'personal_key' && onRemovePersonalKey && (
                      <button
                        type="button"
                        onClick={onRemovePersonalKey}
                        className="min-h-[38px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold transition-colors"
                      >
                        Remove Gemini Key
                      </button>
                    )}
                    {!isOwnerAdmin && onOpenOpenAIKeyModal && (
                      <button
                        type="button"
                        onClick={onOpenOpenAIKeyModal}
                        className="min-h-[38px] px-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors"
                      >
                        {openaiKeyMasked
                          ? 'Change OpenAI Key'
                          : openaiAccessChoice === 'guest'
                          ? 'OpenAI: Guest Mode (Add Key)'
                          : 'Add My OpenAI Key'}
                      </button>
                    )}
                    {!isOwnerAdmin && openaiKeyMasked && onRemoveOpenAIKey && (
                      <button
                        type="button"
                        onClick={onRemoveOpenAIKey}
                        className="min-h-[38px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold transition-colors"
                      >
                        Remove OpenAI Key
                      </button>
                    )}
                    {((isSignedIn && isOwnerAdmin) || (isOffline && hasOfflineFounderVerifier())) && onOpenFounderCodeModal && (
                      <button
                        type="button"
                        onClick={onOpenFounderCodeModal}
                        className="min-h-[38px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors"
                      >
                        Founder Code{isOffline ? ' (Offline)' : ''}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Custom Theme Presets */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Custom Themes
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {THEME_PRESETS.map((preset) => {
                    const active = experiencePrefs.themePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          update({ theme: preset.baseTheme });
                          updateExp({ themePreset: preset.id });
                        }}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                            : 'border-slate-200 dark:border-[#1E2B4A] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-full border border-slate-400/40 shrink-0"
                            style={{ backgroundColor: preset.swatch }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: preset.accent }}
                          />
                        </div>
                        <div className="text-xs font-semibold mt-2">{preset.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 line-clamp-1">
                          {preset.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Wallpaper Studio, Make Your Own Color & Custom App Icon */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/75 dark:bg-[#0E162B] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      <Palette className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Wallpaper Studio, Custom Color &amp; App Icon</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                      Upload your own photo wallpaper, pick or dial any custom RGB/Hex accent color, and style your app icon.
                    </p>
                  </div>
                  {onOpenPlusBenefits && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPlusBenefits();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25 transition"
                    >
                      Explore Plus Benefits
                    </button>
                  )}
                </div>

                {/* Chat Wallpaper Presets + Custom Photo Upload */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-[#9AA9C6] flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#2E7BFF]" />
                      <span>Chat &amp; Social Wallpaper</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-[11px] font-semibold cursor-pointer">
                        {wallpaperBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            setWallpaperBusy(true);
                            setWallpaperError(null);
                            try {
                              const dataUrl = await compressWallpaperImageFile(f);
                              updateExp({
                                chatWallpaperPreset: 'custom_upload',
                                chatWallpaperCustomDataUrl: dataUrl,
                              });
                            } catch (err) {
                              setWallpaperError(
                                err instanceof Error ? err.message : 'Could not process wallpaper image.'
                              );
                            } finally {
                              setWallpaperBusy(false);
                            }
                          }}
                        />
                      </label>
                      {(experiencePrefs.chatWallpaperCustomDataUrl ||
                        (experiencePrefs.chatWallpaperPreset &&
                          experiencePrefs.chatWallpaperPreset !== 'none')) && (
                        <button
                          type="button"
                          onClick={() =>
                            updateExp({
                              chatWallpaperPreset: 'none',
                              chatWallpaperCustomDataUrl: '',
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#243459] text-[11px] font-medium text-slate-600 dark:text-[#94A6C9] hover:text-red-500"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  {wallpaperError && (
                    <div className="text-xs text-red-500">{wallpaperError}</div>
                  )}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {WALLPAPER_PRESETS.map((wp) => {
                      const active =
                        !experiencePrefs.chatWallpaperCustomDataUrl &&
                        (experiencePrefs.chatWallpaperPreset || 'none') === wp.id;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() =>
                            updateExp({
                              chatWallpaperPreset: wp.id,
                              chatWallpaperCustomDataUrl: '',
                            })
                          }
                          className={`p-2 rounded-xl border text-left transition ${
                            active
                              ? 'border-[#2E7BFF] ring-1 ring-[#2E7BFF] bg-[#2E7BFF]/10'
                              : 'border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF]/50'
                          }`}
                        >
                          <div
                            className="h-8 w-full rounded-lg border border-white/15 mb-1.5"
                            style={{ background: wp.previewCss }}
                          />
                          <div className="text-[11px] font-semibold truncate">{wp.label}</div>
                        </button>
                      );
                    })}
                  </div>
                  {experiencePrefs.chatWallpaperCustomDataUrl && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 p-2 text-xs">
                      <img
                        src={experiencePrefs.chatWallpaperCustomDataUrl}
                        alt="Custom wallpaper preview"
                        className="w-10 h-10 rounded-lg object-cover border border-white/20 shrink-0"
                      />
                      <span className="font-medium text-slate-800 dark:text-white truncate">
                        Custom photo wallpaper active across Chat &amp; Social rooms
                      </span>
                    </div>
                  )}
                </div>

                {/* Make Your Own Color (Accent Color Picker + Swatches) */}
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-[#1A2542]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-[#9AA9C6]">
                      Make Your Own Accent Color (Applies App-Wide)
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Pick custom accent color"
                        value={isValidHexColor(customHexDraft) ? customHexDraft : '#2E7BFF'}
                        onChange={(e) => {
                          const hex = e.target.value.toUpperCase();
                          setCustomHexDraft(hex);
                          updateExp({ customAccentHex: hex });
                        }}
                        className="w-8 h-8 rounded-lg border border-slate-300 dark:border-[#253763] bg-transparent cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={customHexDraft}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomHexDraft(val);
                          if (isValidHexColor(val)) {
                            updateExp({ customAccentHex: val.toUpperCase() });
                          }
                        }}
                        maxLength={7}
                        placeholder="#2E7BFF"
                        className="w-24 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_SWATCHES.map((sw) => {
                      const active =
                        (experiencePrefs.customAccentHex || '#2E7BFF').toUpperCase() ===
                        sw.hex.toUpperCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => {
                            setCustomHexDraft(sw.hex);
                            updateExp({ customAccentHex: sw.hex });
                          }}
                          title={sw.name}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition ${
                            active
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/15 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A6C9] hover:border-[#2E7BFF]/50'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/30"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span>{sw.name.replace(' (Default)', '')}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom App Icon Selector */}
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-[#1A2542]">
                  <span className="text-xs font-medium text-slate-600 dark:text-[#9AA9C6]">
                    Custom App Icon Style
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {APP_ICON_STYLES.map((ic) => {
                      const active = (experiencePrefs.appIconStyle || 'default') === ic.id;
                      return (
                        <button
                          key={ic.id}
                          type="button"
                          onClick={() => updateExp({ appIconStyle: ic.id })}
                          className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-left transition ${
                            active
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                              : 'border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF]/50'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-xl bg-gradient-to-br ${ic.gradient} flex items-center justify-center text-white text-xs font-black shrink-0 shadow`}
                          >
                            A
                          </span>
                          <span className="text-xs font-semibold truncate">{ic.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Subtle Background Music (Toggle + Volume + Tier Unlocks right in General) */}
              <div className="rounded-xl border border-violet-500/30 bg-slate-50/75 dark:bg-[#0E162B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0">
                      <Music className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>Subtle Background Music</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300">
                          {ambientMusic.enabled ? (soundsMuted ? 'Paused (Muted)' : 'Playing') : 'Off'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                        {ambientMusic.enabled
                          ? `Playing "${AMBIENT_TRACKS.find((t) => t.id === ambientMusic.trackId)?.name || 'Studio Drift'}" · Ducks automatically during voice`
                          : 'Optional calm studio ambiance — unlock more tracks by tier'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setTab('voice')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-[11px] font-semibold text-slate-600 dark:text-[#9AA9C6] hover:border-[#2E7BFF]"
                    >
                      All Audio
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ambientMusic.enabled}
                      aria-label="Toggle Subtle Background Music"
                      onClick={() => {
                        setAmbientTrackNotice(null);
                        setAmbientMusicEnabled(!ambientMusic.enabled);
                      }}
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                        ambientMusic.enabled ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                          ambientMusic.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Inline Volume Control */}
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-[#9AA9C6] w-24 shrink-0">
                    Volume ({Math.round(ambientMusic.volume * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(ambientMusic.volume * 100)}
                    aria-label="General background music volume"
                    onChange={(e) => setAmbientMusicVolume(Number(e.target.value) / 100)}
                    className="flex-1 accent-violet-500 cursor-pointer"
                  />
                </div>

                {/* Quick Tier-Based Soundtrack Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {AMBIENT_TRACKS.map((track) => {
                    const unlocked = isAmbientTrackUnlocked(track.id, userTier);
                    const selected = ambientMusic.trackId === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => {
                          const res = setAmbientMusicTrack(track.id, userTier);
                          if (!res.ok) {
                            setAmbientTrackNotice(res.reason || 'Upgrade in Shop to unlock this soundtrack.');
                          } else {
                            setAmbientTrackNotice(null);
                            if (!ambientMusic.enabled) setAmbientMusicEnabled(true);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                          selected
                            ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-200'
                            : unlocked
                            ? 'border-slate-200 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-slate-700 dark:text-[#DCE5F5] hover:border-violet-400'
                            : 'border-slate-200/70 dark:border-[#1B2744] bg-slate-100/70 dark:bg-[#090F1E] text-slate-500 dark:text-[#7E90B0]'
                        }`}
                      >
                        {!unlocked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                        <span>{track.name}</span>
                        <span className="text-[10px] opacity-75">({track.tempoLabel})</span>
                      </button>
                    );
                  })}
                </div>
                {ambientTrackNotice && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    <span>{ambientTrackNotice}</span>
                    {onOpenShop && (
                      <button
                        type="button"
                        onClick={() => onOpenShop('store')}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold shrink-0"
                      >
                        Open Shop
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Auto-Theme Scheduler (Midnight Blue ↔ Daylight Clean) */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/75 dark:bg-[#0E162B] p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      <Clock className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                      <span>Auto-Theme Scheduler</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                      Automatically switch between <strong>Daylight Clean</strong> and{' '}
                      <strong>Midnight Blue</strong> using local sunrise/sunset or a fixed schedule.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSchedule.enabled}
                    aria-label="Enable Auto-Theme Scheduler"
                    onClick={() => updateAutoSchedule({ enabled: !autoSchedule.enabled })}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                      autoSchedule.enabled ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                        autoSchedule.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {autoSchedule.enabled && (
                  <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-[#1B2744]">
                    {/* Mode Selector: Sunrise/Sunset vs Fixed */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateAutoSchedule({ mode: 'sun' })}
                        className={`flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl border text-xs font-semibold transition-colors ${
                          autoSchedule.mode === 'sun'
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-white'
                            : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131E38]'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5 text-amber-500" />
                        <span>Local Sunrise / Sunset</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAutoSchedule({ mode: 'fixed' })}
                        className={`flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl border text-xs font-semibold transition-colors ${
                          autoSchedule.mode === 'fixed'
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-white'
                            : 'border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#131E38]'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 text-[#2E7BFF]" />
                        <span>Fixed Schedule</span>
                      </button>
                    </div>

                    {autoSchedule.mode === 'sun' ? (
                      <div className="rounded-xl border border-slate-200/80 dark:border-[#1C2847] bg-white/80 dark:bg-[#0A1020] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-3 font-medium text-slate-800 dark:text-[#E2EAF7] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Sun className="w-3.5 h-3.5 text-amber-500" />
                              Sunrise: <strong>{scheduleEval.dayStartHHMM}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Moon className="w-3.5 h-3.5 text-sky-400" />
                              Sunset: <strong>{scheduleEval.nightStartHHMM}</strong>
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                            {autoSchedule.locationLabel
                              ? `Exact local solar schedule (${autoSchedule.locationLabel})`
                              : 'Using seasonal solar estimate · tap detect for exact local times'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={detectingSunLocation}
                          onClick={handleDetectLocalSun}
                          className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[34px] rounded-lg border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-[11px] font-semibold text-slate-700 dark:text-[#DCE5F5] whitespace-nowrap shrink-0 transition-colors"
                        >
                          {detectingSunLocation ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2E7BFF]" />
                          ) : (
                            <MapPin className="w-3.5 h-3.5 text-[#2E7BFF]" />
                          )}
                          <span>{detectingSunLocation ? 'Detecting…' : 'Detect Local Sun'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1 text-xs">
                          <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-[#9AA9C6]">
                            <Sun className="w-3.5 h-3.5 text-amber-500" />
                            <span>Daylight Starts</span>
                          </span>
                          <input
                            type="time"
                            value={autoSchedule.dayStartTime}
                            onChange={(e) => updateAutoSchedule({ dayStartTime: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs sm:text-sm font-medium tabular-nums focus:outline-none focus:border-[#2E7BFF]"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-[#9AA9C6]">
                            <Moon className="w-3.5 h-3.5 text-sky-400" />
                            <span>Midnight Starts</span>
                          </span>
                          <input
                            type="time"
                            value={autoSchedule.nightStartTime}
                            onChange={(e) => updateAutoSchedule({ nightStartTime: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs sm:text-sm font-medium tabular-nums focus:outline-none focus:border-[#2E7BFF]"
                          />
                        </label>
                      </div>
                    )}

                    {/* Preset Pairing Selectors */}
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                        <span>Daytime Preset</span>
                        <select
                          value={autoSchedule.dayPreset}
                          onChange={(e) =>
                            updateAutoSchedule({ dayPreset: e.target.value as ThemePresetId })
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-800 dark:text-[#E8EEF9] focus:outline-none focus:border-[#2E7BFF]"
                        >
                          {THEME_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1 text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                        <span>Nighttime Preset</span>
                        <select
                          value={autoSchedule.nightPreset}
                          onChange={(e) =>
                            updateAutoSchedule({ nightPreset: e.target.value as ThemePresetId })
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-800 dark:text-[#E8EEF9] focus:outline-none focus:border-[#2E7BFF]"
                        >
                          {THEME_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {sunLocationError && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">{sunLocationError}</p>
                    )}

                    <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] flex items-center justify-between gap-2 pt-0.5 tabular-nums">
                      <span>
                        Active now:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {THEME_PRESETS.find((t) => t.id === scheduleEval.activePreset)?.label}
                        </strong>
                      </span>
                      <span>
                        Next switch: <strong>{scheduleEval.nextSwitchHHMM}</strong> →{' '}
                        {THEME_PRESETS.find((t) => t.id === scheduleEval.nextPreset)?.label}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Customizable AI Companion Persona & Avatar */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  AI Companion Identity & Avatar
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {AI_AVATAR_PRESETS.map((av) => {
                    const active = experiencePrefs.avatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() =>
                          updateExp({ avatarId: av.id, companionName: av.defaultName })
                        }
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                            : 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                        }`}
                      >
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                          style={{ backgroundColor: av.accent }}
                        >
                          {av.label.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="text-xs font-semibold mt-2">{av.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 line-clamp-1">
                          {av.tagline}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={experiencePrefs.companionName}
                  onChange={(e) => updateExp({ companionName: e.target.value.slice(0, 40) })}
                  placeholder="Custom assistant name (e.g., ApexNova AI, Nova, Atlas)"
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <textarea
                  rows={2}
                  value={experiencePrefs.personaBackstory || ''}
                  onChange={(e) => updateExp({ personaBackstory: e.target.value.slice(0, 260) })}
                  placeholder="Optional companion vibe or persona bio (e.g., 'Encouraging senior staff engineer who uses crisp analogies and celebrates small wins')"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF] resize-none"
                />
              </div>

              {/* Personality */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">AI Personality</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PERSONALITIES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => update({ personality: p.id })}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        settings.personality === p.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                          : 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{p.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5">{p.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Adaptive Response Style */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Preferred Explanation Style
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {RESPONSE_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateExp({ responseStyle: opt.id })}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        experiencePrefs.responseStyle === opt.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                          : 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5">
                        {opt.shortDesc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Response Length */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">Response Length</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['concise', 'balanced', 'detailed'] as ResponseLength[]).map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => update({ responseLength: len })}
                      className={`min-h-[42px] rounded-xl border text-xs font-medium capitalize transition-colors ${
                        settings.responseLength === len
                          ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                          : 'border-slate-200 dark:border-[#1C2742] text-slate-600 dark:text-[#94A3C2] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                      }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>
              </div>

              {/* Performance Speed & Chat Mode */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  AI Chat Mode (Speed &amp; Depth)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'balanced', label: 'Default', desc: 'Fast & smart everyday accuracy' },
                      { id: 'plan', label: 'Plan', desc: 'Architect blueprint before building' },
                      { id: 'deep', label: 'Max', desc: 'Deep reasoning & AI Studio apps' },
                      { id: 'quick', label: '⚡ Hyper', desc: 'Super-duper speed & accuracy' },
                    ] as Array<{ id: PerformanceMode; label: string; desc: string }>
                  ).map((pm) => {
                    const active = (settings.performanceMode ?? 'balanced') === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => update({ performanceMode: pm.id })}
                        className={`p-2.5 rounded-xl border text-left transition-colors ${
                          active
                            ? pm.id === 'quick'
                              ? 'border-amber-500 bg-amber-500/12'
                              : 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                            : 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{pm.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 leading-snug">
                          {pm.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interface Density + Language */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Interface Density
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['compact', 'comfortable', 'spacious'] as InterfaceDensity[]).map((dens) => (
                      <button
                        key={dens}
                        type="button"
                        onClick={() => updateExp({ interfaceDensity: dens })}
                        className={`min-h-[40px] rounded-xl border text-xs font-medium capitalize transition-colors ${
                          experiencePrefs.interfaceDensity === dens
                            ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                            : 'border-slate-200 dark:border-[#1C2742] text-slate-600 dark:text-[#94A3C2] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                        }`}
                      >
                        {dens}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Preferred Language
                  </label>
                  <select
                    value={experiencePrefs.preferredLanguage}
                    onChange={(e) => updateExp({ preferredLanguage: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                  >
                    {PREFERRED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Accessibility & Reading Comfort */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Accessibility & Reading Comfort
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'normal', label: 'Normal Text' },
                      { id: 'large', label: 'Large Text' },
                      { id: 'xlarge', label: 'Extra Large' },
                    ] as Array<{ id: FontScaleId; label: string }>
                  ).map((fs) => (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => updateExp({ fontScale: fs.id })}
                      className={`min-h-[40px] rounded-xl border text-xs font-medium transition-colors ${
                        experiencePrefs.fontScale === fs.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white'
                          : 'border-slate-200 dark:border-[#1C2742] text-slate-600 dark:text-[#94A3C2] hover:bg-slate-50 dark:hover:bg-[#121B33]'
                      }`}
                    >
                      {fs.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Experience & Accessibility Toggles */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Experience & Accessibility Toggles
                </div>
                {(
                  [
                    {
                      key: 'toneMirroring' as const,
                      title: 'Warm conversational rapport & tone mirroring',
                      desc: 'Naturally adapts tone, energy & encouragement while remaining transparent as AI.',
                    },
                    {
                      key: 'proactiveCheckIns' as const,
                      title: 'Proactive welcome check-ins',
                      desc: 'Warmly offer to pick up your latest thread or saved context on the Home screen.',
                    },
                    {
                      key: 'showFollowUps' as const,
                      title: 'Context-aware follow-up suggestions',
                      desc: 'Show relevant next-step suggestions beneath completed replies.',
                    },
                    {
                      key: 'animationsEnabled' as const,
                      title: 'Subtle interface animations',
                      desc: 'Enable gentle transitions (turn off for instant zero-motion mode).',
                    },
                    {
                      key: 'highContrast' as const,
                      title: 'High-contrast text & borders',
                      desc: 'Increase surface border clarity and text contrast for easier reading.',
                    },
                    {
                      key: 'dyslexiaSpacing' as const,
                      title: 'Dyslexia-friendly letter & line spacing',
                      desc: 'Adds comfortable letter and word spacing for smoother reading.',
                    },
                    {
                      key: 'showDiscover' as const,
                      title: 'Show “Discover Something New” on Home',
                      desc: 'Display customizable curiosity cards across Science, Tech, Coding & Creative.',
                    },
                  ] as const
                ).map((item) => {
                  const checked = experiencePrefs[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium">{item.title}</div>
                        <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">{item.desc}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        onClick={() => updateExp({ [item.key]: !checked })}
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                          checked ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                            checked ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Custom Instructions */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Custom AI Instructions
                </label>
                <textarea
                  value={settings.customInstructions}
                  onChange={(e) => update({ customInstructions: e.target.value })}
                  rows={4}
                  maxLength={4000}
                  placeholder="Tell ApexNova AI about your role, preferred coding stack, formatting preferences, or domain context..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <div className="text-[11px] text-slate-400 dark:text-[#66789A] text-right tabular-nums">
                  {settings.customInstructions.length} / 4000
                </div>
              </div>

              {/* Performance & Latency Diagnostics */}
              {onOpenDiagnostics && (
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Performance &amp; Latency Diagnostics</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                      Inspect live time-to-first-token (TTFT), FPS, memory usage, and warm-lane stats.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDiagnostics();
                    }}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Open Diagnostics
                  </button>
                </div>
              )}

              {/* Legal, Privacy, Data Deletion & About (Google Play Ready) */}
              <div className="space-y-3 border-t border-slate-200 dark:border-[#1C2742] pt-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-[#9BB0D4]">
                  <ShieldCheck className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                  <span>Privacy, Legal &amp; About</span>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] divide-y divide-slate-200/80 dark:divide-[#1A2542] overflow-hidden">
                  <a
                    href={getPrivacyPolicyUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100/80 dark:hover:bg-[#141F3A] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Shield className="w-4 h-4 shrink-0" />
                      <span className="truncate">Privacy Policy</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>

                  <a
                    href={getTermsOfServiceUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100/80 dark:hover:bg-[#141F3A] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="truncate">Terms of Service</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>

                  {onOpenInAppPrivacyPolicy && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenInAppPrivacyPolicy();
                      }}
                      className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100/80 dark:hover:bg-[#141F3A] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Info className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                        <span className="truncate">Read In-App Privacy Policy</span>
                      </span>
                    </button>
                  )}

                  {onOpenHelpCenter && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenHelpCenter();
                      }}
                      className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100/80 dark:hover:bg-[#141F3A] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <HelpCircle className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                        <span className="truncate">Help Center, Guides &amp; External Storage Status</span>
                      </span>
                    </button>
                  )}

                  <a
                    href={PLAY_STORE_CONTACT_MAILTO}
                    className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-[#DCE5F5] hover:bg-slate-100/80 dark:hover:bg-[#141F3A] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Mail className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                      <span className="truncate">Contact Us ({PLAY_STORE_CONTACT_EMAIL})</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </a>
                </div>

                {/* Delete My Data CTA (Mandatory Google Play Requirement) */}
                {onOpenDeleteMyData && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-sm font-semibold text-red-700 dark:text-red-300">
                        Delete My Data
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#9BB0D4] break-words">
                        Permanently erase all chats, saved API keys, preferences, and local device
                        storage immediately.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDeleteMyData();
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Delete My Data</span>
                    </button>
                  </div>
                )}

                {/* About Section: Age Rating 13+, Version 1.0.0, and Self-Test Report */}
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-2 text-xs text-slate-600 dark:text-[#9BB0D4]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-[#E2EAF7]">About ApexNova AI</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-[#C5D2E8]">
                      Version {PLAY_STORE_APP_VERSION}
                    </span>
                  </div>
                  <p className="font-medium text-slate-700 dark:text-[#DCE5F5]">
                    {PLAY_STORE_AGE_RATING_TEXT}
                  </p>
                  <p>
                    Chats are processed via Google Gemini API and stored only locally on your
                    device. No ads or AdMob SDKs.
                  </p>
                  {onOpenPlayStoreSelfTest && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPlayStoreSelfTest();
                        }}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        View Play Store Self-Test Report
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'memory' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">Auto-Save Memory</div>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                      Capture helpful, non-sensitive preferences automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.memoryEnabled}
                    onClick={() => update({ memoryEnabled: !settings.memoryEnabled })}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                      settings.memoryEnabled ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                        settings.memoryEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">
                      {experiencePrefs.memoryPaused ? 'Memory Paused' : 'Memory Active'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
                      Pause recall & learning anytime without deleting saved items.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateExp({ memoryPaused: !experiencePrefs.memoryPaused })
                    }
                    className={`px-3 h-9 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                      experiencePrefs.memoryPaused
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/35'
                        : 'border border-slate-300 dark:border-[#243459] text-slate-700 dark:text-[#D9E3F5]'
                    }`}
                  >
                    {experiencePrefs.memoryPaused ? (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddMemorySubmit} className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">Add a memory manually</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newMemoryText}
                    onChange={(e) => setNewMemoryText(e.target.value)}
                    placeholder="e.g., I prefer TypeScript and concise code explanations"
                    maxLength={500}
                    className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <select
                    value={newMemoryCategory}
                    onChange={(e) => setNewMemoryCategory(e.target.value as MemoryItem['category'])}
                    className="h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs focus:outline-none focus:border-[#2E7BFF]"
                  >
                    <option value="preference">Preference</option>
                    <option value="fact">Fact</option>
                    <option value="project">Project</option>
                    <option value="style">Style</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!newMemoryText.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 h-11 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Saved Memories ({memories.length})
                  </span>
                  {memories.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearAllMemories}
                      className="text-xs text-red-500 hover:underline font-medium"
                    >
                      Delete all
                    </button>
                  )}
                </div>

                {memories.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0] py-6 text-center">
                    No saved memories yet. You can add preferences above or let ApexNova AI remember helpful context as you chat.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {memories.map((m) => {
                      const isEditing = editingMemoryId === m.id;
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] px-3.5 py-2.5"
                        >
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (editingMemoryText.trim() && onEditMemory) {
                                  onEditMemory(m.id, editingMemoryText.trim(), editingMemoryCategory);
                                }
                                setEditingMemoryId(null);
                              }}
                              className="space-y-2"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={editingMemoryText}
                                onChange={(e) => setEditingMemoryText(e.target.value)}
                                maxLength={500}
                                className="w-full h-9 px-3 rounded-lg border border-[#2E7BFF] bg-white dark:bg-[#090F1E] text-sm focus:outline-none"
                              />
                              <div className="flex items-center justify-between gap-2">
                                <select
                                  value={editingMemoryCategory}
                                  onChange={(e) =>
                                    setEditingMemoryCategory(
                                      e.target.value as MemoryItem['category']
                                    )
                                  }
                                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
                                >
                                  <option value="preference">Preference</option>
                                  <option value="fact">Fact</option>
                                  <option value="project">Project</option>
                                  <option value="style">Style</option>
                                </select>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="submit"
                                    className="h-8 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMemoryId(null)}
                                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#243459] text-xs"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            </form>
                          ) : (
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm text-slate-800 dark:text-[#E8EEF9] leading-relaxed">
                                  {m.content}
                                </p>
                                <div className="text-[11px] text-slate-400 dark:text-[#6E80A3] mt-0.5 capitalize">
                                  {m.category} · {new Date(m.createdAt).toLocaleDateString()}
                                </div>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {onEditMemory && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMemoryId(m.id);
                                      setEditingMemoryText(m.content);
                                      setEditingMemoryCategory(m.category);
                                    }}
                                    className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                                    aria-label="Edit memory"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onDeleteMemory(m.id)}
                                  className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                                  aria-label="Delete memory"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'models' && (
            <>
              {/* Gemini API Key Controls */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0E162B] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  {isOwnerAdmin && aiAccessMode !== 'personal_key' ? (
                    <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <KeyRound className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {aiAccessMode === 'personal_key'
                        ? 'Using Your Gemini API Key'
                        : isOwnerAdmin
                        ? 'Founder Mode — Server Gemini & OpenAI APIs Active'
                        : `Guest Mode — ${guestQuota ? guestQuota.remaining : 100} of ${guestQuota ? guestQuota.limit : 100} questions remaining today`}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#8E9FBE] mt-0.5 leading-relaxed">
                      {aiAccessMode === 'personal_key'
                        ? 'Your personal Google AI Studio API key is active. Using a Paid Google AI Studio API Key unlocks maximum Sovereign pinnacle speed, Photorealistic AI Images, and Native MP4 AI Videos.'
                        : isOwnerAdmin
                        ? 'Owner Unlimited Mode active — Free Images & ApexNova Flow Videos work right away with zero paid key. Enter your own Paid Google AI Studio API Key anytime for best performance, pinnacle Sovereign speed, Photorealistic AI Images & Native MP4 Videos.'
                        : 'Free Mode (including Free Images & ApexNova Flow Videos) works right away. For best performance — fastest speed, flagship Sovereign reasoning, Photorealistic AI Images & Native MP4 AI Videos — enter your own Paid Google AI Studio API Key below.'}
                    </p>
                    {aiAccessMode === 'personal_key' && (
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-1 font-mono">
                        Gemini: {personalKeyMasked || '••••••••'} ·{' '}
                        {personalKeyRemembered ? 'Remembered on this device' : 'Session memory only'}
                      </div>
                    )}
                    {!isOwnerAdmin && openaiKeyMasked && (
                      <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-1 font-mono">
                        OpenAI: {openaiKeyMasked} ·{' '}
                        {openaiKeyRemembered ? 'Remembered on this device' : 'Session memory only'}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {onOpenChangeKey && (
                      <button
                        type="button"
                        onClick={onOpenChangeKey}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold transition-colors"
                      >
                        {aiAccessMode === 'personal_key'
                          ? 'Change My API Key'
                          : 'Enter My Paid / Personal Gemini Key'}
                      </button>
                    )}
                    {aiAccessMode === 'personal_key' && onRemovePersonalKey && (
                      <button
                        type="button"
                        onClick={onRemovePersonalKey}
                        className="min-h-[38px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold transition-colors"
                      >
                        Remove Gemini Key
                      </button>
                    )}
                    {!isOwnerAdmin && onOpenOpenAIKeyModal && (
                      <button
                        type="button"
                        onClick={onOpenOpenAIKeyModal}
                        className="min-h-[38px] px-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors"
                      >
                        {openaiKeyMasked ? 'Change OpenAI Key' : 'Add My OpenAI Key'}
                      </button>
                    )}
                    {!isOwnerAdmin && openaiKeyMasked && onRemoveOpenAIKey && (
                      <button
                        type="button"
                        onClick={onRemoveOpenAIKey}
                        className="min-h-[38px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-300 hover:bg-red-500/10 text-xs font-semibold transition-colors"
                      >
                        Remove OpenAI Key
                      </button>
                    )}
                    {isSignedIn && isOwnerAdmin && onOpenFounderCodeModal && (
                      <button
                        type="button"
                        onClick={onOpenFounderCodeModal}
                        className="min-h-[38px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors"
                      >
                        Founder Code
                      </button>
                    )}
                  </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">Available AI Models</div>
                <div className="space-y-2">
                  {models.filter((m) => !m.ownerOnly || isOwnerAdmin).map((m) => {
                    const selected = settings.defaultModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!m.available}
                        onClick={() => update({ defaultModel: m.id })}
                        className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                          selected
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                            : m.available
                            ? 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#111B33]'
                            : 'border-slate-200/60 dark:border-[#17213A] opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{m.label}</span>
                          {selected ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2E7BFF]">
                              <Check className="w-3.5 h-3.5" />
                              <span>Default</span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
                              {m.available ? 'Ready' : 'Credential needed'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-1">{m.description}</p>
                        <div className="text-[11px] text-slate-400 dark:text-[#6C7EA0] mt-1.5">
                          {m.capabilities.join(' · ')}
                        </div>
                        {m.requiresNote && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">{m.requiresNote}</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-slate-200 dark:border-[#1C2742] pt-4">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Connected AI Providers (Server-Side)
                </div>
                <div className="space-y-2">
                  {providers.map((prov) => (
                    <div
                      key={prov.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium">
                          {prov.name}{' '}
                          <span className="text-xs font-normal text-slate-500 dark:text-[#7E90B0]">
                            · {prov.configured ? 'Connected' : 'Not configured'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">{prov.description}</p>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 dark:text-[#6B7D9E] shrink-0">
                        {prov.envVar}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'voice' && (
            <>
              {/* Audio Preferences Header & Master Mute All Sounds Control */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-slate-50/70 dark:bg-[#0A1226] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#2E7BFF]" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Audio Preferences
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                    UI Chimes · Ambient Music Mixer · Voice Ducking
                  </span>
                </div>

                <div className="rounded-xl border border-[#2E7BFF]/30 bg-gradient-to-r from-[#2E7BFF]/8 via-violet-500/8 to-cyan-500/8 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${soundsMuted ? 'bg-red-500/15 text-red-500' : 'bg-[#2E7BFF]/15 text-[#2E7BFF]'}`}>
                      {soundsMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold">
                        {soundsMuted ? 'All App & UI Sounds Muted' : 'UI Chimes, Notifications & Arcade Sounds Active'}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-[#8E9FBE] mt-0.5">
                        Mute or unmute every chat chime, animation sound, notification alert, incoming call ring, and mini-game SFX in one tap.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!soundsMuted && (
                      <button
                        type="button"
                        onClick={() => playUiSound('receive')}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#243459] text-xs font-semibold hover:border-[#2E7BFF]"
                      >
                        Test Chime
                      </button>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!soundsMuted}
                      onClick={() => {
                        const nextMuted = !soundsMuted;
                        setSoundsMuted(nextMuted);
                        if (nextMuted) {
                          stopAmbientMusic();
                        } else {
                          if (ambientMusic.enabled) startAmbientMusic();
                          window.setTimeout(() => playUiSound('success'), 30);
                        }
                      }}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                        soundsMuted
                          ? 'bg-red-600 hover:bg-red-700 text-white'
                          : 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                      }`}
                    >
                      {soundsMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      <span>{soundsMuted ? 'Muted — Tap to Unmute' : 'Sounds On — Tap to Mute'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Dedicated Ambient Music Volume Mixer & Track Switcher */}
              <div className="rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-500/8 via-transparent to-[#2E7BFF]/8 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0">
                      <Music className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>Ambient Music Volume Mixer &amp; Track Switcher</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-300">
                          {ambientMusic.enabled ? (soundsMuted ? 'Paused (Muted)' : 'Playing Live') : 'Off'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-[#8E9FBE] mt-0.5">
                        Ultra-gentle ambient studio soundscapes (zero download bloat). Automatically ducks softly during TTS &amp; Voice Talk.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ambientMusic.enabled}
                    onClick={() => {
                      setAmbientTrackNotice(null);
                      setAmbientMusicEnabled(!ambientMusic.enabled);
                    }}
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                      ambientMusic.enabled
                        ? 'bg-violet-600 hover:bg-violet-500 text-white'
                        : 'border border-slate-300 dark:border-[#243459] text-slate-700 dark:text-[#DCE5F5] hover:border-violet-500'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>{ambientMusic.enabled ? 'Ambient On · Turn Off' : 'Ambient Off · Turn On'}</span>
                  </button>
                </div>

                {/* Ambient Volume Mixer Console */}
                <div className="rounded-xl border border-slate-200/80 dark:border-[#1E2B4A] bg-white/70 dark:bg-[#0B1224] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-[#DCE5F5] flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-violet-500" />
                      <span>Ambient Mixer Gain: {Math.round(ambientMusic.volume * 100)}%</span>
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { label: 'Quiet 20%', val: 0.2 },
                        { label: 'Focus 45%', val: 0.45 },
                        { label: 'Studio 75%', val: 0.75 },
                        { label: 'Full 100%', val: 1.0 },
                      ].map((preset) => {
                        const activePreset = Math.round(ambientMusic.volume * 100) === Math.round(preset.val * 100);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setAmbientMusicVolume(preset.val);
                              if (!ambientMusic.enabled) setAmbientMusicEnabled(true);
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                              activePreset
                                ? 'border-violet-500 bg-violet-500/15 text-violet-600 dark:text-violet-300'
                                : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#8E9FBE] hover:border-violet-400'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(ambientMusic.volume * 100)}
                      aria-label="Ambient music volume mixer"
                      onChange={(e) => setAmbientMusicVolume(Number(e.target.value) / 100)}
                      className="flex-1 accent-violet-500 cursor-pointer"
                    />
                    <Volume2 className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-[#7E90B0]">
                    <span>Active Track: <strong className="text-slate-700 dark:text-white">{AMBIENT_TRACKS.find((t) => t.id === ambientMusic.trackId)?.name || 'Studio Drift'}</strong></span>
                    <span>Voice &amp; TTS Auto-Ducking Enabled</span>
                  </div>
                </div>

                {/* Track Switcher (Free + Paid Subscription Soundscapes) */}
                <div className="space-y-2 pt-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                    <span>Track Switcher ({userTier.toUpperCase()} Tier)</span>
                    {onOpenShop && userTier === 'free' && (
                      <button
                        type="button"
                        onClick={() => onOpenShop('store')}
                        className="text-[#2E7BFF] hover:underline font-bold"
                      >
                        Unlock all tracks in Shop →
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {AMBIENT_TRACKS.map((track) => {
                      const unlocked = isAmbientTrackUnlocked(track.id, userTier);
                      const selected = ambientMusic.trackId === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => {
                            const res = setAmbientMusicTrack(track.id, userTier);
                            if (!res.ok) {
                              setAmbientTrackNotice(res.reason || 'Subscription required for this soundtrack.');
                            } else {
                              setAmbientTrackNotice(null);
                              if (!ambientMusic.enabled) setAmbientMusicEnabled(true);
                            }
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-colors ${
                            selected
                              ? 'border-violet-500 bg-violet-500/12'
                              : unlocked
                              ? 'border-slate-200 dark:border-[#1E2B4A] hover:border-violet-400/60 bg-white/70 dark:bg-[#0B1224]'
                              : 'border-slate-200/70 dark:border-[#19233D] bg-slate-100/70 dark:bg-[#090F1E]/70 opacity-85'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              {!unlocked ? (
                                <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                              ) : selected ? (
                                <Check className="w-3 h-3 text-violet-500 shrink-0" />
                              ) : null}
                              <span>{track.name}</span>
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                selected && ambientMusic.enabled
                                  ? 'bg-violet-500/20 text-violet-600 dark:text-violet-300'
                                  : unlocked
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {selected && ambientMusic.enabled ? 'Active' : track.tempoLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5 line-clamp-1">
                            {track.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {ambientTrackNotice && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                      <span>{ambientTrackNotice}</span>
                      {onOpenShop && (
                        <button
                          type="button"
                          onClick={() => onOpenShop('store')}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold shrink-0"
                        >
                          Open Shop
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Real Phone & Device Push Notifications (Calls, Messages, Announcements & AI Ready Ding) */}
              <div className="rounded-xl border border-purple-500/35 bg-gradient-to-r from-blue-600/10 via-purple-600/10 to-pink-600/10 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold flex items-center gap-2 flex-wrap">
                        <span>Phone Push Alerts &amp; Incoming Call Ringtones</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            pushPerm === 'granted'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : pushPerm === 'denied'
                              ? 'bg-red-500/15 text-red-500'
                              : 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                          }`}
                        >
                          {pushPerm === 'granted'
                            ? 'Active on Device'
                            : pushPerm === 'denied'
                            ? 'Blocked in Browser'
                            : pushPerm === 'unsupported'
                            ? 'In-App Alerts Only'
                            : 'Tap to Activate'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#8E9FBE] mt-0.5 leading-relaxed">
                        Receive real phone/OS notifications &amp; ringtones when someone calls or messages you, when official ApexNova AI updates arrive, or when APEXNOVA finishes building your game or answer — even while the app is minimized.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={async () => {
                      if (!idToken) {
                        onRequireSignIn?.();
                        return;
                      }
                      setPushBusy(true);
                      setPushStatusMsg(null);
                      try {
                        const res = await enablePhonePushNotifications(idToken);
                        setPushPerm(getPushSupportStatus().permission);
                        if (res.ok) {
                          playUiSound('ai_ding');
                          setPushStatusMsg(
                            res.message ||
                              'Phone & desktop push notifications are now active! Calls, messages, announcements & AI answers will alert your device.'
                          );
                        } else {
                          setPushStatusMsg(res.message || 'Could not enable push notifications.');
                        }
                      } finally {
                        setPushBusy(false);
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 hover:brightness-110 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                  >
                    {pushBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BellRing className="w-3.5 h-3.5" />}
                    <span>{pushPerm === 'granted' ? 'Re-Sync Phone Alerts' : 'Enable Phone Alerts'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={async () => {
                      playUiSound('ai_ding');
                      if (!idToken) {
                        setPushStatusMsg('Sign in to send a live Web Push test to your phone.');
                        return;
                      }
                      setPushBusy(true);
                      try {
                        await enablePhonePushNotifications(idToken);
                        const res = await sendTestPhonePushApi(idToken);
                        setPushPerm(getPushSupportStatus().permission);
                        setPushStatusMsg(
                          res.sent > 0
                            ? `Sent test notification to ${res.sent} subscribed device(s)!`
                            : 'Test ding played! Make sure browser notifications are allowed to receive background alerts.'
                        );
                      } catch {
                        setPushStatusMsg('AI answer ding played! Allow notifications in browser settings for background push.');
                      } finally {
                        setPushBusy(false);
                      }
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-purple-500 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Test Phone Ding</span>
                  </button>
                </div>

                {pushStatusMsg && (
                  <p className="text-[11px] font-medium text-purple-600 dark:text-purple-300">
                    {pushStatusMsg}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  Assistant Voice Persona (Neural Speech)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => update({ voiceName: v.id })}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        settings.voiceName === v.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                          : 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#111B33]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{v.id}</div>
                      <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">{v.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice Playback Speed Control (0.5x, 1x, 1.5x, 2x) */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <Gauge className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Voice Playback Speed</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                      Applies immediately to AI-synthesized Read Aloud, Auto-Speak, and Conversational Voice.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePreviewVoiceSpeed()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-[#2E7BFF]/20 transition-colors shrink-0"
                  >
                    {testingVoiceSpeed ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Stop Preview</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Test {activePlaybackSpeed}x</span>
                      </>
                    )}
                  </button>
                </div>

                <div
                  role="radiogroup"
                  aria-label="AI voice playback speed"
                  className="grid grid-cols-4 gap-2"
                >
                  {VOICE_PLAYBACK_SPEEDS.map((speed) => {
                    const active = activePlaybackSpeed === speed;
                    const label =
                      speed === 0.5
                        ? 'Slow'
                        : speed === 1
                        ? 'Normal'
                        : speed === 1.5
                        ? 'Fast'
                        : 'Turbo';
                    return (
                      <button
                        key={speed}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSelectPlaybackSpeed(speed)}
                        className={`py-2.5 px-2 rounded-xl border text-center transition-all ${
                          active
                            ? 'border-[#2E7BFF] bg-[#2E7BFF] text-white shadow-sm'
                            : 'border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]/50'
                        }`}
                      >
                        <div className="text-sm font-bold tabular-nums">{speed}x</div>
                        <div
                          className={`text-[10px] font-medium ${
                            active ? 'text-white/85' : 'text-slate-400 dark:text-[#7E90B0]'
                          }`}
                        >
                          {label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-[#1A2540] text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                  <span>
                    Global chat shortcuts: <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#17233E] font-mono text-[10px] text-slate-800 dark:text-white">Alt+M</kbd> toggle mic ·{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#17233E] font-mono text-[10px] text-slate-800 dark:text-white">Alt+P</kbd> pause/resume audio
                  </span>
                </div>
              </div>

              {/* Smart Voice Cleanup (Wispr-Flow Style) + Personal Dictionary + Privacy Lock */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-3.5">
                <div>
                  <div className="text-sm font-medium flex items-center gap-1.5">
                    <Wand2 className="w-4 h-4 text-[#2E7BFF]" />
                    <span>Smart Voice Cleanup &amp; Personal Dictionary</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                    Removes speech fillers (&ldquo;um&rdquo;, &ldquo;uh&rdquo;), resolves spoken self-corrections (&ldquo;wait no make that…&rdquo;), and enforces your custom vocabulary casing.
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'smart_cleanup' as const,
                        title: 'Smart Cleanup',
                        desc: 'Polished punctuation & zero fillers',
                      },
                      {
                        id: 'verbatim' as const,
                        title: 'Verbatim Raw',
                        desc: 'Exact word-for-word transcript',
                      },
                    ] as const
                  ).map((m) => {
                    const active = (experiencePrefs.voiceCleanupMode || 'smart_cleanup') === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateExp({ voiceCleanupMode: m.id })}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          active
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/12'
                            : 'border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224]'
                        }`}
                      >
                        <div className="text-xs font-bold">{m.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Sensitive Field Privacy Lock */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Sensitive Field Dictation Lock</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      Pause voice dictation if a password, PIN, or API key input is focused.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={experiencePrefs.voiceSensitiveLock !== false}
                    onClick={() =>
                      updateExp({ voiceSensitiveLock: experiencePrefs.voiceSensitiveLock === false })
                    }
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                      experiencePrefs.voiceSensitiveLock !== false
                        ? 'bg-emerald-500'
                        : 'bg-slate-300 dark:bg-[#233154]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                        experiencePrefs.voiceSensitiveLock !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Personal Dictionary Tags */}
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-[#1A2540]">
                  <div className="text-xs font-medium text-slate-600 dark:text-[#9AA9C6]">
                    Personal Dictionary ({(experiencePrefs.voicePersonalDictionary || []).length})
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={dictTermDraft}
                      onChange={(e) => setDictTermDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const t = dictTermDraft.trim();
                          if (!t) return;
                          const curr = experiencePrefs.voicePersonalDictionary || [];
                          if (!curr.some((x) => x.toLowerCase() === t.toLowerCase())) {
                            updateExp({ voicePersonalDictionary: [...curr, t].slice(0, 50) });
                          }
                          setDictTermDraft('');
                        }
                      }}
                      placeholder="Add name, brand, or jargon (e.g., ApexNova, Khamesra)…"
                      className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs focus:outline-none focus:border-[#2E7BFF]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const t = dictTermDraft.trim();
                        if (!t) return;
                        const curr = experiencePrefs.voicePersonalDictionary || [];
                        if (!curr.some((x) => x.toLowerCase() === t.toLowerCase())) {
                          updateExp({ voicePersonalDictionary: [...curr, t].slice(0, 50) });
                        }
                        setDictTermDraft('');
                      }}
                      className="px-3 h-9 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  {(experiencePrefs.voicePersonalDictionary || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {(experiencePrefs.voicePersonalDictionary || []).map((term) => (
                        <span
                          key={term}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2E7BFF]/12 border border-[#2E7BFF]/30 text-xs font-medium text-[#1D64E8] dark:text-[#86B6FF]"
                        >
                          <span>{term}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateExp({
                                voicePersonalDictionary: (
                                  experiencePrefs.voicePersonalDictionary || []
                                ).filter((x) => x !== term),
                              })
                            }
                            className="hover:text-red-500"
                            aria-label={`Remove ${term}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4">
                <div>
                  <div className="text-sm font-medium">Auto-speak responses</div>
                  <div className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Automatically read replies aloud after generation completes.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoSpeak}
                  onClick={() => update({ autoSpeak: !settings.autoSpeak })}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                    settings.autoSpeak ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#233154]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                      settings.autoSpeak ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-3 border-t border-slate-200 dark:border-[#1C2742] pt-4">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  <Shield className="w-3.5 h-3.5 text-[#2E7BFF]" />
                  <span>Data Export & Privacy</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onExportAllData}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:bg-slate-100 dark:hover:bg-[#141E36] text-xs font-medium"
                  >
                    <Download className="w-4 h-4 text-[#2E7BFF]" />
                    <span>Export Workspace JSON</span>
                  </button>

                  {!isSignedIn && (
                    confirmClearLocal ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClearLocalData();
                          setConfirmClearLocal(false);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Confirm Erase Local Data</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearLocal(true)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-red-500/30 text-red-500 hover:bg-red-500/10 text-xs font-medium"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Clear Local Data</span>
                      </button>
                    )
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 text-xs text-slate-500 dark:text-[#8E9FBE] space-y-1">
                  <div className="font-medium text-slate-700 dark:text-[#D9E3F5]">Desktop Keyboard Shortcuts</div>
                  <div>Ctrl/Cmd + K — New Chat · Ctrl/Cmd + , — Open Settings · Shift + Enter — New Line</div>
                </div>
              </div>
            </>
          )}

          {tab === 'financials' && isOwnerAdmin && (
            <FinancialsPanel
              idToken={idToken}
              isOwnerAdmin={isOwnerAdmin}
              onRequireSignIn={onRequireSignIn}
            />
          )}
            </motion.div>
          </AnimatePresence>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
