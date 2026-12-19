import type { Express } from 'express';
import { eq, sql } from 'drizzle-orm';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import { db } from '../../src/db/index.ts';
import {
  creatorChannels,
  creatorRewardClaims,
  publishedCreations,
  publishedPages,
  users,
} from '../../src/db/schema.ts';

export type MilestoneMetric = 'subscribers' | 'views' | 'uploads' | 'likes' | 'published_urls';

export interface CreatorMilestoneDef {
  id: string;
  metric: MilestoneMetric;
  target: number;
  title: string;
  subtitle: string;
  giftSummary: string;
  bonusCredits: number;
  unlockedModelId?: string;
  unlockedModelName?: string;
  badgeTitle: string;
  rewardKind: 'model' | 'credits' | 'trophy' | 'gift';
}

export const CREATOR_MILESTONES: CreatorMilestoneDef[] = [
  {
    id: 'uploads_1',
    metric: 'uploads',
    target: 1,
    title: 'First Upload Welcome Gift',
    subtitle: 'Publish your first video, audio, or playable to ApexNova Tube',
    giftSummary: '+10 Bonus AI Credits & Creator Welcome Badge',
    bonusCredits: 10,
    badgeTitle: 'First Upload',
    rewardKind: 'gift',
  },
  {
    id: 'views_50',
    metric: 'views',
    target: 50,
    title: 'First Wave Gift',
    subtitle: 'Reach 50 total views across your uploads',
    giftSummary: '+15 Bonus AI Credits & Early Momentum Badge',
    bonusCredits: 15,
    badgeTitle: 'First Wave',
    rewardKind: 'credits',
  },
  {
    id: 'subs_5',
    metric: 'subscribers',
    target: 5,
    title: 'Spark Creator AI Gift',
    subtitle: 'Earn 5 subscribers on your channels',
    giftSummary: 'Unlocks ApexNova Fast+ AI Model & +25 Bonus Credits',
    bonusCredits: 25,
    unlockedModelId: 'apex-fast-plus',
    unlockedModelName: 'ApexNova Fast+',
    badgeTitle: 'Spark Creator',
    rewardKind: 'model',
  },
  {
    id: 'likes_25',
    metric: 'likes',
    target: 25,
    title: 'Fan Favorite Gift',
    subtitle: 'Collect 25 likes from viewers',
    giftSummary: '+30 Bonus AI Credits & Fan Favorite Badge',
    bonusCredits: 30,
    badgeTitle: 'Fan Favorite',
    rewardKind: 'gift',
  },
  {
    id: 'uploads_5',
    metric: 'uploads',
    target: 5,
    title: 'Consistent Creator Pack',
    subtitle: 'Publish 5 live videos or creations',
    giftSummary: '+40 Bonus AI Credits & Priority Upload Badge',
    bonusCredits: 40,
    badgeTitle: 'Consistent Creator',
    rewardKind: 'credits',
  },
  {
    id: 'published_urls_1',
    metric: 'published_urls',
    target: 1,
    title: 'Web Builder Gift',
    subtitle: 'Publish any app, website, or video to your own custom /slug URL',
    giftSummary: '+20 Bonus AI Credits & Live Publisher Badge',
    bonusCredits: 20,
    badgeTitle: 'Live Publisher',
    rewardKind: 'gift',
  },
  {
    id: 'subs_25',
    metric: 'subscribers',
    target: 25,
    title: 'Rising Voice AI Unlock',
    subtitle: 'Reach 25 channel subscribers',
    giftSummary: 'Unlocks ApexNova Pro Reasoner Trial & +75 Bonus Credits',
    bonusCredits: 75,
    unlockedModelId: 'apex-pro-reasoner',
    unlockedModelName: 'ApexNova Pro Reasoner',
    badgeTitle: 'Rising Voice',
    rewardKind: 'model',
  },
  {
    id: 'views_500',
    metric: 'views',
    target: 500,
    title: 'Trending Creator Pack',
    subtitle: 'Hit 500 total views across your uploads',
    giftSummary: '+60 Bonus AI Credits & Trending Badge',
    bonusCredits: 60,
    badgeTitle: 'Trending Creator',
    rewardKind: 'credits',
  },
  {
    id: 'subs_100',
    metric: 'subscribers',
    target: 100,
    title: 'Bronze Play Award & AI Vision Pro',
    subtitle: 'Reach 100 channel subscribers',
    giftSummary: 'Unlocks ApexNova Vision & Media Pro + 150 Bonus Credits',
    bonusCredits: 150,
    unlockedModelId: 'apex-vision-pro',
    unlockedModelName: 'ApexNova Vision Pro',
    badgeTitle: 'Bronze Play Award',
    rewardKind: 'model',
  },
  {
    id: 'views_5000',
    metric: 'views',
    target: 5000,
    title: 'Deep Research AI Gift',
    subtitle: 'Hit 5,000 total views across ApexNova Tube',
    giftSummary: 'Unlocks ApexNova Deep Research Model + 250 Bonus Credits',
    bonusCredits: 250,
    unlockedModelId: 'apex-deep-research',
    unlockedModelName: 'ApexNova Deep Research',
    badgeTitle: 'Breakout Creator',
    rewardKind: 'model',
  },
  {
    id: 'subs_500',
    metric: 'subscribers',
    target: 500,
    title: 'Silver Play Award & Code Titan',
    subtitle: 'Reach 500 channel subscribers',
    giftSummary: 'Unlocks ApexNova Code Titan Ultra + 450 Bonus Credits',
    bonusCredits: 450,
    unlockedModelId: 'apex-code-titan-ultra',
    unlockedModelName: 'ApexNova Code Titan Ultra',
    badgeTitle: 'Silver Play Award',
    rewardKind: 'model',
  },
  {
    id: 'subs_1000',
    metric: 'subscribers',
    target: 1000,
    title: 'Gold Play Button & Max AI Suite',
    subtitle: 'Reach 1,000 channel subscribers',
    giftSummary: 'Unlocks ApexNova Max AI Suite + 1,000 Bonus Credits',
    bonusCredits: 1000,
    unlockedModelId: 'apex-max-suite',
    unlockedModelName: 'ApexNova Max Suite',
    badgeTitle: 'Gold Play Button',
    rewardKind: 'trophy',
  },
  {
    id: 'views_50000',
    metric: 'views',
    target: 50000,
    title: 'Viral Legend Ultra Gift',
    subtitle: 'Reach 50,000 total views across your channel',
    giftSummary: 'Unlocks ApexNova Studio Ultra + 1,500 Bonus Credits',
    bonusCredits: 1500,
    unlockedModelId: 'apex-studio-ultra',
    unlockedModelName: 'ApexNova Studio Ultra',
    badgeTitle: 'Viral Legend',
    rewardKind: 'model',
  },
  {
    id: 'subs_10000',
    metric: 'subscribers',
    target: 10000,
    title: 'Apex Cobalt Trophy & Flagship VIP',
    subtitle: 'Reach 10,000 channel subscribers',
    giftSummary: 'Unlocks ApexNova Flagship VIP Models + 5,000 Bonus Credits',
    bonusCredits: 5000,
    unlockedModelId: 'apex-flagship-vip',
    unlockedModelName: 'ApexNova Flagship VIP',
    badgeTitle: 'Apex Cobalt Trophy',
    rewardKind: 'trophy',
  },
];

