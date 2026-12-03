import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Globe2,
  MessageSquarePlus,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/apex';
import {
  REGION_LIST,
  REGION_PROFILES,
  calculateAgeFromBirthday,
  convertUsdCentsToRegion,
  detectDefaultRegion,
  formatRegionalMoney,
  type RegionCode,
} from '../lib/regionalPricing';
import {
  clearLocalAnalytics,
  getLocalAnalyticsSnapshot,
  setLocalAnalyticsEnabled,
  type LocalAnalyticsSnapshot,
} from '../lib/localAnalytics';
import { nativeShareText, triggerAndroidHaptic } from '../lib/androidBackBridge';

interface UserProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  defaultDisplayName?: string;
  onSave: (profile: UserProfile) => void;
  /** When shown immediately after sign-in, offer a subtle "Skip for now" option */
  isOnboarding?: boolean;
  onOpenFeedback?: () => void;
  onOpenPlayStoreCenter?: () => void;
  onNotify?: (msg: string) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  open,
  onClose,
  profile,
  defaultDisplayName,
  onSave,
  isOnboarding = false,
  onOpenFeedback,
  onOpenPlayStoreCenter,
  onNotify,
}) => {
  const [preferredName, setPreferredName] = useState(
    profile?.preferredName || defaultDisplayName?.split(' ')[0] || ''
  );
  const [birthDate, setBirthDate] = useState(profile?.birthDate || '');
  const [manualAge, setManualAge] = useState(profile?.age ? String(profile.age) : '');
  const [regionCode, setRegionCode] = useState<RegionCode>(
    profile?.regionCode || detectDefaultRegion()
  );
  const [error, setError] = useState<string | null>(null);
  const [analyticsSnap, setAnalyticsSnap] = useState<LocalAnalyticsSnapshot>(() =>
    getLocalAnalyticsSnapshot()
  );
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPreferredName(profile?.preferredName || defaultDisplayName?.split(' ')[0] || '');
    setBirthDate(profile?.birthDate || '');
    setManualAge(profile?.age ? String(profile.age) : '');
    setRegionCode(profile?.regionCode || detectDefaultRegion());
    setError(null);
    setAnalyticsSnap(getLocalAnalyticsSnapshot());
    setCopiedInvite(false);
  }, [open, profile, defaultDisplayName]);

  const computedAge = useMemo(() => {
    const fromBday = calculateAgeFromBirthday(birthDate);
    if (fromBday !== null) return fromBday;
    const parsed = parseInt(manualAge, 10);
    if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 120) return parsed;
    return null;
  }, [birthDate, manualAge]);

  const selectedRegion = REGION_PROFILES[regionCode] ?? REGION_PROFILES.US;
  const starterSamplePrice = formatRegionalMoney(
    convertUsdCentsToRegion(700, regionCode),
    regionCode
  );
  const proSamplePrice = formatRegionalMoney(
    convertUsdCentsToRegion(2900, regionCode),
    regionCode
  );

  const inviteUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?ref=${encodeURIComponent(analyticsSnap.referralCode)}`;
  }, [analyticsSnap.referralCode]);

  if (!open) return null;

  const handleCopyInvite = async () => {
    triggerAndroidHaptic();
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      onNotify?.('Personal invite link copied.');
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      onNotify?.('Unable to copy automatically.');
    }
  };

  const handleShareInvite = async () => {
    triggerAndroidHaptic();
    const res = await nativeShareText({
      title: 'APEXNOVA AI — Intelligence Beyond Limits',
      text: 'Explore APEXNOVA AI for verified research, interactive game building, coding, and voice workflows:',
      url: inviteUrl,
    });
    if (res === 'copied') {
      setCopiedInvite(true);
      onNotify?.('Invite link copied to clipboard.');
      window.setTimeout(() => setCopiedInvite(false), 1800);
    }
  };

  const handleToggleLocalAnalytics = () => {
    triggerAndroidHaptic();
    const updated = setLocalAnalyticsEnabled(!analyticsSnap.enabled);
    setAnalyticsSnap(updated);
    onNotify?.(
      updated.enabled
        ? 'On-device Discover personalization enabled.'
        : 'On-device Discover personalization paused.'
    );
  };

  const handleClearLocalAnalytics = () => {
    triggerAndroidHaptic();
    const cleared = clearLocalAnalytics();
    setAnalyticsSnap(cleared);
    onNotify?.('On-device personalization history cleared.');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = preferredName.trim().slice(0, 48);
    if (!cleanName) {
      setError('Please tell us what to call you.');
      return;
    }
    if (birthDate && calculateAgeFromBirthday(birthDate) === null) {
      setError('Please enter a valid birthday.');
      return;
    }
    if (manualAge && (Number(manualAge) < 5 || Number(manualAge) > 120)) {
      setError('Please enter a valid age between 5 and 120.');
      return;
    }

    onSave({
      preferredName: cleanName,
      birthDate: birthDate.trim(),
      age: computedAge,
      regionCode,
      currency: selectedRegion.currency,
      onboardingCompleted: true,
      updatedAt: Date.now(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4">
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Personalize your APEXNOVA profile and regional pricing"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#18223C] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/14 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display truncate">
                {isOnboarding ? 'Welcome to APEXNOVA AI' : 'Profile, Sharing & Privacy'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] truncate">
                Personalization · Regional currency · Optional invite link
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close profile setup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Preferred Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="apex-profile-name"
              className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
            >
              What should APEXNOVA call you?
            </label>
            <input
              id="apex-profile-name"
              type="text"
              required
              autoFocus={isOnboarding}
              maxLength={48}
              value={preferredName}
              onChange={(e) => setPreferredName(e.target.value)}
              placeholder="e.g., Aarav, Maya, Alex, Captain..."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
          </div>

          {/* Birthday & Auto-Calculated Age */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="apex-profile-bday"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
              >
                <Calendar className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Birthday</span>
              </label>
              <input
                id="apex-profile-bday"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={birthDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setBirthDate(val);
                  const calc = calculateAgeFromBirthday(val);
                  if (calc !== null) setManualAge(String(calc));
                }}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="apex-profile-age"
                className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
              >
                Age {computedAge !== null ? `(verified: ${computedAge})` : '(auto-filled)'}
              </label>
              <input
                id="apex-profile-age"
                type="number"
                min={5}
                max={120}
                value={manualAge}
                onChange={(e) => setManualAge(e.target.value)}
                placeholder="e.g., 21"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm tabular-nums focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>
          </div>

          {/* Region & Live Regional Currency Preview */}
          <div className="space-y-1.5">
            <label
              htmlFor="apex-profile-region"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
            >
              <Globe2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
              <span>Your Region &amp; Pricing Currency</span>
            </label>
            <select
              id="apex-profile-region"
              value={regionCode}
              onChange={(e) => setRegionCode(e.target.value as RegionCode)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            >
              {REGION_LIST.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name} ({r.currency} {r.symbol.trim()})
                </option>
              ))}
            </select>
          </div>

          {/* Live Regional Pricing Preview Box */}
          <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Localized {selectedRegion.name} Pricing Active</span>
              </span>
              <span className="font-mono tabular-nums">{selectedRegion.currency}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
              Starter starts at <strong className="text-slate-900 dark:text-white tabular-nums">{starterSamplePrice}/mo</strong> · Pro at{' '}
              <strong className="text-slate-900 dark:text-white tabular-nums">{proSamplePrice}/mo</strong> · Save <strong>14%</strong> yearly + <strong>30-day free trial</strong>.
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
              {selectedRegion.taxNote}
            </p>
          </div>

          {!isOnboarding && (
            <>
              {/* Ethical Share & Invite Friends */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1B2846] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Share APEXNOVA AI
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#8697B6]">
                      Optional invite link · Zero spam or contact access
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#2E7BFF]">
                    {analyticsSnap.referralCode}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShareInvite()}
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-[#172546] hover:bg-[#2E7BFF] dark:hover:bg-[#2E7BFF] text-white text-xs font-semibold transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share App</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="min-h-[42px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#23345B] text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]"
                  >
                    {copiedInvite ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Privacy-First On-Device Personalization Control */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1B2846] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      On-Device Discover Personalization
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#8697B6]">
                      Stored locally on this device only · {analyticsSnap.dailyStreak}-day streak · {analyticsSnap.discoveriesLaunched} launches
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={analyticsSnap.enabled}
                    onClick={handleToggleLocalAnalytics}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      analyticsSnap.enabled ? 'bg-[#2E7BFF]' : 'bg-slate-300 dark:bg-[#243252]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        analyticsSnap.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleClearLocalAnalytics}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear local personalization data</span>
                  </button>
                </div>
              </div>

              {/* Support & Play Store Compliance Shortcuts */}
              {(onOpenFeedback || onOpenPlayStoreCenter) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {onOpenFeedback && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFeedback();
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/60 dark:bg-[#0E162B] hover:border-[#2E7BFF]/60 inline-flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-[#D1DCF0]"
                    >
                      <MessageSquarePlus className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Report Bug / Feedback</span>
                    </button>
                  )}
                  {onOpenPlayStoreCenter && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPlayStoreCenter();
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/60 dark:bg-[#0E162B] hover:border-emerald-500/60 inline-flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-[#D1DCF0]"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      <span>Play Store &amp; Privacy</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            {isOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onSave({
                    preferredName: preferredName.trim() || defaultDisplayName?.split(' ')[0] || 'Creator',
                    birthDate: birthDate.trim(),
                    age: computedAge,
                    regionCode,
                    currency: selectedRegion.currency,
                    onboardingCompleted: true,
                    updatedAt: Date.now(),
                  });
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]"
              >
                Skip for now
              </button>
            )}
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              Save Profile &amp; Apply Currency
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

