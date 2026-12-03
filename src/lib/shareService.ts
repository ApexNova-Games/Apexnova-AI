import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { apiFetch } from './apiBase';
import { auth, db } from './firebase';
import type { AIModeId, ChatMessage } from '../types/apex';

export interface SharedMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  model?: string;
}

export interface SharedConversationPayload {
  id: string;
  title: string;
  mode: AIModeId;
  model: string;
  messages: SharedMessageItem[];
  createdAt: number;
  source: 'firestore' | 'server';
}

export interface CreatedShareResult {
  shareId: string;
  shareUrl: string;
  title: string;
  messageCount: number;
  revokeToken?: string;
  storedInFirestore: boolean;
}

const VALID_MODES = new Set<AIModeId>([
  'instant',
  'thinking',
  'research',
  'coding',
  'study',
  'creative',
  'data',
]);

const REVOKE_STORAGE_KEY = 'apexnova_share_revoke_tokens_v1';

function generateShareId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let id = '';
  for (let i = 0; i < bytes.length; i++) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return id;
}

function saveLocalRevokeToken(shareId: string, token: string): void {
  try {
    const raw = localStorage.getItem(REVOKE_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[shareId] = token;
    localStorage.setItem(REVOKE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function getLocalRevokeToken(shareId: string): string | null {
  try {
    const raw = localStorage.getItem(REVOKE_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[shareId] || null;
  } catch {
    return null;
  }
}

function removeLocalRevokeToken(shareId: string): void {
  try {
    const raw = localStorage.getItem(REVOKE_STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    delete map[shareId];
    localStorage.setItem(REVOKE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export async function createPublicConversationShare(params: {
  title: string;
  mode: AIModeId;
  model: string;
  messages: ChatMessage[];
}): Promise<CreatedShareResult> {
  const sanitizedMessages: SharedMessageItem[] = params.messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0)
    .slice(0, 60)
    .map((m, idx) => ({
      id: (m.id || `m_${idx + 1}`).slice(0, 64),
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content.trim().slice(0, 24_000),
      createdAt: Number.isFinite(m.createdAt) ? Math.round(m.createdAt) : Date.now(),
      ...(m.model ? { model: m.model.slice(0, 64) } : {}),
    }));

  if (sanitizedMessages.length === 0) {
    throw new Error('This conversation has no messages to share yet.');
  }

  const shareId = generateShareId();
  const safeTitle = (params.title || 'Shared APEXNOVA Conversation').trim().slice(0, 160);
  const safeMode: AIModeId = VALID_MODES.has(params.mode) ? params.mode : 'instant';
  const safeModel = (params.model || 'apexnova-turbo').trim().slice(0, 64);

  let storedInFirestore = false;
  let revokeToken: string | undefined;

  // 1. If signed in with verified Firebase account, persist to Firestore /shared_conversations/{shareId}
  const user = auth.currentUser;
  if (user && user.emailVerified) {
    try {
      await setDoc(doc(db, 'shared_conversations', shareId), {
        id: shareId,
        ownerId: user.uid,
        title: safeTitle,
        mode: safeMode,
        model: safeModel,
        messages: sanitizedMessages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      storedInFirestore = true;
    } catch (err) {
      console.warn('Firestore share write skipped, continuing with server share store:', err);
    }
  }

  // 2. Also publish to server /api/shares so guests & cross-session links always resolve cleanly
  try {
    const res = await apiFetch('/api/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: shareId,
        title: safeTitle,
        mode: safeMode,
        model: safeModel,
        messages: sanitizedMessages,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { revokeToken?: string };
      if (data.revokeToken) {
        revokeToken = data.revokeToken;
        saveLocalRevokeToken(shareId, data.revokeToken);
      }
    } else if (!storedInFirestore) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Could not generate public share link.');
    }
  } catch (err) {
    if (!storedInFirestore) {
      throw err instanceof Error ? err : new Error('Could not generate public share link.');
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    shareId,
    shareUrl: `${origin}/share/${shareId}`,
    title: safeTitle,
    messageCount: sanitizedMessages.length,
    revokeToken,
    storedInFirestore,
  };
}

export async function fetchPublicSharedConversation(
  shareId: string
): Promise<SharedConversationPayload | null> {
  const cleanId = shareId.trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(cleanId)) return null;

  // 1. Try Firestore first (persistent across deployments)
  try {
    const snap = await getDoc(doc(db, 'shared_conversations', cleanId));
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      const rawMsgs = Array.isArray(data.messages) ? data.messages : [];
      const createdAtTs = data.createdAt as { toMillis?: () => number } | number | undefined;
      const createdAtMs =
        typeof createdAtTs === 'object' && createdAtTs?.toMillis
          ? createdAtTs.toMillis()
          : typeof createdAtTs === 'number'
          ? createdAtTs
          : Date.now();
      return {
        id: cleanId,
        title: String(data.title || 'Shared APEXNOVA Conversation'),
        mode: VALID_MODES.has(data.mode as AIModeId) ? (data.mode as AIModeId) : 'instant',
        model: String(data.model || 'apexnova-turbo'),
        messages: rawMsgs as SharedMessageItem[],
        createdAt: createdAtMs,
        source: 'firestore',
      };
    }
  } catch {
    // Fall through to server endpoint
  }

  // 2. Try Express /api/shares/:shareId (also cached by Service Worker for offline reading)
  try {
    const res = await apiFetch(`/api/shares/${encodeURIComponent(cleanId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      share?: {
        id: string;
        title: string;
        mode: AIModeId;
        model: string;
        messages: SharedMessageItem[];
        createdAt: number;
      };
    };
    if (!data.share) return null;
    return {
      ...data.share,
      mode: VALID_MODES.has(data.share.mode) ? data.share.mode : 'instant',
      source: 'server',
    };
  } catch {
    return null;
  }
}

export async function revokePublicConversationShare(
  shareId: string,
  explicitRevokeToken?: string
): Promise<boolean> {
  let revokedAny = false;

  // 1. Remove from Firestore if signed-in owner
  if (auth.currentUser?.emailVerified) {
    try {
      await deleteDoc(doc(db, 'shared_conversations', shareId));
      revokedAny = true;
    } catch {
      // May not exist in Firestore if created as guest
    }
  }

  // 2. Remove from server store using revoke token
  const token = explicitRevokeToken || getLocalRevokeToken(shareId);
  if (token) {
    try {
      const res = await apiFetch(`/api/shares/${encodeURIComponent(shareId)}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-share-revoke-token': token,
        },
        body: JSON.stringify({ revokeToken: token }),
      });
      if (res.ok) {
        revokedAny = true;
        removeLocalRevokeToken(shareId);
      }
    } catch {
      // Ignore network errors
    }
  }

  return revokedAny;
}
