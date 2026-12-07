import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copyright,
  ExternalLink,
  HelpCircle,
  LogIn,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { TERMS_VERSION } from '../types/apex';
import { formatFirebaseAuthError } from '../lib/firebase';
import { getPrivacyPolicyUrl, getTermsOfServiceUrl } from '../lib/playStoreCompliance';
import { ApexLogo } from './ApexLogo';

interface AuthTermsModalProps {
  open: boolean;
  mode: 'signin' | 'terms';
  onClose: () => void;
  user: User | null;
  termsAccepted: boolean;
  termsAcceptedAt?: number;
  authLoading: boolean;
  onAgreeAndSignIn: () => Promise<void>;
  onAgreeAsGuest: () => Promise<void>;
  onOpenFullTerms?: () => void;
  onOpenDeleteMyData?: () => void;
}

export const AuthTermsModal: React.FC<AuthTermsModalProps> = ({
  open,
  mode,
  onClose,
  user,
  termsAccepted,
  termsAcceptedAt,
  authLoading,
  onAgreeAndSignIn,
  onAgreeAsGuest,
  onOpenFullTerms,
  onOpenDeleteMyData,
}) => {
  const [checked, setChecked] = useState(termsAccepted);
  const [busy, setBusy] = useState(false);
  const [highlightCheckbox, setHighlightCheckbox] = useState(false);
  const [showQrAuthHelp, setShowQrAuthHelp] = useState(false);
  const [errorState, setErrorState] = useState<{ message: string; suggestNewTab?: boolean } | null>(null);

  // Sync checkbox and clear stale errors whenever modal opens or terms status changes
  useEffect(() => {
    if (open) {
      setChecked(termsAccepted);
      setErrorState(null);
      setHighlightCheckbox(false);
      setShowQrAuthHelp(false);
    }
  }, [open, termsAccepted]);

  if (!open) return null;

  const isAgreed = termsAccepted || checked;
  const fullTabUrl = typeof window !== 'undefined' ? window.location.href : '/';

  const handleGoogleContinue = async () => {
    if (!isAgreed) {
      setHighlightCheckbox(true);
      setErrorState({
        message: 'Tick the agreement checkbox right above to accept the Terms & Conditions before signing in.',
      });
      return;
    }
    setHighlightCheckbox(false);
    setErrorState(null);
    setBusy(true);
    try {
      await onAgreeAndSignIn();
    } catch (err) {
      setErrorState(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGuestContinue = async () => {
    setChecked(true);
    setHighlightCheckbox(false);
    setErrorState(null);
    setBusy(true);
    try {
      await onAgreeAsGuest();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-[#18223C] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <ApexLogo size={32} />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold font-display text-slate-950 dark:text-white truncate">
                {mode === 'signin' ? 'Sign In & Terms of Use' : 'Terms, Privacy & Copyright'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                ApexNova AI · Legal Agreement v{TERMS_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Terms & Conditions Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-3 text-xs sm:text-[13px] text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
          {mode === 'signin' && !user && (
            <div className="rounded-xl border border-[#2E7BFF]/25 bg-[#2E7BFF]/[0.06] dark:bg-[#0E1833] p-3 text-slate-800 dark:text-[#E2EAF7]">
              Continue with <strong>ApexNova AI</strong> to sync your conversations, Calm Planner schedule, long-term memory, saved prompts, XP rank, and Shop passes securely across all your devices.
            </div>
          )}

          {/* Authenticator QR Code Help Guide (when camera/scanner is unavailable) */}
          {mode === 'signin' && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1B2642] bg-slate-50/70 dark:bg-[#0D1426] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowQrAuthHelp((v) => !v)}
                aria-expanded={showQrAuthHelp}
                title="View instructions for using authenticator QR codes without a camera scanner"
                className="w-full min-h-[42px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-[#E2EAF7] hover:bg-slate-100/80 dark:hover:bg-[#121D36] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                  <span>Using 2-Step Verification without a QR scanner?</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                    showQrAuthHelp ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {showQrAuthHelp && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-200 dark:border-[#1B2642] space-y-2 text-xs text-slate-600 dark:text-[#A5B4CF]">
                  <p>
                    If your phone camera is unavailable or you are setting up 2-Step Verification on the same device:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>
                      <strong className="text-slate-900 dark:text-white">Manual Setup Key:</strong> Tap <strong>Copy Key</strong> in 2-Step Setup, open Google Authenticator, Authy, Microsoft Authenticator, or Apple Passwords, choose <strong>+ → Enter a setup key</strong>, paste the key, and keep <strong>Time-based</strong> selected.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Save QR Image:</strong> Download the QR PNG and open it with <strong>iOS Photos (Live Text)</strong> or <strong>Android Google Lens</strong> to tap the link directly without a second screen.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">No Authenticator App:</strong> Choose the <strong>Secret 6-Digit PIN</strong> tab in 2-Step Setup to secure your account directly on any phone or computer.
                    </li>
                  </ol>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 rounded-xl border border-slate-200 dark:border-[#1B2642] bg-slate-50/70 dark:bg-[#0D1426] p-3.5 max-h-[210px] sm:max-h-[240px] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                ApexNova AI — Terms of Service Summary
              </h3>
              {onOpenFullTerms && (
                <button
                  type="button"
                  onClick={onOpenFullTerms}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline whitespace-nowrap shrink-0"
                >
                  <span>Read Full Terms</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            <div>
              <p className="font-semibold text-slate-900 dark:text-white">1. Eligibility (13+), @Usernames &amp; Account Security</p>
              <p className="mt-0.5">
                ApexNova AI is designed for users aged 13 and older across Web, Android (ai.apexnova.app), iOS, Desktop, Microsoft Teams, and itch.io. By using the service you agree to our full Terms of Service (/terms) and Privacy Policy (/privacy). Unique @usernames are personal, official handles like @apexnovacreator are reserved, and failed 2-Step Verification on protected owner accounts automatically signs out the session.
              </p>
            </div>

            <div>
              <p className="font-semibold text-slate-900 dark:text-white">2. AI Modes, Guest Quota, Offline Edge AI &amp; BYOK</p>
              <p className="mt-0.5">
                Use Offline Edge AI locally without internet, Guest Mode (up to 5 questions/UTC day via a signed HttpOnly cookie), or optional Google Sign-In. If you supply a personal Gemini or OpenAI API key (BYOK), it is sent over HTTPS through our backend proxy per request; enabling &ldquo;Remember on device&rdquo; while signed in also stores it in an AES-256-GCM encrypted server vault until removed. AI replies may contain errors—verify medical, legal, or financial decisions and use the 1-tap Report/Flag control on unsafe outputs.
              </p>
            </div>

            <div>
              <p className="font-semibold text-slate-900 dark:text-white">3. ApexNova Studio Safety &amp; 8-Strike Permanent Ban</p>
              <p className="mt-0.5">
                Creators may publish lawful videos, games, images, audio, documents, code, and prompts (up to 150 MB per upload). Nudity, NSFW/explicit content, CSAM, violence/gore, self-harm, hate speech, harassment, and malicious scripts are strictly prohibited; reaching 8 safety flags results in an immediate, permanent ban from ApexNova Studio.
              </p>
            </div>

            <div>
              <p className="font-semibold text-slate-900 dark:text-white">4. Multiplayer, Calls, Push Alerts &amp; Google Maps</p>
              <p className="mt-0.5">
                Multiplayer Servers, DMs, WebRTC voice/video calls (never for emergency calling), and opt-in Web Push alerts require respectful conduct. Inline live Google Maps and Places cards are governed by Google Maps Platform Terms and may not be scraped or cached without permission.
              </p>
            </div>

            <div>
              <p className="font-semibold text-slate-900 dark:text-white">5. Purchases, Android Play Billing, AdMob, UPI &amp; Web3</p>
              <p className="mt-0.5">
                On Android, digital subscriptions and in-app purchases are processed through Google Play Billing (managed/canceled in Google Play), and free-tier users see Google AdMob ads with UMP consent (paid plans and owner accounts are ad-free). On Web (no third-party ad SDKs), optional plans up to Sovereign Max (₹5,999/mo in India) support verified direct UPI (with UTR anti-replay checks) and irreversible self-custody Web3 transfers.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#1C2742]">
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Copyright className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>6. Intellectual Property, Privacy &amp; Data Deletion</span>
              </p>
              <p className="mt-0.5">
                © 2026 APEXNOVA / ApexNova AI. You retain ownership of your prompts, exported websites/games, and Studio uploads. Use Settings &gt; Delete My Data to instantly wipe local device data and sign out, Trust Centre to delete synced Firestore workspace items, or email apexnovagames.offic@gmail.com (/delete-account) for full Firebase Auth and server-side deletion.
              </p>
            </div>
          </div>
        </div>

        {/* Always-Visible Sticky Consent, Error & Action Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#18223C] bg-slate-50/85 dark:bg-[#090F1E] space-y-3 shrink-0">
          {/* Agreement Checkbox (always visible without scrolling) */}
          {termsAccepted ? (
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                You accepted ApexNova AI Terms & Conditions (v{TERMS_VERSION})
                {termsAcceptedAt ? ` on ${new Date(termsAcceptedAt).toLocaleDateString()}` : ''}.
              </span>
            </div>
          ) : (
            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer select-none transition-colors ${
                highlightCheckbox
                  ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/30'
                  : 'border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1528] hover:border-[#2E7BFF]/60'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  setChecked(e.target.checked);
                  if (e.target.checked) {
                    setHighlightCheckbox(false);
                    setErrorState(null);
                  }
                }}
                className="mt-0.5 w-4 h-4 rounded accent-[#2E7BFF] shrink-0"
              />
              <span className="text-xs sm:text-[13px] text-slate-800 dark:text-[#E2EAF7] leading-snug">
                I have read and agree to the <strong>ApexNova AI Terms & Conditions</strong>, Privacy Policy, and Copyright terms.
              </span>
            </label>
          )}

          {/* Always-Visible Error & Full-Tab Sign-In Recovery */}
          {errorState && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorState.message}</span>
              </div>
              {errorState.suggestNewTab && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href={fullTabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Full Tab to Sign In</span>
                  </a>
                  <span className="text-[11px] text-slate-600 dark:text-[#9BB0D4]">
                    Google login works best outside embedded preview frames.
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5 pt-0.5">
            {!user ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || authLoading}
                  onClick={handleGuestContinue}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-white text-sm sm:text-base font-bold transition-all shadow-md"
                >
                  Continue as Guest
                </button>

                <button
                  type="button"
                  disabled={busy || authLoading}
                  onClick={handleGoogleContinue}
                  className="w-full min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0D1426] hover:border-[#2E7BFF] disabled:opacity-60 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{busy || authLoading ? 'Signing in...' : 'Log In with ApexNova AI'}</span>
                </button>

                <p className="text-center text-xs text-slate-500 dark:text-[#8E9FBE] leading-relaxed">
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
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={termsAccepted ? onClose : handleGuestContinue}
                  className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{termsAccepted ? 'Close' : 'Accept Terms'}</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#7E90B0] pt-1 border-t border-slate-200/70 dark:border-[#18223C]">
              <span>© 2026 ApexNova AI · Users 13+</span>
              {onOpenDeleteMyData && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDeleteMyData();
                  }}
                  className="text-red-600 dark:text-red-400 hover:underline font-medium"
                >
                  Delete My Data
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
