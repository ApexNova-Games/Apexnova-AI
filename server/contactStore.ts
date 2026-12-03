import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied';
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'contact-inquiries.json');
export const OWNER_ADMIN_EMAIL = 'khamesravansh@gmail.com';
export const OWNER_ADMIN_EMAILS = [
  'khamesravansh@gmail.com',
  'vanshkkhamesra@gmail.com',
  'surbhibardia@gmail.com',
  'sakriyakarma@gmail.com',
  'kavish.resume@gmail.com',
  'apexnovagames.offic@gmail.com',
] as const;

const OWNER_ADMIN_EMAIL_SET = new Set<string>(OWNER_ADMIN_EMAILS);

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return OWNER_ADMIN_EMAIL_SET.has(email.trim().toLowerCase());
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function ensureStore(): ContactInquiry[] {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, '[]', 'utf8');
    return [];
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ContactInquiry[]) : [];
  } catch {
    return [];
  }
}

function saveStore(items: ContactInquiry[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(items.slice(0, 500), null, 2), 'utf8');
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateAndSaveInquiry(body: Record<string, unknown>): {
  ok: true;
  inquiry: ContactInquiry;
} | {
  ok: false;
  error: string;
  statusCode: number;
} {
  // Spam honeypot field — automated bots often fill hidden "website" fields
  const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
  if (honeypot.length > 0) {
    return { ok: false, error: 'Spam check failed.', statusCode: 400 };
  }

  // Optional form timing guard (reject sub-second instant bot submissions)
  if (typeof body.elapsedMs === 'number' && body.elapsedMs >= 0 && body.elapsedMs < 800) {
    return {
      ok: false,
      error: 'Please take a moment to review your message before submitting.',
      statusCode: 400,
    };
  }

  const name = sanitizeText(body.name, 100);
  const email = sanitizeText(body.email, 200).toLowerCase();
  const subject = sanitizeText(body.subject, 160);
  const message = sanitizeText(body.message, 4000);

  if (name.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).', statusCode: 400 };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.', statusCode: 400 };
  }
  if (subject.length < 3) {
    return { ok: false, error: 'Please enter a clear subject line.', statusCode: 400 };
  }
  if (message.length < 10) {
    return {
      ok: false,
      error: 'Please enter a message of at least 10 characters so we can assist you properly.',
      statusCode: 400,
    };
  }

  const now = new Date().toISOString();
  const id = `AN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const inquiry: ContactInquiry = {
    id,
    name,
    email,
    subject,
    message,
    status: 'new',
    createdAt: now,
    updatedAt: now,
  };

  const existing = ensureStore();
  saveStore([inquiry, ...existing]);
  return { ok: true, inquiry };
}

export function listContactInquiries(): ContactInquiry[] {
  return ensureStore();
}

export function updateContactInquiryStatus(
  id: string,
  status: 'new' | 'read' | 'replied'
): ContactInquiry | null {
  const existing = ensureStore();
  const idx = existing.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  const updated: ContactInquiry = {
    ...existing[idx],
    status,
    updatedAt: new Date().toISOString(),
  };
  existing[idx] = updated;
  saveStore(existing);
  return updated;
}

export function deleteContactInquiry(id: string): boolean {
  const existing = ensureStore();
  const next = existing.filter((item) => item.id !== id);
  if (next.length === existing.length) return false;
  saveStore(next);
  return true;
}

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase public certificates.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60_000, parseInt(maxAgeMatch[1], 10) * 1000) : 3600_000;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const json = Buffer.from(normalized + pad, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

/**
 * Cryptographically verifies a Firebase Auth RS256 ID token against Google's
 * public X.509 certificates and returns the verified lowercase owner email
 * when it belongs to one of the authorized APEXNOVA owner accounts.
 */
export async function verifyOwnerBearerTokenWithEmail(
  authHeader: string | undefined
): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
    const payload = decodeBase64UrlJson<{
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      iss?: string;
    }>(parts[1]);

    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) return null;
    if (!payload.iss || !payload.iss.startsWith('https://securetoken.google.com/')) return null;
    if (!payload.email_verified) return null;
    const normalizedEmail = (payload.email || '').trim().toLowerCase();
    if (!isOwnerAdminEmail(normalizedEmail)) return null;

    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBase64 = parts[2].replace(/-/g, '+').replace(/_/g, '/');
    const pad = sigBase64.length % 4 === 0 ? '' : '='.repeat(4 - (sigBase64.length % 4));
    const signature = Buffer.from(sigBase64 + pad, 'base64');

    return verifier.verify(cert, signature) ? normalizedEmail : null;
  } catch {
    return null;
  }
}

export async function verifyOwnerBearerToken(authHeader: string | undefined): Promise<boolean> {
  const email = await verifyOwnerBearerTokenWithEmail(authHeader);
  return Boolean(email);
}

/**
 * Cryptographically verifies any signed-in Firebase Auth RS256 ID token and returns { uid, email }.
 */
export async function verifyFirebaseBearerUser(
  authHeader: string | undefined
): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
    const payload = decodeBase64UrlJson<{
      exp?: number;
      sub?: string;
      user_id?: string;
      email?: string;
      iss?: string;
    }>(parts[1]);

    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) return null;
    if (!payload.iss || !payload.iss.startsWith('https://securetoken.google.com/')) return null;
    const uid = (payload.user_id || payload.sub || '').trim();
    if (!uid) return null;

    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBase64 = parts[2].replace(/-/g, '+').replace(/_/g, '/');
    const pad = sigBase64.length % 4 === 0 ? '' : '='.repeat(4 - (sigBase64.length % 4));
    const signature = Buffer.from(sigBase64 + pad, 'base64');

    if (!verifier.verify(cert, signature)) return null;
    return { uid, email: (payload.email || '').trim().toLowerCase() };
  } catch {
    return null;
  }
}
