import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface SharedMessageSnapshot {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  model?: string;
}

export interface SharedConversationRecord {
  id: string;
  title: string;
  mode: string;
  model: string;
  messages: SharedMessageSnapshot[];
  createdAt: number;
  /** Hashed management token allowing the creator to revoke/delete without exposing PII. */
  revokeTokenHash?: string;
}

export interface PublicSharedConversation {
  id: string;
  title: string;
  mode: string;
  model: string;
  messages: SharedMessageSnapshot[];
  createdAt: number;
}

const SHARE_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;
const MAX_SHARES = 500;
const MAX_MESSAGES_PER_SHARE = 60;
const MAX_CONTENT_LEN = 24_000;
const VALID_MODES = new Set([
  'instant',
  'thinking',
  'research',
  'coding',
  'study',
  'creative',
  'data',
]);

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'shared_conversations.json');

let memoryCache: Map<string, SharedConversationRecord> | null = null;

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function ensureStoreLoaded(): Map<string, SharedConversationRecord> {
  if (memoryCache) return memoryCache;
  memoryCache = new Map();
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            item &&
            typeof item === 'object' &&
            typeof (item as SharedConversationRecord).id === 'string' &&
            SHARE_ID_RE.test((item as SharedConversationRecord).id)
          ) {
            memoryCache.set((item as SharedConversationRecord).id, item as SharedConversationRecord);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not load shared_conversations.json, starting fresh:', err);
  }
  return memoryCache;
}

function persistStore(store: Map<string, SharedConversationRecord>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const items = Array.from(store.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_SHARES);
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(items), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.warn('Could not persist shared_conversations.json:', err);
  }
}

export function isValidShareId(id: string): boolean {
  return typeof id === 'string' && SHARE_ID_RE.test(id);
}

export function generateUniqueShareId(): string {
  return crypto.randomBytes(9).toString('base64url');
}

export function createSharedConversationRecord(input: {
  id?: string;
  title?: unknown;
  mode?: unknown;
  model?: unknown;
  messages?: unknown;
}): { record: PublicSharedConversation; revokeToken: string } {
  const store = ensureStoreLoaded();

  const rawId = typeof input.id === 'string' && isValidShareId(input.id) ? input.id : generateUniqueShareId();
  const title =
    typeof input.title === 'string' && input.title.trim().length > 0
      ? input.title.trim().slice(0, 160)
      : 'Shared APEXNOVA Conversation';
  const mode =
    typeof input.mode === 'string' && VALID_MODES.has(input.mode) ? input.mode : 'instant';
  const model =
    typeof input.model === 'string' && input.model.trim().length > 0
      ? input.model.trim().slice(0, 64)
      : 'apexnova-turbo';

  if (!Array.isArray(input.messages) || input.messages.length === 0) {
    throw new Error('At least one message is required to create a share link.');
  }

  const sanitizedMessages: SharedMessageSnapshot[] = [];
  for (const rawMsg of input.messages.slice(0, MAX_MESSAGES_PER_SHARE)) {
    if (!rawMsg || typeof rawMsg !== 'object') continue;
    const obj = rawMsg as Record<string, unknown>;
    const role = obj.role === 'user' || obj.role === 'assistant' ? obj.role : null;
    const content = typeof obj.content === 'string' ? obj.content.trim().slice(0, MAX_CONTENT_LEN) : '';
    if (!role || !content) continue;
    sanitizedMessages.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 64)
          : `m_${sanitizedMessages.length + 1}`,
      role,
      content,
      createdAt:
        typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
          ? obj.createdAt
          : Date.now(),
      ...(typeof obj.model === 'string' && obj.model.trim()
        ? { model: obj.model.trim().slice(0, 64) }
        : {}),
    });
  }

  if (sanitizedMessages.length === 0) {
    throw new Error('Conversation has no valid text messages to share.');
  }

  const revokeToken = crypto.randomBytes(18).toString('base64url');
  const fullRecord: SharedConversationRecord = {
    id: rawId,
    title,
    mode,
    model,
    messages: sanitizedMessages,
    createdAt: Date.now(),
    revokeTokenHash: hashToken(revokeToken),
  };

  // Enforce LRU cap
  if (store.size >= MAX_SHARES && !store.has(rawId)) {
    let oldestKey: string | null = null;
    let oldestTs = Infinity;
    for (const [k, v] of store.entries()) {
      if (v.createdAt < oldestTs) {
        oldestTs = v.createdAt;
        oldestKey = k;
      }
    }
    if (oldestKey) store.delete(oldestKey);
  }

  store.set(rawId, fullRecord);
  persistStore(store);

  const { revokeTokenHash: _hidden, ...publicRecord } = fullRecord;
  return { record: publicRecord, revokeToken };
}

export function getSharedConversationRecord(shareId: string): PublicSharedConversation | null {
  if (!isValidShareId(shareId)) return null;
  const store = ensureStoreLoaded();
  const found = store.get(shareId);
  if (!found) return null;
  const { revokeTokenHash: _hidden, ...publicRecord } = found;
  return publicRecord;
}

export function deleteSharedConversationRecord(shareId: string, revokeToken: string): boolean {
  if (!isValidShareId(shareId) || !revokeToken) return false;
  const store = ensureStoreLoaded();
  const found = store.get(shareId);
  if (!found || !found.revokeTokenHash) return false;
  const providedHash = hashToken(revokeToken);
  const a = Buffer.from(found.revokeTokenHash, 'hex');
  const b = Buffer.from(providedHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }
  store.delete(shareId);
  persistStore(store);
  return true;
}
