import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const COMMS_STATE_FILE = path.join(DATA_DIR, 'comms-state.json');

export type ContactPrivacyLevel = 'everyone' | 'friends_only' | 'nobody';

export interface UserCommsPreferences {
  whoCanMessage: ContactPrivacyLevel;
  showOnlineStatus: boolean;
  showLastActive: boolean;
  notifyDms: boolean;
  notifyGroups: boolean;
  notifyCalls: boolean;
  notifyAiReplies: boolean;
  updatedAt: number;
}

export interface CommsAbuseReport {
  id: string;
  reporterUid: string;
  targetUid: string;
  serverId?: string | null;
  messageId?: string | null;
  category: 'spam' | 'harassment' | 'impersonation' | 'inappropriate' | 'other';
  details: string;
  createdAt: number;
}

export interface CallHistoryEntry {
  id: string;
  serverId: string;
  serverName: string;
  isDirectMessage: boolean;
  callerUid: string;
  callerName: string;
  participantUids: string[];
  videoEnabled: boolean;
  status: 'ringing' | 'active' | 'completed' | 'missed' | 'declined';
  startedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  durationSec: number;
}

interface PersistedCommsState {
  version: 1;
  preferences: Record<string, UserCommsPreferences>;
  /** blockerUid -> blockedUid[] */
  blocks: Record<string, string[]>;
  /** serverId -> userUid -> lastReadTimestampMs */
  readReceipts: Record<string, Record<string, number>>;
  /** userUid -> muted serverId[] */
  mutedServers: Record<string, string[]>;
  /** serverId -> validated /api/uploads/media/<file> avatar image URL */
  groupAvatars: Record<string, string>;
  reports: CommsAbuseReport[];
  callHistory: CallHistoryEntry[];
}

export const DEFAULT_COMMS_PREFERENCES: UserCommsPreferences = {
  whoCanMessage: 'everyone',
  showOnlineStatus: true,
  showLastActive: true,
  notifyDms: true,
  notifyGroups: true,
  notifyCalls: true,
  notifyAiReplies: true,
  updatedAt: 0,
};

let stateCache: PersistedCommsState | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function emptyState(): PersistedCommsState {
  return {
    version: 1,
    preferences: {},
    blocks: {},
    readReceipts: {},
    mutedServers: {},
    groupAvatars: {},
    reports: [],
    callHistory: [],
  };
}

