import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Cpu,
  Eye,
  Film,
  Gift,
  Globe,
  Heart,
  Loader2,
  Lock,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  claimCreatorRewardApi,
  fetchCreatorRewardsStatusApi,
  type CreatorRewardsStatus,
} from '../../lib/creatorRewardsClient';
import { formatCompactCount } from './tubeTypes';
import { broadcastTubeSync } from './tubeSync';

interface TubeRewardsViewProps {
  idToken: string | null;
  fallbackSubscribers: number;
  fallbackViews: number;
  onRequireSignIn: () => void;
  onNotify: (msg: string) => void;
  onGoUpload: () => void;
}

type FilterId = 'all' | 'subscribers' | 'views' | 'uploads_likes' | 'claimed';

export const TubeRewardsView: React.FC<TubeRewardsViewProps> = ({
  idToken,
  fallbackSubscribers,
  fallbackViews,
  onRequireSignIn,
  onNotify,
  onGoUpload,
}) => {
  const [data, setData] = useState<CreatorRewardsStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterId>('all');

  const loadRewards = useCallback(async () => {
    if (!idToken) return;
    setLoading(true);
    try {
      const res = await fetchCreatorRewardsStatusApi(idToken);
      setData(res);
    } catch {
      // keep existing state on transient errors
    } finally {
      setLoading(false);
    }
  }, [idToken]);

  useEffect(() => {
    void loadRewards();
  }, [loadRewards]);

  const handleClaim = async (milestoneId: string) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    setClaimingId(milestoneId);
    try {
      const res = await claimCreatorRewardApi(idToken, milestoneId);
      setData({
        stats: res.stats,
        unlockedModels: res.unlockedModels,
        badges: res.badges,
        milestones: res.milestones,
      });
      broadcastTubeSync('channel');
      onNotify(`Claimed ${res.claimedTitle}! Your AI gifts & bonus credits are now active.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not claim gift.');
    } finally {
      setClaimingId(null);
    }
  };

  const filteredMilestones = useMemo(() => {
    const list = data?.milestones || [];
    if (filter === 'subscribers') return list.filter((m) => m.metric === 'subscribers');
    if (filter === 'views') return list.filter((m) => m.metric === 'views');
    if (filter === 'uploads_likes')
      return list.filter(
        (m) => m.metric === 'uploads' || m.metric === 'likes' || m.metric === 'published_urls'
      );
    if (filter === 'claimed') return list.filter((m) => m.claimed);
    return list;
  }, [data, filter]);

  const stats = data?.stats || {
    subscribers: fallbackSubscribers,
    views: fallbackViews,
    uploads: 0,
    likes: 0,
    publishedUrls: 0,
    bonusCredits: 0,
    totalCreditsEarned: 0,
    claimableCount: 0,
  };

  if (!idToken) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-10 text-center space-y-3">
        <Gift className="w-10 h-10 mx-auto text-[#2E7BFF]" />
        <h2 className="text-xl font-bold">Creator Gifts, AI Models & Trophies</h2>
        <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] max-w-md mx-auto">
          Sign in to earn real server-verified AI model unlocks, bonus AI credits, and creator trophies as your subscribers, views, and uploads grow.
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="min-h-[40px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold"
        >
          Sign In to Track Rewards
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <Gift className="w-6 h-6 text-[#2E7BFF]" />
            <span>Gifts, AI Models &amp; Trophies</span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] mt-0.5">
            Grow your subscribers, views, and uploads on ApexNova Tube to unlock real AI models, bonus credits, and creator awards.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoUpload}
          className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Upload to Earn More</span>
        </button>
      </div>

      {/* Live Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Subscribers', value: formatCompactCount(stats.subscribers), icon: Users },
          { label: 'Total Views', value: formatCompactCount(stats.views), icon: Eye },
          { label: 'Live Uploads', value: String(stats.uploads), icon: Film },
          { label: 'Total Likes', value: formatCompactCount(stats.likes), icon: Heart },
          { label: 'Live URLs', value: String(stats.publishedUrls), icon: Globe },
          { label: 'Bonus Credits', value: formatCompactCount(stats.bonusCredits), icon: Coins },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-3.5"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B] dark:text-[#9BB0D4]">
                <span>{kpi.label}</span>
                <Icon className="w-3.5 h-3.5 text-[#2E7BFF]" />
              </div>
              <div className="text-xl font-bold tabular-nums mt-1">{kpi.value}</div>
            </div>
          );
        })}
      </div>

      {/* Unlocked AI Models Shelf */}
      {data && data.unlockedModels.length > 0 && (
        <section className="rounded-2xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2 text-[#1D64E8] dark:text-[#7EB0FF]">
              <Cpu className="w-4 h-4" />
              <span>Your Unlocked AI Model Gifts ({data.unlockedModels.length})</span>
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.unlockedModels.map((mod) => (
              <div
                key={mod.id}
                className="rounded-xl border border-[#2E7BFF]/35 bg-white dark:bg-[#090F1E] px-3 py-2 flex items-center gap-2 text-xs font-semibold"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>{mod.name}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Claimable Notice */}
      {stats.claimableCount > 0 && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Gift className="w-4 h-4 shrink-0" />
          <span>
            You have {stats.claimableCount} gift{stats.claimableCount === 1 ? '' : 's'} ready to claim right now!
          </span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'all', label: 'All Rewards' },
            { id: 'subscribers', label: 'Subscribers' },
            { id: 'views', label: 'Views' },
            { id: 'uploads_likes', label: 'Uploads & Likes' },
            { id: 'claimed', label: 'Claimed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              filter === tab.id
                ? 'bg-[#2E7BFF] text-white'
                : 'border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] text-[#64748B] dark:text-[#9BB0D4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#64748B] dark:text-[#9BB0D4]">
          <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
          <span>Checking your milestone progress...</span>
        </div>
      ) : filteredMilestones.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B] p-8 text-center text-xs text-[#64748B] dark:text-[#9BB0D4]">
          No milestones match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredMilestones.map((m) => {
            const Icon =
              m.rewardKind === 'model'
                ? Cpu
                : m.rewardKind === 'trophy'
                ? Trophy
                : m.rewardKind === 'credits'
                ? Coins
                : Gift;
            return (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
                  m.claimed
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : m.unlocked
                    ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                    : 'border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        m.claimed
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : m.unlocked
                          ? 'bg-[#2E7BFF] text-white'
                          : 'bg-black/5 dark:bg-white/5 text-[#64748B] dark:text-[#9BB0D4]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight truncate">{m.title}</div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] capitalize">
                        {m.target.toLocaleString()} {m.metric.replace('_', ' ')}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0">
                    {m.claimed ? 'Claimed' : m.unlocked ? 'Ready!' : `${m.progressPercent}%`}
                  </span>
                </div>

                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] leading-relaxed">
                  {m.giftSummary}
                </p>

                <div className="space-y-1.5 mt-auto">
                  <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                    <span className="text-[#64748B] dark:text-[#9BB0D4]">Progress</span>
                    <span>
                      {formatCompactCount(m.current)} / {formatCompactCount(m.target)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        m.claimed ? 'bg-emerald-500' : 'bg-[#2E7BFF]'
                      }`}
                      style={{ width: `${m.progressPercent}%` }}
                    />
                  </div>
                </div>

                {m.claimed ? (
                  <div className="min-h-[36px] rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Gift Unlocked &amp; Active</span>
                  </div>
                ) : m.unlocked ? (
                  <button
                    type="button"
                    disabled={claimingId === m.id}
                    onClick={() => void handleClaim(m.id)}
                    className="min-h-[38px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    {claimingId === m.id ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Claiming...</span>
                      </>
                    ) : (
                      <>
                        <Gift className="w-4 h-4" />
                        <span>Claim Gift</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="min-h-[36px] rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-[#64748B] dark:text-[#9BB0D4] text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>
                      {formatCompactCount(Math.max(0, m.target - m.current))} more to unlock
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
