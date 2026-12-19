import {
  type AIModeId,
  type AIPersonality,
  type AttachmentPayload,
  type PerformanceMode,
  type ResponseLength,
  type ResponseStyleId,
  type SourceCitation,
} from '../types/apex.ts';
import { apiUrl, resolveFetchCredentials } from './apiBase.ts';

export const USER_API_KEY_STORAGE_KEY = 'apexnova_user_api_key';
export const ACCESS_MODE_SESSION_KEY = 'apexnova_ai_access_mode_v1';
export const GOOGLE_AI_STUDIO_API_KEY_URL = 'https://aistudio.google.com/apikey';

export const PERSONAL_QUOTA_ERROR_MESSAGE =
  'Google has reported that this key has reached its current usage limit. Check your Gemini quota or try again later.';

export type AiAccessMode = 'unset' | 'personal_key' | 'guest';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type KeyValidationErrorCode =
  | 'EMPTY_KEY'
  | 'INVALID_KEY'
  | 'REVOKED_OR_DENIED'
  | 'QUOTA_EXCEEDED'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR';

export interface KeyValidationResult {
  valid: boolean;
  verifiedModel?: string;
  code?: KeyValidationErrorCode;
  message?: string;
}

export interface PersonalKeyChatRequest {
  apiKey: string;
  preferredModel?: string;
  model: string;
  mode: AIModeId;
  performanceMode?: PerformanceMode;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments: AttachmentPayload[];
  webSearchEnabled: boolean;
  personality: AIPersonality;
  responseLength: ResponseLength;
  responseStyle?: ResponseStyleId;
  preferredLanguage?: string;
  companionName?: string;
  userPreferredName?: string;
  personaBackstory?: string;
  customInstructions: string;
  projectInstructions?: string;
  memories: string[];
  avoidanceLessons?: string[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onDelta: (delta: string) => void;
  onStatus?: (step: { label: string; detail?: string }) => void;
  onSources: (sources: SourceCitation[]) => void;
  onDone: (meta: { model: string; provider: string; sources: SourceCitation[]; durationMs?: number }) => void;
  onError: (message: string, code?: KeyValidationErrorCode) => void;
}

let inMemoryPersonalKey: string | null = null;
let inMemoryVerifiedModel: string | null = null;
let rememberedOnDeviceFlag = false;

function getDefaultLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // storage blocked
  }
  return null;
}

function getDefaultSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // storage blocked
  }
  return null;
}

/**
 * Strips any API key pattern or exact secret value from error text so a user's personal
 * Gemini API key can never leak into UI errors, logs, or analytics.
 */
export function sanitizeGeminiErrorText(raw: string, secretKey?: string | null): string {
  let out = String(raw || '');
  if (secretKey && secretKey.trim().length >= 6) {
    const escaped = secretKey.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'g'), '[REDACTED_KEY]');
  }
  out = out.replace(/AIza[0-9A-Za-z\-_]{8,}/g, '[REDACTED_KEY]');
  out = out.replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED_KEY]');
  return out.trim();
}