async function computeCreatorStats(userUid: string) {
  const [channelsRows, creationsRows, pagesRows, claimRows, userRows] = await Promise.all([
    db
      .select({
        followersCount: creatorChannels.followersCount,
      })
      .from(creatorChannels)
      .where(eq(creatorChannels.ownerUid, userUid)),
    db
      .select({
        viewsCount: publishedCreations.viewsCount,
        likesCount: publishedCreations.likesCount,
        moderationStatus: publishedCreations.moderationStatus,
      })
      .from(publishedCreations)
      .where(eq(publishedCreations.authorUid, userUid)),
    db
      .select({
        slug: publishedPages.slug,
      })
      .from(publishedPages)
      .where(eq(publishedPages.ownerUid, userUid)),
    db
      .select()
      .from(creatorRewardClaims)
      .where(eq(creatorRewardClaims.userUid, userUid)),
    db
      .select({ bonusCredits: users.bonusCredits })
      .from(users)
      .where(eq(users.id, userUid)),
  ]);

  const subscribers = channelsRows.reduce((sum, r) => sum + Number(r.followersCount || 0), 0);
  const liveCreations = creationsRows.filter(
    (c) => c.moderationStatus !== 'draft' && c.moderationStatus !== 'removed'
  );
  const views = creationsRows.reduce((sum, c) => sum + Number(c.viewsCount || 0), 0);
  const likes = creationsRows.reduce((sum, c) => sum + Number(c.likesCount || 0), 0);
  const uploads = liveCreations.length;
  const publishedUrls = pagesRows.length;
  const bonusCredits = Number(userRows[0]?.bonusCredits || 0);

  const claimedIds = new Set(claimRows.map((c) => c.milestoneId));
  const unlockedModels = claimRows
    .filter((c) => Boolean(c.unlockedModelId))
    .map((c) => ({
      id: c.unlockedModelId!,
      name:
        CREATOR_MILESTONES.find((m) => m.id === c.milestoneId)?.unlockedModelName ||
        c.unlockedModelId!,
      badgeTitle: c.badgeTitle,
      claimedAt: c.claimedAt,
    }));

  const metricValue = (metric: MilestoneMetric): number => {
    switch (metric) {
      case 'subscribers': return subscribers;
      case 'views': return views;
      case 'uploads': return uploads;
      case 'likes': return likes;
      case 'published_urls': return publishedUrls;
    }
  };

  const milestones = CREATOR_MILESTONES.map((def) => {
    const current = metricValue(def.metric);
    const unlocked = current >= def.target;
    const claimed = claimedIds.has(def.id);
    const progressPercent = Math.min(100, Math.round((current / def.target) * 100));
    return {
      ...def,
      current,
      unlocked,
      claimed,
      progressPercent,
    };
  });

  const claimableCount = milestones.filter((m) => m.unlocked && !m.claimed).length;
  const totalCreditsEarned = claimRows.reduce((sum, c) => sum + Number(c.bonusCreditsAwarded || 0), 0);

  return {
    stats: {
      subscribers,
      views,
      uploads,
      likes,
      publishedUrls,
      bonusCredits,
      totalCreditsEarned,
      claimableCount,
    },
    unlockedModels,
    badges: claimRows.map((c) => c.badgeTitle).filter(Boolean),
    milestones,
  };
}