function loadState(): PersistedCommsState {
  if (stateCache) return stateCache;
  try {
    ensureDataDir();
    if (!fs.existsSync(COMMS_STATE_FILE)) {
      stateCache = emptyState();
      return stateCache;
    }
    const raw = fs.readFileSync(COMMS_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedCommsState>;
    stateCache = {
      version: 1,
      preferences: parsed.preferences && typeof parsed.preferences === 'object' ? parsed.preferences : {},
      blocks: parsed.blocks && typeof parsed.blocks === 'object' ? parsed.blocks : {},
      readReceipts: parsed.readReceipts && typeof parsed.readReceipts === 'object' ? parsed.readReceipts : {},
      mutedServers: parsed.mutedServers && typeof parsed.mutedServers === 'object' ? parsed.mutedServers : {},
      groupAvatars: parsed.groupAvatars && typeof parsed.groupAvatars === 'object' ? parsed.groupAvatars : {},
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      callHistory: Array.isArray(parsed.callHistory) ? parsed.callHistory : [],
    };
    return stateCache;
  } catch {
    stateCache = emptyState();
    return stateCache;
  }
}

function saveState(state: PersistedCommsState): void {
  try {
    ensureDataDir();
    if (state.reports.length > 500) {
      state.reports = state.reports.slice(-500);
    }
    if (state.callHistory.length > 1000) {
      state.callHistory = state.callHistory.slice(-1000);
    }
    const tmp = `${COMMS_STATE_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, COMMS_STATE_FILE);
    stateCache = state;
  } catch {
    // non-fatal on read-only environments
  }
}

export function getUserCommsPreferences(uid: string): UserCommsPreferences {
  const state = loadState();
  const saved = state.preferences[uid];
  return saved ? { ...DEFAULT_COMMS_PREFERENCES, ...saved } : { ...DEFAULT_COMMS_PREFERENCES };
}

export function updateUserCommsPreferences(
  uid: string,
  patch: Partial<UserCommsPreferences>
): UserCommsPreferences {
  const state = loadState();
  const current = getUserCommsPreferences(uid);
  const validPrivacy = new Set<ContactPrivacyLevel>(['everyone', 'friends_only', 'nobody']);
  const next: UserCommsPreferences = {
    whoCanMessage:
      patch.whoCanMessage && validPrivacy.has(patch.whoCanMessage)
        ? patch.whoCanMessage
        : current.whoCanMessage,
    showOnlineStatus:
      typeof patch.showOnlineStatus === 'boolean' ? patch.showOnlineStatus : current.showOnlineStatus,
    showLastActive:
      typeof patch.showLastActive === 'boolean' ? patch.showLastActive : current.showLastActive,
    notifyDms: typeof patch.notifyDms === 'boolean' ? patch.notifyDms : current.notifyDms,
    notifyGroups: typeof patch.notifyGroups === 'boolean' ? patch.notifyGroups : current.notifyGroups,
    notifyCalls: typeof patch.notifyCalls === 'boolean' ? patch.notifyCalls : current.notifyCalls,
    notifyAiReplies:
      typeof patch.notifyAiReplies === 'boolean' ? patch.notifyAiReplies : current.notifyAiReplies,
    updatedAt: Date.now(),
  };
  state.preferences[uid] = next;
  saveState(state);
  return next;
}

export function listBlockedUsers(uid: string): string[] {
  const state = loadState();
  return Array.isArray(state.blocks[uid]) ? [...state.blocks[uid]] : [];
}

export function isBlockedEitherWay(uidA: string, uidB: string): boolean {
  if (!uidA || !uidB || uidA === uidB) return false;
  const state = loadState();
  const aBlocks = state.blocks[uidA] || [];
  const bBlocks = state.blocks[uidB] || [];
  return aBlocks.includes(uidB) || bBlocks.includes(uidA);
}

export function blockUser(actorUid: string, targetUid: string): string[] {
  if (!actorUid || !targetUid || actorUid === targetUid) {
    throw new Error('Cannot block yourself.');
  }
  const state = loadState();
  const list = new Set(state.blocks[actorUid] || []);
  list.add(targetUid);
  state.blocks[actorUid] = Array.from(list);
  saveState(state);
  return state.blocks[actorUid];
}

export function unblockUser(actorUid: string, targetUid: string): string[] {
  const state = loadState();
  const list = (state.blocks[actorUid] || []).filter((id) => id !== targetUid);
  state.blocks[actorUid] = list;
  saveState(state);
  return list;
}

export function submitCommsAbuseReport(params: {
  reporterUid: string;
  targetUid: string;
  serverId?: string | null;
  messageId?: string | null;
  category?: string;
  details: string;
}): CommsAbuseReport {
  if (!params.targetUid || params.targetUid === params.reporterUid) {
    throw new Error('Invalid user selected for report.');
  }
  const validCategories = new Set(['spam', 'harassment', 'impersonation', 'inappropriate', 'other']);
  const category = (
    params.category && validCategories.has(params.category) ? params.category : 'other'
  ) as CommsAbuseReport['category'];
  const details = String(params.details || '').trim().slice(0, 1000);
  if (details.length < 3) {
    throw new Error('Please provide a short reason for your report.');
  }
  const state = loadState();
  const report: CommsAbuseReport = {
    id: `rep_${crypto.randomBytes(6).toString('hex')}`,
    reporterUid: params.reporterUid,
    targetUid: params.targetUid,
    serverId: params.serverId ? String(params.serverId).slice(0, 80) : null,
    messageId: params.messageId ? String(params.messageId).slice(0, 80) : null,
    category,
    details,
    createdAt: Date.now(),
  };
  state.reports.push(report);
  saveState(state);
  return report;
}

export function markServerReadForUser(serverId: string, uid: string, readAt = Date.now()): Record<string, number> {
  const state = loadState();
  if (!state.readReceipts[serverId]) {
    state.readReceipts[serverId] = {};
  }
  const prev = state.readReceipts[serverId][uid] || 0;
  state.readReceipts[serverId][uid] = Math.max(prev, readAt);
  saveState(state);
  return { ...state.readReceipts[serverId] };
}

export function getServerReadReceipts(serverId: string): Record<string, number> {
  const state = loadState();
  return { ...(state.readReceipts[serverId] || {}) };
}

export function listMutedServers(uid: string): string[] {
  const state = loadState();
  return Array.isArray(state.mutedServers[uid]) ? [...state.mutedServers[uid]] : [];
}

export function isServerMutedForUser(uid: string, serverId: string): boolean {
  if (!uid || !serverId) return false;
  const state = loadState();
  return Array.isArray(state.mutedServers[uid]) && state.mutedServers[uid].includes(serverId);
}

export function setServerMutedForUser(uid: string, serverId: string, muted: boolean): string[] {
  if (!uid || !serverId) return [];
  const state = loadState();
  const current = new Set(state.mutedServers[uid] || []);
  if (muted) current.add(serverId);
  else current.delete(serverId);
  state.mutedServers[uid] = Array.from(current);
  saveState(state);
  return state.mutedServers[uid];
}

export function getGroupAvatar(serverId: string): string {
  if (!serverId) return '';
  const state = loadState();
  return state.groupAvatars[serverId] || '';
}

export function setGroupAvatar(serverId: string, avatarUrl: string): string {
  const cleanId = String(serverId || '').trim();
  if (!cleanId) throw new Error('Invalid server ID.');
  const trimmed = String(avatarUrl || '').trim();
  if (trimmed) {
    // Only allow safe, server-hosted uploaded image paths (blocks XSS, SSRF, path traversal)
    const isSafeUploadedImage = /^\/api\/uploads\/media\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(trimmed);
    if (!isSafeUploadedImage || trimmed.includes('..')) {
      throw new Error('Group avatar must be an uploaded PNG, JPG, WEBP, or GIF image.');
    }
  }
  const state = loadState();
  if (trimmed) {
    state.groupAvatars[cleanId] = trimmed;
  } else {
    delete state.groupAvatars[cleanId];
  }
  saveState(state);
  return trimmed;
}

export function recordCallStarted(params: {
  serverId: string;
  serverName: string;
  isDirectMessage: boolean;
  callerUid: string;
  callerName: string;
  participantUids: string[];
  videoEnabled: boolean;
}): CallHistoryEntry {
  const state = loadState();
  const entry: CallHistoryEntry = {
    id: `call_${crypto.randomBytes(6).toString('hex')}`,
    serverId: params.serverId,
    serverName: params.serverName.slice(0, 80),
    isDirectMessage: params.isDirectMessage,
    callerUid: params.callerUid,
    callerName: params.callerName.slice(0, 60),
    participantUids: Array.from(new Set(params.participantUids.filter(Boolean))),
    videoEnabled: params.videoEnabled,
    status: 'ringing',
    startedAt: Date.now(),
    answeredAt: null,
    endedAt: null,
    durationSec: 0,
  };
  state.callHistory.push(entry);
  saveState(state);
  return entry;
}

export function markCallAnswered(serverId: string, participantUid: string): CallHistoryEntry | null {
  const state = loadState();
  const active = [...state.callHistory]
    .reverse()
    .find((c) => c.serverId === serverId && (c.status === 'ringing' || c.status === 'active'));
  if (!active) return null;
  if (!active.participantUids.includes(participantUid)) {
    active.participantUids.push(participantUid);
  }
  if (!active.answeredAt) {
    active.answeredAt = Date.now();
  }
  active.status = 'active';
  saveState(state);
  return active;
}

export function markCallEnded(
  serverId: string,
  outcome: 'completed' | 'missed' | 'declined'
): CallHistoryEntry | null {
  const state = loadState();
  const active = [...state.callHistory]
    .reverse()
    .find((c) => c.serverId === serverId && (c.status === 'ringing' || c.status === 'active'));
  if (!active) return null;
  const now = Date.now();
  active.endedAt = now;
  if (active.answeredAt) {
    active.status = 'completed';
    active.durationSec = Math.max(1, Math.round((now - active.answeredAt) / 1000));
  } else {
    active.status = outcome;
    active.durationSec = 0;
  }
  saveState(state);
  return active;
}

export function listCallHistoryForUser(uid: string, limit = 40): CallHistoryEntry[] {
  const state = loadState();
  return state.callHistory
    .filter((c) => c.callerUid === uid || c.participantUids.includes(uid))
    .slice(-Math.min(100, Math.max(1, limit)))
    .reverse();
}

/**
 * Returns WebRTC ICE server configuration using free public STUN servers plus optional
 * server-configured TURN relay credentials (TURN_URL, TURN_USERNAME, TURN_CREDENTIAL).
 * Zero-Cost Policy: NEVER activates paid TURN providers or invents fake credentials.
 */
export function getIceServerConfig(): {
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
  turnConfigured: boolean;
  zeroCostMode: boolean;
  note: string;
  turnRequiredMessage: string;
} {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302',
      ],
    },
  ];

  const turnUrl = (process.env.TURN_URL || '').trim();
  const turnUsername = (process.env.TURN_USERNAME || '').trim();
  const turnCredential = (process.env.TURN_CREDENTIAL || '').trim();

  if (turnUrl) {
    const urls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter((u) => /^turns?:/i.test(u));
    if (urls.length > 0) {
      iceServers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
      return {
        iceServers,
        turnConfigured: true,
        zeroCostMode: false,
        note: 'Free public STUN + configured TURN relay active for cross-network voice & video calls.',
        turnRequiredMessage:
          'Call connection failed. Check your internet connection and browser microphone/camera permissions.',
      };
    }
  }

  return {
    iceServers,
    turnConfigured: false,
    zeroCostMode: true,
    note: 'Zero-Cost Mode: using free public STUN servers only (no paid TURN relay enabled). Direct peer-to-peer calls work on most home/Wi-Fi networks; strict corporate or symmetric carrier-grade NAT firewalls may require a TURN relay.',
    turnRequiredMessage:
      'Direct peer-to-peer call could not connect through your network firewall/NAT using free STUN servers. A TURN relay would be required for this network pair — no paid service was activated. Text messaging and AI chat continue working normally.',
  };
}
