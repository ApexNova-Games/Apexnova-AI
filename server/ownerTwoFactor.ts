import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isOwnerAdminEmail, OWNER_ADMIN_EMAIL } from './contactStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const TWO_FACTOR_FILE = path.join(DATA_DIR, 'owner-2fa.json');

const OWNER_EMAIL = OWNER_ADMIN_EMAIL;
const ISSUER_NAME = 'ApexNova AI';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MAX_FAILED_ATTEMPTS = 6;
const LOCKOUT_WINDOW_MS = 10 * 60 * 1000;

interface HashedRecoveryCode {
  salt: string;
  hash: string;
  used: boolean;
}

export type OwnerTwoFactorMethod = 'pin' | 'totp';

interface OwnerTwoFactorRecord {
  email: string;
  enabled: boolean;
  method: OwnerTwoFactorMethod;
  pinSalt: string;
  pinHash: string;
  secretBase32: string;
  pendingSecretBase32: string | null;
  pendingRecoveryCodes: HashedRecoveryCode[];
  recoveryCodes: HashedRecoveryCode[];
  enabledAt: number | null;
  lastVerifiedAt: number | null;
  failedAttempts: number[];
}

interface MultiOwnerTwoFactorStore {
  version: 2;
  records: Record<string, OwnerTwoFactorRecord>;
}

// Server-side HMAC key for signed 2FA session tokens (never exposed to browser)
const SESSION_SIGNING_KEY = process.env.OWNER_2FA_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.OWNER_2FA_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

export const FOUNDER_SESSION_COOKIE_NAME = 'apexnova_founder_session';
const standaloneFailedAttemptsByIp = new Map<string, number[]>();

function getConfiguredEnvPin(): string | null {
  const raw = (process.env.FOUNDER_CODE || process.env.OWNER_2FA_PIN || '').replace(/\s|-/g, '');
  if (!/^\d{6,8}$/.test(raw)) return null;
  return raw;
}

function hasClaimedStandaloneFounderCode(): boolean {
  const rec = readRecord(OWNER_EMAIL);
  return Boolean(rec.enabled && rec.method === 'pin' && rec.pinSalt && rec.pinHash);
}

export function canClaimStandaloneFounderCode(): boolean {
  return !getConfiguredEnvPin() && !hasClaimedStandaloneFounderCode();
}

export function isFounderCodeConfigured(): boolean {
  return Boolean(getConfiguredEnvPin() || hasClaimedStandaloneFounderCode());
}

