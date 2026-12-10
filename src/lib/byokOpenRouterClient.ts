import { apiFetch } from './apiBase.ts';
import type {
  AIModeId,
  AIPersonality,
  AttachmentPayload,
  ModelDefinition,
  ResponseLength,
  SourceCitation,
} from '../types/apex';

export const USER_OPENROUTER_KEY_STORAGE_KEY = 'apexnova_user_openrouter_key';
export const OPENROUTER_ACCESS_MODE_STORAGE_KEY = 'apexnova_openrouter_access_mode';

export type OpenRouterAccessChoice = 'unset' | 'personal_key' | 'guest';

let inMemoryOpenRouterKey = '';

export function maskOpenRouterApiKey(rawKey: string | null | undefined): string {
  const key = (rawKey || '').trim();
  if (!key) return '';
  if (key.length <= 12) return 'sk-or-••••';
  return `${key.slice(0, 9)}••••${key.slice(-4)}`;
}

export function getActivePersonalOpenRouterKey(): string {
  if (inMemoryOpenRouterKey) return inMemoryOpenRouterKey;
  if (typeof window === 'undefined') return '';
  try {
    const saved = window.localStorage.getItem(USER_OPENROUTER_KEY_STORAGE_KEY);
    if (saved && saved.trim()) {
      inMemoryOpenRouterKey = saved.trim();
      return inMemoryOpenRouterKey;
    }
  } catch {
    // storage blocked
  }
  return '';
}

export function isPersonalOpenRouterKeyRemembered(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(USER_OPENROUTER_KEY_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function getOpenRouterAccessChoice(): OpenRouterAccessChoice {
  if (getActivePersonalOpenRouterKey()) return 'personal_key';
  if (typeof window === 'undefined') return 'unset';
  try {
    const saved = window.localStorage.getItem(OPENROUTER_ACCESS_MODE_STORAGE_KEY);
    if (saved === 'guest') return 'guest';
  } catch {
    // ignore
  }
  return 'unset';
}

export function savePersonalOpenRouterKey(
  rawKey: string,
  rememberOnDevice: boolean
): { storedInBrowser: boolean; maskedPreview: string } {
  const cleaned = rawKey.trim();
  inMemoryOpenRouterKey = cleaned;
  let storedInBrowser = false;
  if (typeof window !== 'undefined') {
    try {
      if (rememberOnDevice) {
        window.localStorage.setItem(USER_OPENROUTER_KEY_STORAGE_KEY, cleaned);
        storedInBrowser = true;
      } else {
        window.localStorage.removeItem(USER_OPENROUTER_KEY_STORAGE_KEY);
      }
      window.localStorage.setItem(OPENROUTER_ACCESS_MODE_STORAGE_KEY, 'personal_key');
    } catch {
      storedInBrowser = false;
    }
  }
  return {
    storedInBrowser,
    maskedPreview: maskOpenRouterApiKey(cleaned),
  };
}

export function persistOpenRouterGuestChoice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OPENROUTER_ACCESS_MODE_STORAGE_KEY, 'guest');
  } catch {
    // ignore
  }
}

