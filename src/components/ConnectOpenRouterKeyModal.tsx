import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { APEX_EASE } from './MotionPrimitives';
import {
  USER_OPENROUTER_KEY_STORAGE_KEY,
  persistOpenRouterGuestChoice,
  savePersonalOpenRouterKey,
  validatePersonalOpenRouterApiKey,
} from '../lib/byokOpenRouterClient';
import type { GuestQuotaInfo } from '../lib/aiClient';

interface ConnectOpenRouterKeyModalProps {
  open: boolean;
  modelLabel: string;
  guestQuota: GuestQuotaInfo | null;
  hasExistingKey: boolean;
  maskedExistingKey?: string;
  onClose: () => void;
  onKeyConnected: (info: { rawKey: string; storedInBrowser: boolean; maskedPreview: string }) => void;
  onKeyDisconnected?: () => void;
  onContinueWithGuest: () => void;
}

export const ConnectOpenRouterKeyModal: React.FC<ConnectOpenRouterKeyModalProps> = ({
  open,
  modelLabel,
  guestQuota,
  hasExistingKey,
  maskedExistingKey,
  onClose,
  onKeyConnected,
  onKeyDisconnected,
  onContinueWithGuest,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [validating, setValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const orQuota = guestQuota?.providerQuotas?.openrouter;
  const guestRemaining = orQuota ? orQuota.remaining : guestQuota?.remaining ?? 5;
  const guestLimit = orQuota ? orQuota.limit : guestQuota?.limit ?? 5;
  const openrouterGuestAvailable =
    guestQuota?.openrouterGuestConfigured !== false && !guestQuota?.unavailable;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validating || !apiKeyInput.trim()) return;
    setErrorMessage(null);
    setValidating(true);
    try {
      const cleaned = apiKeyInput.trim();
      const result = await validatePersonalOpenRouterApiKey(cleaned);
      if (!result.valid) {
        setErrorMessage(
          result.message ||
            'OpenRouter rejected this API key. Check your key at openrouter.ai/keys and try again.'
        );
        return;
      }
      const saved = savePersonalOpenRouterKey(cleaned, rememberOnDevice);
      setApiKeyInput('');
      onKeyConnected({ rawKey: cleaned, ...saved });
    } finally {
      setValidating(false);
    }
  };

  const handleUseGuest = () => {
    persistOpenRouterGuestChoice();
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
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-openrouter-heading"
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-3.5 border-b border-slate-200/80 dark:border-[#1A2542] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE] truncate">
                    OpenRouter Primary Engine · {modelLabel}
                  </div>
                  <h2
                    id="connect-openrouter-heading"
                    className="text-base font-bold font-display text-slate-950 dark:text-white leading-snug"
                  >
                    Connect OpenRouter API Key (BYOK)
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

            <div className="p-5 space-y-4 overflow-y-auto">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                Unlock 200+ models across Anthropic, OpenAI, Google, DeepSeek, and Meta with your own
                OpenRouter key — or use ApexNova’s built-in OpenRouter Guest Mode with zero setup.
              </p>

              {hasExistingKey && maskedExistingKey && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Personal OpenRouter Key Connected
                    </div>
                    <div className="text-[11px] font-mono text-emerald-800/80 dark:text-emerald-200/80 truncate">
                      {maskedExistingKey}
                    </div>
                  </div>
                  {onKeyDisconnected && (
                    <button
                      type="button"
                      onClick={onKeyDisconnected}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-500/10 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="apexnova-openrouter-key-input"
                      className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      Your OpenRouter API Key
                    </label>
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2E7BFF] hover:underline"
                    >
                      <span>Get free / paid key</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="relative">
                    <input
                      id="apexnova-openrouter-key-input"
                      type={showKey ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => {
                        setApiKeyInput(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="sk-or-v1-..."
                      autoComplete="off"
                      spellCheck={false}
                      disabled={validating}
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] text-sm font-mono text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF] focus:ring-2 focus:ring-[#2E7BFF]/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label={showKey ? 'Hide OpenRouter key' : 'Show OpenRouter key'}
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0F172A] p-3 space-y-2">
                  <div className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                    <ShieldCheck className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                    <span>
                      Used strictly for your own requests and never mixed with platform or owner keys.
                      Saved on this device ({USER_OPENROUTER_KEY_STORAGE_KEY}) and encrypted in your
                      account vault when signed in.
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
                      Remember my OpenRouter key across sessions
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
                      <span>Validating with OpenRouter…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Validate &amp; Connect OpenRouter Key</span>
                    </>
                  )}
                </button>
              </form>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-slate-200 dark:border-[#1A2542]" />
                <span className="px-2.5 text-[11px] font-medium text-slate-400 dark:text-[#6E80A3]">
                  Or continue without a key
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-[#1A2542]" />
              </div>

              <button
                type="button"
                disabled={!openrouterGuestAvailable || guestRemaining <= 0}
                onClick={handleUseGuest}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0F172A] hover:border-[#2E7BFF] disabled:opacity-50 text-slate-900 dark:text-[#EAF1FF] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                <span>
                  {!openrouterGuestAvailable
                    ? 'OpenRouter Guest Mode Unavailable'
                    : guestRemaining <= 0
                    ? 'OpenRouter Daily Guest Limit Reached'
                    : `Use OpenRouter Guest Mode (${guestRemaining} of ${guestLimit} left today)`}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
