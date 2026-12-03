// APEXNOVA Addictive Engagement Engine — XP, Levels, Ranks, Daily Quests & Streak Multipliers

export type DailyQuestId = 'send_prompts' | 'create_asset' | 'play_arcade' | 'use_studio_or_voice';

export interface DailyQuest {
  id: DailyQuestId;
  title: string;
  target: number;
  progress: number;
  xpReward: number;
  completed: boolean;
}

export interface EngagementState {
  xp: number;
  totalPrompts: number;
  totalCreations: number;
  totalArcadeGames: number;
  streakDays: number;
  lastActiveDay: string;
  streakPoppedToday?: boolean;
  questDate: string;
  quests: DailyQuest[];
  claimedMilestones: string[];
  dailyGoalTarget: number;
  dailyPromptsToday: number;
  dailyGoalCelebratedDate: string | null;
}

const RANK_LADDER: Array<{ minLevel: number; title: string; accent: string }> = [
  { minLevel: 1, title: 'Spark Explorer', accent: '#38BDF8' },
  { minLevel: 3, title: 'Nova Builder', accent: '#2E7BFF' },
  { minLevel: 6, title: 'Quantum Architect', accent: '#7C5CFF' },
  { minLevel: 10, title: 'Hyperion Creator', accent: '#10B981' },
  { minLevel: 15, title: 'Apex Visionary', accent: '#F59E0B' },
  { minLevel: 25, title: 'Sovereign Legend', accent: '#EC4899' },
];

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function createFreshDailyQuests(): DailyQuest[] {
  return [
    {
      id: 'send_prompts',
      title: 'Send 3 AI Prompts',
      target: 3,
      progress: 0,
      xpReward: 75,
      completed: false,
    },
    {
      id: 'create_asset',
      title: 'Create a Doc, Sheet, Image or Video',
      target: 1,
      progress: 0,
      xpReward: 120,
      completed: false,
    },
    {
      id: 'play_arcade',
      title: 'Play a Waiting Arcade Round',
      target: 1,
      progress: 0,
      xpReward: 60,
      completed: false,
    },
    {
      id: 'use_studio_or_voice',
      title: 'Launch Studio or Live Voice',
      target: 1,
      progress: 0,
      xpReward: 90,
      completed: false,
    },
  ];
}

function storageKey(scopeKey: string): string {
  return `apexnova_engagement_v1_${scopeKey}`;
}

export function getLevelInfo(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  rankTitle: string;
  rankAccent: string;
} {
  // Smooth rewarding curve: 150 XP for Lv 2, +75 XP per level
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  let needed = 150;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = 150 + (level - 1) * 75;
  }
  let rank = RANK_LADDER[0];
  for (const r of RANK_LADDER) {
    if (level >= r.minLevel) rank = r;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
    rankTitle: rank.title,
    rankAccent: rank.accent,
  };
}

export function loadEngagementState(scopeKey: string): EngagementState {
  const today = todayKey();
  const fallback: EngagementState = {
    xp: 0,
    totalPrompts: 0,
    totalCreations: 0,
    totalArcadeGames: 0,
    streakDays: 1,
    lastActiveDay: today,
    streakPoppedToday: false,
    questDate: today,
    quests: createFreshDailyQuests(),
    claimedMilestones: [],
    dailyGoalTarget: 10,
    dailyPromptsToday: 0,
    dailyGoalCelebratedDate: null,
  };

  try {
    const raw = localStorage.getItem(storageKey(scopeKey));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<EngagementState>;
    const lastDay = typeof parsed.lastActiveDay === 'string' ? parsed.lastActiveDay : today;
    let streakDays = Math.max(1, Number(parsed.streakDays || 1));
    let streakPoppedToday = Boolean(parsed.streakPoppedToday && lastDay === today);
    if (lastDay !== today) {
      if (lastDay === yesterdayKey()) {
        streakDays += 1;
        streakPoppedToday = true;
      } else {
        streakDays = 1;
        streakPoppedToday = false;
      }
    }

    const isSameDay = parsed.questDate === today;
    const quests =
      isSameDay && Array.isArray(parsed.quests) && parsed.quests.length === 4
        ? parsed.quests
        : createFreshDailyQuests();

    const dailyGoalTarget = Math.max(
      1,
      Math.min(200, Math.round(Number(parsed.dailyGoalTarget || 10)))
    );
    const dailyPromptsToday = isSameDay
      ? Math.max(0, Math.round(Number(parsed.dailyPromptsToday || 0)))
      : 0;

    const next: EngagementState = {
      xp: Math.max(0, Number(parsed.xp || 0)),
      totalPrompts: Math.max(0, Number(parsed.totalPrompts || 0)),
      totalCreations: Math.max(0, Number(parsed.totalCreations || 0)),
      totalArcadeGames: Math.max(0, Number(parsed.totalArcadeGames || 0)),
      streakDays,
      lastActiveDay: today,
      streakPoppedToday: streakPoppedToday || streakDays >= 2,
      questDate: today,
      quests,
      claimedMilestones: Array.isArray(parsed.claimedMilestones) ? parsed.claimedMilestones : [],
      dailyGoalTarget,
      dailyPromptsToday,
      dailyGoalCelebratedDate:
        typeof parsed.dailyGoalCelebratedDate === 'string' ? parsed.dailyGoalCelebratedDate : null,
    };
    saveEngagementState(scopeKey, next);
    return next;
  } catch {
    return fallback;
  }
}

