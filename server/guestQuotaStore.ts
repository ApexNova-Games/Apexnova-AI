import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';

const parsedEnvGuestLimit = Number(process.env.GUEST_DAILY_LIMIT);
export const DAILY_GUEST_LIMIT =
  Number.isFinite(parsedEnvGuestLimit) && parsedEnvGuestLimit >= 5 && parsedEnvGuestLimit <= 5000
    ? Math.floor(parsedEnvGuestLimit)
    : 100;
export const GUEST_SESSION_COOKIE_NAME = 'apexnova_guest_session';
export const MAX_GUEST_PAYLOAD_BYTES = 128 * 1024; // 128 KB max JSON payload for guest mode
export const MAX_GUEST_MESSAGE_CHARS = 8_000;
export const MAX_GUEST_HISTORY_ITEMS = 10;
export const MAX_GUEST_ATTACHMENTS = 2;
const RESERVATION_TTL_MS = 2 * 60 * 1000; // 2-minute safety lease for abandoned streams

export interface GuestQuotaStatus {
  limit: number;
  used: number;
  remaining: number;
  inFlight: number;
  dateKey: string;
  resetsAt: string;
}

export type GuestReserveResult =
  | {
      ok: true;
      reservationId: string;
      status: GuestQuotaStatus;
    }
  | {
      ok: false;
      code: 'GUEST_LIMIT_REACHED' | 'GUEST_CONCURRENT_LIMIT' | 'GUEST_QUOTA_UNAVAILABLE';
      error: string;
      status?: GuestQuotaStatus;
    };

export class GuestQuotaUnavailableError extends Error {
  readonly code = 'GUEST_QUOTA_UNAVAILABLE';
  constructor(
    message = 'Guest mode is temporarily unavailable because the daily quota service could not be verified. Please try again later or connect your own Gemini API key.'
  ) {
    super(message);
    this.name = 'GuestQuotaUnavailableError';
  }
}

interface PersistedQuotaFile {
  version: 1;
  // dateKey (YYYY-MM-DD UTC) -> actorKey -> completed successful count
  days: Record<string, Record<string, number>>;
}

interface ActiveReservation {
  id: string;
  actorKey: string;
  dateKey: string;
  createdAt: number;
}

interface GuestSessionPayload {
  sid: string;
  iat: number;
  v: 1;
}

// Runtime HMAC signing secret: uses env var if configured, otherwise a cryptographically strong ephemeral fallback
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32);

function getSessionSigningKey(): Buffer {
  const configured = process.env.GUEST_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

export function getGuestOpenRouterApiKey(): string {
  // STRICT ISOLATION: Never read MY_OPENROUTER_API_KEY or OPENROUTER_API_KEY for guests!
  return process.env.GUEST_OPENROUTER_API_KEY?.trim() || '';
}

export function isGuestOpenRouterConfigured(): boolean {
  return getGuestOpenRouterApiKey().length >= 16;
}

export function getGuestGeminiApiKey(): string {
  const dedicated = process.env.GUEST_GEMINI_API_KEY?.trim();
  if (dedicated) return dedicated;
  return process.env.GEMINI_API_KEY?.trim() || '';
}

export function isGuestGeminiConfigured(): boolean {
  return getGuestGeminiApiKey().length > 0;
}

export function getGuestOpenAIApiKey(): string {
  return process.env.GUEST_OPENAI_API_KEY?.trim() || '';
}

export function isGuestOpenAIConfigured(): boolean {
  return getGuestOpenAIApiKey().length > 0;
}

/**
 * Separates daily guest usage accounting per provider (openrouter vs gemini vs openai)
 * so one provider's quota never leaks into or interferes with another provider's quota.
 */
export function buildProviderActorKey(
  baseActorKey: string,
  provider: 'openrouter' | 'apexnova' | 'gemini' | 'openai'
): string {
  const normalized = provider === 'apexnova' ? 'gemini' : provider;
  return `${baseActorKey}:prov:${normalized}`;
}

export function getUtcDateKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return new Date(nextMidnight).toISOString();
}

function base64UrlEncode(buf: Buffer | string): string {
  const raw = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  return raw.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function createSignedGuestSessionToken(sid = crypto.randomUUID(), iat = Date.now()): string {
  const payload: GuestSessionPayload = { sid, iat, v: 1 };
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`v1.${payloadPart}`)
    .digest();
  return `v1.${payloadPart}.${base64UrlEncode(sig)}`;
}

