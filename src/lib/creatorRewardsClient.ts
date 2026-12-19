import { apiFetch } from './apiBase';

export type MilestoneMetric = 'subscribers' | 'views' | 'uploads' | 'likes' | 'published_urls';

export interface CreatorMilestoneItem {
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
  current: number;
  unlocked: boolean;
  claimed: boolean;
  progressPercent: number;
}

export interface UnlockedAIModelGift {
  id: string;
  name: string;
  badgeTitle: string;
  claimedAt: string;
}

export interface CreatorRewardsStatus {
  stats: {
    subscribers: number;
    views: number;
    uploads: number;
    likes: number;
    publishedUrls: number;
    bonusCredits: number;
    totalCreditsEarned: number;
    claimableCount: number;
  };
  unlockedModels: UnlockedAIModelGift[];
  badges: string[];
  milestones: CreatorMilestoneItem[];
}

export async function fetchCreatorRewardsStatusApi(
  idToken: string
): Promise<CreatorRewardsStatus> {
  const res = await apiFetch('/api/creator/rewards/status', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not load creator rewards.');
  return {
    stats: data.stats,
    unlockedModels: Array.isArray(data.unlockedModels) ? data.unlockedModels : [],
    badges: Array.isArray(data.badges) ? data.badges : [],
    milestones: Array.isArray(data.milestones) ? data.milestones : [],
  };
}

export async function claimCreatorRewardApi(
  idToken: string,
  milestoneId: string
): Promise<CreatorRewardsStatus & { claimedTitle: string }> {
  const res = await apiFetch('/api/creator/rewards/claim', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ milestoneId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not claim reward.');
  return {
    stats: data.stats,
    unlockedModels: Array.isArray(data.unlockedModels) ? data.unlockedModels : [],
    badges: Array.isArray(data.badges) ? data.badges : [],
    milestones: Array.isArray(data.milestones) ? data.milestones : [],
    claimedTitle: String(data?.claimed?.title || 'Gift'),
  };
}
