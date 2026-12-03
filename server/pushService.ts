import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as webpushNamespace from 'web-push';
import {
  deletePushSubscription,
  listAllPushSubscriptions,
  listPushSubscriptionsForUsers,
} from '../src/db/repository.ts';
import { getUserCommsPreferences, isServerMutedForUser } from './commsStore.ts';
import { OWNER_ADMIN_EMAIL } from './contactStore.ts';

const webpush =
  (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ?? webpushNamespace;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const DEFAULT_VAPID_SUBJECT = `mailto:${OWNER_ADMIN_EMAIL}`;
const DEDUP_WINDOW_MS = 10_000;

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
  subject: string;
  source: 'env' | 'generated' | 'ephemeral';
}

let cachedVapid: VapidKeyPair | null = null;
const recentPushDedup = new Map<string, number>();

function isValidVapidSubject(value: string): boolean {
  return /^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/[^\s]+)$/i.test(value);
}

function resolveVapidSubject(): string {
  const raw = (process.env.VAPID_SUBJECT || '').trim();
  if (raw && isValidVapidSubject(raw)) {
    return raw;
  }
  return DEFAULT_VAPID_SUBJECT;
}

function loadOrCreateVapidKeys(): VapidKeyPair {
  if (cachedVapid) return cachedVapid;

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = resolveVapidSubject();

  if (envPub && envPriv) {
    cachedVapid = { publicKey: envPub, privateKey: envPriv, subject, source: 'env' };
    webpush.setVapidDetails(subject, envPub, envPriv);
    return cachedVapid;
  }

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as Partial<VapidKeyPair>;
      if (parsed.publicKey && parsed.privateKey) {
        const resolvedSub =
          parsed.subject && isValidVapidSubject(parsed.subject) ? parsed.subject : subject;
        cachedVapid = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: resolvedSub,
          source: 'generated',
        };
        webpush.setVapidDetails(cachedVapid.subject, cachedVapid.publicKey, cachedVapid.privateKey);
        return cachedVapid;
      }
    }
    const generated = webpush.generateVAPIDKeys();
    const record: VapidKeyPair = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject,
      source: 'generated',
    };
    fs.writeFileSync(VAPID_FILE, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
    cachedVapid = record;
    webpush.setVapidDetails(record.subject, record.publicKey, record.privateKey);
    return record;
  } catch {
    const ephemeral = webpush.generateVAPIDKeys();
    cachedVapid = {
      publicKey: ephemeral.publicKey,
      privateKey: ephemeral.privateKey,
      subject,
      source: 'ephemeral',
    };
    webpush.setVapidDetails(subject, ephemeral.publicKey, ephemeral.privateKey);
    return cachedVapid;
  }
}

export function getVapidPublicKey(): string {
  return loadOrCreateVapidKeys().publicKey;
}

/**
 * Returns safe, non-secret VAPID diagnostic metadata (NEVER exposes VAPID_PRIVATE_KEY).
 */
export function getVapidStatus(): {
  configured: boolean;
  source: 'env' | 'generated' | 'ephemeral';
  subject: string;
  publicKeyPreview: string;
} {
  const keys = loadOrCreateVapidKeys();
  return {
    configured: Boolean(keys.publicKey && keys.privateKey),
    source: keys.source,
    subject: keys.subject,
    publicKeyPreview: `${keys.publicKey.slice(0, 10)}…${keys.publicKey.slice(-6)}`,
  };
}

export interface ApexPushPayload {
  kind: 'ai_reply' | 'call' | 'message' | 'announcement' | 'test';
  title: string;
  body: string;
  url?: string;
  tag?: string;
  serverId?: string;
  isDirectMessage?: boolean;
  callerName?: string;
  videoEnabled?: boolean;
  requireInteraction?: boolean;
  vibrate?: number[];
  dedupKey?: string;
}

export function shouldAllowPushForUser(uid: string, payload: ApexPushPayload): boolean {
  if (payload.kind === 'test' || payload.kind === 'announcement') return true;
  if (payload.serverId && isServerMutedForUser(uid, payload.serverId)) {
    return false;
  }
  const prefs = getUserCommsPreferences(uid);
  if (payload.kind === 'call') return prefs.notifyCalls;
  if (payload.kind === 'ai_reply') return prefs.notifyAiReplies;
  if (payload.kind === 'message') {
    return payload.isDirectMessage ? prefs.notifyDms : prefs.notifyGroups;
  }
  return true;
}

function isDuplicatePush(key: string): boolean {
  const now = Date.now();
  if (recentPushDedup.size > 400) {
    for (const [k, ts] of recentPushDedup.entries()) {
      if (now - ts > DEDUP_WINDOW_MS) recentPushDedup.delete(k);
    }
  }
  const prev = recentPushDedup.get(key);
  if (prev && now - prev < DEDUP_WINDOW_MS) {
    return true;
  }
  recentPushDedup.set(key, now);
  return false;
}

async function dispatchToSubscriptions(
  subs: Array<{ endpoint: string; p256dh: string; auth: string }>,
  payload: ApexPushPayload,
  urgency: 'very-low' | 'low' | 'normal' | 'high' = 'normal'
): Promise<{ sent: number; failed: number }> {
  if (!subs.length) return { sent: 0, failed: 0 };
  loadOrCreateVapidKeys();
  const bodyString = JSON.stringify({
    ...payload,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    timestamp: Date.now(),
  });

  let sent = 0;
  let failed = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyString,
          {
            TTL: payload.kind === 'call' ? 60 : 3600,
            urgency,
          }
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await deletePushSubscription(sub.endpoint).catch(() => {});
        }
      }
    })
  );

  return { sent, failed };
}

export async function sendWebPushToUsers(
  userUids: string[],
  payload: ApexPushPayload,
  urgency: 'very-low' | 'low' | 'normal' | 'high' = 'normal'
): Promise<{ sent: number; failed: number; skippedByPreferences?: number }> {
  const uniqueUids = Array.from(new Set(userUids.filter(Boolean)));
  if (!uniqueUids.length) return { sent: 0, failed: 0, skippedByPreferences: 0 };

  let skippedByPreferences = 0;
  const eligibleUids = uniqueUids.filter((uid) => {
    if (!shouldAllowPushForUser(uid, payload)) {
      skippedByPreferences += 1;
      return false;
    }
    if (payload.dedupKey) {
      const key = `${uid}:${payload.dedupKey}`;
      if (isDuplicatePush(key)) return false;
    }
    return true;
  });

  if (!eligibleUids.length) {
    return { sent: 0, failed: 0, skippedByPreferences };
  }

  const subs = await listPushSubscriptionsForUsers(eligibleUids).catch(() => []);
  const res = await dispatchToSubscriptions(subs, payload, urgency);
  return { ...res, skippedByPreferences };
}

export async function sendWebPushToAllSubscribers(
  payload: ApexPushPayload,
  urgency: 'very-low' | 'low' | 'normal' | 'high' = 'high'
): Promise<{ sent: number; failed: number }> {
  const subs = await listAllPushSubscriptions().catch(() => []);
  return dispatchToSubscriptions(subs, payload, urgency);
}
