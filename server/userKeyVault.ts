import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/**
 * ApexNova AI — Encrypted Per-User API Key Vault (AES-256-GCM)
 *
 * Allows signed-in users to securely remember their personal Gemini & OpenAI API keys
 * across logout, re-login, browser restarts, and devices without ever storing plaintext
 * keys on disk or exposing one user's keys to another user.
 */

const DATA_DIR = path.resolve(process.cwd(), 'data');
const VAULT_FILE = path.join(DATA_DIR, 'user-api-keys-vault.json');
const VAULT_KEY_FILE = path.join(DATA_DIR, '.user-api-keys-vault.key');

interface EncryptedPayload {
  iv: string;
  authTag: string;
  ciphertext: string;
}

interface StoredUserKeyRecord {
  openrouter?: EncryptedPayload;
  gemini?: EncryptedPayload;
  openai?: EncryptedPayload;
  updatedAt: number;
}

interface VaultFileShape {
  version: 1;
  users: Record<string, StoredUserKeyRecord>;
}

export interface DecryptedUserApiKeys {
  openrouterKey: string | null;
  geminiKey: string | null;
  openaiKey: string | null;
  updatedAt: number | null;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

let cachedMasterKey: Buffer | null = null;

function getMasterKey(): Buffer {
  if (cachedMasterKey) return cachedMasterKey;
  const envSecret =
    process.env.USER_KEY_VAULT_SECRET?.trim() ||
    process.env.PAYOUT_VAULT_SECRET?.trim() ||
    process.env.PLUGIN_VAULT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedMasterKey = crypto.createHash('sha256').update(`apexnova-user-keys:${envSecret}`).digest();
    return cachedMasterKey;
  }

  ensureDataDir();
  if (fs.existsSync(VAULT_KEY_FILE)) {
    const hex = fs.readFileSync(VAULT_KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) {
      cachedMasterKey = Buffer.from(hex, 'hex');
      return cachedMasterKey;
    }
  }

