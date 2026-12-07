import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { ApexLogo } from './ApexLogo';
import { APEX_EASE } from './MotionPrimitives';
import {
  GOOGLE_AI_STUDIO_API_KEY_URL,
  USER_API_KEY_STORAGE_KEY,
  savePersonalKey,
  validatePersonalGeminiApiKey,
} from '../lib/byokGeminiClient';
import {
  claimFounderCode,
  fetchFounderCodeStatus,
  verifyFounderCode,
  type GuestQuotaInfo,
} from '../lib/aiClient';
import {
  DATA_DELETED_SUCCESS_MESSAGE,
  INVALID_API_KEY_MESSAGE,
  getPrivacyPolicyUrl,
  getTermsOfServiceUrl,
  normalizePlayStoreError,
} from '../lib/playStoreCompliance';

export type ConnectKeyViewStep = 'choice' | 'enter' | 'guide' | 'founder';

interface ConnectGeminiKeyScreenProps {
  /** 'fullpage' for first-use gate before chatting; 'modal' when changing/adding key from Settings or Guest Limit */
  variant: 'fullpage' | 'modal';
  initialStep?: ConnectKeyViewStep;
  guestQuota: GuestQuotaInfo | null;
  loadingGuestQuota?: boolean;
  isChangingExistingKey?: boolean;
  isOffline?: boolean;
  isSignedIn?: boolean;
  isOwnerAdmin?: boolean;
  onKeyConnected: (info: { storedInBrowser: boolean; maskedPreview: string; verifiedModel?: string }) => void;
  onContinueAsGuest?: () => void;
  onOpenOfflineWorkspace?: () => void;
  onOpenFounderSignIn?: () => void;
  onFounderCodeUnlocked?: () => void;
  onCancelModal?: () => void;
  onOpenDeleteMyData?: () => void;
  onOpenInAppPrivacyPolicy?: () => void;
  dataDeletedNotice?: boolean;
}

