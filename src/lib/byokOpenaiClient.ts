import { apiFetch } from './apiBase.ts';
import type {
  AIModeId,
  AIPersonality,
  AttachmentPayload,
  ResponseLength,
  SourceCitation,
} from '../types/apex';

export const USER_OPENAI_KEY_STORAGE_KEY = 'apexnova_user_openai_key';
export const OPENAI_ACCESS_MODE_STORAGE_KEY = 'apexnova_openai_access_mode';

export type OpenAIAccessChoice = 'unset' | 'personal_key' | 'guest';

let inMemoryOpenAIKey = '';

export function maskOpenAIApiKey(rawKey: string | null | undefined): string {
  const key = (rawKey || '').trim();
  if (!key) return '';
  if (key.length <= 10) return 'sk-••••';
  return `${key.slice(0, 7)}••••${key.slice(-4)}`;
}

export function getActivePersonalOpenAIKey(): string {
  if (inMemoryOpenAIKey) return inMemoryOpenAIKey;
  if (typeof window === 'undefined') return '';
  try {
    const saved = window.localStorage.getItem(USER_OPENAI_KEY_STORAGE_KEY);
    if (saved && saved.trim()) {
      inMemoryOpenAIKey = saved.trim();
      return inMemoryOpenAIKey;
    }
  } catch {
    // storage blocked
  }
  return '';
}

export function isPersonalOpenAIKeyRemembered(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(USER_OPENAI_KEY_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function getOpenAIAccessChoice(): OpenAIAccessChoice {
  if (getActivePersonalOpenAIKey()) return 'personal_key';
  if (typeof window === 'undefined') return 'unset';
  try {
    const saved = window.localStorage.getItem(OPENAI_ACCESS_MODE_STORAGE_KEY);
    if (saved === 'guest') return 'guest';
  } catch {
    // ignore
  }
  return 'unset';
}

export function savePersonalOpenAIKey(
  rawKey: string,
  rememberOnDevice: boolean
): { storedInBrowser: boolean; maskedPreview: string } {
  const cleaned = rawKey.trim();
  inMemoryOpenAIKey = cleaned;
  let storedInBrowser = false;
  if (typeof window !== 'undefined') {
    try {
      if (rememberOnDevice) {
        window.localStorage.setItem(USER_OPENAI_KEY_STORAGE_KEY, cleaned);
        storedInBrowser = true;
      } else {
        window.localStorage.removeItem(USER_OPENAI_KEY_STORAGE_KEY);
      }
      window.localStorage.setItem(OPENAI_ACCESS_MODE_STORAGE_KEY, 'personal_key');
    } catch {
      storedInBrowser = false;
    }
  }
  return {
    storedInBrowser,
    maskedPreview: maskOpenAIApiKey(cleaned),
  };
}

export function persistOpenAIGuestChoice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OPENAI_ACCESS_MODE_STORAGE_KEY, 'guest');
  } catch {
    // ignore
  }
}

export function clearPersonalOpenAIKey(): void {
  inMemoryOpenAIKey = '';
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(USER_OPENAI_KEY_STORAGE_KEY);
    window.localStorage.removeItem(OPENAI_ACCESS_MODE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function validatePersonalOpenAIApiKey(
  rawKey: string
): Promise<{ valid: boolean; message?: string }> {
  const cleaned = rawKey.trim();
  if (!cleaned || !cleaned.startsWith('sk-') || cleaned.length < 20) {
    return { valid: false, message: 'Enter a valid OpenAI API key starting with "sk-".' };
  }
  try {
    const res = await apiFetch('/api/ai/byok/openai/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-User-OpenAI-Key': cleaned,
      },
      body: '{}',
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return {
        valid: false,
        message: data.error || 'OpenAI rejected this API key. Please check your key and billing quota.',
      };
    }
    return { valid: true };
  } catch {
    return {
      valid: false,
      message: 'Unable to reach OpenAI to validate this key. Check your connection and try again.',
    };
  }
}

export interface StreamPersonalOpenAIChatParams {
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
  onDelta: (delta: string) => void;
  onDone: (meta: { model: string; provider: string; sources: SourceCitation[]; durationMs?: number }) => void;
  onError: (errMessage: string) => void;
}

export async function streamPersonalOpenAIChat(params: StreamPersonalOpenAIChatParams): Promise<void> {
  const key = params.apiKey.trim();
  if (!key) {
    params.onError('Your personal OpenAI API key is not loaded. Add your key in Settings to continue.');
    return;
  }

  let res: Response;
  try {
    res = await apiFetch('/api/ai/byok/openai/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-User-OpenAI-Key': key,
      },
      body: JSON.stringify({
        model: params.model,
        mode: params.mode,
        performanceMode: params.performanceMode ?? 'balanced',
        message: params.message,
        history: params.history,
        attachments: params.attachments.map((a) => ({
          name: a.name,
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
      err instanceof Error ? err.message : 'Unable to connect to OpenAI BYOK stream right now.'
    );
    return;
  }

  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    params.onError(data.error || `OpenAI request failed (${res.status}).`);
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
          } else if (currentEvent === 'status' && parsed.label) {
            params.onStatus?.({ label: parsed.label, detail: parsed.detail });
          } else if (currentEvent === 'done') {
            completed = true;
            params.onDone({
              model: parsed.model || params.model,
              provider: 'openai',
              sources: [],
              durationMs: parsed.durationMs,
            });
          } else if (currentEvent === 'error') {
            completed = true;
            params.onError(parsed.error || parsed.message || 'OpenAI streaming error.');
          }
        } catch {
          // ignore partial JSON
        }
      }
    }
    if (!completed && !params.signal?.aborted) {
      params.onDone({ model: params.model, provider: 'openai', sources: [] });
    }
  } catch (err) {
    if (!params.signal?.aborted) {
      params.onError(err instanceof Error ? err.message : 'OpenAI stream interrupted.');
    }
  }
}
