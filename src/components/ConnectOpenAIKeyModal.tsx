import React, { useState } from 'react';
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
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { APEX_EASE } from './MotionPrimitives';
import {
  USER_OPENAI_KEY_STORAGE_KEY,
  persistOpenAIGuestChoice,
  savePersonalOpenAIKey,
  validatePersonalOpenAIApiKey,
} from '../lib/byokOpenaiClient';
import type { GuestQuotaInfo } from '../lib/aiClient';
import { INVALID_API_KEY_MESSAGE, normalizePlayStoreError } from '../lib/playStoreCompliance';

interface ConnectOpenAIKeyModalProps {
  open: boolean;
  modelLabel: string;
  guestQuota: GuestQuotaInfo | null;
  onClose: () => void;
  onKeyConnected: (info: { storedInBrowser: boolean; maskedPreview: string }) => void;
  onContinueWithGuest: () => void;
}

export const ConnectOpenAIKeyModal: React.FC<ConnectOpenAIKeyModalProps> = ({
  open,
  modelLabel,
  guestQuota,
  onClose,
  onKeyConnected,
  onContinueWithGuest,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [validating, setValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const guestRemaining = guestQuota ? guestQuota.remaining : 100;
  const guestLimit = guestQuota ? guestQuota.limit : 100;
  const openaiGuestAvailable = guestQuota?.openaiGuestConfigured !== false && !guestQuota?.unavailable;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validating || !apiKeyInput.trim()) return;
    setErrorMessage(null);
    setValidating(true);
    try {
      const result = await validatePersonalOpenAIApiKey(apiKeyInput);
      if (!result.valid) {
        const msg = normalizePlayStoreError(result.message || INVALID_API_KEY_MESSAGE);
        setErrorMessage(msg);
        return;
      }
      const saved = savePersonalOpenAIKey(apiKeyInput, rememberOnDevice);
      setApiKeyInput('');
      onKeyConnected(saved);
    } finally {
      setValidating(false);
    }
  };

  const handleUseGuest = () => {
    persistOpenAIGuestChoice();
    setErrorMessage(null);
    onContinueWithGuest();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: APEX_EASE }}
            className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-openai-heading"
          >
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-200/80 dark:border-[#1A2542] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                    OpenAI Model Access · {modelLabel}
                  </div>
                  <h2
                    id="connect-openai-heading"
                    className="text-base sm:text-lg font-bold font-display text-slate-950 dark:text-white leading-snug"
                  >
                    {showGuide
                      ? 'Step-by-Step: How to Get an OpenAI API Key'
                      : 'Connect Your OpenAI API Key or Use Guest Mode'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {showGuide ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                      Free &amp; Paid Versions Explained
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowGuide(false)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Key Entry</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-200">
                        Free Options ($0)
                      </div>
                      <p className="text-emerald-900/90 dark:text-emerald-100/85 leading-relaxed">
                        Creating an OpenAI Platform account is <strong>free</strong> (some new
                        accounts receive free starter access). Plus, APEXNOVA gives you{' '}
                        <strong>100 free Guest questions/day</strong>, and{' '}
                        <strong>Google Gemini</strong> offers a completely free API tier with no
                        credit card required.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] p-3 space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Paid Tier (Optional Pay-As-You-Go)
                      </div>
                      <p className="text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                        For heavy GPT-4.1 / o4-mini usage, OpenAI offers pay-as-you-go prepaid API
                        credits (starting around $5) with optional monthly spending caps so you stay
                        in full control.
                      </p>
                    </div>
                  </div>

                  <ol className="space-y-3 text-xs sm:text-sm text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        1
                      </span>
                      <div>
                        <strong className="text-slate-950 dark:text-white">
                          Open the OpenAI API Platform:
                        </strong>{' '}
                        Visit{' '}
                        <code className="font-mono text-xs text-[#2E7BFF]">
                          platform.openai.com/api-keys
                        </code>{' '}
                        in a new tab. <em>(Note: The API Platform is separate from a ChatGPT Plus
                        subscription.)</em>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        2
                      </span>
                      <div>
                        <strong className="text-slate-950 dark:text-white">
                          Sign up for free or log in:
                        </strong>{' '}
                        Create a free account with email, Google, Microsoft, or Apple and complete
                        verification if requested.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        3
                      </span>
                      <div>
                        <strong className="text-slate-950 dark:text-white">
                          Check Free Credits or Optional Paid Billing:
                        </strong>{' '}
                        Open <strong>Settings → Billing</strong> to see if your account includes
                        free starter quota, or optionally add pay-as-you-go credits and set a hard
                        monthly budget cap.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        4
                      </span>
                      <div>
                        <strong className="text-slate-950 dark:text-white">
                          Click “+ Create new secret key”:
                        </strong>{' '}
                        Go to <strong>Dashboard → API keys</strong>, click{' '}
                        <strong>“+ Create new secret key”</strong>, name it{' '}
                        <code className="font-mono text-xs">ApexNova AI</code>, and click{' '}
                        <strong>“Create secret key”</strong>.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        5
                      </span>
                      <div>
                        <strong className="text-slate-950 dark:text-white">
                          Copy your key immediately:
                        </strong>{' '}
                        It starts with <code className="font-mono text-xs">sk-proj-...</code>.
                        OpenAI shows the full key only once, so click <strong>Copy</strong> right
                        away and keep it private.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        6
                      </span>
                      <div>
                        <strong className="text-slate-950 dark:text-white">
                          Paste into ApexNova AI:
                        </strong>{' '}
                        Click <strong>“I Have My Key — Enter Key”</strong> below, paste your key,
                        and click <strong>“Validate &amp; Use My OpenAI Key”</strong>.
                      </div>
                    </li>
                  </ol>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <a
                      href="https://platform.openai.com/api-keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>Open OpenAI API Keys</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowGuide(false)}
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-sm font-semibold text-slate-800 dark:text-[#EAF1FF] transition-colors"
                    >
                      I Have My Key — Enter Key
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed space-y-1.5">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-100">
                      Free to start &amp; paid tiers available
                    </div>
                    <p>
                      Signing up on OpenAI’s API platform is <strong>free</strong> (with optional
                      pay-as-you-go paid tiers for higher usage). You can also use{' '}
                      <strong>100 free daily Guest questions</strong> right here, or switch to{' '}
                      <strong>Google Gemini</strong> which has a completely free API tier with no
                      credit card needed.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowGuide(true)}
                      className="inline-flex items-center gap-1 font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline pt-0.5"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>How do I get an OpenAI API key? (Super-detailed step-by-step guide)</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                    To chat with OpenAI models, enter your own OpenAI API key (sent securely only
                    for your request and never logged on the server) — or use Guest Mode sharing
                    your daily <strong>5-question</strong> allowance.
                  </p>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="apexnova-openai-key-input"
                          className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white"
                        >
                          Your Personal OpenAI API Key
                        </label>
                        <a
                          href="https://platform.openai.com/api-keys"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2E7BFF] hover:underline"
                        >
                          <span>Get OpenAI key</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <div className="relative">
                        <input
                          id="apexnova-openai-key-input"
                          type={showKey ? 'text' : 'password'}
                          value={apiKeyInput}
                          onChange={(e) => {
                            setApiKeyInput(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                          }}
                          placeholder="sk-proj-..."
                          autoComplete="off"
                          spellCheck={false}
                          disabled={validating}
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] text-sm font-mono text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF] focus:ring-2 focus:ring-[#2E7BFF]/25"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((v) => !v)}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          aria-label={showKey ? 'Hide OpenAI key' : 'Show OpenAI key'}
                        >
                          {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0F172A] p-3 space-y-2">
                      <div className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                        <ShieldAlert className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>
                          Kept remembered across logout &amp; re-login ({USER_OPENAI_KEY_STORAGE_KEY})
                          and synced to your AES-256-GCM encrypted account vault when signed in. Uncheck
                          for session-only memory.
                        </span>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberOnDevice}
                          onChange={(e) => setRememberOnDevice(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-[#2C3E66] text-[#2E7BFF]"
                        />
                        <span className="text-xs text-slate-800 dark:text-[#DCE5F5]">
                          Always remember my OpenAI key across logout &amp; re-login
                        </span>
                      </label>
                    </div>

                    {errorMessage && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={validating || !apiKeyInput.trim()}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      {validating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Validating with OpenAI…</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Validate &amp; Use My OpenAI Key</span>
                        </>
                      )}
                    </button>
                  </form>

                  <div className="relative flex items-center">
                    <div className="flex-1 border-t border-slate-200 dark:border-[#1A2542]" />
                    <span className="px-2.5 text-[11px] font-medium text-slate-400 dark:text-[#6E80A3]">
                      Or try OpenAI in Guest Mode
                    </span>
                    <div className="flex-1 border-t border-slate-200 dark:border-[#1A2542]" />
                  </div>

                  <button
                    type="button"
                    disabled={!openaiGuestAvailable || guestRemaining <= 0}
                    onClick={handleUseGuest}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] hover:border-[#2E7BFF] disabled:opacity-50 text-slate-900 dark:text-[#EAF1FF] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                    <span>
                      {!openaiGuestAvailable
                        ? 'OpenAI Guest Mode Not Configured on Server'
                        : guestRemaining <= 0
                        ? '0 of 5 Guest Questions Left Today'
                        : `Continue with Guest Mode (${guestRemaining} of ${guestLimit} shared questions left)`}
                    </span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
