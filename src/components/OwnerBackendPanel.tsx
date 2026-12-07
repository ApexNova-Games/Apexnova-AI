import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Wifi,
} from 'lucide-react';
import {
  fetchOwnerBackendDashboard,
  grantUserSubscriptionAsOwner,
  revokeUserSubscriptionAsOwner,
  type OwnerDashboardData,
  type OwnerDirectoryUser,
  type ServerSubscriptionTierId,
} from '../lib/ownerBackendClient';

interface OwnerBackendPanelProps {
  idToken: string;
}

const TIER_OPTIONS: Array<{ value: ServerSubscriptionTierId; label: string }> = [
  { value: 'starter', label: 'Starter (₹50 / Starter)' },
  { value: 'plus', label: 'Plus (₹99 / Plus)' },
  { value: 'pro', label: 'Pro' },
  { value: 'ultra', label: 'Ultra' },
  { value: 'sovereign', label: 'Sovereign' },
  { value: 'founder', label: 'Founder' },
  { value: 'free', label: 'Free (Remove Plan)' },
];

const DURATION_OPTIONS: Array<{ value: string; label: string; days: number | null }> = [
  { value: '7', label: '7 Days', days: 7 },
  { value: '30', label: '30 Days (1 Month)', days: 30 },
  { value: '90', label: '90 Days (3 Months)', days: 90 },
  { value: '120', label: '120 Days (Semester)', days: 120 },
  { value: '365', label: '365 Days (1 Year)', days: 365 },
  { value: 'lifetime', label: 'Lifetime (No Expiry)', days: null },
];

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

