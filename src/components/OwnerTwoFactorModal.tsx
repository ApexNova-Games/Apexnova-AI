import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  QrCode,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  X,
} from 'lucide-react';
import {
  disableOwnerTwoFactorApi,
  enableOwnerTwoFactor,
  enableOwnerTwoFactorPinApi,
  fetchOwnerTwoFactorStatus,
  startOwnerTwoFactorSetup,
  verifyOwnerTwoFactor,
  type OwnerTwoFactorSetupPayload,
  type OwnerTwoFactorStatus,
} from '../lib/aiClient';
import { MOTION_MODAL_BACKDROP, MOTION_MODAL_PANEL } from './MotionPrimitives';

interface OwnerTwoFactorModalProps {
  open: boolean;
  mode: 'manage' | 'challenge';
  ownerEmail: string;
  getIdToken: () => Promise<string | null>;
  twoFactorToken: string | null;
  onVerified: (sessionToken: string, statusUpdate?: Partial<OwnerTwoFactorStatus>) => void;
  onStatusChanged: (status: OwnerTwoFactorStatus) => void;
  onSecurityLogout?: (reason: string) => void | Promise<void>;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const OwnerTwoFactorModal: React.FC<OwnerTwoFactorModalProps> = ({
  open,
  mode,
  ownerEmail,
  getIdToken,
  twoFactorToken,
  onVerified,
  onStatusChanged,
  onSecurityLogout,
  onClose,
  onNotify,
}) => {
  const [status, setStatus] = useState<OwnerTwoFactorStatus | null>(null);
  const [setupMethod, setSetupMethod] = useState<'pin' | 'totp'>('pin');
  const [setupData, setSetupData] = useState<OwnerTwoFactorSetupPayload | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [freshPinRecoveryCodes, setFreshPinRecoveryCodes] = useState<string[] | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [showDisable, setShowDisable] = useState(false);
  const [showQrHelp, setShowQrHelp] = useState(false);
  const [showHelpTooltip, setShowHelpTooltip] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Generate QR code 100% locally in the browser so the TOTP secret never leaves this device
  useEffect(() => {
    if (!setupData?.otpauthUri) {
      setQrDataUrl(null);
      return;
    }
    let active = true;
    void QRCode.toDataURL(setupData.otpauthUri, {
      width: 210,
      margin: 2,
      color: { dark: '#060913', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [setupData?.otpauthUri]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCodeInput('');
    setPinInput('');
    setPinConfirm('');
    setDisableCode('');
    setShowDisable(false);
    setShowQrHelp(false);
    setShowHelpTooltip(false);
    setFreshPinRecoveryCodes(null);
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const idToken = await getIdToken();
        if (!idToken) {
          setError('Sign in with your Founder account first to manage 2-Step Verification.');
          return;
        }
        const st = await fetchOwnerTwoFactorStatus(idToken, twoFactorToken);
        if (!cancelled) {
          setStatus(st);
          onStatusChanged(st);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load 2-Step status.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, twoFactorToken]);

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.replace(/\D/g, '');
    const confirmed = pinConfirm.replace(/\D/g, '');
    if (cleaned.length < 6 || cleaned.length > 8) {
      setError('Enter a secret 6 to 8 digit PIN (numbers only).');
      return;
    }
    if (cleaned !== confirmed) {
      setError('Your two PIN entries do not match. Please re-enter them.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Founder sign-in token expired. Please sign in again.');
      const res = await enableOwnerTwoFactorPinApi(idToken, cleaned);
      const nextStatus: OwnerTwoFactorStatus = {
        email: ownerEmail,
        enabled: true,
        method: 'pin',
        enabledAt: Date.now(),
        lastVerifiedAt: Date.now(),
        remainingRecoveryCodes: res.remainingRecoveryCodes,
        sessionVerified: true,
      };
      setStatus(nextStatus);
      setFreshPinRecoveryCodes(res.recoveryCodes);
      setPinInput('');
      setPinConfirm('');
      setSetupData(null);
      onStatusChanged(nextStatus);
      onVerified(res.sessionToken, nextStatus);
      onNotify?.('Founder 2-Step PIN Activated! Save your 8 backup codes below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not activate Founder 2-Step PIN.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBeginTotpSetup = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Founder sign-in token expired. Please sign in again.');
      const payload = await startOwnerTwoFactorSetup(idToken);
      setSetupData(payload);
      setCodeInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate authenticator setup key.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEnableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Founder sign-in token expired.');
      const res = await enableOwnerTwoFactor(idToken, codeInput.trim());
      const nextStatus: OwnerTwoFactorStatus = {
        email: ownerEmail,
        enabled: true,
        method: 'totp',
        enabledAt: Date.now(),
        lastVerifiedAt: Date.now(),
        remainingRecoveryCodes: res.remainingRecoveryCodes,
        sessionVerified: true,
      };
      setStatus(nextStatus);
      setSetupData(null);
      setCodeInput('');
      onStatusChanged(nextStatus);
      onVerified(res.sessionToken, nextStatus);
      onNotify?.('Founder Authenticator 2-Step Verification is now ACTIVE!');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification code did not match.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Founder sign-in token expired.');
      const res = await verifyOwnerTwoFactor(idToken, codeInput.trim());
      const nextStatus: OwnerTwoFactorStatus = {
        email: ownerEmail,
        enabled: true,
        method: status?.method || 'pin',
        enabledAt: status?.enabledAt ?? Date.now(),
        lastVerifiedAt: Date.now(),
        remainingRecoveryCodes: res.remainingRecoveryCodes,
        sessionVerified: true,
      };
      setStatus(nextStatus);
      setCodeInput('');
      onStatusChanged(nextStatus);
      onVerified(res.sessionToken, nextStatus);
      onNotify?.(
        res.usedRecoveryCode
          ? `Backup recovery code accepted (${res.remainingRecoveryCodes} left). Owner session verified.`
          : 'Founder 2-Step Verification confirmed! ApexNova Max 2 unlocked.'
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid verification code.';
      const isTransientNetwork = /failed to fetch|networkerror|network request failed|timed out|offline/i.test(msg);
      setCodeInput('');
      if (!isTransientNetwork && onSecurityLogout) {
        setError('Incorrect 2-Step Verification code. Signing out automatically to protect your account…');
        await onSecurityLogout(
          'Incorrect 2-Step Verification code entered. Signed out automatically to protect your Owner account.'
        );
        return;
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disableCode.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Founder sign-in token expired.');
      await disableOwnerTwoFactorApi(idToken, disableCode.trim());
      const nextStatus: OwnerTwoFactorStatus = {
        email: ownerEmail,
        enabled: false,
        method: 'pin',
        enabledAt: null,
        lastVerifiedAt: null,
        remainingRecoveryCodes: 0,
        sessionVerified: true,
      };
      setStatus(nextStatus);
      setShowDisable(false);
      setDisableCode('');
      setFreshPinRecoveryCodes(null);
      onStatusChanged(nextStatus);
      onNotify?.('Owner 2-Step Verification disabled.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not disable 2-Step Verification.';
      const isTransientNetwork = /failed to fetch|networkerror|network request failed|timed out|offline/i.test(msg);
      setDisableCode('');
      if (!isTransientNetwork && onSecurityLogout) {
        setError('Incorrect 2-Step Verification code. Signing out automatically to protect your account…');
        await onSecurityLogout(
          'Incorrect 2-Step Verification code entered while modifying 2FA. Signed out automatically for security.'
        );
        return;
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const downloadRecoveryList = (codes: string[]) => {
    const text = [
      'APEXNOVA AI — FOUNDER ACCOUNT 2-STEP VERIFICATION BACKUP CODES',
      `Account: ${ownerEmail}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      'Store these single-use backup codes somewhere safe. Each code can be used once if you ever forget your Founder PIN or lose your authenticator app:',
      '',
      ...codes.map((c, idx) => `${idx + 1}. ${c}`),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apexnova-owner-2fa-backup-codes.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const downloadQrPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'apexnova-2fa-qr.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify?.('QR code image saved. Open it in Google Lens or iOS Photos (Live Text) to add without a second screen.');
  };

  const isChallengeView =
    mode === 'challenge' ||
    !status ||
    (status.enabled && !status.sessionVerified);
  const isPinActive = (status?.method ?? 'pin') === 'pin';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          {...MOTION_MODAL_BACKDROP}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Founder 2-Step Verification"
        >
          <motion.div
            {...MOTION_MODAL_PANEL}
            className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1122] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
          >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 dark:border-[#182340]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              {status?.enabled ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Shield className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                {isChallengeView ? 'Founder 2-Step Verification' : 'Owner Security & 2-Step Verification'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {ownerEmail} · Protects ApexNova Max 2 &amp; Admin Controls
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowQrHelp((v) => !v)}
                onMouseEnter={() => setShowHelpTooltip(true)}
                onMouseLeave={() => setShowHelpTooltip(false)}
                onFocus={() => setShowHelpTooltip(true)}
                onBlur={() => setShowHelpTooltip(false)}
                aria-expanded={showQrHelp}
                aria-describedby="qr-help-tooltip"
                aria-label="QR code and scanner help"
                className={`min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl transition-colors ${
                  showQrHelp
                    ? 'bg-[#2E7BFF]/15 text-[#2E7BFF]'
                    : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A]'
                }`}
              >
                <HelpCircle className="w-5 h-5" />
              </button>
              {showHelpTooltip && !showQrHelp && (
                <div
                  id="qr-help-tooltip"
                  role="tooltip"
                  className="pointer-events-none absolute right-0 top-full mt-1.5 z-20 w-56 rounded-xl border border-slate-200 dark:border-[#243459] bg-slate-900 dark:bg-[#0D162C] text-white px-3 py-2 text-[11px] leading-snug shadow-lg"
                >
                  Can&apos;t scan a QR code? Click for manual setup key, image-import, and PIN fallback steps.
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A] shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Expandable QR Code & No-Scanner Help Modal Section */}
          {showQrHelp && (
            <section
              aria-label="QR code help when scanner is inaccessible"
              className="rounded-xl border border-[#2E7BFF]/30 bg-slate-50 dark:bg-[#0D152B] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <HelpCircle className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                  <span>Can&apos;t Scan the QR Code? 3 Working Alternatives</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrHelp(false)}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white px-2 py-1 rounded-lg"
                >
                  Hide
                </button>
              </div>

              <div className="space-y-2.5 text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    1. Manual Setup Key (Same Phone or Camera Unavailable)
                  </p>
                  <p>
                    Tap <strong>Copy Key</strong> in the Authenticator App tab. Open <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong>, <strong>Authy</strong>, or <strong>Apple Passwords</strong>, tap <strong>+ → Enter a setup key</strong>, name it <strong>APEXNOVA AI</strong>, paste the key, keep <strong>Time-based (TOTP)</strong> selected, and save.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/80 dark:border-[#1B2745] space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    2. Import Saved QR Image (No Second Device)
                  </p>
                  <p>
                    Tap <strong>Save QR PNG</strong> under the QR code. Open the saved photo in <strong>iOS Photos (Live Text)</strong> or <strong>Android Google Lens</strong>, then long-press the QR code to launch your authenticator app directly.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/80 dark:border-[#1B2745] space-y-1.5">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    3. Skip Authenticator Apps Entirely (Secret 6–8 Digit PIN)
                  </p>
                  <p>
                    No camera or authenticator app installed? Use our built-in <strong>Secret 6-Digit PIN</strong> instead — or enter any saved <code className="font-mono text-[11px]">ANX-XXXX-XXXX</code> backup recovery code during sign-in.
                  </p>
                  {!isChallengeView && !status?.enabled && setupMethod !== 'pin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSetupMethod('pin');
                        setSetupData(null);
                        setShowQrHelp(false);
                        setError(null);
                      }}
                      className="mt-1 min-h-[36px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Switch to Secret 6-Digit PIN</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-10 flex flex-col items-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <Loader2 className="w-6 h-6 animate-spin text-[#2E7BFF]" />
              <span>Checking Founder 2-Step Verification status…</span>
            </div>
          ) : isChallengeView ? (
            <form onSubmit={handleVerifyChallenge} className="space-y-4">
              <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#1D64E8] dark:text-[#7EB0FF]">
                  <Lock className="w-4 h-4" />
                  <span>
                    Step 2 of 2: {isPinActive ? 'Enter Your Founder Security PIN' : 'Enter 6-Digit Authenticator Code'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                  {isPinActive
                    ? 'Enter your private 6–8 digit Founder Security PIN (or one of your ANX-XXXX-XXXX backup recovery codes) to unlock ApexNova Max 2.'
                    : 'Open your Authenticator app and enter the live 6-digit code for APEXNOVA AI (or enter one of your ANX-XXXX-XXXX backup recovery codes).'}
                </p>
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 pt-1">
                  Auto-logout protection active: entering an incorrect verification code immediately signs your account out.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  {isPinActive ? 'Founder Security PIN or Backup Code' : '6-Digit Code or Backup Recovery Code'}
                </label>
                <div className="relative">
                  <input
                    type={isPinActive && !showPin ? 'password' : 'text'}
                    autoFocus
                    inputMode={isPinActive ? 'numeric' : 'text'}
                    autoComplete="one-time-code"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder={isPinActive ? '•••••• or ANX-XXXX-XXXX' : '123456 or ANX-XXXX-XXXX'}
                    className="w-full h-12 px-4 pr-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0D152B] text-center font-mono text-lg tracking-[0.2em] focus:outline-none focus:border-[#2E7BFF]"
                  />
                  {isPinActive && (
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !codeInput.trim()}
                className="w-full min-h-[46px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>Verify &amp; Unlock ApexNova Max 2</span>
              </button>
            </form>
          ) : freshPinRecoveryCodes ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    Founder 2-Step PIN is Active!
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A5B4CF]">
                    No Authenticator app or QR code needed — your PIN is hashed securely on the server and unlocks <strong>ApexNova Max 2</strong> on any phone or computer.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Save Your 8 One-Time Backup Codes</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(freshPinRecoveryCodes.join('\n'));
                        setCopiedCodes(true);
                        window.setTimeout(() => setCopiedCodes(false), 1800);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#0D152B] border border-amber-500/30 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      {copiedCodes ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCodes ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadRecoveryList(freshPinRecoveryCodes)}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save .txt</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {freshPinRecoveryCodes.map((rc) => (
                    <div
                      key={rc}
                      className="rounded-lg bg-white/85 dark:bg-[#0A1122] border border-slate-200 dark:border-[#1E2B4A] px-2.5 py-1.5 font-mono text-xs text-center font-semibold"
                    >
                      {rc}
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold"
              >
                Done — Start Using ApexNova Max 2
              </button>
            </div>
          ) : status?.enabled && !setupData ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    Owner 2-Step Verification is Active &amp; Verified
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                    Active method:{' '}
                    <strong>
                      {isPinActive ? 'Secret Founder Security PIN (Phone Friendly)' : 'Authenticator App (TOTP)'}
                    </strong>
                    . Protects your Founder account and exclusive <strong>ApexNova Max 2</strong> model.
                  </p>
                  <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] pt-1">
                    Remaining backup recovery codes: <strong>{status.remainingRecoveryCodes} / 8</strong>
                  </div>
                </div>
              </div>

              {!showDisable ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStatus((prev) => (prev ? { ...prev, enabled: false } : prev));
                      setSetupMethod('pin');
                    }}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold hover:border-[#2E7BFF]"
                  >
                    Change PIN / Switch Method
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDisable(true)}
                    className="min-h-[42px] px-4 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    <span>Turn Off 2-Step</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleDisable}
                  className="rounded-xl border border-red-500/30 bg-red-500/8 p-3.5 space-y-3"
                >
                  <div className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Enter your current {isPinActive ? 'Founder Security PIN' : '6-digit authenticator code'} (or backup code) to disable 2-Step Verification:
                  </div>
                  <input
                    type={isPinActive ? 'password' : 'text'}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                    placeholder={isPinActive ? '••••••' : '123456'}
                    className="w-full h-11 px-3 rounded-xl border border-red-500/30 bg-white dark:bg-[#0D152B] text-center font-mono text-base tracking-[0.2em]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDisable(false)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || !disableCode.trim()}
                      className="flex-1 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      {submitting ? 'Disabling…' : 'Confirm Disable'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Method Switcher: Phone-Friendly PIN vs Authenticator App */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0F1830] border border-slate-200 dark:border-[#1E2B4A]">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMethod('pin');
                    setSetupData(null);
                    setError(null);
                  }}
                  className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    setupMethod === 'pin'
                      ? 'bg-[#2E7BFF] text-white shadow-sm'
                      : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Secret 6-Digit PIN</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupMethod('totp');
                    setError(null);
                  }}
                  className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    setupMethod === 'totp'
                      ? 'bg-[#2E7BFF] text-white shadow-sm'
                      : 'text-slate-600 dark:text-[#9AA9C6] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Authenticator App</span>
                </button>
              </div>

              {setupMethod === 'pin' ? (
                <form onSubmit={handleEnablePin} className="space-y-3.5">
                  <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#1D64E8] dark:text-[#7EB0FF]">
                      <Smartphone className="w-4 h-4" />
                      <span>Easiest on Phone — No Authenticator App or QR Scan Needed!</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      Create your own private <strong>6 to 8 digit Founder Security PIN</strong> below. After signing in with Google (Step 1), APEXNOVA will ask for this secret PIN (Step 2) before unlocking <strong>ApexNova Max 2</strong>.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Choose Your Secret 6–8 Digit Founder PIN
                      </label>
                      <div className="relative">
                        <input
                          type={showPin ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={8}
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                          placeholder="Enter 6–8 digits"
                          className="w-full h-11 px-4 pr-11 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0D152B] text-center font-mono text-lg tracking-[0.25em] focus:outline-none focus:border-[#2E7BFF]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                        >
                          {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Confirm Your Founder PIN
                      </label>
                      <input
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={8}
                        value={pinConfirm}
                        onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        placeholder="Re-enter PIN to confirm"
                        className="w-full h-11 px-4 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0D152B] text-center font-mono text-lg tracking-[0.25em] focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || pinInput.length < 6 || pinConfirm.length < 6}
                    className="w-full min-h-[46px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>Activate 2-Step PIN Protection</span>
                  </button>
                </form>
              ) : !setupData ? (
                <div className="space-y-3.5">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Authenticator App (Google Authenticator / Apple Passwords / Authy)
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowQrHelp((v) => !v)}
                        className="shrink-0 text-[11px] font-semibold text-[#2E7BFF] hover:underline inline-flex items-center gap-1"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>Can&apos;t scan?</span>
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                      On a computer, scan the QR code with your phone. If your camera scanner is unavailable or you are on one phone, tap <strong>Copy Key</strong> and paste it inside your authenticator app under <strong>+ → Enter a setup key</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleBeginTotpSetup()}
                    disabled={submitting}
                    className="w-full min-h-[46px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
                    <span>Generate Authenticator Key &amp; QR Code</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] p-3.5 flex flex-col sm:flex-row items-center gap-4">
                    {qrDataUrl && (
                      <div className="flex flex-col items-center gap-1.5 shrink-0">
                        <div className="p-2 rounded-xl bg-white border border-slate-200 shadow-sm">
                          <img
                            src={qrDataUrl}
                            alt="Scan from another device with Google Authenticator"
                            className="w-36 h-36 block"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={downloadQrPng}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0A1122] hover:border-[#2E7BFF] text-[11px] font-semibold inline-flex items-center gap-1 text-slate-700 dark:text-[#C5D2E8]"
                          title="Save QR image to open in Google Lens or iOS Photos Live Text"
                        >
                          <Download className="w-3 h-3" />
                          <span>Save QR PNG</span>
                        </button>
                      </div>
                    )}
                    <div className="flex-1 min-w-0 w-full space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-[#A5B4CF]">
                          <strong>No scanner or same phone?</strong> Copy the manual setup key below and paste it under <strong>+ → Enter a setup key</strong>.
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowQrHelp((v) => !v)}
                          aria-expanded={showQrHelp}
                          className="shrink-0 text-[11px] font-semibold text-[#2E7BFF] hover:underline inline-flex items-center gap-0.5"
                        >
                          <span>Help</span>
                          <ChevronDown className={`w-3 h-3 transition-transform ${showQrHelp ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#243459] bg-white dark:bg-[#0A1122] px-2.5 py-2">
                        <code className="text-xs font-mono font-bold text-slate-900 dark:text-white break-all">
                          {setupData.formattedSecret}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(setupData.secret);
                            setCopiedSecret(true);
                            window.setTimeout(() => setCopiedSecret(false), 1800);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-[#243459] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 hover:border-[#2E7BFF]"
                        >
                          {copiedSecret ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedSecret ? 'Copied' : 'Copy Key'}</span>
                        </button>
                      </div>
                      <a
                        href={setupData.otpauthUri}
                        className="w-full min-h-[36px] px-3 rounded-lg border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Try Opening Authenticator App</span>
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    </div>
                  </div>

                  {/* Single-use Backup Recovery Codes */}
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Save Your 8 Backup Codes</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadRecoveryList(setupData.recoveryCodes)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save .txt</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {setupData.recoveryCodes.map((rc) => (
                        <div
                          key={rc}
                          className="rounded-lg bg-white/85 dark:bg-[#0A1122] border border-slate-200 dark:border-[#1E2B4A] px-2 py-1 font-mono text-xs text-center font-semibold"
                        >
                          {rc}
                        </div>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleConfirmEnableTotp} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">
                        Enter the 6-digit code shown inside your Authenticator app
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value)}
                        placeholder="000000"
                        className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50 dark:bg-[#0D152B] text-center font-mono text-xl tracking-[0.3em] focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSetupData(null)}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || codeInput.replace(/\D/g, '').length !== 6}
                        className="flex-1 min-h-[44px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                      >
                        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                        <span>Activate Authenticator 2FA</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