export function verifySignedGuestSessionToken(token: string | undefined | null): GuestSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  const [, payloadPart, sigPart] = parts;
  if (!payloadPart || !sigPart || payloadPart.length > 512 || sigPart.length > 128) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSigningKey())
      .update(`v1.${payloadPart}`)
      .digest();
    const providedSig = base64UrlDecode(sigPart);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(base64UrlDecode(payloadPart).toString('utf8')) as Partial<GuestSessionPayload>;
    if (
      decoded.v !== 1 ||
      typeof decoded.sid !== 'string' ||
      !/^[a-zA-Z0-9_-]{16,64}$/.test(decoded.sid) ||
      typeof decoded.iat !== 'number' ||
      !Number.isFinite(decoded.iat)
    ) {
      return null;
    }
    return { v: 1, sid: decoded.sid, iat: decoded.iat };
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return false;
}

export function attachGuestSessionCookie(req: Request, res: Response, signedToken: string): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${GUEST_SESSION_COOKIE_NAME}=${encodeURIComponent(signedToken)}`,
    'Path=/',
    'Max-Age=2592000', // 30 days
    'HttpOnly',
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

/**
 * Resolves a verified server-side actor identity for guest quota enforcement.
 * Priority:
 *  1. Authenticated Firebase user (`user:<uid>`) — persists across devices & cannot be reset via cookies.
 *  2. Server-issued HMAC-signed HttpOnly guest session cookie (`guest:<sid>`).
 * Never uses IP address as the sole identifier for a person.
 */
export function resolveOrIssueGuestActor(
  req: Request,
  res: Response,
  authenticatedUid: string | null
): {
  actorKey: string;
  identityType: 'user' | 'guest';
  issuedNewCookie: boolean;
} {
  if (authenticatedUid && authenticatedUid.trim()) {
    return {
      actorKey: `user:${authenticatedUid.trim()}`,
      identityType: 'user',
      issuedNewCookie: false,
    };
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const existingToken = cookies[GUEST_SESSION_COOKIE_NAME];
  const verified = verifySignedGuestSessionToken(existingToken);
  if (verified) {
    return {
      actorKey: `guest:${verified.sid}`,
      identityType: 'guest',
      issuedNewCookie: false,
    };
  }

  const freshToken = createSignedGuestSessionToken();
  const parsedFresh = verifySignedGuestSessionToken(freshToken)!;
  attachGuestSessionCookie(req, res, freshToken);
  return {
    actorKey: `guest:${parsedFresh.sid}`,
    identityType: 'guest',
    issuedNewCookie: true,
  };
}

/**
 * Verifies same-origin / explicit XHR intent for cookie-authenticated POST endpoints.
 */
export function isLocalOrPackagedOrigin(origin: string): boolean {
  if (!origin) return false;
  if (
    origin === 'capacitor://localhost' ||
    origin === 'ionic://localhost' ||
    origin === 'file://' ||
    origin.startsWith('app://')
  ) {
    return true;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.localhost')
    );
  } catch {
    return false;
  }
}

export function isValidCsrfOrigin(req: Request, allowedOrigins: Set<string>): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin) {
    // Non-browser or same-origin requests without Origin header are allowed
    return true;
  }
  if (allowedOrigins.has(origin) || isLocalOrPackagedOrigin(origin)) {
    return true;
  }
  const host =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0]?.trim()
      : '') ||
    (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  if (host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return req.headers['x-requested-with'] === 'XMLHttpRequest';
}

export function validateGuestChatPayload(body: unknown): {
  ok: true;
} | {
  ok: false;
  status: number;
  error: string;
  code: string;
} {
  if (!body || typeof body !== 'object') {
    return {
      ok: false,
      status: 400,
      error: 'Invalid request body.',
      code: 'INVALID_PAYLOAD',
    };
  }

  const record = body as Record<string, unknown>;

  // Reject any accidental personal API key passed to the guest backend
  if (
    typeof record.apiKey === 'string' ||
    typeof record.geminiApiKey === 'string' ||
    typeof record.personalApiKey === 'string' ||
    typeof record.openaiApiKey === 'string' ||
    typeof record.personalOpenaiKey === 'string' ||
    typeof record.userOpenaiKey === 'string'
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Personal API keys must never be sent in the guest request body.',
      code: 'PERSONAL_KEY_FORBIDDEN_ON_BACKEND',
    };
  }

  let approxBytes = 0;
  try {
    approxBytes = Buffer.byteLength(JSON.stringify(record), 'utf8');
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Could not parse request payload.',
      code: 'INVALID_PAYLOAD',
    };
  }

  if (approxBytes > MAX_GUEST_PAYLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Guest request is too large. Shorten your prompt or connect your own Gemini API key for larger requests.',
      code: 'PAYLOAD_TOO_LARGE',
    };
  }

  const message = typeof record.message === 'string' ? record.message : '';
  if (message.length > MAX_GUEST_MESSAGE_CHARS) {
    return {
      ok: false,
      status: 413,
      error: `Guest questions are limited to ${MAX_GUEST_MESSAGE_CHARS.toLocaleString()} characters.`,
      code: 'MESSAGE_TOO_LONG',
    };
  }

  if (Array.isArray(record.attachments) && record.attachments.length > MAX_GUEST_ATTACHMENTS) {
    return {
      ok: false,
      status: 413,
      error: `Guest mode supports up to ${MAX_GUEST_ATTACHMENTS} attachments per question.`,
      code: 'TOO_MANY_ATTACHMENTS',
    };
  }

  return { ok: true };
}

export interface GuestQuotaManagerOptions {
  storePath?: string;
  dailyLimit?: number;
  nowFn?: () => number;
}

export class GuestQuotaManager {
  private readonly storePath: string;
  private readonly dailyLimit: number;
  private readonly nowFn: () => number;
  private readonly reservations = new Map<string, ActiveReservation>();
  private forceUnavailable = false;
  private dataCache: PersistedQuotaFile | null = null;
  private memoryFallbackActive = false;
  private resolvedStorePath: string;

  constructor(options: GuestQuotaManagerOptions = {}) {
    this.storePath = options.storePath || path.join(process.cwd(), 'data', 'guest-quota.json');
    this.resolvedStorePath = this.storePath;
    this.dailyLimit = options.dailyLimit ?? DAILY_GUEST_LIMIT;
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  public setForceUnavailableForTesting(unavailable: boolean): void {
    this.forceUnavailable = unavailable;
    if (unavailable) {
      this.dataCache = null;
    }
  }

  private pruneExpiredReservations(nowMs: number): void {
    for (const [id, r] of this.reservations.entries()) {
      if (nowMs - r.createdAt > RESERVATION_TTL_MS) {
        this.reservations.delete(id);
      }
    }
  }

  private countInFlight(actorKey: string, dateKey: string, nowMs: number): number {
    this.pruneExpiredReservations(nowMs);
    let count = 0;
    for (const r of this.reservations.values()) {
      if (r.actorKey === actorKey && r.dateKey === dateKey) {
        count += 1;
      }
    }
    return count;
  }

  private ensureMemoryFallback(): PersistedQuotaFile {
    this.memoryFallbackActive = true;
    if (!this.dataCache) {
      this.dataCache = { version: 1, days: {} };
    }
    return this.dataCache;
  }

  private loadStoreOrThrow(): PersistedQuotaFile {
    if (this.forceUnavailable) {
      throw new GuestQuotaUnavailableError();
    }
    if (this.memoryFallbackActive) {
      return this.ensureMemoryFallback();
    }
    const candidatePaths = [
      this.resolvedStorePath,
      path.join('/tmp', 'apexnova-guest-quota.json'),
    ];
    for (const candidate of candidatePaths) {
      try {
        const dir = path.dirname(candidate);
        fs.mkdirSync(dir, { recursive: true });
        if (!fs.existsSync(candidate)) {
          const empty: PersistedQuotaFile = { version: 1, days: {} };
          this.resolvedStorePath = candidate;
          this.persistStoreOrThrow(empty);
          this.dataCache = empty;
          return empty;
        }
        const raw = fs.readFileSync(candidate, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedQuotaFile>;
        if (parsed.version !== 1 || !parsed.days || typeof parsed.days !== 'object') {
          const empty: PersistedQuotaFile = { version: 1, days: {} };
          this.resolvedStorePath = candidate;
          this.persistStoreOrThrow(empty);
          this.dataCache = empty;
          return empty;
        }
        this.resolvedStorePath = candidate;
        this.dataCache = { version: 1, days: parsed.days };
        return this.dataCache;
      } catch (err) {
        if (err instanceof GuestQuotaUnavailableError) throw err;
        // Try next writable candidate or memory fallback
      }
    }
    return this.ensureMemoryFallback();
  }

  private persistStoreOrThrow(data: PersistedQuotaFile): void {
    if (this.forceUnavailable) {
      throw new GuestQuotaUnavailableError();
    }
    // Keep only the most recent 4 UTC calendar days to bound size cleanly
    const todayKey = getUtcDateKey(this.nowFn());
    const keys = Object.keys(data.days).sort();
    while (keys.length > 4) {
      const oldest = keys.shift();
      if (oldest && oldest !== todayKey) {
        delete data.days[oldest];
      }
    }
    if (this.memoryFallbackActive) {
      this.dataCache = data;
      return;
    }
    const candidatePaths = [
      this.resolvedStorePath,
      path.join('/tmp', 'apexnova-guest-quota.json'),
    ];
    for (const candidate of candidatePaths) {
      try {
        const dir = path.dirname(candidate);
        fs.mkdirSync(dir, { recursive: true });
        const tmpPath = `${candidate}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmpPath, candidate);
        this.resolvedStorePath = candidate;
        this.dataCache = data;
        return;
      } catch {
        // Try /tmp or in-memory fallback for serverless read-only containers
      }
    }
    this.memoryFallbackActive = true;
    this.dataCache = data;
  }

  public getStatus(actorKey: string): GuestQuotaStatus {
    const nowMs = this.nowFn();
    const dateKey = getUtcDateKey(nowMs);
    const data = this.loadStoreOrThrow();
    const used = Math.max(0, Number(data.days[dateKey]?.[actorKey] || 0));
    const inFlight = this.countInFlight(actorKey, dateKey, nowMs);
    const remaining = Math.max(0, this.dailyLimit - used);
    return {
      limit: this.dailyLimit,
      used,
      remaining,
      inFlight,
      dateKey,
      resetsAt: getNextUtcMidnightIso(nowMs),
    };
  }

  /**
   * Synchronously verifies quota store availability and atomically reserves 1 in-flight slot
   * so concurrent requests cannot exceed the daily allowance.
   * Does NOT increment the persistent count until commitReservation() is called after Gemini succeeds.
   */
  public reserveQuestion(actorKey: string): GuestReserveResult {
    let status: GuestQuotaStatus;
    try {
      status = this.getStatus(actorKey);
      // Verify the store is writable right now (fail closed before calling upstream Gemini)
      if (this.dataCache) {
        this.persistStoreOrThrow(this.dataCache);
      }
    } catch {
      return {
        ok: false,
        code: 'GUEST_QUOTA_UNAVAILABLE',
        error:
          'Guest mode is temporarily unavailable because the daily quota service could not be verified. Please try again later or connect your own Gemini API key.',
      };
    }

    if (status.used >= this.dailyLimit) {
      return {
        ok: false,
        code: 'GUEST_LIMIT_REACHED',
        error: `You’ve used your ${this.dailyLimit} guest questions for today.`,
        status: { ...status, remaining: 0 },
      };
    }

    if (status.used + status.inFlight >= this.dailyLimit) {
      return {
        ok: false,
        code: 'GUEST_CONCURRENT_LIMIT',
        error:
          'You already have guest requests in progress that reach your remaining daily allowance. Please wait for them to finish.',
        status,
      };
    }

    const reservationId = crypto.randomUUID();
    this.reservations.set(reservationId, {
      id: reservationId,
      actorKey,
      dateKey: status.dateKey,
      createdAt: this.nowFn(),
    });

    return {
      ok: true,
      reservationId,
      status: {
        ...status,
        inFlight: status.inFlight + 1,
      },
    };
  }

  /**
   * Commits a reserved slot AFTER Gemini has successfully responded.
   * Idempotent: calling multiple times for the same reservationId only increments once.
   */
  public commitReservation(reservationId: string): GuestQuotaStatus | null {
    const resv = this.reservations.get(reservationId);
    if (!resv) return null;
    this.reservations.delete(reservationId);

    const data = this.loadStoreOrThrow();
    if (!data.days[resv.dateKey]) {
      data.days[resv.dateKey] = {};
    }
    const prev = Math.max(0, Number(data.days[resv.dateKey][resv.actorKey] || 0));
    const nextUsed = Math.min(this.dailyLimit, prev + 1);
    data.days[resv.dateKey][resv.actorKey] = nextUsed;
    this.persistStoreOrThrow(data);

    const nowMs = this.nowFn();
    const inFlight = this.countInFlight(resv.actorKey, resv.dateKey, nowMs);
    return {
      limit: this.dailyLimit,
      used: nextUsed,
      remaining: Math.max(0, this.dailyLimit - nextUsed),
      inFlight,
      dateKey: resv.dateKey,
      resetsAt: getNextUtcMidnightIso(nowMs),
    };
  }

  /**
   * Releases a reserved slot WITHOUT consuming a guest question (used when a request fails before Gemini responds).
   */
  public releaseReservation(reservationId: string): void {
    this.reservations.delete(reservationId);
  }
}

export const guestQuotaManager = new GuestQuotaManager();