export const ConnectGeminiKeyScreen: React.FC<ConnectGeminiKeyScreenProps> = ({
  variant,
  initialStep = 'choice',
  guestQuota,
  loadingGuestQuota = false,
  isChangingExistingKey = false,
  isOffline = false,
  isSignedIn = false,
  isOwnerAdmin = false,
  onKeyConnected,
  onContinueAsGuest,
  onOpenOfflineWorkspace,
  onOpenFounderSignIn,
  onFounderCodeUnlocked,
  onCancelModal,
  onOpenDeleteMyData,
  onOpenInAppPrivacyPolicy,
  dataDeletedNotice = false,
}) => {
  const [step, setStep] = useState<ConnectKeyViewStep>(initialStep);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [founderCodeInput, setFounderCodeInput] = useState('');
  const [founderCodeConfirm, setFounderCodeConfirm] = useState('');
  const [founderCanClaim, setFounderCanClaim] = useState(Boolean(guestQuota?.founderCodeCanClaim));
  const [showKey, setShowKey] = useState(false);
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [validating, setValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setStep(initialStep);
    setErrorMessage(null);
  }, [initialStep]);

  useEffect(() => {
    if (typeof guestQuota?.founderCodeCanClaim === 'boolean') {
      setFounderCanClaim(guestQuota.founderCodeCanClaim);
    }
  }, [guestQuota?.founderCodeCanClaim]);

  useEffect(() => {
    if (step !== 'founder') return;
    let active = true;
    fetchFounderCodeStatus()
      .then((status) => {
        if (active && status.ok) {
          setFounderCanClaim(status.canClaim);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [step]);

  const handleSubmitFounderCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validating || !founderCodeInput.trim()) return;
    setErrorMessage(null);

    if (founderCanClaim) {
      if (founderCodeInput.trim() !== founderCodeConfirm.trim()) {
        setErrorMessage('Founder Codes do not match. Please enter the same 6–8 digit code twice.');
        return;
      }
      setValidating(true);
      try {
        const result = await claimFounderCode(founderCodeInput.trim());
        if (!result.ok) {
          setErrorMessage(result.error || 'Could not save Founder Code.');
          return;
        }
        setFounderCanClaim(false);
        setFounderCodeInput('');
        setFounderCodeConfirm('');
        onFounderCodeUnlocked?.();
      } catch {
        setErrorMessage('Could not save Founder Code right now. Please try again.');
      } finally {
        setValidating(false);
      }
      return;
    }

    setValidating(true);
    try {
      const result = await verifyFounderCode(founderCodeInput.trim());
      if (!result.ok) {
        setErrorMessage(result.error || 'Invalid Founder Code.');
        return;
      }
      setFounderCodeInput('');
      onFounderCodeUnlocked?.();
    } catch {
      setErrorMessage('Could not verify Founder Code right now. Please try again.');
    } finally {
      setValidating(false);
    }
  };

  const handleValidateAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validating) return;
    setErrorMessage(null);
    setValidating(true);

    try {
      const result = await validatePersonalGeminiApiKey(apiKeyInput);
      if (!result.valid) {
        const normalized =
          result.code === 'INVALID_KEY' ||
          result.code === 'REVOKED_OR_DENIED' ||
          result.code === 'EMPTY_KEY'
            ? INVALID_API_KEY_MESSAGE
            : normalizePlayStoreError(result.message || INVALID_API_KEY_MESSAGE);
        setErrorMessage(normalized);
        return;
      }

      const saved = savePersonalKey(apiKeyInput, rememberOnDevice, {
        verifiedModel: result.verifiedModel,
      });
      setApiKeyInput('');
      onKeyConnected({
        storedInBrowser: saved.storedInBrowser,
        maskedPreview: saved.maskedPreview,
        verifiedModel: result.verifiedModel,
      });
    } catch (err) {
      setErrorMessage(
        normalizePlayStoreError(
          err instanceof Error ? err.message : INVALID_API_KEY_MESSAGE
        )
      );
    } finally {
      setValidating(false);
    }
  };

  const handleCancelEnter = () => {
    setApiKeyInput('');
    setErrorMessage(null);
    if (variant === 'modal' && onCancelModal) {
      onCancelModal();
    } else {
      setStep('choice');
    }
  };

  const guestRemaining = guestQuota ? guestQuota.remaining : 100;
  const guestUnavailable = Boolean(guestQuota?.unavailable || guestQuota?.guestConfigured === false);

  const cardContent = (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.99 }}
      transition={{ duration: 0.2, ease: APEX_EASE }}
      className="relative w-full max-w-xl rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
      role="region"
      aria-labelledby="connect-gemini-key-heading"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-200/80 dark:border-[#1A2542]">
        <div className="flex items-center gap-3 min-w-0">
          <ApexLogo size={32} glow />
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
              ApexNova AI
            </div>
            <h1
              id="connect-gemini-key-heading"
              className="text-lg sm:text-xl font-bold font-display tracking-tight text-slate-950 dark:text-white leading-snug"
            >
              {isChangingExistingKey
                ? 'Change your Gemini API Key'
                : variant === 'fullpage' && step === 'choice'
                ? 'Guest Mode or Log In'
                : 'Connect your Gemini API Key'}
            </h1>
          </div>
        </div>
        {variant === 'modal' && onCancelModal && (
          <button
            type="button"
            onClick={onCancelModal}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6">
        <AnimatePresence mode="wait">
          {step === 'choice' && (
            <motion.div
              key="choice"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: APEX_EASE }}
              className="space-y-4"
            >
              {dataDeletedNotice && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-500/40 bg-emerald-500/12 p-3 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{DATA_DELETED_SUCCESS_MESSAGE}</span>
                </div>
              )}

              <p className="text-sm text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                Start chatting immediately in Guest Mode (100 free chats per day, no login or API key
                needed), log in with your account, or connect your own Google Gemini API key.
              </p>

              <div className="space-y-2.5">
                {isOffline && onOpenOfflineWorkspace && (
                  <button
                    type="button"
                    onClick={onOpenOfflineWorkspace}
                    className="w-full min-h-[54px] px-4 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 text-base font-bold flex items-center justify-center gap-2.5 shadow-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <WifiOff className="w-5 h-5 shrink-0" />
                    <span>Wi-Fi Off — Open Offline AI Workspace</span>
                  </button>
                )}

                {/* BIG & Prominent Continue as Guest Button ABOVE Login (Play Store Reviewer Ready) */}
                {onContinueAsGuest && (
                  <button
                    type="button"
                    onClick={onContinueAsGuest}
                    className="w-full min-h-[54px] px-4 py-3.5 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-white text-base font-bold flex items-center justify-center gap-2.5 shadow-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]"
                  >
                    <Sparkles className="w-5 h-5 shrink-0" />
                    <span>Continue as Guest</span>
                  </button>
                )}

                {!isOffline && onOpenOfflineWorkspace && (
                  <button
                    type="button"
                    onClick={onOpenOfflineWorkspace}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/18 text-amber-800 dark:text-amber-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <WifiOff className="w-4 h-4 shrink-0" />
                    <span>Open Offline Edge AI Workspace (No Internet Needed)</span>
                  </button>
                )}

                {onOpenFounderSignIn && (
                  <button
                    type="button"
                    onClick={onOpenFounderSignIn}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] hover:border-[#2E7BFF] text-slate-900 dark:text-[#EAF1FF] text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF]"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Log In with Account</span>
                  </button>
                )}

                {/* Mandatory Play Store Legal Notice right under Login Button */}
                <p className="text-center text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed px-1">
                  By continuing, you agree to our{' '}
                  <a
                    href={getTermsOfServiceUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 font-semibold underline hover:text-blue-700 dark:hover:text-blue-300"
                  >
                    Terms of Service
                  </a>{' '}
                  and{' '}
                  <a
                    href={getPrivacyPolicyUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 font-semibold underline hover:text-blue-700 dark:hover:text-blue-300"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed space-y-1.5">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-100">
                    For Best Performance: Enter Your Paid Google AI Studio API Key (Free Mode Also Works!)
                  </div>
                  <p>
                    Start free right away — chat, Free Images, and{' '}
                    <strong>ApexNova Flow Cinema Videos</strong> work with zero paid key.{' '}
                    <strong>For best performance &amp; maximum quality</strong> — pinnacle Sovereign
                    reasoning, Photorealistic 4K AI Images, Native 1080p MP4 AI Videos, and zero
                    free-tier limits — please enter your own{' '}
                    <strong>Paid Google AI Studio API Key</strong> below.
                  </p>
                </div>

                <div className="relative py-0.5 flex items-center">
                  <div className="flex-1 border-t border-slate-200 dark:border-[#1A2542]" />
                  <span className="px-2.5 text-[11px] font-medium text-slate-400 dark:text-[#6E80A3]">
                    Or connect your own Gemini API key
                  </span>
                  <div className="flex-1 border-t border-slate-200 dark:border-[#1A2542]" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setStep('enter');
                  }}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/18 text-[#1D64E8] dark:text-[#8BB8FF] text-sm font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF]"
                >
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>I Have a Key — Enter Key</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setStep('guide');
                  }}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl text-slate-600 dark:text-[#9BB0D4] hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131D36] text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7BFF]"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>How do I get a key? (Free Step-by-Step Guide)</span>
                </button>

                {isSignedIn && isOwnerAdmin && onFounderCodeUnlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setStep('founder');
                    }}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {founderCanClaim
                        ? 'Founder Access — Set Up Founder Code'
                        : 'Founder Access — Enter Founder Code'}
                    </span>
                  </button>
                )}
              </div>

              {guestUnavailable && guestQuota?.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{guestQuota.error}</span>
                </div>
              )}

              {!guestUnavailable && guestQuota && guestQuota.used > 0 && (
                <p className="text-xs text-center text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                  Current guest allowance on this session: {guestRemaining} of {guestQuota.limit}{' '}
                  questions remaining today.
                </p>
              )}

              <div className="pt-3 border-t border-slate-200/80 dark:border-[#1A2542] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#7E90B0]">
                <div className="flex flex-wrap items-center gap-3">
                  {onOpenInAppPrivacyPolicy && (
                    <button
                      type="button"
                      onClick={onOpenInAppPrivacyPolicy}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      In-App Privacy Policy
                    </button>
                  )}
                  {onOpenDeleteMyData && (
                    <button
                      type="button"
                      onClick={onOpenDeleteMyData}
                      className="text-red-600 dark:text-red-400 hover:underline font-medium"
                    >
                      Delete My Data
                    </button>
                  )}
                </div>
                <a
                  href={GOOGLE_AI_STUDIO_API_KEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#2E7BFF] hover:underline"
                >
                  <span>aistudio.google.com/apikey</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </motion.div>
          )}

          {step === 'guide' && (
            <motion.div
              key="guide"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: APEX_EASE }}
              className="space-y-4 max-h-[68vh] overflow-y-auto pr-1"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                  Step-by-Step: How to Get Your Gemini API Key (Free &amp; Paid)
                </h2>
                <button
                  type="button"
                  onClick={() => setStep('choice')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-200">
                    Free Tier ($0 — No Credit Card)
                  </div>
                  <p className="text-emerald-900/90 dark:text-emerald-100/85 leading-relaxed">
                    Completely free to create and use with a regular Google account. Great for daily
                    chatting, coding, study, and web research (subject to Google’s free rate limits).
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
                  <div className="font-semibold text-amber-900 dark:text-amber-200">
                    Paid Google AI Studio Key (Recommended for Best Working)
                  </div>
                  <p className="text-amber-900/90 dark:text-amber-100/85 leading-relaxed">
                    Enable Pay-As-You-Go billing in Google AI Studio for maximum speed, full
                    Sovereign pinnacle reasoning, real AI Image &amp; Video generation, and much
                    higher rate limits without free-tier pauses.
                  </p>
                </div>
              </div>

              <ol className="space-y-3 text-xs sm:text-sm text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-950 dark:text-white">
                      Open Google AI Studio:
                    </strong>{' '}
                    Click <strong>“Open Google AI Studio”</strong> below (or visit{' '}
                    <code className="font-mono text-xs text-[#2E7BFF]">
                      aistudio.google.com/apikey
                    </code>
                    ) in a new browser tab.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-950 dark:text-white">
                      Sign in with your Google account:
                    </strong>{' '}
                    Use any standard Gmail / Google account. If it’s your first visit, read and
                    accept Google AI Studio’s Terms of Service. You do <strong>not</strong> need to
                    enter a credit card to use the free tier.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-950 dark:text-white">
                      Click “Create API key”:
                    </strong>{' '}
                    Look for the blue <strong>“Create API key”</strong> button on the API keys page.
                    If prompted to select a Google Cloud project, choose{' '}
                    <strong>“Create API key in new project”</strong> (or select an existing free
                    project). Your new key starts on the Free Tier automatically.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    4
                  </span>
                  <div>
                    <strong className="text-slate-950 dark:text-white">
                      Copy your new key (starts with{' '}
                      <code className="font-mono text-xs">AIza...</code>):
                    </strong>{' '}
                    Click the <strong>Copy</strong> icon next to the generated key. Treat it like a
                    private password — never post it publicly or send it to anyone else.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    5
                  </span>
                  <div>
                    <strong className="text-slate-950 dark:text-white">
                      Return to ApexNova AI &amp; paste it:
                    </strong>{' '}
                    Click <strong>“I Have My Key — Enter Key”</strong> below and paste your{' '}
                    <code className="font-mono text-xs">AIza...</code> key into the box.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    6
                  </span>
                  <div>
                    <strong className="text-slate-950 dark:text-white">
                      Click “Validate &amp; Save Key”:
                    </strong>{' '}
                    APEXNOVA verifies your key directly with Google and remembers it on this device
                    (and your encrypted account vault when signed in), so you stay connected across
                    sessions.
                  </div>
                </li>
              </ol>

              <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0F172A] p-3 text-xs text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                <strong className="text-slate-900 dark:text-white">Quick tips:</strong> If you ever
                hit a temporary free-tier rate limit, wait 30–60 seconds and send again. You can
                rename, revoke, or upgrade to a paid tier anytime inside Google AI Studio. Google
                manages Gemini API availability, billing requirements, and rate limits under your
                Google account.
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <a
                  href={GOOGLE_AI_STUDIO_API_KEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Open Google AI Studio (Free)</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => setStep('enter')}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-sm font-semibold text-slate-800 dark:text-[#EAF1FF] transition-colors"
                >
                  I Have My Key — Enter Key
                </button>
              </div>
            </motion.div>
          )}

          {step === 'enter' && (
            <motion.div
              key="enter"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: APEX_EASE }}
            >
              <form onSubmit={handleValidateAndSave} className="space-y-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed flex flex-col gap-1.5">
                  <div>
                    <strong>For best performance:</strong> Enter your own{' '}
                    <strong>Paid Google AI Studio API Key</strong> to unlock maximum speed,
                    pinnacle Sovereign models, Photorealistic AI Images (Nano Banana 2.1), and
                    Native 1080p MP4 AI Videos. Free-tier keys also work for everyday chats, Free
                    Images, and ApexNova Flow Videos.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setStep('guide');
                    }}
                    className="self-start inline-flex items-center gap-1 font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Need a key? View super-detailed step-by-step guide</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="apexnova-gemini-api-key-input"
                      className="block text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      Gemini API Key
                    </label>
                    <a
                      href={GOOGLE_AI_STUDIO_API_KEY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2E7BFF] hover:underline"
                    >
                      <span>Get a free key</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="relative">
                    <input
                      id="apexnova-gemini-api-key-input"
                      type={showKey ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => {
                        setApiKeyInput(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Paste your Gemini API key (starts with AIza...)..."
                      autoComplete="off"
                      spellCheck={false}
                      autoFocus
                      disabled={validating}
                      className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] text-sm font-mono text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-[#6B7D9E] focus:outline-none focus:border-[#2E7BFF] focus:ring-2 focus:ring-[#2E7BFF]/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label={showKey ? 'Hide Gemini API Key' : 'Show Gemini API Key'}
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Validated securely through ApexNova’s server — never logged on the server. Your
                    chats use your Gemini API quota. Google’s limits apply.
                  </p>
                </div>

                {/* Persistent remember choice (survives logout/re-login + encrypted account vault sync) */}
                <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0F172A] p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                    <ShieldAlert className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>
                      Keep this enabled so you never have to re-enter your Gemini key after logging
                      out and back in. When signed in, your key also syncs securely to your
                      AES-256-GCM encrypted account vault. Uncheck for session-only memory.
                    </span>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={rememberOnDevice}
                      onChange={(e) => setRememberOnDevice(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-[#2C3E66] text-[#2E7BFF] focus:ring-[#2E7BFF]"
                    />
                    <span className="text-xs text-slate-800 dark:text-[#DCE5F5]">
                      Always remember my Gemini key across logout &amp; re-login (saved locally under{' '}
                      <code className="font-mono text-[11px] text-slate-600 dark:text-[#9BB0D4]">
                        {USER_API_KEY_STORAGE_KEY}
                      </code>
                      )
                    </span>
                  </label>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300 space-y-2.5 leading-relaxed"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span>{errorMessage}</span>
                    </div>
                    {onContinueAsGuest && !guestUnavailable && (
                      <button
                        type="button"
                        onClick={onContinueAsGuest}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#2E7BFF] hover:underline"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Continue with 5 Guest Questions instead</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={validating}
                    onClick={handleCancelEnter}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] text-sm font-medium text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={validating || !apiKeyInput.trim()}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {validating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Validating with Google...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Validate &amp; Save Key</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {step === 'founder' && (
            <motion.div
              key="founder"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: APEX_EASE }}
            >
              <form onSubmit={handleSubmitFounderCode} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-500" />
                    <span>
                      {founderCanClaim ? 'Set Your Founder Code (One-Time Setup)' : 'Founder Code Access'}
                    </span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setStep('choice');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                </div>

                {!isSignedIn && !isOffline ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                      Please log in with your account first. Once signed in, you can enter your Founder Code (or unlock Founder Mode automatically if your account is registered as Owner).
                    </div>
                    {onOpenFounderSignIn && (
                      <button
                        type="button"
                        onClick={onOpenFounderSignIn}
                        className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <LogIn className="w-4 h-4 shrink-0" />
                        <span>Log In with Account First</span>
                      </button>
                    )}
                  </div>
                ) : (
                <>
                {isOffline && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2 leading-relaxed">
                    <WifiOff className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>
                      <strong>Offline Edge Mode active</strong> — Founder Code verifies locally on this device using a salted PBKDF2-SHA256 hash so Founder access works with zero internet.
                    </span>
                  </div>
                )}
                <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                  {founderCanClaim
                    ? 'No Founder Code has been saved yet. Choose your private 6–8 digit code below — it is stored as a secure one-way hash (both online & offline) and unlocks Founder Mode right away.'
                    : 'Enter your 6–8 digit Founder Code to unlock Founder Mode — works both online (with server Gemini & OpenAI keys) and offline (with full Sovereign Edge AI).'}
                </p>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="apexnova-founder-code-input"
                      className="block text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      {founderCanClaim ? 'Choose Founder Code (6–8 digits)' : 'Founder Code'}
                    </label>
                    <input
                      id="apexnova-founder-code-input"
                      type="password"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      value={founderCodeInput}
                      onChange={(e) => {
                        setFounderCodeInput(e.target.value.replace(/[^\d]/g, '').slice(0, 8));
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Enter 6–8 digit Founder Code"
                      autoFocus
                      disabled={validating}
                      className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] text-base tracking-[0.25em] font-mono text-center text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/25"
                    />
                  </div>

                  {founderCanClaim && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="apexnova-founder-code-confirm"
                        className="block text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        Confirm Founder Code
                      </label>
                      <input
                        id="apexnova-founder-code-confirm"
                        type="password"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={8}
                        value={founderCodeConfirm}
                        onChange={(e) => {
                          setFounderCodeConfirm(e.target.value.replace(/[^\d]/g, '').slice(0, 8));
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="Re-enter 6–8 digit Founder Code"
                        disabled={validating}
                        className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] text-base tracking-[0.25em] font-mono text-center text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/25"
                      />
                    </div>
                  )}
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={validating}
                    onClick={handleCancelEnter}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] text-sm font-medium text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      validating ||
                      founderCodeInput.length < 6 ||
                      (founderCanClaim && founderCodeConfirm.length < 6)
                    }
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {validating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{founderCanClaim ? 'Saving…' : 'Verifying…'}</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {founderCanClaim ? 'Save & Unlock Founder Mode' : 'Unlock Founder Mode'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
                </>
                )}
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );

  if (variant === 'modal') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
        {cardContent}
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-8 bg-slate-50 dark:bg-[#060913] text-slate-900 dark:text-[#F4F7FC]">
      {cardContent}
    </div>
  );
};

interface GuestLimitExhaustedModalProps {
  open: boolean;
  resetsAt?: string;
  onAddKey: () => void;
  onComeBackTomorrow: () => void;
}

export const GuestLimitExhaustedModal: React.FC<GuestLimitExhaustedModalProps> = ({
  open,
  resetsAt,
  onAddKey,
  onComeBackTomorrow,
}) => {
  const formattedReset = (() => {
    if (!resetsAt) return 'midnight UTC';
    try {
      const d = new Date(resetsAt);
      if (Number.isNaN(d.getTime())) return 'midnight UTC';
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return 'midnight UTC';
    }
  })();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: APEX_EASE }}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] p-6 shadow-2xl space-y-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-limit-exhausted-title"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2
                  id="guest-limit-exhausted-title"
                  className="text-base font-bold font-display text-slate-950 dark:text-white"
                >
                  You’ve used your 100 guest questions for today.
                </h2>
                <p className="text-sm text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                  Guest allowance resets at {formattedReset}. Connect your own Gemini API key to
                  continue chatting using your own Google Gemini quota (Google’s limits apply).
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onAddKey}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Add My Gemini Key</span>
              </button>
              <button
                type="button"
                onClick={onComeBackTomorrow}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] text-sm font-medium text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
              >
                Come Back Tomorrow
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