function formatExpiry(iso?: string | null): string {
  if (!iso) return 'Lifetime';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDurationMinutes(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0m';
  const mins = Math.round(totalSeconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = (mins / 60).toFixed(1);
  return `${hrs}h`;
}

function tierBadgeClass(tier: ServerSubscriptionTierId): string {
  switch (tier) {
    case 'founder':
    case 'sovereign':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30';
    case 'ultra':
      return 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/30';
    case 'pro':
      return 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30';
    case 'plus':
    case 'starter':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30';
    default:
      return 'bg-slate-200/70 dark:bg-[#17233D] text-slate-600 dark:text-[#9AA9C6] border-slate-300/60 dark:border-[#243456]';
  }
}

export const OwnerBackendPanel: React.FC<OwnerBackendPanelProps> = ({ idToken }) => {
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<'online' | 'subscribers' | 'users'>('online');
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'paid' | 'free'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Grant / Edit subscription form
  const [targetEmail, setTargetEmail] = useState('');
  const [targetUid, setTargetUid] = useState('');
  const [targetName, setTargetName] = useState('');
  const [grantTier, setGrantTier] = useState<ServerSubscriptionTierId>('plus');
  const [grantDuration, setGrantDuration] = useState<string>('30');
  const [grantStatus, setGrantStatus] = useState<'active' | 'trial'>('active');
  const [grantNote, setGrantNote] = useState('');
  const [savingGrant, setSavingGrant] = useState(false);
  const [grantFeedback, setGrantFeedback] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snapshot = await fetchOwnerBackendDashboard(idToken);
      setData(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load backend data.');
    } finally {
      setLoading(false);
    }
  }, [idToken]);

  useEffect(() => {
    void loadDashboard();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadDashboard();
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadDashboard]);

  const handleCopy = (val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedId(val);
    window.setTimeout(() => setCopiedId((prev) => (prev === val ? null : prev)), 1600);
  };

  const prefillUserForSubscription = (u: OwnerDirectoryUser) => {
    setTargetEmail(u.email || '');
    setTargetUid(u.uid.startsWith('email:') ? '' : u.uid);
    setTargetName(u.displayName || '');
    setGrantTier(u.subscriptionTier === 'free' ? 'plus' : u.subscriptionTier);
    setGrantFeedback(null);
    setGrantError(null);
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmail.trim() && !targetUid.trim()) {
      setGrantError('Enter a user email or UID first.');
      return;
    }
    setSavingGrant(true);
    setGrantError(null);
    setGrantFeedback(null);
    try {
      const dur = DURATION_OPTIONS.find((d) => d.value === grantDuration);
      const updated = await grantUserSubscriptionAsOwner(idToken, {
        email: targetEmail.trim() || null,
        uid: targetUid.trim() || null,
        displayName: targetName.trim() || null,
        tier: grantTier,
        durationDays: grantTier === 'free' ? null : dur ? dur.days : 30,
        status: grantTier === 'free' ? 'revoked' : grantStatus,
        note: grantNote.trim() || undefined,
      });
      setGrantFeedback(
        `Updated ${updated.email || updated.uid} → ${updated.tier.toUpperCase()} (${
          updated.expiresAt ? `until ${formatExpiry(updated.expiresAt)}` : 'Lifetime'
        })`
      );
      setGrantNote('');
      await loadDashboard();
    } catch (err) {
      setGrantError(err instanceof Error ? err.message : 'Failed to save subscription.');
    } finally {
      setSavingGrant(false);
    }
  };

  const handleRevoke = async (keyOrId: string, label: string) => {
    setGrantError(null);
    setGrantFeedback(null);
    try {
      await revokeUserSubscriptionAsOwner(idToken, keyOrId);
      setGrantFeedback(`Revoked subscription for ${label} back to Free.`);
      await loadDashboard();
    } catch (err) {
      setGrantError(err instanceof Error ? err.message : 'Failed to revoke subscription.');
    }
  };

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = search.trim().toLowerCase();
    return list.filter((u) => {
      if (tierFilter === 'paid' && u.subscriptionTier === 'free') return false;
      if (tierFilter === 'free' && u.subscriptionTier !== 'free') return false;
      if (!q) return true;
      return (
        (u.email && u.email.toLowerCase().includes(q)) ||
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        (u.username && u.username.toLowerCase().includes(q)) ||
        u.subscriptionTier.toLowerCase().includes(q)
      );
    });
  }, [data, search, tierFilter]);

  const overview = data?.overview;

  return (
    <div className="space-y-4">
      {/* Live Owner Backend KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 dark:bg-emerald-500/10 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <span>Online Right Now</span>
            <Wifi className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold tabular-nums mt-1 text-emerald-700 dark:text-emerald-300">
            {overview?.onlineUsersCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-[#9BB0D4] tabular-nums mt-0.5">
            {overview?.onlineSignedInCount ?? 0} signed in · {overview?.onlineGuestsCount ?? 0} guests
          </div>
        </div>

        <div className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/8 dark:bg-[#2E7BFF]/10 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
            <span>Active Subscribers</span>
            <Crown className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
            {overview?.activeSubscribersCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums mt-0.5">
            {overview?.activeTrialsCount ?? 0} active trials
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
            <span>Registered Users</span>
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
            {overview?.totalUsers ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
            Synced live directory
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
            <span>Verified Orders</span>
            <Activity className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
            ₹{overview?.confirmedRevenueInrFormatted || '0.00'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums mt-0.5">
            {overview?.completedTransactionsCount ?? 0} paid · {overview?.pendingTransactionsCount ?? 0} pending
          </div>
        </div>
      </div>

      {/* Grant / Assign Subscription Form */}
      <form
        onSubmit={handleGrantSubmit}
        className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/80 dark:bg-[#0E162B] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
              <ShieldCheck className="w-4 h-4 text-[#2E7BFF]" />
              <span>Grant or Manage Any User’s Subscription</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
              Enter a user’s email or UID (or click “Manage” on any row below). Changes activate immediately on the server when they use ApexNova AI.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#090F1E] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Live</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <input
            type="email"
            value={targetEmail}
            onChange={(e) => setTargetEmail(e.target.value)}
            placeholder="User email (e.g. user@gmail.com)"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
          />
          <input
            type="text"
            value={targetUid}
            onChange={(e) => setTargetUid(e.target.value)}
            placeholder="Or Firebase UID (optional)"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-mono"
          />
          <select
            value={grantTier}
            onChange={(e) => setGrantTier(e.target.value as ServerSubscriptionTierId)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-semibold"
          >
            {TIER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={grantDuration}
            onChange={(e) => setGrantDuration(e.target.value)}
            disabled={grantTier === 'free'}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs disabled:opacity-50"
          >
            {DURATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={grantStatus}
            onChange={(e) => setGrantStatus(e.target.value as 'active' | 'trial')}
            disabled={grantTier === 'free'}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs disabled:opacity-50"
          >
            <option value="active">Paid / Active Plan</option>
            <option value="trial">Free Trial</option>
          </select>
          <input
            type="text"
            value={grantNote}
            onChange={(e) => setGrantNote(e.target.value)}
            placeholder="Note (e.g. UPI paid, Play tester, giveaway)"
            className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
          />
          <button
            type="submit"
            disabled={savingGrant}
            className="h-9 px-4 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {savingGrant ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>Save Subscription</span>
          </button>
        </div>

        {grantFeedback && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{grantFeedback}</span>
          </div>
        )}
        {grantError && (
          <div className="text-xs font-medium text-rose-600 dark:text-rose-400">{grantError}</div>
        )}
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Section Tabs: Live Online / Subscribers / All Users */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0E162B] border border-slate-200 dark:border-[#1C2742]">
          <button
            type="button"
            onClick={() => setSection('online')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              section === 'online'
                ? 'bg-[#2E7BFF] text-white'
                : 'text-slate-600 dark:text-[#94A3C2]'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>Online ({overview?.onlineUsersCount ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('subscribers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              section === 'subscribers'
                ? 'bg-[#2E7BFF] text-white'
                : 'text-slate-600 dark:text-[#94A3C2]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Subscribers ({data?.subscribers.length ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('users')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              section === 'users'
                ? 'bg-[#2E7BFF] text-white'
                : 'text-slate-600 dark:text-[#94A3C2]'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>All Users ({data?.users.length ?? 0})</span>
          </button>
        </div>

        {section === 'users' && (
          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search email, name, UID…"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
              />
            </div>
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'all' | 'paid' | 'free')}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs"
            >
              <option value="all">All Plans</option>
              <option value="paid">Paid Only</option>
              <option value="free">Free Only</option>
            </select>
          </div>
        )}
      </div>

      {/* Section 1: Online Right Now */}
      {section === 'online' && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0A1122] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1C2742] flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              Live Signed-In Users ({data?.onlineUsers.length ?? 0})
            </span>
            <span className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
              + {overview?.onlineGuestsCount ?? 0} active anonymous guests
            </span>
          </div>
          {loading && !data ? (
            <div className="p-6 text-center text-xs text-slate-500 inline-flex items-center justify-center gap-2 w-full">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading live presence…</span>
            </div>
          ) : (data?.onlineUsers.length ?? 0) === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
              No signed-in users detected in the last 2 minutes. Active guests: {overview?.onlineGuestsCount ?? 0}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0E162B] text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                  <tr>
                    <th className="py-2 px-3">User</th>
                    <th className="py-2 px-3">Plan</th>
                    <th className="py-2 px-3">Device / View</th>
                    <th className="py-2 px-3">Last Pulse</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#15203B]">
                  {data?.onlineUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/80 dark:hover:bg-[#0F1930]/60">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {u.displayName}
                              {u.username ? (
                                <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                  @{u.username}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                              {u.email || u.uid}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${tierBadgeClass(
                            u.subscriptionTier
                          )}`}
                        >
                          {u.subscriptionTier}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-[#9AA9C6]">
                        {u.device} · {u.currentView}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] tabular-nums text-slate-500 dark:text-[#8E9FBE]">
                        {formatRelativeTime(u.lastSeenAt)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setTargetEmail(u.email || '');
                            setTargetUid(u.uid);
                            setTargetName(u.displayName);
                            setGrantTier(u.subscriptionTier === 'free' ? 'plus' : u.subscriptionTier);
                          }}
                          className="px-2.5 py-1 rounded-md border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-[11px] font-semibold"
                        >
                          Manage Plan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Section 2: Active & Recent Subscribers */}
      {section === 'subscribers' && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0A1122] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1C2742] text-xs font-semibold text-slate-900 dark:text-white">
            Subscribers Registry ({data?.subscribers.length ?? 0})
          </div>
          {(data?.subscribers.length ?? 0) === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
              No active subscribers recorded yet. Use the form above to grant any user a plan, or approve UPI/Crypto orders.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0E162B] text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                  <tr>
                    <th className="py-2 px-3">Subscriber</th>
                    <th className="py-2 px-3">Plan &amp; Status</th>
                    <th className="py-2 px-3">Source</th>
                    <th className="py-2 px-3">Expires</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#15203B]">
                  {data?.subscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/80 dark:hover:bg-[#0F1930]/60">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {sub.displayName || sub.email || sub.uid || 'Subscriber'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] font-mono">
                          {sub.email || sub.uid}
                        </div>
                        {sub.note && (
                          <div className="text-[10px] text-slate-400 mt-0.5">{sub.note}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${tierBadgeClass(
                              sub.tier
                            )}`}
                          >
                            {sub.tier}
                          </span>
                          <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-[#8E9FBE]">
                            {sub.status}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-[#9AA9C6] capitalize">
                        {sub.source.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] tabular-nums text-slate-600 dark:text-[#9AA9C6]">
                        {formatExpiry(sub.expiresAt)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetEmail(sub.email || '');
                              setTargetUid(sub.uid || '');
                              setTargetName(sub.displayName || '');
                              setGrantTier(sub.tier);
                            }}
                            className="px-2 py-1 rounded-md border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-[11px] font-semibold"
                          >
                            Edit
                          </button>
                          {sub.source !== 'google_play' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleRevoke(sub.key, sub.email || sub.uid || 'user')
                              }
                              title="Revoke subscription"
                              className="p-1 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Section 3: Full Registered Users Directory */}
      {section === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0A1122] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1C2742] text-xs font-semibold text-slate-900 dark:text-white">
            All Users ({filteredUsers.length})
          </div>
          {filteredUsers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
              No matching users found.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto apex-scroll">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0E162B] text-[11px] text-slate-500 dark:text-[#8E9FBE] sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Account Info</th>
                    <th className="py-2 px-3">Subscription</th>
                    <th className="py-2 px-3">Activity</th>
                    <th className="py-2 px-3">Orders</th>
                    <th className="py-2 px-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#15203B]">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/80 dark:hover:bg-[#0F1930]/60">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              u.isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {u.displayName}
                              {u.username ? (
                                <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                  @{u.username}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                              {u.email || 'No email'}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(u.uid)}
                              className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-[#2E7BFF] mt-0.5"
                            >
                              <span>UID: {u.uid.slice(0, 14)}…</span>
                              {copiedId === u.uid ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${tierBadgeClass(
                            u.subscriptionTier
                          )}`}
                        >
                          {u.subscriptionTier}
                        </span>
                        {u.subscriptionTier !== 'free' && (
                          <div className="text-[10px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                            {formatExpiry(u.subscriptionExpiresAt)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-[#9AA9C6]">
                        <div>{u.isOnline ? 'Online now' : formatRelativeTime(u.lastSeenAt)}</div>
                        <div className="text-[10px] text-slate-400">
                          {u.device} · {formatDurationMinutes(u.totalOnlineSeconds)} total
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] tabular-nums text-slate-600 dark:text-[#9AA9C6]">
                        <div>₹{(u.totalSpentInrPaise / 100).toFixed(0)}</div>
                        <div className="text-[10px] text-slate-400">{u.transactionsCount} orders</div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => prefillUserForSubscription(u)}
                          className="px-2.5 py-1 rounded-md border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#7EB0FF] text-[11px] font-semibold"
                        >
                          Grant Plan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
