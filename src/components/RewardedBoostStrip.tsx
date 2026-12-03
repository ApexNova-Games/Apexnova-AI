import React, { useEffect, useState } from 'react';
import { Crown, Gift, Loader2, Shield, Sparkles } from 'lucide-react';
import {
  addRewardBoostCredits,
  claimRewardedAdBoostOnServer,
  isGooglePlayBillingEnvironment,
  loadRewardBoostBalance,
  openAdPrivacyChoices,
  subscribeAdMobEvents,
  triggerNativeRewardedAd,
  type RewardBoostBalance,
} from '../lib/playBillingAndAds';

interface RewardedBoostStripProps {
  scopeKey: string;
  isAdFree: boolean;
  getAuthToken: () => Promise<string | null>;
  onOpenUpgrade: () => void;
  onOpenPrivacyCenter: () => void;
  onNotify: (msg: string) => void;
  onBalanceChange?: (balance: RewardBoostBalance) => void;
}

/**
 * Policy-Compliant Free-Tier Rewarded Ad Boost Strip.
 * - Completely hidden (renders null) for all paid subscribers & owner accounts.
 * - Clearly labeled as "Sponsored · Rewarded Ad" per Google Play Ads Policy.
 * - Uses native AdMob RewardedAd on Android, with a transparent countdown opt-in preview on web.
 * - Includes direct "Ad Privacy" (Google UMP consent) and "Remove Ads" controls.
 */
export const RewardedBoostStrip: React.FC<RewardedBoostStripProps> = ({
  scopeKey,
  isAdFree,
  getAuthToken,
  onOpenUpgrade,
  onOpenPrivacyCenter,
  onNotify,
  onBalanceChange,
}) => {
  const [balance, setBalance] = useState<RewardBoostBalance>(() =>
    loadRewardBoostBalance(scopeKey)
  );
  const [watching, setWatching] = useState(false);
  const [countdownSec, setCountdownSec] = useState(0);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    setBalance(loadRewardBoostBalance(scopeKey));
  }, [scopeKey]);

  const finishClaim = async () => {
    setClaiming(true);
    try {
      const token = await getAuthToken();
      const res = await claimRewardedAdBoostOnServer(token);
      if (res.allowed) {
        const next = addRewardBoostCredits(scopeKey, res.bonusPrompts, res.bonusVisualCredits);
        setBalance(next);
        onBalanceChange?.(next);
        onNotify(res.message);
      } else {
        onNotify(res.message);
      }
    } catch {
      onNotify('Could not verify reward boost right now. Please try again shortly.');
    } finally {
      setClaiming(false);
      setWatching(false);
      setCountdownSec(0);
    }
  };

  useEffect(() => {
    if (isAdFree) return;
    return subscribeAdMobEvents((evt) => {
      if (evt.type === 'reward_earned') {
        void finishClaim();
      } else if (evt.type === 'rewarded_unavailable' || evt.type === 'rewarded_error') {
        setWatching(false);
        onNotify(evt.message || 'Sponsored reward is loading. Please try again in a moment.');
      } else if (evt.type === 'privacy_form_updated') {
        onNotify(evt.message || 'Ad privacy preferences updated.');
      }
    });
  }, [isAdFree, scopeKey]);

  // Web preview countdown when running outside the native Android AdMob shell
  useEffect(() => {
    if (!watching || countdownSec <= 0) return;
    const timer = window.setTimeout(() => {
      if (countdownSec === 1) {
        void finishClaim();
      } else {
        setCountdownSec((prev) => prev - 1);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [watching, countdownSec]);

  if (isAdFree) return null;

  const isNative = isGooglePlayBillingEnvironment();
  const remainingBoosts = Math.max(0, 5 - balance.boostsClaimedToday);

  const handleWatchReward = () => {
    if (watching || claiming) return;
    if (remainingBoosts <= 0) {
      onNotify('You have claimed all 5 free rewarded boosts for today.');
      return;
    }
    if (isNative) {
      setWatching(true);
      const launched = triggerNativeRewardedAd('pro_boost');
      if (!launched) {
        setWatching(false);
        onNotify('AdMob Rewarded Ad is loading. Please try again in a moment.');
      }
      return;
    }
    // Transparent 4-second sponsored boost preview on Web
    setWatching(true);
    setCountdownSec(4);
  };

  const handlePrivacyClick = () => {
    const openedNative = openAdPrivacyChoices();
    if (!openedNative) {
      onOpenPrivacyCenter();
    }
  };

  return (
    <section
      aria-label="Sponsored Rewarded Ad Boost"
      className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
            <span className="font-semibold text-slate-900 dark:text-white">Ad</span>
            <span aria-hidden="true">·</span>
            <span>Optional Rewarded Boost</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {balance.bonusPrompts} bonus prompts · {remainingBoosts}/5 left today
            </span>
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-[#F4F7FC]">
            Unlock +5 Pro Prompts &amp; +2 Visual Credits with a short sponsored ad — or go 100% Ad-Free
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={watching || claiming || remainingBoosts <= 0}
            onClick={handleWatchReward}
            className="min-h-[44px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D6BFF] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
          >
            {claiming || watching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {claiming
                    ? 'Crediting...'
                    : countdownSec > 0
                    ? `Sponsored Ad · ${countdownSec}s`
                    : 'Opening Ad...'}
                </span>
              </>
            ) : (
              <>
                <Gift className="w-4 h-4" />
                <span>Watch Ad (+5 Boost)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenUpgrade}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-[#24365E] text-xs font-semibold text-slate-800 dark:text-[#DCE6F7] hover:border-[#2E7BFF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span>Go Ad-Free</span>
          </button>

          <button
            type="button"
            onClick={handlePrivacyClick}
            className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Ad Privacy</span>
          </button>
        </div>
      </div>

      {watching && countdownSec > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-[#182442] flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-[#A5B4CF]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#2E7BFF] shrink-0" />
            <span>
              Sponsored preview — APEXNOVA Pro removes all ads on Android &amp; Web with a 30-day free trial via Google Play.
            </span>
          </div>
          <span className="font-mono tabular-nums font-semibold text-[#2E7BFF] shrink-0">
            {countdownSec}s
          </span>
        </div>
      )}
    </section>
  );
};