export function setDailyPromptGoal(
  scopeKey: string,
  prev: EngagementState,
  target: number
): EngagementState {
  const clamped = Math.max(1, Math.min(200, Math.round(Number(target) || 10)));
  const next: EngagementState = {
    ...prev,
    dailyGoalTarget: clamped,
  };
  saveEngagementState(scopeKey, next);
  return next;
}

export function saveEngagementState(scopeKey: string, state: EngagementState) {
  try {
    localStorage.setItem(storageKey(scopeKey), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function recordEngagementAction(
  scopeKey: string,
  prev: EngagementState,
  action:
    | { type: 'prompt' }
    | { type: 'creation' }
    | { type: 'arcade'; bonusXp?: number }
    | { type: 'studio_or_voice' }
): {
  next: EngagementState;
  xpEarned: number;
  leveledUpTo: number | null;
  completedQuestTitle: string | null;
  dailyGoalReached: boolean;
} {
  const prevLevel = getLevelInfo(prev.xp).level;
  const multiplier = Math.min(2.0, 1 + Math.max(0, prev.streakDays - 1) * 0.1);
  let baseXp = 0;
  let questId: DailyQuestId | null = null;
  let totalPrompts = prev.totalPrompts;
  let totalCreations = prev.totalCreations;
  let totalArcadeGames = prev.totalArcadeGames;

  const today = todayKey();
  const isSameDay = prev.questDate === today;
  let dailyPromptsToday = isSameDay ? prev.dailyPromptsToday : 0;
  let dailyGoalCelebratedDate = prev.dailyGoalCelebratedDate;
  let dailyGoalBonusXp = 0;
  let dailyGoalReached = false;

  if (action.type === 'prompt') {
    baseXp = 25;
    questId = 'send_prompts';
    totalPrompts += 1;
    dailyPromptsToday += 1;
    if (dailyPromptsToday >= prev.dailyGoalTarget && dailyGoalCelebratedDate !== today) {
      dailyGoalCelebratedDate = today;
      dailyGoalBonusXp = 100;
      dailyGoalReached = true;
    }
  } else if (action.type === 'creation') {
    baseXp = 55;
    questId = 'create_asset';
    totalCreations += 1;
  } else if (action.type === 'arcade') {
    baseXp = Math.max(15, Math.min(80, Math.round(action.bonusXp ?? 20)));
    questId = 'play_arcade';
    totalArcadeGames += 1;
  } else if (action.type === 'studio_or_voice') {
    baseXp = 35;
    questId = 'use_studio_or_voice';
  }

  let completedQuestTitle: string | null = null;
  let questBonusXp = 0;

  const baseQuests = isSameDay ? prev.quests : createFreshDailyQuests();
  const quests = baseQuests.map((q) => {
    if (q.id !== questId || q.completed) return q;
    const progress = Math.min(q.target, q.progress + 1);
    const completed = progress >= q.target;
    if (completed && !q.completed) {
      questBonusXp += q.xpReward;
      completedQuestTitle = q.title;
    }
    return { ...q, progress, completed };
  });

  const xpEarned = Math.round(baseXp * multiplier) + questBonusXp + dailyGoalBonusXp;
  const nextXp = prev.xp + xpEarned;
  const nextLevel = getLevelInfo(nextXp).level;

  const next: EngagementState = {
    ...prev,
    xp: nextXp,
    totalPrompts,
    totalCreations,
    totalArcadeGames,
    lastActiveDay: today,
    questDate: today,
    quests,
    dailyPromptsToday,
    dailyGoalCelebratedDate,
  };
  saveEngagementState(scopeKey, next);

  return {
    next,
    xpEarned,
    leveledUpTo: nextLevel > prevLevel ? nextLevel : null,
    completedQuestTitle,
    dailyGoalReached,
  };
}