  const generated = crypto.randomBytes(32);
  fs.writeFileSync(VAULT_KEY_FILE, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  cachedMasterKey = generated;
  return cachedMasterKey;
}

function encryptSecret(plaintext: string, uid: string): EncryptedPayload {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`apexnova:user-api-key:${uid}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptSecret(payload: EncryptedPayload | undefined, uid: string): string | null {
  if (!payload?.iv || !payload?.authTag || !payload?.ciphertext) return null;
  try {
    const key = getMasterKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(payload.iv, 'base64')
    );
    decipher.setAAD(Buffer.from(`apexnova:user-api-key:${uid}`, 'utf8'));
    decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64')),
      decipher.final(),
    ]);
    const text = decrypted.toString('utf8').trim();
    return text || null;
  } catch {
    return null;
  }
}

function readVault(): VaultFileShape {
  try {
    if (!fs.existsSync(VAULT_FILE)) {
      return { version: 1, users: {} };
    }
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<VaultFileShape>;
    if (parsed && parsed.users && typeof parsed.users === 'object') {
      return { version: 1, users: parsed.users };
    }
  } catch {
    // ignore corrupt/missing vault and reinitialize cleanly
  }
  return { version: 1, users: {} };
}

function writeVault(data: VaultFileShape): void {
  ensureDataDir();
  const tmpPath = `${VAULT_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, VAULT_FILE);
}

function normalizeUid(uid: string): string {
  const clean = String(uid || '').trim();
  if (!clean || clean.length > 128 || !/^[A-Za-z0-9._:@-]+$/.test(clean)) {
    throw new Error('Invalid authenticated user identifier.');
  }
  return clean;
}

export function getUserApiKeysFromVault(uid: string): DecryptedUserApiKeys {
  const cleanUid = normalizeUid(uid);
  const vault = readVault();
  const record = vault.users[cleanUid];
  if (!record) {
    return { openrouterKey: null, geminiKey: null, openaiKey: null, updatedAt: null };
  }
  return {
    openrouterKey: decryptSecret(record.openrouter, cleanUid),
    geminiKey: decryptSecret(record.gemini, cleanUid),
    openaiKey: decryptSecret(record.openai, cleanUid),
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : null,
  };
}

export function saveUserApiKeysToVault(
  uid: string,
  input: { openrouterKey?: string | null; geminiKey?: string | null; openaiKey?: string | null }
): { hasOpenRouter: boolean; hasGemini: boolean; hasOpenAI: boolean; updatedAt: number } {
  const cleanUid = normalizeUid(uid);
  const vault = readVault();
  const existing: StoredUserKeyRecord = vault.users[cleanUid] || { updatedAt: Date.now() };

  if (input.openrouterKey !== undefined) {
    const clean = typeof input.openrouterKey === 'string' ? input.openrouterKey.trim() : '';
    if (!clean) {
      delete existing.openrouter;
    } else {
      if (clean.length < 20 || clean.length > 256 || !/^sk-or-[A-Za-z0-9_\-]+$/.test(clean)) {
        throw new Error('Invalid OpenRouter API key format (must start with "sk-or-").');
      }
      existing.openrouter = encryptSecret(clean, cleanUid);
    }
  }

  if (input.geminiKey !== undefined) {
    const clean = typeof input.geminiKey === 'string' ? input.geminiKey.trim() : '';
    if (!clean) {
      delete existing.gemini;
    } else {
      if (clean.length > 256 || /[\r\n\s]/.test(clean)) {
        throw new Error('Invalid Gemini API key format.');
      }
      existing.gemini = encryptSecret(clean, cleanUid);
    }
  }

  if (input.openaiKey !== undefined) {
    const clean = typeof input.openaiKey === 'string' ? input.openaiKey.trim() : '';
    if (!clean) {
      delete existing.openai;
    } else {
      if (clean.length < 20 || clean.length > 256 || !/^sk-[A-Za-z0-9_\-]+$/.test(clean)) {
        throw new Error('Invalid OpenAI API key format.');
      }
      existing.openai = encryptSecret(clean, cleanUid);
    }
  }

  const now = Date.now();
  existing.updatedAt = now;

  if (!existing.openrouter && !existing.gemini && !existing.openai) {
    delete vault.users[cleanUid];
  } else {
    vault.users[cleanUid] = existing;
  }

  writeVault(vault);
  return {
    hasOpenRouter: Boolean(existing.openrouter),
    hasGemini: Boolean(existing.gemini),
    hasOpenAI: Boolean(existing.openai),
    updatedAt: now,
  };
}

export function deleteUserApiKeyFromVault(
  uid: string,
  provider: 'openrouter' | 'gemini' | 'openai' | 'all'
): { hasOpenRouter: boolean; hasGemini: boolean; hasOpenAI: boolean } {
  const cleanUid = normalizeUid(uid);
  const vault = readVault();
  const existing = vault.users[cleanUid];
  if (!existing) {
    return { hasOpenRouter: false, hasGemini: false, hasOpenAI: false };
  }

  if (provider === 'all') {
    delete vault.users[cleanUid];
    writeVault(vault);
    return { hasOpenRouter: false, hasGemini: false, hasOpenAI: false };
  }

  if (provider === 'openrouter') delete existing.openrouter;
  if (provider === 'gemini') delete existing.gemini;
  if (provider === 'openai') delete existing.openai;
  existing.updatedAt = Date.now();

  if (!existing.openrouter && !existing.gemini && !existing.openai) {
    delete vault.users[cleanUid];
  } else {
    vault.users[cleanUid] = existing;
  }

  writeVault(vault);
  return {
    hasOpenRouter: Boolean(existing.openrouter),
    hasGemini: Boolean(existing.gemini),
    hasOpenAI: Boolean(existing.openai),
  };
}