export function clearPersonalOpenRouterKey(): void {
  inMemoryOpenRouterKey = '';
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(USER_OPENROUTER_KEY_STORAGE_KEY);
    window.localStorage.removeItem(OPENROUTER_ACCESS_MODE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function validatePersonalOpenRouterApiKey(
  rawKey: string
): Promise<{ valid: boolean; message?: string; label?: string; isFreeTier?: boolean }> {
  const cleaned = rawKey.trim();
  if (!cleaned || !cleaned.startsWith('sk-or-') || cleaned.length < 24) {
    return {
      valid: false,
      message: 'Enter a valid OpenRouter API key starting with "sk-or-v1-".',
    };
  }
  try {
    const res = await apiFetch('/api/ai/byok/openrouter/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-User-OpenRouter-Key': cleaned,
      },
      body: '{}',
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      valid?: boolean;
      error?: string;
      message?: string;
      label?: string;
      isFreeTier?: boolean;
    };
    if (!res.ok || (!data.ok && !data.valid)) {
      return {
        valid: false,
        message:
          data.error ||
          data.message ||
          'OpenRouter rejected this API key. Please check your key and credit balance.',
      };
    }
    return {
      valid: true,
      message: data.message,
      label: data.label,
      isFreeTier: data.isFreeTier,
    };
  } catch {
    return {
      valid: false,
      message: 'Unable to reach OpenRouter to validate this key. Check your connection and try again.',
    };
  }
}

export interface OpenRouterCatalogResponse {
  ok: boolean;
  source: 'live' | 'fallback';
  fetchedAt: number;
  totalAvailable: number;
  models: ModelDefinition[];
}

export async function fetchOpenRouterCatalog(options?: {
  q?: string;
  capability?: string;
  refresh?: boolean;
}): Promise<OpenRouterCatalogResponse> {
  const params = new URLSearchParams();
  if (options?.q?.trim()) params.set('q', options.q.trim());
  if (options?.capability?.trim() && options.capability !== 'all') {
    params.set('capability', options.capability.trim());
  }
  if (options?.refresh) params.set('refresh', '1');
  const qs = params.toString();
  const res = await apiFetch(`/api/openrouter/models${qs ? `?${qs}` : ''}`);
  const data = (await res.json().catch(() => ({}))) as Partial<OpenRouterCatalogResponse>;
  return {
    ok: Boolean(res.ok && data.ok),
    source: data.source === 'live' ? 'live' : 'fallback',
    fetchedAt: typeof data.fetchedAt === 'number' ? data.fetchedAt : Date.now(),
    totalAvailable: typeof data.totalAvailable === 'number' ? data.totalAvailable : (data.models?.length ?? 0),
    models: Array.isArray(data.models) ? data.models : [],
  };
}

export interface StreamPersonalOpenRouterChatParams {
  apiKey: string;
  model: string;
  mode: AIModeId;
  performanceMode?: 'quick' | 'balanced' | 'plan' | 'deep';
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments: AttachmentPayload[];
  personality: AIPersonality;
  responseLength: ResponseLength;
  customInstructions: string;
  projectInstructions?: string;
  memories: string[];
  signal?: AbortSignal;
  onStatus?: (step: { label: string; detail?: string }) => void;
  onThinking?: (note: string) => void;
  onDelta: (delta: string) => void;
  onDone: (meta: { model: string; provider: string; sources: SourceCitation[]; durationMs?: number }) => void;
  onError: (errMessage: string) => void;
}

export async function streamPersonalOpenRouterChat(
  params: StreamPersonalOpenRouterChatParams
): Promise<void> {
  const key = params.apiKey.trim();
  if (!key) {
    params.onError(
      'Your personal OpenRouter API key is not loaded. Connect your key in Settings to continue.'
    );
    return;
  }

  let res: Response;
  try {
    res = await apiFetch('/api/ai/byok/openrouter/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-User-OpenRouter-Key': key,
      },
      body: JSON.stringify({
        model: params.model,
        mode: params.mode,
        performanceMode: params.performanceMode ?? 'balanced',
        message: params.message,
        history: params.history,
        attachments: params.attachments.map((a) => ({
          id: a.id,
          name: a.name,
          mimeType: a.mimeType,
          kind: a.kind,
          base64Data: a.base64Data,
          extractedText: a.extractedText,
        })),
        personality: params.personality,
        responseLength: params.responseLength,
        customInstructions: params.customInstructions,
        projectInstructions: params.projectInstructions,
        memories: params.memories,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (params.signal?.aborted) return;
    params.onError(
      err instanceof Error ? err.message : 'Unable to connect to OpenRouter BYOK stream right now.'
    );
    return;
  }

  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    params.onError(data.error || `OpenRouter request failed (${res.status}).`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = '';
  let completed = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          currentEvent = '';
          continue;
        }
        if (trimmed.startsWith('event:')) {
          currentEvent = trimmed.slice(6).trim();
          continue;
        }
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        try {
          const parsed = JSON.parse(payload);
          if (currentEvent === 'delta' && typeof parsed.text === 'string') {
            params.onDelta(parsed.text);
          } else if (currentEvent === 'thinking' && typeof parsed.note === 'string') {
            params.onThinking?.(parsed.note);
          } else if (currentEvent === 'status' && parsed.label) {
            params.onStatus?.({ label: parsed.label, detail: parsed.detail });
          } else if (currentEvent === 'done') {
            completed = true;
            params.onDone({
              model: parsed.model || params.model,
              provider: 'openrouter',
              sources: [],
              durationMs: parsed.durationMs,
            });
          } else if (currentEvent === 'error') {
            completed = true;
            params.onError(parsed.error || parsed.message || 'OpenRouter streaming error.');
          }
        } catch {
          // ignore partial JSON
        }
      }
    }
    if (!completed && !params.signal?.aborted) {
      params.onDone({ model: params.model, provider: 'openrouter', sources: [] });
    }
  } catch (err) {
    if (!params.signal?.aborted) {
      params.onError(err instanceof Error ? err.message : 'OpenRouter stream interrupted.');
    }
  }
}
