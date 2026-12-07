import { apiFetch } from './apiBase';

export type ServerSubscriptionTierId =
  | 'free'
  | 'starter'
  | 'plus'
  | 'pro'
  | 'ultra'
  | 'sovereign'
  | 'founder';

export interface EffectiveServerSubscription {
  tier: ServerSubscriptionTierId;
  isActive: boolean;
  status: 'active' | 'trial' | 'expired' | 'revoked';
  source: 'owner_grant' | 'upi' | 'crypto' | 'google_play' | 'trial' | 'reward' | 'none';
  planName: string;
  expiresAt: string | null;
  updatedAt: string | null;
}

export interface OwnerLiveOnlineUser {
  uid: string;
  email: string | null;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  currentView: string;
  device: string;
  connectedAt: string;
  lastSeenAt: string;
  isWebSocketConnected: boolean;
  subscriptionTier: ServerSubscriptionTierId;
  subscriptionStatus: 'active' | 'trial' | 'expired' | 'revoked';
}

export interface OwnerLiveOnlineGuest {
  sessionId: string;
  currentView: string;
  device: string;
  connectedAt: string;
  lastSeenAt: string;
}

export interface OwnerSubscriberRecord {
  id: string;
  key: string;
  uid: string | null;
  email: string | null;
  displayName: string | null;
  tier: ServerSubscriptionTierId;
  status: 'active' | 'trial' | 'expired' | 'revoked';
  source: 'owner_grant' | 'upi' | 'crypto' | 'google_play' | 'trial' | 'reward' | 'none';
  planName: string;
  grantedBy: string;
  note: string;
  startedAt: string;
  expiresAt: string | null;
  updatedAt: string;
}

export interface OwnerDirectoryUser {
  uid: string;
  email: string | null;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  isOnline: boolean;
  device: string;
  currentView: string;
  joinedAt: string | null;
  lastSeenAt: string | null;
  totalOnlineSeconds: number;
  subscriptionTier: ServerSubscriptionTierId;
  subscriptionStatus: 'active' | 'trial' | 'expired' | 'revoked';
  subscriptionSource: 'owner_grant' | 'upi' | 'crypto' | 'google_play' | 'trial' | 'reward' | 'none';
  subscriptionPlanName: string;
  subscriptionExpiresAt: string | null;
  subscriptionKey: string;
  transactionsCount: number;
  totalSpentInrPaise: number;
}

export interface OwnerDashboardData {
  overview: {
    totalUsers: number;
    onlineUsersCount: number;
    onlineSignedInCount: number;
    onlineGuestsCount: number;
    activeSubscribersCount: number;
    activeTrialsCount: number;
    pendingTransactionsCount: number;
    completedTransactionsCount: number;
    confirmedRevenueInrPaise: number;
    confirmedRevenueInrFormatted: string;
    serverTimeIso: string;
  };
  onlineUsers: OwnerLiveOnlineUser[];
  activeGuests: OwnerLiveOnlineGuest[];
  subscribers: OwnerSubscriberRecord[];
  users: OwnerDirectoryUser[];
  recentTransactions: Array<{
    id: string;
    transactionId: string;
    buyerUid: string | null;
    buyerName: string | null;
    itemName: string;
    amountInrPaise: number;
    amountInrFormatted: string;
    paymentMethod: string;
    status: string;
    createdAt: string | null;
  }>;
}

function getOrCreateGuestPresenceId(): string {
  try {
    const key = 'apexnova_presence_guest_sid';
    const existing = window.sessionStorage.getItem(key);
    if (existing && existing.length >= 8) return existing;
    const next = `gst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, next);
    return next;
  } catch {
    return `gst_${Date.now().toString(36)}`;
  }
}

export async function sendPresenceHeartbeat(params: {
  idToken?: string | null;
  currentView?: string;
}): Promise<void> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (params.idToken) {
      headers.Authorization = `Bearer ${params.idToken}`;
    }
    await apiFetch('/api/presence/heartbeat', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        currentView: params.currentView || 'workspace',
        guestSessionId: params.idToken ? undefined : getOrCreateGuestPresenceId(),
      }),
    });
  } catch {
    // Silent background telemetry; never disrupt user flow
  }
}

export async function fetchMyServerSubscription(
  idToken: string
): Promise<EffectiveServerSubscription | null> {
  try {
    const res = await apiFetch('/api/me/subscription', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      subscription?: EffectiveServerSubscription;
    };
    return data.subscription || null;
  } catch {
    return null;
  }
}

export async function fetchOwnerBackendDashboard(idToken: string): Promise<OwnerDashboardData> {
  const res = await apiFetch('/api/owner/dashboard', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    dashboard?: OwnerDashboardData;
    error?: string;
  };
  if (!res.ok || !data.dashboard) {
    throw new Error(data.error || 'Unable to load owner backend dashboard.');
  }
  return data.dashboard;
}

export async function grantUserSubscriptionAsOwner(
  idToken: string,
  payload: {
    uid?: string | null;
    email?: string | null;
    displayName?: string | null;
    tier: ServerSubscriptionTierId;
    durationDays: number | null;
    status?: 'active' | 'trial' | 'revoked';
    note?: string;
  }
): Promise<OwnerSubscriberRecord> {
  const res = await apiFetch('/api/owner/subscriptions/grant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    subscription?: OwnerSubscriberRecord;
    error?: string;
  };
  if (!res.ok || !data.subscription) {
    throw new Error(data.error || 'Unable to update subscription.');
  }
  return data.subscription;
}

export async function revokeUserSubscriptionAsOwner(
  idToken: string,
  keyOrUidOrEmail: string
): Promise<void> {
  const res = await apiFetch(
    `/api/owner/subscriptions/${encodeURIComponent(keyOrUidOrEmail)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }
  );
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to revoke subscription.');
  }
}