export function mountCreatorRewardsRoutes(
  app: Express,
  deps: { socialLimiter: import('express').RequestHandler }
) {
  app.get('/api/creator/rewards/catalog', deps.socialLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json({ ok: true, milestones: CREATOR_MILESTONES });
  });

  app.get(
    '/api/creator/rewards/status',
    deps.socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const payload = await computeCreatorStats(req.user!.uid);
        res.setHeader('Cache-Control', 'no-store');
        return res.json({ ok: true, ...payload });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to load creator rewards.',
        });
      }
    }
  );

  app.post(
    '/api/creator/rewards/claim',
    deps.socialLimiter,
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const uid = req.user!.uid;
        const milestoneId =
          typeof req.body?.milestoneId === 'string' ? req.body.milestoneId.trim() : '';
        const def = CREATOR_MILESTONES.find((m) => m.id === milestoneId);
        if (!def) {
          return res.status(404).json({ error: 'Unknown milestone reward.' });
        }

        const currentState = await computeCreatorStats(uid);
        const target = currentState.milestones.find((m) => m.id === milestoneId);
        if (!target || !target.unlocked) {
          return res.status(400).json({
            error: `Reach ${def.target.toLocaleString()} ${def.metric.replace('_', ' ')} to unlock this gift.`,
          });
        }
        if (target.claimed) {
          return res.status(409).json({ error: 'You already claimed this gift!' });
        }

        // Insert claim atomically (unique index prevents double-claims)
        await db.insert(creatorRewardClaims).values({
          userUid: uid,
          milestoneId: def.id,
          rewardKind: def.rewardKind,
          bonusCreditsAwarded: def.bonusCredits,
          unlockedModelId: def.unlockedModelId || null,
          badgeTitle: def.badgeTitle,
        });

        // Credit bonus AI credits to user record if present
        if (def.bonusCredits > 0) {
          await db
            .update(users)
            .set({
              bonusCredits: sql`${users.bonusCredits} + ${def.bonusCredits}`,
              updatedAt: new Date(),
            })
            .where(eq(users.id, uid));
        }

        const updated = await computeCreatorStats(uid);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(201).json({
          ok: true,
          claimed: def,
          ...updated,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not claim reward.';
        if (/duplicate|unique/i.test(msg)) {
          return res.status(409).json({ error: 'You already claimed this gift!' });
        }
        return res.status(500).json({ error: msg });
      }
    }
  );
}
