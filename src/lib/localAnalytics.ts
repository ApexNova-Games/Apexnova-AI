/**
 * Privacy-First, 100% On-Device Analytics for ApexNova AI
 * - Zero third-party trackers, zero ad SDKs, zero PII transmission.
 * - Opt-outable anytime from Profile -> Privacy Controls.
 * - Powers on-device personalized recommendations in the Discover Hub.
 */

export type ApexFeatureArea =
  | 'genius'
  | 'factcheck'
  | 'gameforge'
  | 'creator'
  | 'command'
  | 'discover';

export interface LocalAnalyticsSnapshot {
  enabled: boolean;
  featureCounts: Record<ApexFeatureArea, number>;
  dailyStreak: number;
  lastActiveDate: string;
  discoveriesLaunched: number;
  referralCode: string;
  referredBy: string | null;
}

const STORAGE_KEY = 'apexnova_local_analytics_v1';

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function generateShortReferralCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'APX-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function createDefaultSnapshot(): LocalAnalyticsSnapshot {
  return {
    enabled: true,
    featureCounts: {
      genius: 0,
      factcheck: 0,
      gameforge: 0,
      creator: 0,
      command: 0,
      discover: 0,
    },
    dailyStreak: 1,
    lastActiveDate: todayIsoDate(),
    discoveriesLaunched: 0,
    referralCode: generateShortReferralCode(),
    referredBy: null,
  };
}

function saveSnapshot(snap: LocalAnalyticsSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore quota errors safely
  }
}

export function getLocalAnalyticsSnapshot(): LocalAnalyticsSnapshot {
  if (typeof window === 'undefined') return createDefaultSnapshot();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultSnapshot();
      saveSnapshot(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<LocalAnalyticsSnapshot>;
    const defaults = createDefaultSnapshot();
    const merged: LocalAnalyticsSnapshot = {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      featureCounts: {
        ...defaults.featureCounts,
        ...(parsed.featureCounts || {}),
      },
      dailyStreak: typeof parsed.dailyStreak === 'number' && parsed.dailyStreak >= 1 ? parsed.dailyStreak : 1,
      lastActiveDate: typeof parsed.lastActiveDate === 'string' ? parsed.lastActiveDate : defaults.lastActiveDate,
      discoveriesLaunched: typeof parsed.discoveriesLaunched === 'number' ? parsed.discoveriesLaunched : 0,
      referralCode:
        typeof parsed.referralCode === 'string' && parsed.referralCode.length >= 4
          ? parsed.referralCode
          : defaults.referralCode,
      referredBy: typeof parsed.referredBy === 'string' ? parsed.referredBy : null,
    };

    // Update local daily check-in streak if calendar day advanced
    const today = todayIsoDate();
    if (merged.enabled && merged.lastActiveDate !== today) {
      const prevMs = Date.parse(`${merged.lastActiveDate}T00:00:00`);
      const todayMs = Date.parse(`${today}T00:00:00`);
      const diffDays = Number.isFinite(prevMs) && Number.isFinite(todayMs)
        ? Math.round((todayMs - prevMs) / 86_400_000)
        : 0;
      merged.dailyStreak = diffDays === 1 ? merged.dailyStreak + 1 : 1;
      merged.lastActiveDate = today;
      saveSnapshot(merged);
    }

    return merged;
  } catch {
    return createDefaultSnapshot();
  }
}

export function recordFeatureUse(area: ApexFeatureArea, isDiscoveryLaunch = false): void {
  if (typeof window === 'undefined') return;
  const snap = getLocalAnalyticsSnapshot();
  if (!snap.enabled) return;
  snap.featureCounts[area] = (snap.featureCounts[area] || 0) + 1;
  if (isDiscoveryLaunch) {
    snap.discoveriesLaunched += 1;
  }
  saveSnapshot(snap);
}

export function setLocalAnalyticsEnabled(enabled: boolean): LocalAnalyticsSnapshot {
  const snap = getLocalAnalyticsSnapshot();
  snap.enabled = enabled;
  saveSnapshot(snap);
  return snap;
}

export function clearLocalAnalytics(): LocalAnalyticsSnapshot {
  const existing = getLocalAnalyticsSnapshot();
  const cleared: LocalAnalyticsSnapshot = {
    ...createDefaultSnapshot(),
    enabled: existing.enabled,
    referralCode: existing.referralCode,
    referredBy: null,
  };
  saveSnapshot(cleared);
  return cleared;
}

export function captureInboundReferral(refCode: string | null): boolean {
  if (!refCode) return false;
  const cleaned = refCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (cleaned.length < 3) return false;
  const snap = getLocalAnalyticsSnapshot();
  if (snap.referralCode === cleaned || snap.referredBy === cleaned) return false;
  snap.referredBy = cleaned;
  saveSnapshot(snap);
  return true;
}

export function getTopAffinityAreas(snap: LocalAnalyticsSnapshot): ApexFeatureArea[] {
  const areas: ApexFeatureArea[] = ['genius', 'factcheck', 'gameforge', 'creator', 'command'];
  return [...areas].sort((a, b) => (snap.featureCounts[b] || 0) - (snap.featureCounts[a] || 0));
}
