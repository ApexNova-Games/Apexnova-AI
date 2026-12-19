import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  X,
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

interface CelebrationPayload {
  id: string;
  title: string;
  giftSummary: string;
  rewardKind: string;
  unlockedModelName?: string | null;
  bonusCredits?: number;
}

const SPARK_PARTICLES = Array.from({ length: 16 }, (_, idx) => {
  const angle = (idx / 16) * Math.PI * 2;
  const dist = idx % 2 === 0 ? 112 : 84;
  return {
    id: idx,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    size: idx % 3 === 0 ? 10 : 6,
    delay: (idx % 4) * 0.04,
    color:
      idx % 4 === 0
        ? '#2E7BFF'
        : idx % 4 === 1
        ? '#38BDF8'
        : idx % 4 === 2
        ? '#34D399'
        : '#FBBF24',
  };
});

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
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(null);
  const [justClaimedId, setJustClaimedId] = useState<string | null>(null);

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

  // Clear highlight glow after a few seconds
  useEffect(() => {
    if (!justClaimedId) return;
    const t = window.setTimeout(() => setJustClaimedId(null), 4200);
    return () => window.clearTimeout(t);
  }, [justClaimedId]);

  // Allow Escape to dismiss the badge celebration spotlight
  useEffect(() => {
    if (!celebration) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCelebration(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [celebration]);

  const handleClaim = async (milestoneId: string) => {
    if (!idToken) {
      onRequireSignIn();
      return;
    }
    setClaimingId(milestoneId);
    try {
      const targetMeta = data?.milestones.find((m) => m.id === milestoneId);
      const res = await claimCreatorRewardApi(idToken, milestoneId);
      setData({
        stats: res.stats,
        unlockedModels: res.unlockedModels,
        badges: res.badges,
        milestones: res.milestones,
      });
      setJustClaimedId(milestoneId);
      setCelebration({
        id: milestoneId,
        title: res.claimedTitle || targetMeta?.title || 'Reward Unlocked',
        giftSummary: targetMeta?.giftSummary || 'Your new AI gift and creator badge are active.',
        rewardKind: targetMeta?.rewardKind || 'trophy',
        unlockedModelName:
          res.unlockedModels?.find((mod) => mod.id === targetMeta?.unlockedModelId)?.name ||
          targetMeta?.unlockedModelName ||
          null,
        bonusCredits: targetMeta?.bonusCredits || 0,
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

  const CelebrationIcon =
    celebration?.rewardKind === 'model'
      ? Cpu
      : celebration?.rewardKind === 'credits'
      ? Coins
      : celebration?.rewardKind === 'trophy'
      ? Trophy
      : Gift;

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
    <div className="space-y-5 relative">
      {/* Celebratory Badge Unlock Spotlight Overlay */}
      <AnimatePresence>
        {celebration && (
          <motion.div
            key="reward-celebration-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={() => setCelebration(null)}
            className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Milestone reward unlocked"
          >
            <motion.div
              key="reward-celebration-card"
              initial={{ opacity: 0, scale: 0.72, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.88, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl border border-[#2E7BFF]/55 bg-white dark:bg-[#090F1E] p-7 text-center overflow-hidden shadow-[0_0_90px_rgba(46,123,255,0.45)]"
            >
              {/* Expanding glow rings */}
              <motion.div
                initial={{ opacity: 0.8, scale: 0.5 }}
                animate={{ opacity: [0.65, 0.25, 0.5], scale: [0.85, 1.25, 1.05] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-gradient-to-br from-[#2E7BFF]/35 via-[#38BDF8]/25 to-emerald-400/20 blur-3xl"
              />

              <button
                type="button"
                onClick={() => setCelebration(null)}
                aria-label="Close celebration"
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-[#64748B] dark:text-[#9BB0D4] z-10"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Badge centerpiece with burst particles */}
              <div className="relative h-36 flex items-center justify-center mb-2">
                {SPARK_PARTICLES.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ opacity: 0, x: 0, y: 0, scale: 0.3 }}
                    animate={{
                      opacity: [0, 1, 0],
                      x: p.x,
                      y: p.y,
                      scale: [0.4, 1.2, 0.2],
                    }}
                    transition={{
                      duration: 1.05,
                      delay: 0.08 + p.delay,
                      ease: 'easeOut',
                    }}
                    style={{
                      width: p.size,
                      height: p.size,
                      backgroundColor: p.color,
                    }}
                    className="pointer-events-none absolute rounded-full"
                  />
                ))}

                {/* Rotating radial glow halo behind badge */}
                <motion.span
                  aria-hidden="true"
                  animate={{ rotate: 360, scale: [0.95, 1.08, 0.95] }}
                  transition={{
                    rotate: { duration: 14, repeat: Infinity, ease: 'linear' },
                    scale: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' },
                  }}
                  className="pointer-events-none absolute w-36 h-36 rounded-full bg-[conic-gradient(from_0deg,rgba(46,123,255,0.45),rgba(56,189,248,0.08),rgba(52,211,153,0.4),rgba(251,191,36,0.12),rgba(46,123,255,0.45))] blur-md opacity-80"
                />

                {/* Expanding ring pulse */}
                <motion.span
                  initial={{ scale: 0.65, opacity: 0.85 }}
                  animate={{ scale: 1.9, opacity: 0 }}
                  transition={{ duration: 1.15, repeat: 1, ease: 'easeOut' }}
                  className="pointer-events-none absolute w-24 h-24 rounded-3xl border-2 border-[#38BDF8]"
                />

                <motion.div
                  initial={{ scale: 0.35, rotate: -14 }}
                  animate={{ scale: [0.35, 1.2, 0.96, 1.06, 1], rotate: [-14, 10, -4, 2, 0] }}
                  transition={{ duration: 0.72, ease: 'easeOut' }}
                  className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-[#2E7BFF] via-[#1D64E8] to-[#38BDF8] text-white flex items-center justify-center shadow-[0_0_50px_rgba(46,123,255,0.65)] ring-4 ring-white/25"
                >
                  <CelebrationIcon className="w-11 h-11" />
                </motion.div>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="relative space-y-2"
              >
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#2E7BFF] dark:text-[#68A2FF] flex items-center justify-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Milestone Badge Unlocked</span>
                </div>
                <h3 className="text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                  {celebration.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] leading-relaxed">
                  {celebration.giftSummary}
                </p>

                {(celebration.unlockedModelName || (celebration.bonusCredits ?? 0) > 0) && (
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
                    {celebration.unlockedModelName && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]">
                        <Cpu className="w-3.5 h-3.5" />
                        <span>{celebration.unlockedModelName}</span>
                      </span>
                    )}
                    {(celebration.bonusCredits ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
                        <Coins className="w-3.5 h-3.5" />
                        <span>+{formatCompactCount(celebration.bonusCredits || 0)} Credits</span>
                      </span>
                    )}
                  </div>
                )}

                <div className="pt-4">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setCelebration(null)}
                    className="min-h-[42px] px-7 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#1D64E8] hover:brightness-110 text-white text-xs font-bold shadow-[0_0_24px_rgba(46,123,255,0.4)]"
                  >
                    Awesome!
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2 text-[#1D64E8] dark:text-[#7EB0FF]">
              <Cpu className="w-4 h-4" />
              <span>Your Unlocked AI Model Gifts ({data.unlockedModels.length})</span>
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.unlockedModels.map((mod) => (
              <motion.div
                key={mod.id}
                whileHover={{ scale: 1.04 }}
                className="rounded-xl border border-[#2E7BFF]/35 bg-white dark:bg-[#090F1E] px-3 py-2 flex items-center gap-2 text-xs font-semibold shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>{mod.name}</span>
              </motion.div>
            ))}
          </div>
        </motion.section>
      )}

      {/* Claimable Notice */}
      {stats.claimableCount > 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
        >
          <Gift className="w-4 h-4 shrink-0" />
          <span>
            You have {stats.claimableCount} gift{stats.claimableCount === 1 ? '' : 's'} ready to claim right now!
          </span>
        </motion.div>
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
        <motion.div
          layout
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
        >
          {filteredMilestones.map((m, idx) => {
            const Icon =
              m.rewardKind === 'model'
                ? Cpu
                : m.rewardKind === 'trophy'
                ? Trophy
                : m.rewardKind === 'credits'
                ? Coins
                : Gift;
            const isJustClaimed = justClaimedId === m.id;
            const isReadyToClaim = m.unlocked && !m.claimed;

            return (
              <motion.div
                key={m.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={
                  isJustClaimed
                    ? {
                        opacity: 1,
                        y: 0,
                        scale: [1, 1.04, 1],
                        boxShadow: [
                          '0 0 0 rgba(16,185,129,0)',
                          '0 0 36px rgba(46,123,255,0.55)',
                          '0 0 18px rgba(16,185,129,0.28)',
                        ],
                      }
                    : { opacity: 1, y: 0, scale: 1 }
                }
                transition={{
                  duration: isJustClaimed ? 0.65 : 0.25,
                  delay: isJustClaimed ? 0 : Math.min(idx * 0.03, 0.24),
                }}
                whileHover={{ y: -2 }}
                className={`relative rounded-2xl border p-4 flex flex-col gap-3 transition-colors overflow-hidden ${
                  m.claimed
                    ? 'border-emerald-500/45 bg-emerald-500/5 shadow-[0_0_18px_rgba(16,185,129,0.08)]'
                    : isReadyToClaim
                    ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 shadow-[0_0_24px_rgba(46,123,255,0.22)]'
                    : 'border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#0D152B]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 relative">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <motion.button
                      type="button"
                      animate={
                        isReadyToClaim
                          ? {
                              scale: [1, 1.08, 1],
                              boxShadow: [
                                '0 0 12px rgba(46,123,255,0.35)',
                                '0 0 28px rgba(56,189,248,0.75)',
                                '0 0 12px rgba(46,123,255,0.35)',
                              ],
                            }
                          : undefined
                      }
                      transition={
                        isReadyToClaim
                          ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                          : undefined
                      }
                      whileHover={m.claimed || m.unlocked ? { scale: 1.12, rotate: 4 } : undefined}
                      whileTap={m.claimed || m.unlocked ? { scale: 0.94 } : undefined}
                      onClick={() => {
                        if (m.claimed) {
                          setCelebration({
                            id: m.id,
                            title: m.title,
                            giftSummary: m.giftSummary,
                            rewardKind: m.rewardKind,
                            unlockedModelName: m.unlockedModelName || null,
                            bonusCredits: m.bonusCredits || 0,
                          });
                        }
                      }}
                      title={m.claimed ? 'Replay badge unlock animation' : m.title}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-shadow ${
                        m.claimed
                          ? 'bg-emerald-500/15 text-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.32)] cursor-pointer'
                          : isReadyToClaim
                          ? 'bg-[#2E7BFF] text-white shadow-[0_0_20px_rgba(46,123,255,0.55)] cursor-default'
                          : 'bg-black/5 dark:bg-white/5 text-[#64748B] dark:text-[#9BB0D4] cursor-default'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </motion.button>
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight truncate">{m.title}</div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] capitalize">
                        {m.target.toLocaleString()} {m.metric.replace('_', ' ')}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 ${
                      m.claimed
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isReadyToClaim
                        ? 'text-[#2E7BFF] dark:text-[#68A2FF]'
                        : ''
                    }`}
                  >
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
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${m.progressPercent}%` }}
                      transition={{ duration: 0.55, ease: 'easeOut' }}
                      className={`h-full rounded-full ${
                        m.claimed
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-[#2E7BFF] to-[#38BDF8]'
                      }`}
                    />
                  </div>
                </div>

                {m.claimed ? (
                  <div className="min-h-[36px] rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Gift Unlocked &amp; Active</span>
                  </div>
                ) : m.unlocked ? (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    disabled={claimingId === m.id}
                    onClick={() => void handleClaim(m.id)}
                    className="min-h-[38px] rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#1D64E8] hover:brightness-110 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_0_22px_rgba(46,123,255,0.4)] disabled:opacity-60"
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
                  </motion.button>
                ) : (
                  <div className="min-h-[36px] rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] text-[#64748B] dark:text-[#9BB0D4] text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>
                      {formatCompactCount(Math.max(0, m.target - m.current))} more to unlock
                    </span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </div>
  );
};