function verifyEnvPin(candidate: string, envPin: string): boolean {
  const cleaned = candidate.replace(/\s|-/g, '');
  if (!/^\d{6,8}$/.test(cleaned)) return false;
  const a = crypto.createHash('sha256').update(cleaned).digest();
  const b = crypto.createHash('sha256').update(envPin).digest();
  return crypto.timingSafeEqual(a, b);
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeOwnerEmail(ownerEmail?: string): string {
  const cleaned = (ownerEmail || OWNER_EMAIL).trim().toLowerCase();
  return isOwnerAdminEmail(cleaned) ? cleaned : OWNER_EMAIL;
}

function defaultRecord(email: string = OWNER_EMAIL): OwnerTwoFactorRecord {
  return {
    email,
    enabled: false,
    method: 'pin',
    pinSalt: '',
    pinHash: '',
    secretBase32: '',
    pendingSecretBase32: null,
    pendingRecoveryCodes: [],
    recoveryCodes: [],
    enabledAt: null,
    lastVerifiedAt: null,
    failedAttempts: [],
  };
}

function hydrateRecord(email: string, raw?: Partial<OwnerTwoFactorRecord>): OwnerTwoFactorRecord {
  return {
    ...defaultRecord(email),
    ...(raw || {}),
    email,
    pendingRecoveryCodes: Array.isArray(raw?.pendingRecoveryCodes) ? raw!.pendingRecoveryCodes : [],
    recoveryCodes: Array.isArray(raw?.recoveryCodes) ? raw!.recoveryCodes : [],
    failedAttempts: Array.isArray(raw?.failedAttempts) ? raw!.failedAttempts : [],
  };
}

function readAllRecords(): Record<string, OwnerTwoFactorRecord> {
  try {
    ensureDataDir();
    if (!fs.existsSync(TWO_FACTOR_FILE)) {
      return {};
    }
    const raw = fs.readFileSync(TWO_FACTOR_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MultiOwnerTwoFactorStore & OwnerTwoFactorRecord>;
    if (parsed.version === 2 && parsed.records && typeof parsed.records === 'object') {
      const out: Record<string, OwnerTwoFactorRecord> = {};
      for (const [k, v] of Object.entries(parsed.records)) {
        const email = normalizeOwnerEmail(k);
        out[email] = hydrateRecord(email, v);
      }
      return out;
    }
    // Migrate legacy single-owner record seamlessly
    const legacyEmail = normalizeOwnerEmail(parsed.email || OWNER_EMAIL);
    return {
      [legacyEmail]: hydrateRecord(legacyEmail, parsed),
    };
  } catch {
    return {};
  }
}

function readRecord(ownerEmail?: string): OwnerTwoFactorRecord {
  const email = normalizeOwnerEmail(ownerEmail);
  const all = readAllRecords();
  return all[email] ? hydrateRecord(email, all[email]) : defaultRecord(email);
}

function writeRecord(rec: OwnerTwoFactorRecord) {
  ensureDataDir();
  const email = normalizeOwnerEmail(rec.email);
  const all = readAllRecords();
  all[email] = { ...rec, email };
  const payload: MultiOwnerTwoFactorStore = {
    version: 2,
    records: all,
  };
  fs.writeFileSync(TWO_FACTOR_FILE, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpAtCounter(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  counterBuf.writeUInt32BE(hi, 0);
  counterBuf.writeUInt32BE(lo, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(secretBase32: string, code: string): boolean {
  const cleaned = code.replace(/\s|-/g, '');
  if (!/^\d{6}$/.test(cleaned) || !secretBase32) return false;

  const nowStep = Math.floor(Date.now() / 1000 / 30);
  const candidateBuf = Buffer.from(cleaned, 'utf8');

  for (const drift of [-1, 0, 1]) {
    const expected = generateTotpAtCounter(secretBase32, nowStep + drift);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      return true;
    }
  }
  return false;
}

const WEAK_PINS = new Set([
  '000000',
  '111111',
  '222222',
  '333333',
  '444444',
  '555555',
  '666666',
  '777777',
  '888888',
  '999999',
  '123456',
  '654321',
  '123123',
  '112233',
]);

function hashPin(rawPin: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(rawPin, salt, 32).toString('hex');
  return { salt, hash };
}

function verifyPin(rawPin: string, salt: string, storedHash: string): boolean {
  const cleaned = rawPin.replace(/\s|-/g, '');
  if (!/^\d{6,8}$/.test(cleaned) || !salt || !storedHash) return false;
  const derived = crypto.scryptSync(cleaned, salt, 32);
  const stored = Buffer.from(storedHash, 'hex');
  return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
}

function hashRecoveryCode(rawCode: string): HashedRecoveryCode {
  const normalized = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return { salt, hash, used: false };
}

function matchRecoveryCode(rawCode: string, list: HashedRecoveryCode[]): number {
  const normalized = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length < 8) return -1;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (item.used) continue;
    const derived = crypto.scryptSync(normalized, item.salt, 32);
    const stored = Buffer.from(item.hash, 'hex');
    if (derived.length === stored.length && crypto.timingSafeEqual(derived, stored)) {
      return i;
    }
  }
  return -1;
}

function generateRecoveryCodes(): { plain: string[]; hashed: HashedRecoveryCode[] } {
  const plain: string[] = [];
  const hashed: HashedRecoveryCode[] = [];
  for (let i = 0; i < 8; i++) {
    const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
    const code = `ANX-${partA}-${partB}`;
    plain.push(code);
    hashed.push(hashRecoveryCode(code));
  }
  return { plain, hashed };
}

function checkLockout(rec: OwnerTwoFactorRecord): { locked: boolean; retryAfterSec: number } {
  const now = Date.now();
  const recent = rec.failedAttempts.filter((ts) => now - ts < LOCKOUT_WINDOW_MS);
  rec.failedAttempts = recent;
  if (recent.length >= MAX_FAILED_ATTEMPTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((LOCKOUT_WINDOW_MS - (now - oldest)) / 1000));
    return { locked: true, retryAfterSec };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function issueOwnerTwoFactorSessionToken(
  ownerEmail?: string
): { token: string; expiresAt: number } {
  const email = normalizeOwnerEmail(ownerEmail);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ email, exp: expiresAt, nonce }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifyOwnerTwoFactorSessionToken(
  token: string | undefined,
  expectedEmail?: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    const tokenEmail = (parsed.email || '').trim().toLowerCase();
    if (!isOwnerAdminEmail(tokenEmail)) return false;
    if (expectedEmail && tokenEmail !== normalizeOwnerEmail(expectedEmail)) return false;
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function isOwnerTwoFactorEnabled(ownerEmail?: string): boolean {
  const rec = readRecord(ownerEmail);
  return rec.enabled || Boolean(getConfiguredEnvPin());
}

export function getOwnerTwoFactorStatus(sessionToken?: string, ownerEmail?: string) {
  const email = normalizeOwnerEmail(ownerEmail);
  const rec = readRecord(email);
  const envPinConfigured = Boolean(getConfiguredEnvPin());
  const effectiveEnabled = rec.enabled || envPinConfigured;
  const effectiveMethod: OwnerTwoFactorMethod = rec.enabled
    ? rec.method || 'pin'
    : envPinConfigured
      ? 'pin'
      : 'pin';
  const remainingRecoveryCodes = rec.recoveryCodes.filter((c) => !c.used).length;
  const sessionVerified = effectiveEnabled
    ? verifyOwnerTwoFactorSessionToken(sessionToken, email)
    : true;
  return {
    email,
    enabled: effectiveEnabled,
    method: effectiveMethod,
    enabledAt: rec.enabledAt,
    lastVerifiedAt: rec.lastVerifiedAt,
    remainingRecoveryCodes,
    sessionVerified,
  };
}

export function enableOwnerTwoFactorPin(
  pin: string,
  ownerEmail?: string
):
  | {
      ok: true;
      method: 'pin';
      sessionToken: string;
      expiresAt: number;
      recoveryCodes: string[];
      remainingRecoveryCodes: number;
    }
  | { ok: false; error: string; statusCode: number } {
  const email = normalizeOwnerEmail(ownerEmail);
  const cleaned = String(pin || '').replace(/\s|-/g, '');
  if (!/^\d{6,8}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Choose a secret 6 to 8 digit PIN (numbers only).',
      statusCode: 400,
    };
  }
  if (WEAK_PINS.has(cleaned) || /^(\d)\1+$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Please pick a stronger PIN (avoid repeated or sequential digits like 123456 or 000000).',
      statusCode: 400,
    };
  }

  const rec = readRecord(email);
  const { salt, hash } = hashPin(cleaned);
  const { plain, hashed } = generateRecoveryCodes();

  rec.enabled = true;
  rec.method = 'pin';
  rec.pinSalt = salt;
  rec.pinHash = hash;
  rec.secretBase32 = '';
  rec.pendingSecretBase32 = null;
  rec.pendingRecoveryCodes = [];
  rec.recoveryCodes = hashed;
  rec.enabledAt = Date.now();
  rec.lastVerifiedAt = Date.now();
  rec.failedAttempts = [];
  writeRecord(rec);

  const session = issueOwnerTwoFactorSessionToken(email);
  return {
    ok: true,
    method: 'pin',
    sessionToken: session.token,
    expiresAt: session.expiresAt,
    recoveryCodes: plain,
    remainingRecoveryCodes: hashed.length,
  };
}

export function beginOwnerTwoFactorSetup(ownerEmail?: string) {
  const email = normalizeOwnerEmail(ownerEmail);
  const rec = readRecord(email);
  const secretBytes = crypto.randomBytes(20);
  const secretBase32 = encodeBase32(secretBytes);
  const { plain, hashed } = generateRecoveryCodes();

  rec.pendingSecretBase32 = secretBase32;
  rec.pendingRecoveryCodes = hashed;
  writeRecord(rec);

  const label = encodeURIComponent(`${ISSUER_NAME}:${email}`);
  const issuer = encodeURIComponent(ISSUER_NAME);
  const otpauthUri = `otpauth://totp/${label}?secret=${secretBase32}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

  return {
    secret: secretBase32,
    formattedSecret: secretBase32.replace(/(.{4})/g, '$1 ').trim(),
    otpauthUri,
    recoveryCodes: plain,
    issuer: ISSUER_NAME,
    account: email,
  };
}

export function confirmEnableOwnerTwoFactor(
  code: string,
  ownerEmail?: string
):
  | { ok: true; sessionToken: string; expiresAt: number; remainingRecoveryCodes: number }
  | { ok: false; error: string; statusCode: number } {
  const email = normalizeOwnerEmail(ownerEmail);
  const rec = readRecord(email);
  if (!rec.pendingSecretBase32) {
    return {
      ok: false,
      error: 'Start 2-Step Verification setup first before confirming a code.',
      statusCode: 400,
    };
  }

  const lock = checkLockout(rec);
  if (lock.locked) {
    return {
      ok: false,
      error: `Too many invalid attempts. Try again in ${lock.retryAfterSec} seconds.`,
      statusCode: 429,
    };
  }

  if (!verifyTotpCode(rec.pendingSecretBase32, code)) {
    rec.failedAttempts.push(Date.now());
    writeRecord(rec);
    return {
      ok: false,
      error: 'That 6-digit authenticator code did not match. Check your device clock and try the latest code.',
      statusCode: 400,
    };
  }

  rec.enabled = true;
  rec.method = 'totp';
  rec.pinSalt = '';
  rec.pinHash = '';
  rec.secretBase32 = rec.pendingSecretBase32;
  rec.recoveryCodes = rec.pendingRecoveryCodes;
  rec.pendingSecretBase32 = null;
  rec.pendingRecoveryCodes = [];
  rec.enabledAt = Date.now();
  rec.lastVerifiedAt = Date.now();
  rec.failedAttempts = [];
  writeRecord(rec);

  const session = issueOwnerTwoFactorSessionToken(email);
  return {
    ok: true,
    sessionToken: session.token,
    expiresAt: session.expiresAt,
    remainingRecoveryCodes: rec.recoveryCodes.filter((c) => !c.used).length,
  };
}

export function verifyOwnerTwoFactorChallenge(
  code: string,
  ownerEmail?: string
):
  | { ok: true; sessionToken: string; expiresAt: number; usedRecoveryCode: boolean; remainingRecoveryCodes: number }
  | { ok: false; error: string; statusCode: number } {
  const email = normalizeOwnerEmail(ownerEmail);
  const rec = readRecord(email);
  const envPin = getConfiguredEnvPin();
  const hasStoredPin = rec.enabled && rec.method === 'pin' && Boolean(rec.pinHash && rec.pinSalt);
  const hasTotp = rec.enabled && rec.method === 'totp' && Boolean(rec.secretBase32);
  const hasEnvPin = !rec.enabled && Boolean(envPin);

  if (!hasStoredPin && !hasTotp && !hasEnvPin) {
    const session = issueOwnerTwoFactorSessionToken(email);
    return {
      ok: true,
      sessionToken: session.token,
      expiresAt: session.expiresAt,
      usedRecoveryCode: false,
      remainingRecoveryCodes: 0,
    };
  }

  const lock = checkLockout(rec);
  if (lock.locked) {
    return {
      ok: false,
      error: `Too many failed 2-Step Verification attempts. Wait ${lock.retryAfterSec}s before trying again.`,
      statusCode: 429,
    };
  }

  const trimmed = String(code || '').trim();
  const primaryMatched = hasStoredPin
    ? verifyPin(trimmed, rec.pinSalt, rec.pinHash)
    : hasTotp
      ? verifyTotpCode(rec.secretBase32, trimmed)
      : Boolean(envPin && verifyEnvPin(trimmed, envPin));

  if (primaryMatched) {
    rec.lastVerifiedAt = Date.now();
    rec.failedAttempts = [];
    writeRecord(rec);
    const session = issueOwnerTwoFactorSessionToken(email);
    return {
      ok: true,
      sessionToken: session.token,
      expiresAt: session.expiresAt,
      usedRecoveryCode: false,
      remainingRecoveryCodes: rec.recoveryCodes.filter((c) => !c.used).length,
    };
  }

  const matchIdx = matchRecoveryCode(trimmed, rec.recoveryCodes);
  if (matchIdx >= 0) {
    rec.recoveryCodes[matchIdx].used = true;
    rec.lastVerifiedAt = Date.now();
    rec.failedAttempts = [];
    writeRecord(rec);
    const session = issueOwnerTwoFactorSessionToken(email);
    return {
      ok: true,
      sessionToken: session.token,
      expiresAt: session.expiresAt,
      usedRecoveryCode: true,
      remainingRecoveryCodes: rec.recoveryCodes.filter((c) => !c.used).length,
    };
  }

  rec.failedAttempts.push(Date.now());
  writeRecord(rec);
  return {
    ok: false,
    error: hasTotp
      ? 'Invalid 6-digit authenticator code or backup recovery code.'
      : 'Invalid Founder Security PIN or backup recovery code.',
    statusCode: 400,
  };
}

export function disableOwnerTwoFactor(
  code: string,
  ownerEmail?: string
):
  | { ok: true }
  | { ok: false; error: string; statusCode: number } {
  const email = normalizeOwnerEmail(ownerEmail);
  const rec = readRecord(email);
  if (!rec.enabled) {
    return { ok: true };
  }
  const verified = verifyOwnerTwoFactorChallenge(code, email);
  if (!verified.ok) {
    return { ok: false, error: verified.error, statusCode: verified.statusCode };
  }
  const fresh = defaultRecord(email);
  writeRecord(fresh);
  return { ok: true };
}

/**
 * One-time first-run Founder Code setup when FOUNDER_CODE / OWNER_2FA_PIN is not yet set in process.env.
 * Hashes the founder's chosen 6–8 digit code with scrypt + random salt in data/owner-2fa.json (mode 0600)
 * and permanently locks itself after first claim. Always overridden if process.env.FOUNDER_CODE is set.
 */
export function claimStandaloneFounderCode(
  code: string
):
  | { ok: true; sessionToken: string; expiresAt: number; claimed: true }
  | { ok: false; error: string; statusCode: number; code: string } {
  if (getConfiguredEnvPin()) {
    return {
      ok: false,
      error: 'Founder Code is already configured via server environment secrets.',
      statusCode: 409,
      code: 'FOUNDER_CODE_ENV_CONFIGURED',
    };
  }
  if (hasClaimedStandaloneFounderCode()) {
    return {
      ok: false,
      error: 'Founder Code has already been claimed on this server. Enter your Founder Code to unlock.',
      statusCode: 409,
      code: 'FOUNDER_CODE_ALREADY_CLAIMED',
    };
  }

  const cleaned = String(code || '').replace(/\s|-/g, '');
  if (!/^\d{6,8}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Choose a secret 6 to 8 digit Founder Code (numbers only).',
      statusCode: 400,
      code: 'INVALID_FOUNDER_CODE_FORMAT',
    };
  }
  if (WEAK_PINS.has(cleaned) || /^(\d)\1+$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Please pick a stronger Founder Code (avoid repeated or sequential digits like 123456 or 000000).',
      statusCode: 400,
      code: 'WEAK_FOUNDER_CODE',
    };
  }

  const rec = readRecord(OWNER_EMAIL);
  const { salt, hash } = hashPin(cleaned);
  rec.enabled = true;
  rec.method = 'pin';
  rec.pinSalt = salt;
  rec.pinHash = hash;
  rec.enabledAt = Date.now();
  rec.lastVerifiedAt = Date.now();
  rec.failedAttempts = [];
  writeRecord(rec);

  const session = issueOwnerTwoFactorSessionToken(OWNER_EMAIL);
  return {
    ok: true,
    claimed: true,
    sessionToken: session.token,
    expiresAt: session.expiresAt,
  };
}

/**
 * Verifies the Founder Code against server process.env (FOUNDER_CODE / OWNER_2FA_PIN — always takes precedence)
 * or, if unset, against the one-time scrypt-hashed Founder Code claimed in data/owner-2fa.json.
 * Rate-limited, constant-time, and NEVER hardcodes any founder PIN in source code.
 */
export function verifyStandaloneFounderCode(
  code: string,
  ipKey = 'unknown'
):
  | { ok: true; sessionToken: string; expiresAt: number }
  | { ok: false; error: string; statusCode: number; code: string } {
  const configuredEnvCode = getConfiguredEnvPin();
  const claimedRec = !configuredEnvCode ? readRecord(OWNER_EMAIL) : null;
  const hasClaimed = Boolean(
    claimedRec && claimedRec.enabled && claimedRec.method === 'pin' && claimedRec.pinSalt && claimedRec.pinHash
  );

  if (!configuredEnvCode && !hasClaimed) {
    return {
      ok: false,
      error: 'Founder Code is not set yet. Complete the one-time Founder Code setup or set FOUNDER_CODE in server secrets.',
      statusCode: 503,
      code: 'FOUNDER_CODE_NOT_CONFIGURED',
    };
  }

  const now = Date.now();
  const key = String(ipKey || 'unknown').slice(0, 80);
  const recent = (standaloneFailedAttemptsByIp.get(key) || []).filter((ts) => now - ts < LOCKOUT_WINDOW_MS);
  if (recent.length >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((LOCKOUT_WINDOW_MS - (now - recent[0])) / 1000));
    standaloneFailedAttemptsByIp.set(key, recent);
    return {
      ok: false,
      error: `Too many invalid Founder Code attempts. Please wait ${retryAfterSec}s before trying again.`,
      statusCode: 429,
      code: 'FOUNDER_CODE_LOCKED',
    };
  }

  const trimmed = String(code || '').trim();
  const matched = configuredEnvCode
    ? verifyEnvPin(trimmed, configuredEnvCode)
    : Boolean(claimedRec && verifyPin(trimmed, claimedRec.pinSalt, claimedRec.pinHash));

  if (!matched) {
    recent.push(now);
    standaloneFailedAttemptsByIp.set(key, recent);
    return {
      ok: false,
      error: 'Invalid Founder Code.',
      statusCode: 401,
      code: 'INVALID_FOUNDER_CODE',
    };
  }

  standaloneFailedAttemptsByIp.delete(key);
  if (claimedRec && hasClaimed) {
    claimedRec.lastVerifiedAt = now;
    claimedRec.failedAttempts = [];
    writeRecord(claimedRec);
  }
  const session = issueOwnerTwoFactorSessionToken(OWNER_EMAIL);
  return {
    ok: true,
    sessionToken: session.token,
    expiresAt: session.expiresAt,
  };
}

export function attachFounderSessionCookie(
  isHttps: boolean,
  appendHeader: (name: string, value: string) => void,
  sessionToken: string
): void {
  const parts = [
    `${FOUNDER_SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`,
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  appendHeader('Set-Cookie', parts.join('; '));
}

export function clearFounderSessionCookie(
  isHttps: boolean,
  appendHeader: (name: string, value: string) => void
): void {
  const parts = [`${FOUNDER_SESSION_COOKIE_NAME}=`, 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  appendHeader('Set-Cookie', parts.join('; '));
}

export function isVerifiedFounderCodeRequest(headers: {
  cookie?: string;
  founderTokenHeader?: string;
}): boolean {
  if (headers.founderTokenHeader && verifyOwnerTwoFactorSessionToken(headers.founderTokenHeader.trim())) {
    return true;
  }
  const cookieHeader = headers.cookie || '';
  if (!cookieHeader) return false;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k !== FOUNDER_SESSION_COOKIE_NAME) continue;
    let val = part.slice(idx + 1).trim();
    try {
      val = decodeURIComponent(val);
    } catch {
      // keep raw
    }
    if (verifyOwnerTwoFactorSessionToken(val)) return true;
  }
  return false;
}
