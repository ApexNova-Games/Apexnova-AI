import type { EntitlementTier } from '../types/apex';

export type CreationQuotaKey =
  | 'visual'
  | 'video'
  | 'music'
  | 'presentation'
  | 'report'
  | 'spreadsheet'
  | 'document'
  | 'transcribe'
  | 'maps';

export interface TierMediaLimits {
  visual: number;
  video: number;
  music: number;
  presentation: number;
  report: number;
  spreadsheet: number;
  document: number;
  transcribe: number;
  maps: number;
}

export const TIER_MEDIA_LIMITS: Record<EntitlementTier, TierMediaLimits> = {
  free: {
    visual: 5,
    video: 2,
    music: 3,
    presentation: 2,
    report: 3,
    spreadsheet: 5,
    document: 5,
    transcribe: 10,
    maps: 15,
  },
  starter: {
    visual: 40,
    video: 8,
    music: 15,
    presentation: 10,
    report: 20,
    spreadsheet: 35,
    document: 35,
    transcribe: 60,
    maps: 80,
  },
  plus: {
    visual: 120,
    video: 20,
    music: 40,
    presentation: 30,
    report: 60,
    spreadsheet: 100,
    document: 100,
    transcribe: 200,
    maps: 250,
  },
  pro: {
    visual: 350,
    video: 50,
    music: 100,
    presentation: 80,
    report: 150,
    spreadsheet: 250,
    document: 250,
    transcribe: 500,
    maps: 600,
  },
  ultra: {
    visual: 1000,
    video: 150,
    music: 300,
    presentation: 250,
    report: 400,
    spreadsheet: 700,
    document: 700,
    transcribe: 1500,
    maps: 2000,
  },
  sovereign: {
    visual: 5000,
    video: 500,
    music: 1000,
    presentation: 1000,
    report: 1500,
    spreadsheet: 3000,
    document: 3000,
    transcribe: 5000,
    maps: 5000,
  },
  founder: {
    visual: 600,
    video: 80,
    music: 160,
    presentation: 120,
    report: 220,
    spreadsheet: 400,
    document: 400,
    transcribe: 800,
    maps: 1000,
  },
};

export const QUOTA_LABELS: Record<CreationQuotaKey, string> = {
  visual: 'Visuals & Image Edits',
  video: 'AI Videos & Animations',
  music: 'AI Music Tracks',
  presentation: 'Presentations',
  report: 'Executive Reports',
  spreadsheet: 'Excel Spreadsheets',
  document: 'Rich Documents',
  transcribe: 'Audio Transcriptions',
  maps: 'Maps & Places Lookups',
};

type UsageBucket = Record<CreationQuotaKey, number>;

const EMPTY_BUCKET: UsageBucket = {
  visual: 0,
  video: 0,
  music: 0,
  presentation: 0,
  report: 0,
  spreadsheet: 0,
  document: 0,
  transcribe: 0,
  maps: 0,
};

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function storageKey(scopeKey: string): string {
  return `apexnova_media_usage_v1_${scopeKey}_${currentMonthKey()}`;
}

export function loadMonthlyUsage(scopeKey: string): UsageBucket {
  try {
    const raw = localStorage.getItem(storageKey(scopeKey));
    if (!raw) return { ...EMPTY_BUCKET };
    const parsed = JSON.parse(raw) as Partial<UsageBucket>;
    return {
      visual: Number(parsed.visual || 0),
      video: Number(parsed.video || 0),
      music: Number(parsed.music || 0),
      presentation: Number(parsed.presentation || 0),
      report: Number(parsed.report || 0),
      spreadsheet: Number(parsed.spreadsheet || 0),
      document: Number(parsed.document || 0),
      transcribe: Number(parsed.transcribe || 0),
      maps: Number(parsed.maps || 0),
    };
  } catch {
    return { ...EMPTY_BUCKET };
  }
}

export function incrementMonthlyUsage(scopeKey: string, key: CreationQuotaKey): UsageBucket {
  const current = loadMonthlyUsage(scopeKey);
  const next: UsageBucket = {
    ...current,
    [key]: (current[key] || 0) + 1,
  };
  try {
    localStorage.setItem(storageKey(scopeKey), JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function getQuotaStatus(
  scopeKey: string,
  tier: EntitlementTier,
  key: CreationQuotaKey,
  isOwnerAdmin: boolean
): { used: number; limit: number; remaining: number; exceeded: boolean } {
  const effectiveTier: EntitlementTier = isOwnerAdmin ? 'sovereign' : tier;
  const limits = TIER_MEDIA_LIMITS[effectiveTier] ?? TIER_MEDIA_LIMITS.free;
  const usage = loadMonthlyUsage(scopeKey);
  const used = usage[key] || 0;
  const limit = limits[key];
  const remaining = Math.max(0, limit - used);
  return {
    used,
    limit,
    remaining,
    exceeded: !isOwnerAdmin && used >= limit,
  };
}
