import type { ChatMessage, Conversation } from '../types/apex';

const CHAT_CACHE_NAME = 'apexnova-sw-chat-history-v2';
const LEGACY_CHAT_CACHE_NAME = 'apexnova-sw-chat-history-v1';
const CACHE_URL_PREFIX = '/__sw-cache__/chat-history';
const MAX_CACHED_CONVERSATIONS = 25;
const MAX_MESSAGES_PER_CONVERSATION = 80;

export interface SwCachedChatHistoryPayload {
  version: 1;
  scopeKey: string;
  updatedAt: number;
  conversations: Conversation[];
  messagesByConversation: Record<string, ChatMessage[]>;
}

function getCacheKeyUrl(scopeKey: string): string {
  const safeScope = encodeURIComponent((scopeKey || 'guest').slice(0, 128));
  return `${window.location.origin}${CACHE_URL_PREFIX}?scope=${safeScope}`;
}

function sanitizeMessagesForCache(messages: ChatMessage[]): ChatMessage[] {
  return messages.slice(-MAX_MESSAGES_PER_CONVERSATION).map((m) => ({
    id: m.id,
    conversationId: m.conversationId,
    role: m.role,
    content: (m.content || '').slice(0, 32_000),
    mode: m.mode,
    model: m.model,
    sources: (m.sources || []).slice(0, 10),
    attachments: (m.attachments || []).slice(0, 6),
    chartSpec: m.chartSpec || '',
    thinkingNotes: m.thinkingNotes || '',
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    responseTimeMs: m.responseTimeMs,
    webImages: m.webImages?.slice(0, 6),
  }));
}

function postMessageToSw<T = unknown>(message: Record<string, unknown>, timeoutMs = 1500): Promise<T | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      resolve(null);
      return;
    }
    const controller = navigator.serviceWorker.controller;
    if (!controller) {
      resolve(null);
      return;
    }

    const channel = new MessageChannel();
    const timer = window.setTimeout(() => {
      resolve(null);
    }, timeoutMs);

    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      resolve((event.data ?? null) as T | null);
    };

    try {
      controller.postMessage(message, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

/**
 * Syncs up to 25 most recent conversations and their full message threads into the
 * Service Worker CacheStorage layer so users can browse past chats completely offline.
 */
export async function syncChatHistoryToServiceWorker(params: {
  scopeKey: string;
  conversations: Conversation[];
  messagesByConversation: Record<string, ChatMessage[]>;
}): Promise<{ cachedCount: number; updatedAt: number }> {
  if (typeof window === 'undefined') {
    return { cachedCount: 0, updatedAt: 0 };
  }

  const recentConvs = [...params.conversations]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CACHED_CONVERSATIONS);

  const trimmedMessages: Record<string, ChatMessage[]> = {};
  for (const conv of recentConvs) {
    const msgs = params.messagesByConversation[conv.id];
    if (Array.isArray(msgs) && msgs.length > 0) {
      trimmedMessages[conv.id] = sanitizeMessagesForCache(msgs);
    }
  }

  const updatedAt = Date.now();
  const payload: SwCachedChatHistoryPayload = {
    version: 1,
    scopeKey: params.scopeKey,
    updatedAt,
    conversations: recentConvs,
    messagesByConversation: trimmedMessages,
  };

  // 1. Send directly to active Service Worker if controlling this client
  const swResp = await postMessageToSw<{ ok?: boolean }>({
    type: 'CACHE_CHAT_HISTORY',
    scopeKey: params.scopeKey,
    payload,
  });

  // 2. Also mirror directly into the shared CacheStorage bucket so even before SW claims
  //    a brand-new tab, the cache is immediately populated and readable by the SW.
  if (!swResp?.ok && 'caches' in window) {
    try {
      const cache = await window.caches.open(CHAT_CACHE_NAME);
      const res = new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'X-ApexNova-Cached-At': String(updatedAt),
        },
      });
      await cache.put(new Request(getCacheKeyUrl(params.scopeKey)), res);
    } catch {
      // CacheStorage may be blocked in private contexts — fail silently.
    }
  }

  return { cachedCount: recentConvs.length, updatedAt };
}

/**
 * Loads recent chat history from the Service Worker cache layer (ideal when offline).
 */
export async function loadCachedChatHistoryFromServiceWorker(
  scopeKey: string
): Promise<SwCachedChatHistoryPayload | null> {
  if (typeof window === 'undefined') return null;

  // 1. Try Service Worker message channel first
  const swResp = await postMessageToSw<{ ok?: boolean; payload?: SwCachedChatHistoryPayload | null }>({
    type: 'GET_CACHED_CHAT_HISTORY',
    scopeKey,
  });
  if (swResp?.ok && swResp.payload && Array.isArray(swResp.payload.conversations)) {
    return swResp.payload;
  }

  // 2. Fallback to direct CacheStorage read (same bucket managed by sw-chat-cache.js)
  if ('caches' in window) {
    try {
      const cache = await window.caches.open(CHAT_CACHE_NAME);
      const match = await cache.match(new Request(getCacheKeyUrl(scopeKey)));
      if (match) {
        const parsed = (await match.json()) as SwCachedChatHistoryPayload;
        if (parsed && Array.isArray(parsed.conversations)) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }

  return null;
}

export async function clearServiceWorkerChatHistory(scopeKey: string): Promise<void> {
  if (typeof window === 'undefined') return;
  await postMessageToSw({ type: 'CLEAR_CHAT_HISTORY', scopeKey });
  if ('caches' in window) {
    try {
      const cache = await window.caches.open(CHAT_CACHE_NAME);
      await cache.delete(new Request(getCacheKeyUrl(scopeKey)));
    } catch {
      // Ignore
    }
  }
}

/**
 * Wipes ALL private chat history caches from the Service Worker & CacheStorage
 * on sign-out so shared devices never expose a signed-out user's private chats.
 */
export async function clearAllSwPrivateCaches(): Promise<void> {
  if (typeof window === 'undefined') return;
  await postMessageToSw({ type: 'CLEAR_ALL_PRIVATE_CACHES' });
  if ('caches' in window) {
    try {
      await window.caches.delete(CHAT_CACHE_NAME);
      await window.caches.delete(LEGACY_CHAT_CACHE_NAME);
    } catch {
      // Ignore
    }
  }
}