export function maskPersonalApiKey(apiKey: string | null | undefined): string {
  const clean = (apiKey || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

export function loadPersonalKeyFromStorage(storage: StorageLike | null = getDefaultLocalStorage()): string | null {
  if (!storage) return null;
  try {
    const stored = storage.getItem(USER_API_KEY_STORAGE_KEY);
    if (typeof stored === 'string' && stored.trim().length > 0) {
      inMemoryPersonalKey = stored.trim();
      rememberedOnDeviceFlag = true;
      return inMemoryPersonalKey;
    }
  } catch {
    // ignore storage access failure
  }
  return null;
}

export function getActivePersonalKey(storage: StorageLike | null = getDefaultLocalStorage()): string | null {
  if (inMemoryPersonalKey && inMemoryPersonalKey.trim()) {
    return inMemoryPersonalKey;
  }
  return loadPersonalKeyFromStorage(storage);
}

export function isPersonalKeyRemembered(storage: StorageLike | null = getDefaultLocalStorage()): boolean {
  if (rememberedOnDeviceFlag) return true;
  if (!storage) return false;
  try {
    return Boolean(storage.getItem(USER_API_KEY_STORAGE_KEY)?.trim());
  } catch {
    return false;
  }
}

export function getVerifiedPersonalModel(): string | null {
  return inMemoryVerifiedModel;
}

export function savePersonalKey(
  rawKey: string,
  rememberOnDevice: boolean,
  options?: {
    verifiedModel?: string;
    storage?: StorageLike | null;
    sessionStorage?: StorageLike | null;
  }
): { storedInBrowser: boolean; maskedPreview: string } {
  const cleaned = rawKey.trim();
  const local = options?.storage !== undefined ? options.storage : getDefaultLocalStorage();
  const session =
    options?.sessionStorage !== undefined ? options.sessionStorage : getDefaultSessionStorage();

  inMemoryPersonalKey = cleaned;
  if (options?.verifiedModel) {
    inMemoryVerifiedModel = options.verifiedModel;
  }

  let storedInBrowser = false;
  if (rememberOnDevice && local) {
    try {
      local.setItem(USER_API_KEY_STORAGE_KEY, cleaned);
      storedInBrowser = true;
      rememberedOnDeviceFlag = true;
    } catch {
      storedInBrowser = false;
      rememberedOnDeviceFlag = false;
    }
  } else {
    rememberedOnDeviceFlag = false;
    if (local) {
      try {
        local.removeItem(USER_API_KEY_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }

  if (session) {
    try {
      session.setItem(ACCESS_MODE_SESSION_KEY, 'personal_key');
    } catch {
      // ignore
    }
  }

  return {
    storedInBrowser,
    maskedPreview: maskPersonalApiKey(cleaned),
  };
}

export function clearPersonalKey(options?: {
  storage?: StorageLike | null;
  sessionStorage?: StorageLike | null;
  resetAccessMode?: boolean;
}): void {
  const local = options?.storage !== undefined ? options.storage : getDefaultLocalStorage();
  const session =
    options?.sessionStorage !== undefined ? options.sessionStorage : getDefaultSessionStorage();

  inMemoryPersonalKey = null;
  inMemoryVerifiedModel = null;
  rememberedOnDeviceFlag = false;

  if (local) {
    try {
      local.removeItem(USER_API_KEY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  if (options?.resetAccessMode && session) {
    try {
      session.removeItem(ACCESS_MODE_SESSION_KEY);
    } catch {
      // ignore
    }
  }
}

export function resolveInitialAccessMode(options?: {
  storage?: StorageLike | null;
  sessionStorage?: StorageLike | null;
}): AiAccessMode {
  const local = options?.storage !== undefined ? options.storage : getDefaultLocalStorage();
  const session =
    options?.sessionStorage !== undefined ? options.sessionStorage : getDefaultSessionStorage();

  const existingKey = getActivePersonalKey(local);
  if (existingKey) {
    return 'personal_key';
  }

  if (session) {
    try {
      const savedMode = session.getItem(ACCESS_MODE_SESSION_KEY);
      if (savedMode === 'guest') {
        return 'guest';
      }
    } catch {
      // ignore
    }
  }

  return 'unset';
}

export function persistGuestAccessChoice(
  session: StorageLike | null = getDefaultSessionStorage()
): void {
  if (!session) return;
  try {
    session.setItem(ACCESS_MODE_SESSION_KEY, 'guest');
  } catch {
    // ignore
  }
}

function isStaticMissingBackendResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return (
    res.status === 404 ||
    res.status === 405 ||
    res.status === 501 ||
    (res.ok && ct.includes('text/html'))
  );
}

const STATIC_BACKEND_GUIDANCE =
  'This static host is running without the ApexNova AI server. Run `npm start` locally (http://localhost:3000), set VITE_API_BASE_URL to your deployed APEXNOVA server, or switch to Offline Edge AI Mode.';

/**
 * Validates a user's personal Gemini API key via ApexNova's server-side validation proxy
 * (`/api/ai/byok/validate`), which uses an ephemeral per-request server client
 * and never persists, logs, or falls back to the server's shared API key.
 */
export async function validatePersonalGeminiApiKey(
  rawKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<KeyValidationResult> {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    return {
      valid: false,
      code: 'EMPTY_KEY',
      message: 'Please paste your Gemini API key before validating.',
    };
  }
  if (/[\r\n\s]/.test(apiKey)) {
    return {
      valid: false,
      code: 'INVALID_KEY',
      message: 'API keys cannot contain spaces or line breaks. Please paste the exact key from Google AI Studio.',
    };
  }

  let res: Response;
  try {
    res = await fetchImpl(apiUrl('/api/ai/byok/validate'), {
      method: 'POST',
      credentials: resolveFetchCredentials('include'),
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'x-user-gemini-key': apiKey,
      },
      body: JSON.stringify({}),
    });
  } catch {
    return {
      valid: false,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the validation service right now. Check your internet connection or use Offline Edge AI Mode.',
    };
  }

  if (isStaticMissingBackendResponse(res)) {
    return {
      valid: false,
      code: 'NETWORK_ERROR',
      message: STATIC_BACKEND_GUIDANCE,
    };
  }

  try {
    const data = (await res.json()) as Partial<KeyValidationResult>;
    if (res.ok && data.valid) {
      if (data.verifiedModel) {
        inMemoryVerifiedModel = data.verifiedModel;
      }
      return {
        valid: true,
        verifiedModel: data.verifiedModel,
      };
    }
    const safeMessage = sanitizeGeminiErrorText(
      data.message || 'Could not validate this Gemini API key. Check the key and try again.',
      apiKey
    );
    return {
      valid: false,
      code: data.code || (res.status === 429 ? 'QUOTA_EXCEEDED' : 'INVALID_KEY'),
      message: safeMessage,
    };
  } catch {
    return {
      valid: false,
      code: 'UPSTREAM_ERROR',
      message: 'Could not validate this Gemini API key right now. Please try again.',
    };
  }
}

/**
 * Streams a chat completion through ApexNova's server-side BYOK endpoint (`/api/ai/byok/chat/stream`),
 * which runs an ephemeral per-request server client with the user's own key.
 * NEVER touches guest quota and NEVER falls back to ApexNova's shared server key.
 */
export async function streamPersonalKeyChat(req: PersonalKeyChatRequest): Promise<void> {
  const startedAt = Date.now();
  const apiKey = req.apiKey.trim();
  const fetchImpl = req.fetchImpl ?? fetch;

  if (!apiKey) {
    req.onError(
      'Your personal Gemini API key is not set. Add your key in Settings to continue.',
      'EMPTY_KEY'
    );
    return;
  }

  req.onStatus?.({
    label: 'Connecting to Google Gemini API',
    detail: 'Using your personal Gemini API key',
  });

  let res: Response;
  try {
    res = await fetchImpl(apiUrl('/api/ai/byok/chat/stream'), {
      method: 'POST',
      credentials: resolveFetchCredentials('include'),
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'x-user-gemini-key': apiKey,
      },
      body: JSON.stringify({
        preferredModel: req.preferredModel || inMemoryVerifiedModel || undefined,
        model: req.model,
        mode: req.mode,
        performanceMode: req.performanceMode,
        message: req.message,
        history: req.history,
        attachments: req.attachments,
        webSearchEnabled: req.webSearchEnabled,
        personality: req.personality,
        responseLength: req.responseLength,
        responseStyle: req.responseStyle,
        preferredLanguage: req.preferredLanguage,
        companionName: req.companionName,
        userPreferredName: req.userPreferredName,
        personaBackstory: req.personaBackstory,
        customInstructions: req.customInstructions,
        projectInstructions: req.projectInstructions,
        memories: req.memories,
        avoidanceLessons: req.avoidanceLessons,
      }),
      signal: req.signal,
    });
  } catch (err) {
    if (req.signal?.aborted) {
      req.onDone({
        model: req.preferredModel || inMemoryVerifiedModel || req.model,
        provider: 'personal_gemini',
        sources: [],
        durationMs: Date.now() - startedAt,
      });
      return;
    }
    const safeMsg = sanitizeGeminiErrorText(
      err instanceof Error ? err.message : 'Network error connecting to server.',
      apiKey
    );
    req.onError(
      safeMsg
        ? `Could not connect to ApexNova AI (${safeMsg}). Check your connection or switch to Offline Edge AI Mode.`
        : 'Could not connect to ApexNova AI. Check your connection or switch to Offline Edge AI Mode.',
      'NETWORK_ERROR'
    );
    return;
  }

  if (isStaticMissingBackendResponse(res)) {
    req.onError(STATIC_BACKEND_GUIDANCE, 'NETWORK_ERROR');
    return;
  }

  if (!res.ok) {
    let errMessage = 'Could not complete your request with this Gemini API key.';
    let errCode: KeyValidationErrorCode = res.status === 429 ? 'QUOTA_EXCEEDED' : 'UPSTREAM_ERROR';
    try {
      const parsed = (await res.json()) as { error?: string; message?: string; code?: KeyValidationErrorCode };
      if (parsed.code) errCode = parsed.code;
      errMessage = sanitizeGeminiErrorText(parsed.error || parsed.message || errMessage, apiKey);
      if (errCode === 'QUOTA_EXCEEDED' && !errMessage) {
        errMessage = PERSONAL_QUOTA_ERROR_MESSAGE;
      }
    } catch {
      const rawText = await res.text().catch(() => '');
      if (rawText) {
        errMessage = sanitizeGeminiErrorText(rawText, apiKey);
      }
    }
    req.onError(errMessage, errCode);
    return;
  }

  let doneFired = false;
  let errorFired = false;
  let receivedAnyText = false;
  let collectedSources: SourceCitation[] = [];

  const handleSseEvent = (eventType: string, rawData: string) => {
    if (!rawData) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventType === 'status') {
      req.onStatus?.({
        label: typeof parsed.label === 'string' ? parsed.label : 'Working',
        detail: typeof parsed.detail === 'string' ? parsed.detail : undefined,
      });
    } else if (eventType === 'delta' && typeof parsed.delta === 'string') {
      receivedAnyText = true;
      req.onDelta(parsed.delta);
    } else if (eventType === 'sources' && Array.isArray(parsed.sources)) {
      collectedSources = parsed.sources as SourceCitation[];
      req.onSources(collectedSources);
    } else if (eventType === 'done') {
      doneFired = true;
      const verifiedModel = typeof parsed.model === 'string' ? parsed.model : req.model;
      inMemoryVerifiedModel = verifiedModel;
      req.onDone({
        model: verifiedModel,
        provider: typeof parsed.provider === 'string' ? parsed.provider : 'personal_gemini',
        sources: Array.isArray(parsed.sources) ? (parsed.sources as SourceCitation[]) : collectedSources,
        durationMs:
          typeof parsed.durationMs === 'number' ? parsed.durationMs : Date.now() - startedAt,
      });
    } else if (eventType === 'error') {
      errorFired = true;
      const code = (typeof parsed.code === 'string'
        ? parsed.code
        : 'UPSTREAM_ERROR') as KeyValidationErrorCode;
      const msg = sanitizeGeminiErrorText(
        typeof parsed.message === 'string'
          ? parsed.message
          : code === 'QUOTA_EXCEEDED'
            ? PERSONAL_QUOTA_ERROR_MESSAGE
            : 'Request with your personal Gemini API key failed.',
        apiKey
      );
      req.onError(msg, code);
    }
  };

  const processBlock = (block: string) => {
    const trimmed = block.trim();
    if (!trimmed) return;
    let eventType = 'message';
    const dataLines: string[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      handleSseEvent(eventType, dataLines.join('\n'));
    }
  };

  if (!res.body) {
    const fullText = await res.text().catch(() => '');
    for (const block of fullText.split(/\r?\n\r?\n/)) {
      processBlock(block);
    }
  } else {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          processBlock(buffer.slice(0, sepIdx));
          buffer = buffer.slice(sepIdx + 2);
          sepIdx = buffer.indexOf('\n\n');
        }
      }
      if (buffer.trim()) {
        processBlock(buffer);
      }
    } catch (streamErr) {
      if (req.signal?.aborted) {
        if (!doneFired && !errorFired) {
          req.onDone({
            model: inMemoryVerifiedModel || req.model,
            provider: 'personal_gemini',
            sources: collectedSources,
            durationMs: Date.now() - startedAt,
          });
        }
        return;
      }
      const safeErr = sanitizeGeminiErrorText(
        streamErr instanceof Error ? streamErr.message : 'Stream interrupted',
        apiKey
      );
      req.onError(`Connection interrupted (${safeErr}). Please try again.`, 'NETWORK_ERROR');
      return;
    }
  }

  if (!doneFired && !errorFired) {
    if (receivedAnyText || req.signal?.aborted) {
      req.onDone({
        model: inMemoryVerifiedModel || req.model,
        provider: 'personal_gemini',
        sources: collectedSources,
        durationMs: Date.now() - startedAt,
      });
    } else {
      req.onError(
        'Google’s Gemini API returned an empty response. Please try your question again.',
        'UPSTREAM_ERROR'
      );
    }
  }
}
