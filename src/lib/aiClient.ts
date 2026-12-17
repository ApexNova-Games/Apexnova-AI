export { wsUrl as resolveWsUrl } from './apiBase';
import type {
  AIModeId,
  AIPersonality,
  AIProviderId,
  AttachmentPayload,
  CreativeBrainstormIdea,
  EnergyLevel,
  GitHubRepo,
  GitHubStatusResponse,
  LearningCheckResult,
  LearningLesson,
  LearningLevel,
  ModelDefinition,
  PerformanceMode,
  PlannerProposal,
  PlannerTask,
  PromptAssistAction,
  PromptAssistResult,
  ProviderStatus,
  ResearchReport,
  ResponseLength,
  ResponseStyleId,
  SourceCitation,
  StudioAIResponse,
  StudioAction,
  StudioFile,
  VoiceName,
  VoiceStyleId,
  WebImageCard,
} from '../types/apex';
import { apiFetch, apiUrl } from './apiBase';
import { getActivePersonalKey } from './byokGeminiClient';
import { recordStreamPerfSample } from './perfMonitor';

export async function fetchProvidersAndModels(authToken?: string | null): Promise<{
  providers: ProviderStatus[];
  models: ModelDefinition[];
}> {
  const headers: Record<string, string> = {};
  if (authToken && authToken.trim().length > 0) {
    headers.Authorization = `Bearer ${authToken.trim()}`;
  }
  const res = await apiFetch('/api/providers', { headers });
  if (!res.ok) {
    throw new Error('Failed to load AI provider status.');
  }
  return res.json();
}

export async function uploadAttachments(files: File[]): Promise<AttachmentPayload[]> {
  const form = new FormData();
  for (const file of files) {
    form.append('files', file);
  }
  const res = await apiFetch('/api/ai/upload', {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to upload and analyze files.');
  }
  return data.attachments as AttachmentPayload[];
}

const FOUNDER_TOKEN_STORAGE_KEY = 'apexnova_founder_session_token';

export function getFounderCodeToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(FOUNDER_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setFounderCodeToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.sessionStorage.setItem(FOUNDER_TOKEN_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(FOUNDER_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

const FOUNDER_OFFLINE_VERIFIER_KEY = 'apexnova_founder_offline_verifier_v1';
const FOUNDER_OFFLINE_SESSION_KEY = 'apexnova_founder_offline_session_v1';
const FOUNDER_PBKDF2_ITERATIONS = 120000;
const TRIVIAL_FOUNDER_CODES = new Set([
  '000000',
  '111111',
  '123456',
  '654321',
  '1234567',
  '12345678',
  '00000000',
  '11111111',
]);

interface StoredOfflineFounderVerifier {
  saltHex: string;
  hashHex: string;
  iterations: number;
  cachedAt: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveOfflineFounderHash(
  code: string,
  saltHex: string,
  iterations = FOUNDER_PBKDF2_ITERATIONS
): Promise<string> {
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (!subtle) {
    throw new Error('Web Crypto API unavailable for offline verification.');
  }
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(`apexnova-founder-offline:${code.trim()}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function readOfflineFounderVerifier(): StoredOfflineFounderVerifier | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FOUNDER_OFFLINE_VERIFIER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOfflineFounderVerifier>;
    if (
      typeof parsed.saltHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      typeof parsed.hashHex === 'string' &&
      parsed.hashHex.length === 64
    ) {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        iterations:
          typeof parsed.iterations === 'number' && parsed.iterations >= 10000
            ? parsed.iterations
            : FOUNDER_PBKDF2_ITERATIONS,
        cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function persistOfflineFounderVerifier(code: string): Promise<void> {
  if (typeof window === 'undefined' || !globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle) {
    return;
  }
  try {
    const salt = new Uint8Array(16);
    globalThis.crypto.getRandomValues(salt);
    const saltHex = bytesToHex(salt);
    const hashHex = await deriveOfflineFounderHash(code, saltHex, FOUNDER_PBKDF2_ITERATIONS);
    const payload: StoredOfflineFounderVerifier = {
      saltHex,
      hashHex,
      iterations: FOUNDER_PBKDF2_ITERATIONS,
      cachedAt: Date.now(),
    };
    window.localStorage.setItem(FOUNDER_OFFLINE_VERIFIER_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function setOfflineFounderSessionActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(
        FOUNDER_OFFLINE_SESSION_KEY,
        JSON.stringify({ unlocked: true, updatedAt: Date.now() })
      );
    } else {
      window.localStorage.removeItem(FOUNDER_OFFLINE_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export function hasOfflineFounderVerifier(): boolean {
  return readOfflineFounderVerifier() !== null;
}

export function hasActiveOfflineFounderSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(FOUNDER_OFFLINE_SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { unlocked?: boolean };
    return Boolean(parsed.unlocked);
  } catch {
    return false;
  }
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export async function fetchFounderCodeStatus(): Promise<{
  ok: boolean;
  configured: boolean;
  canClaim: boolean;
  unlocked: boolean;
  offline?: boolean;
}> {
  if (isBrowserOffline()) {
    const hasVerifier = hasOfflineFounderVerifier();
    return {
      ok: true,
      configured: hasVerifier,
      canClaim: !hasVerifier,
      unlocked: hasActiveOfflineFounderSession(),
      offline: true,
    };
  }
  try {
    const headers: Record<string, string> = {};
    const founderToken = getFounderCodeToken();
    if (founderToken) {
      headers['X-Apex-Founder-Token'] = founderToken;
    }
    const res = await apiFetch('/api/auth/founder-code/status', {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      configured?: boolean;
      canClaim?: boolean;
      unlocked?: boolean;
    };
    if (res.ok && data.ok) {
      if (data.unlocked) {
        setOfflineFounderSessionActive(true);
      }
      return {
        ok: true,
        configured: Boolean(data.configured),
        canClaim: Boolean(data.canClaim),
        unlocked: Boolean(data.unlocked) || hasActiveOfflineFounderSession(),
      };
    }
    throw new Error('Founder status unreachable');
  } catch {
    const hasVerifier = hasOfflineFounderVerifier();
    return {
      ok: true,
      configured: hasVerifier,
      canClaim: !hasVerifier,
      unlocked: hasActiveOfflineFounderSession(),
      offline: true,
    };
  }
}

export async function claimFounderCode(code: string): Promise<{
  ok: boolean;
  unlocked?: boolean;
  claimed?: boolean;
  offlineVerified?: boolean;
  sessionToken?: string;
  error?: string;
}> {
  const cleanCode = code.trim();
  if (!/^\d{6,8}$/.test(cleanCode)) {
    return { ok: false, error: 'Founder Code must be 6 to 8 digits.' };
  }
  if (TRIVIAL_FOUNDER_CODES.has(cleanCode)) {
    return { ok: false, error: 'Please choose a stronger non-trivial 6–8 digit Founder Code.' };
  }

  if (!isBrowserOffline()) {
    try {
      const res = await apiFetch('/api/auth/founder-code/claim', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ code: cleanCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        unlocked?: boolean;
        claimed?: boolean;
        sessionToken?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.sessionToken) {
        setFounderCodeToken(data.sessionToken);
        await persistOfflineFounderVerifier(cleanCode);
        setOfflineFounderSessionActive(true);
        return { ok: true, unlocked: true, claimed: true, sessionToken: data.sessionToken };
      }
      if (res.status >= 400 && res.status < 500) {
        return { ok: false, error: data.error || 'Could not save Founder Code.' };
      }
    } catch {
      // Network unreachable — fall through to secure PBKDF2-SHA256 offline claim below
    }
  }

  try {
    await persistOfflineFounderVerifier(cleanCode);
    setOfflineFounderSessionActive(true);
    setFounderCodeToken('offline-founder-session');
    return {
      ok: true,
      unlocked: true,
      claimed: true,
      offlineVerified: true,
      sessionToken: 'offline-founder-session',
    };
  } catch {
    return { ok: false, error: 'Could not save offline Founder Code on this browser.' };
  }
}

export async function verifyFounderCode(code: string): Promise<{
  ok: boolean;
  unlocked?: boolean;
  offlineVerified?: boolean;
  sessionToken?: string;
  error?: string;
}> {
  const cleanCode = code.trim();
  if (!/^\d{6,8}$/.test(cleanCode)) {
    return { ok: false, error: 'Founder Code must be 6 to 8 digits.' };
  }

  if (!isBrowserOffline()) {
    try {
      const res = await apiFetch('/api/auth/founder-code/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ code: cleanCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        unlocked?: boolean;
        sessionToken?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.sessionToken) {
        setFounderCodeToken(data.sessionToken);
        await persistOfflineFounderVerifier(cleanCode);
        setOfflineFounderSessionActive(true);
        return { ok: true, unlocked: true, sessionToken: data.sessionToken };
      }
      if (res.status === 401 || res.status === 403 || res.status === 400) {
        return { ok: false, error: data.error || 'Invalid Founder Code.' };
      }
    } catch {
      // Network unreachable — fall through to local PBKDF2-SHA256 verification below
    }
  }

  const stored = readOfflineFounderVerifier();
  if (!stored) {
    return {
      ok: false,
      error:
        'Offline verifier not cached on this device yet. Unlock once while online (or set an offline Founder Code) to enable offline verification.',
    };
  }

  try {
    const derivedHex = await deriveOfflineFounderHash(cleanCode, stored.saltHex, stored.iterations);
    if (constantTimeEqualHex(derivedHex, stored.hashHex)) {
      setOfflineFounderSessionActive(true);
      setFounderCodeToken('offline-founder-session');
      return {
        ok: true,
        unlocked: true,
        offlineVerified: true,
        sessionToken: 'offline-founder-session',
      };
    }
    return { ok: false, error: 'Invalid Founder Code.' };
  } catch {
    return { ok: false, error: 'Could not verify Founder Code offline on this device.' };
  }
}

export async function logoutFounderCode(): Promise<void> {
  setFounderCodeToken('');
  setOfflineFounderSessionActive(false);
  if (!isBrowserOffline()) {
    await apiFetch('/api/auth/founder-code/logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => undefined);
  }
}

export interface ProviderQuotaSnapshot {
  limit: number;
  used: number;
  remaining: number;
  resetsAt?: string;
}

export interface GuestQuotaInfo {
  primaryProvider?: AIProviderId;
  limit: number;
  used: number;
  remaining: number;
  dateKey?: string;
  resetsAt?: string;
  providerQuotas?: {
    openrouter: ProviderQuotaSnapshot;
    gemini: ProviderQuotaSnapshot;
    openai: ProviderQuotaSnapshot;
  };
  openrouterGuestConfigured?: boolean;
  geminiGuestConfigured?: boolean;
  guestConfigured?: boolean;
  openaiGuestConfigured?: boolean;
  ownerOpenRouterConfigured?: boolean;
  founderCodeConfigured?: boolean;
  founderCodeCanClaim?: boolean;
  founderCodeUnlocked?: boolean;
  identityType?: 'user' | 'guest';
  isFounder?: boolean;
  unavailable?: boolean;
  error?: string;
}

export async function fetchGuestQuotaStatus(authToken?: string | null): Promise<GuestQuotaInfo> {
  const headers: Record<string, string> = {};
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const founderToken = getFounderCodeToken();
  if (founderToken) {
    headers['X-Apex-Founder-Token'] = founderToken;
  }
  const res = await apiFetch('/api/guest/status', {
    method: 'GET',
    credentials: 'include',
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<GuestQuotaInfo> & {
    code?: string;
    error?: string;
  };
  if (!res.ok) {
    return {
      primaryProvider: 'openrouter',
      limit: typeof data.limit === 'number' ? data.limit : 5,
      used: typeof data.used === 'number' ? data.used : 5,
      remaining: 0,
      resetsAt: data.resetsAt,
      openrouterGuestConfigured: false,
      geminiGuestConfigured: false,
      guestConfigured: false,
      openaiGuestConfigured: false,
      unavailable: true,
      error:
        data.error ||
        'Guest mode is temporarily unavailable right now. Connect your own API key (BYOK) to continue.',
    };
  }
  return {
    primaryProvider: data.primaryProvider || 'openrouter',
    limit: typeof data.limit === 'number' ? data.limit : 5,
    used: typeof data.used === 'number' ? data.used : 0,
    remaining: typeof data.remaining === 'number' ? data.remaining : 5,
    dateKey: data.dateKey,
    resetsAt: data.resetsAt,
    providerQuotas: data.providerQuotas,
    openrouterGuestConfigured: Boolean(data.openrouterGuestConfigured),
    geminiGuestConfigured:
      typeof data.geminiGuestConfigured === 'boolean'
        ? data.geminiGuestConfigured
        : data.guestConfigured !== false,
    guestConfigured: data.guestConfigured !== false,
    openaiGuestConfigured: Boolean(data.openaiGuestConfigured),
    ownerOpenRouterConfigured: Boolean(data.ownerOpenRouterConfigured),
    founderCodeConfigured: Boolean(data.founderCodeConfigured),
    founderCodeCanClaim: Boolean(data.founderCodeCanClaim),
    founderCodeUnlocked: Boolean(data.founderCodeUnlocked),
    identityType: data.identityType,
    isFounder: Boolean(data.isFounder),
    unavailable: false,
  };
}

export interface StreamChatRequest {
  provider?: AIProviderId;
  useOwnerOpenRouterRoute?: boolean;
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
  toneMirroring?: boolean;
  companionName?: string;
  userPreferredName?: string;
  personaBackstory?: string;
  customInstructions: string;
  projectInstructions?: string;
  memories: string[];
  avoidanceLessons?: string[];
  authToken?: string | null;
  twoFactorToken?: string | null;
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
  onStatus?: (step: { label: string; detail?: string }) => void;
  onThinking?: (note: string) => void;
  onRouting?: (routing: ActiveRoutingInfo) => void;
  onSources: (sources: SourceCitation[]) => void;
  onGuestQuota?: (quota: GuestQuotaInfo) => void;
  onGuestLimitReached?: (quota: GuestQuotaInfo, message: string) => void;
  onDone: (meta: {
    model: string;
    provider: string;
    sources: SourceCitation[];
    durationMs?: number;
    guestQuota?: GuestQuotaInfo;
  }) => void;
  onError: (message: string) => void;
}

export interface ActiveRoutingInfo {
  taskType: string;
  taskLabel: string;
  provider: string;
  model: string;
  modelLabel: string;
  thinkingLevel?: string;
  toolsActive: string[];
  keySource: 'personal_byok' | 'server_configured' | 'unconfigured';
  rationale: string;
  downgraded: boolean;
  downgradeReason?: string;
}

export interface StudioSandboxTestCase {
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

export interface StudioSandboxExecutionResult {
  ok: boolean;
  executed: boolean;
  executionMode: 'isolated_vm_sandbox';
  entryFile: string;
  durationMs: number;
  stdout: string[];
  stderr: string[];
  returnValue?: string;
  testsPassed: number;
  testsFailed: number;
  testResults: StudioSandboxTestCase[];
  error?: string;
  stack?: string;
  securityBlocks: string[];
  limitations: string[];
}

let lastClientWarmupAt = 0;
let inFlightClientWarmup: Promise<void> | null = null;

/**
 * Pre-warms both the browser→server keep-alive socket and the server→AI TLS connection
 * for ApexNova Turbo. Throttled to at most once every 45 seconds.
 */
export function prewarmTurboConnection(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastClientWarmupAt < 45_000 || inFlightClientWarmup) {
    return;
  }
  lastClientWarmupAt = now;
  inFlightClientWarmup = apiFetch('/api/ai/warmup', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      inFlightClientWarmup = null;
    });
}

export async function streamChatCompletion(req: StreamChatRequest): Promise<void> {
  const perfStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const perfMode: PerformanceMode = req.performanceMode ?? 'balanced';
  let apiTtfbMs: number | null = null;
  let firstDeltaMs: number | null = null;
  let sampleRecorded = false;
  const recordPerf = (status: 'ok' | 'error' | 'cancelled') => {
    if (sampleRecorded) return;
    sampleRecorded = true;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const totalMs = Math.max(0, Math.round(now - perfStartedAt));
    recordStreamPerfSample({
      model: req.model,
      performanceMode: perfMode,
      apiTtfbMs: apiTtfbMs ?? totalMs,
      ttftMs: firstDeltaMs,
      totalMs,
      status,
    });
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (req.authToken) {
    headers['X-Apex-Auth-Token'] = `Bearer ${req.authToken}`;
  }
  if (req.twoFactorToken) {
    headers['X-Apex-2FA-Token'] = req.twoFactorToken;
  }
  const founderToken = getFounderCodeToken();
  if (founderToken) {
    headers['X-Apex-Founder-Token'] = founderToken;
  }

  // Build compact request payload (trim history/memories & omit empty optional fields for Quick/Turbo)
  const isTurboInstant =
    perfMode === 'quick' ||
    (req.model === 'apexnova-turbo' &&
      req.mode === 'instant' &&
      req.attachments.length === 0);

  const trimmedHistory = isTurboInstant
    ? req.history.slice(-6).map((h) => ({
        role: h.role,
        content: h.content.length > 1000 ? h.content.slice(0, 1000) : h.content,
      }))
    : req.history;

  const payload: Record<string, unknown> = {
    ...(req.provider ? { provider: req.provider } : {}),
    model: req.model,
    mode: req.mode,
    performanceMode: perfMode,
    message: req.message,
    history: trimmedHistory,
    webSearchEnabled: req.webSearchEnabled,
    personality: req.personality,
    responseLength: req.responseLength,
    toneMirroring: req.toneMirroring,
  };

  if (req.attachments.length > 0) {
    payload.attachments = req.attachments.map((a) => ({
      id: a.id,
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
      kind: a.kind,
      base64Data: a.base64Data,
      extractedText: a.extractedText,
      summary: a.summary,
    }));
  }
  if (req.responseStyle) payload.responseStyle = req.responseStyle;
  if (req.preferredLanguage && req.preferredLanguage !== 'auto') {
    payload.preferredLanguage = req.preferredLanguage;
  }
  if (req.companionName?.trim()) payload.companionName = req.companionName;
  if (req.userPreferredName?.trim()) payload.userPreferredName = req.userPreferredName;
  if (req.personaBackstory?.trim()) payload.personaBackstory = req.personaBackstory;
  if (req.customInstructions?.trim()) payload.customInstructions = req.customInstructions;
  if (req.projectInstructions?.trim()) payload.projectInstructions = req.projectInstructions;
  if (req.memories.length > 0) {
    payload.memories = isTurboInstant ? req.memories.slice(0, 8) : req.memories;
  }
  if (req.avoidanceLessons && req.avoidanceLessons.length > 0) {
    payload.avoidanceLessons = req.avoidanceLessons.slice(0, 6);
  }

  // Mark connection active so we don't fire redundant warmups while user is actively chatting
  lastClientWarmupAt = Date.now();

  const streamEndpoint =
    req.useOwnerOpenRouterRoute && req.provider === 'openrouter'
      ? '/api/ai/owner/openrouter/chat/stream'
      : '/api/guest/chat/stream';

  const maxClientAttempts = 2;
  for (let clientAttempt = 0; clientAttempt < maxClientAttempts; clientAttempt++) {
    let res: Response;
    try {
      res = await apiFetch(streamEndpoint, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
        signal: req.signal,
      });
    } catch (err) {
      if (req.signal?.aborted) {
        recordPerf('cancelled');
        req.onDone({ model: req.model, provider: req.provider || 'openrouter', sources: [] });
        return;
      }
      if (clientAttempt < maxClientAttempts - 1) {
        req.onStatus?.({
          label: 'Reconnecting to APEXNOVA engine',
          detail: 'Recovering from brief connection hiccup',
        });
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      recordPerf('error');
      req.onError(err instanceof Error ? err.message : 'Network error connecting to ApexNova AI.');
      return;
    }

    apiTtfbMs = Math.max(
      0,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - perfStartedAt)
    );

    if (!res.ok || !res.body) {
      let errMsg = `Request failed (${res.status})`;
      let errCode = '';
      let quotaPayload: GuestQuotaInfo | null = null;
      const contentType = res.headers.get('content-type') || '';
      try {
        if (contentType.includes('application/json')) {
          const json = await res.json();
          if (typeof json.error === 'string' && json.error) errMsg = json.error;
          if (typeof json.code === 'string') errCode = json.code;
          if (typeof json.limit === 'number' && typeof json.remaining === 'number') {
            quotaPayload = {
              limit: json.limit,
              used: typeof json.used === 'number' ? json.used : Math.max(0, json.limit - json.remaining),
              remaining: json.remaining,
              resetsAt: typeof json.resetsAt === 'string' ? json.resetsAt : undefined,
            };
          }
        } else {
          const rawBody = (await res.text()).trim();
          if (rawBody.startsWith('<!') || rawBody.toLowerCase().includes('<html')) {
            errMsg =
              res.status === 404
                ? 'ApexNova AI server endpoint was not reached from this host. Please reload, switch to Offline Edge AI, or add your Gemini API key in Settings.'
                : `ApexNova AI server returned a temporary gateway error (${res.status}). Please retry in a moment.`;
          } else if (rawBody) {
            try {
              const json = JSON.parse(rawBody);
              if (typeof json.error === 'string' && json.error) errMsg = json.error;
              if (typeof json.code === 'string') errCode = json.code;
            } catch {
              errMsg = rawBody.slice(0, 220);
            }
          }
        }
      } catch {
        // keep status error
      }

      if (errCode === 'GUEST_LIMIT_REACHED') {
        const exhaustedQuota: GuestQuotaInfo = quotaPayload ?? {
          limit: 5,
          used: 5,
          remaining: 0,
        };
        req.onGuestQuota?.(exhaustedQuota);
        req.onGuestLimitReached?.(exhaustedQuota, errMsg);
        recordPerf('error');
        req.onError(errMsg);
        return;
      }

      if (errCode === 'GUEST_CONCURRENT_LIMIT' && quotaPayload) {
        req.onGuestQuota?.(quotaPayload);
        recordPerf('error');
        req.onError(errMsg);
        return;
      }

      if (
        res.status === 403 &&
        errCode !== 'TWO_FACTOR_REQUIRED' &&
        clientAttempt < maxClientAttempts - 1 &&
        !req.signal?.aborted
      ) {
        // Recover automatically from stale owner-model selection or proxy auth rejection
        if (payload.model === 'apexnova-max-2' || payload.model === 'apexnova/max-2') {
          payload.model = 'openrouter/auto';
        }
        delete headers['Authorization'];
        req.onStatus?.({
          label: 'Reconnecting to APEXNOVA engine',
          detail: 'Switching to fast verified lane',
        });
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }

      if (
        (res.status === 502 || res.status === 503 || res.status === 504) &&
        errCode !== 'GUEST_QUOTA_UNAVAILABLE' &&
        errCode !== 'GUEST_SERVICE_UNAVAILABLE' &&
        clientAttempt < maxClientAttempts - 1 &&
        !req.signal?.aborted
      ) {
        req.onStatus?.({
          label: 'Reconnecting to APEXNOVA engine',
          detail: `Retrying after HTTP ${res.status}`,
        });
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }

      recordPerf('error');
      req.onError(errMsg);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;
    let receivedAnyDelta = false;
    let shouldRetryOnError = false;
    let deferredErrorMsg = '';

    const processBlock = (block: string) => {
      const trimmedBlock = block.trim();
      if (!trimmedBlock) return;
      let currentEvent = 'message';
      let dataStr = '';

      let lineStart = 0;
      const len = trimmedBlock.length;
      while (lineStart <= len) {
        let lineEnd = trimmedBlock.indexOf('\n', lineStart);
        if (lineEnd === -1) lineEnd = len;
        let line = trimmedBlock.slice(lineStart, lineEnd);
        if (line.endsWith('\r')) line = line.slice(0, -1);

        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
        if (lineEnd === len) break;
        lineStart = lineEnd + 1;
      }

      if (!dataStr) return;
      try {
        const parsed = JSON.parse(dataStr);
        if (currentEvent === 'delta' && typeof parsed.text === 'string') {
          if (firstDeltaMs === null) {
            const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            firstDeltaMs = Math.max(0, Math.round(now - perfStartedAt));
          }
          receivedAnyDelta = true;
          req.onDelta(parsed.text);
        } else if (currentEvent === 'status' && typeof parsed.label === 'string') {
          req.onStatus?.({
            label: parsed.label,
            detail: typeof parsed.detail === 'string' ? parsed.detail : undefined,
          });
        } else if (currentEvent === 'thinking' && typeof parsed.note === 'string') {
          req.onThinking?.(parsed.note);
        } else if (currentEvent === 'routing' && typeof parsed.model === 'string') {
          req.onRouting?.(parsed as ActiveRoutingInfo);
        } else if (currentEvent === 'sources' && Array.isArray(parsed.sources)) {
          req.onSources(parsed.sources);
        } else if (currentEvent === 'quota' && typeof parsed.remaining === 'number') {
          req.onGuestQuota?.({
            limit: typeof parsed.limit === 'number' ? parsed.limit : 5,
            used: typeof parsed.used === 'number' ? parsed.used : 0,
            remaining: parsed.remaining,
            resetsAt: typeof parsed.resetsAt === 'string' ? parsed.resetsAt : undefined,
          });
        } else if (currentEvent === 'done') {
          finished = true;
          recordPerf(req.signal?.aborted ? 'cancelled' : 'ok');
          const doneQuota =
            parsed.guestQuota && typeof parsed.guestQuota.remaining === 'number'
              ? (parsed.guestQuota as GuestQuotaInfo)
              : undefined;
          if (doneQuota) {
            req.onGuestQuota?.(doneQuota);
          }
          req.onDone({
            model: parsed.model || req.model,
            provider: parsed.provider || 'apexnova',
            sources: Array.isArray(parsed.sources) ? parsed.sources : [],
            durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : undefined,
            guestQuota: doneQuota,
          });
        } else if (currentEvent === 'error') {
          const msg = parsed.message || 'An error occurred while generating the response.';
          const isTransient = /(503|overloaded|timeout|too long|rate limit|temporarily)/i.test(msg);
          if (!receivedAnyDelta && isTransient && clientAttempt < maxClientAttempts - 1 && !req.signal?.aborted) {
            shouldRetryOnError = true;
            deferredErrorMsg = msg;
            return;
          }
          finished = true;
          recordPerf('error');
          req.onError(msg);
        }
      } catch {
        // ignore malformed SSE chunk
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });

        // Fast incremental SSE frame extraction without allocating regex split arrays
        let searchFrom = 0;
        while (true) {
          const lfIdx = buffer.indexOf('\n\n', searchFrom);
          const crlfIdx = buffer.indexOf('\r\n\r\n', searchFrom);
          let sepIdx = -1;
          let sepLen = 2;
          if (lfIdx !== -1 && (crlfIdx === -1 || lfIdx < crlfIdx)) {
            sepIdx = lfIdx;
            sepLen = 2;
          } else if (crlfIdx !== -1) {
            sepIdx = crlfIdx;
            sepLen = 4;
          }
          if (sepIdx === -1) break;
          const block = buffer.slice(searchFrom, sepIdx);
          processBlock(block);
          searchFrom = sepIdx + sepLen;
        }
        if (searchFrom > 0) {
          buffer = buffer.slice(searchFrom);
        }
      }
      if (buffer.trim()) {
        processBlock(buffer);
      }
    } catch (err) {
      if (req.signal?.aborted) {
        recordPerf('cancelled');
        if (!finished) {
          req.onDone({ model: req.model, provider: 'apexnova', sources: [] });
        }
        return;
      }
      if (!receivedAnyDelta && clientAttempt < maxClientAttempts - 1) {
        req.onStatus?.({
          label: 'Reconnecting to APEXNOVA engine',
          detail: 'Stream interrupted — retrying cleanly',
        });
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      recordPerf('error');
      req.onError(err instanceof Error ? err.message : 'Stream connection interrupted.');
      return;
    }

    if (shouldRetryOnError && !receivedAnyDelta && !req.signal?.aborted) {
      req.onStatus?.({
        label: 'Refreshing APEXNOVA connection',
        detail: 'Clearing brief upstream spike',
      });
      await new Promise((r) => setTimeout(r, 550));
      continue;
    }

    if (!finished) {
      if (!receivedAnyDelta && !req.signal?.aborted && clientAttempt < maxClientAttempts - 1) {
        req.onStatus?.({
          label: 'Reconnecting to APEXNOVA engine',
          detail: 'Empty stream recovered automatically',
        });
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      if (deferredErrorMsg) {
        recordPerf('error');
        req.onError(deferredErrorMsg);
        return;
      }
      recordPerf('ok');
      req.onDone({ model: req.model, provider: 'apexnova', sources: [] });
    }
    return;
  }
}

// Bounded in-memory cache + deduplication for public Wikimedia/Wikipedia visual image enrichment
const WEB_IMAGE_CLIENT_CACHE = new Map<string, WebImageCard[]>();
const WEB_IMAGE_INFLIGHT = new Map<string, Promise<WebImageCard[]>>();

export async function fetchWebImages(
  queries: string[],
  maxPerQuery = 1,
  maxTotal = 4
): Promise<WebImageCard[]> {
  const cleaned = queries
    .map((q) => q.trim())
    .filter((q) => q.length >= 2)
    .slice(0, 6);
  if (cleaned.length === 0) return [];

  const cacheKey = `${cleaned.map((q) => q.toLowerCase()).join('|')}::${maxPerQuery}:${maxTotal}`;
  const cached = WEB_IMAGE_CLIENT_CACHE.get(cacheKey);
  if (cached) return cached;

  const existing = WEB_IMAGE_INFLIGHT.get(cacheKey);
  if (existing) return existing;

  const task = apiFetch('/api/ai/web-images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queries: cleaned, maxPerQuery, maxTotal }),
  })
    .then(async (res) => {
      if (!res.ok) return [] as WebImageCard[];
      const data = await res.json();
      const images = Array.isArray(data?.images) ? (data.images as WebImageCard[]) : [];
      if (WEB_IMAGE_CLIENT_CACHE.size > 150) {
        const oldest = WEB_IMAGE_CLIENT_CACHE.keys().next().value;
        if (oldest) WEB_IMAGE_CLIENT_CACHE.delete(oldest);
      }
      WEB_IMAGE_CLIENT_CACHE.set(cacheKey, images);
      return images;
    })
    .catch(() => [] as WebImageCard[])
    .finally(() => {
      WEB_IMAGE_INFLIGHT.delete(cacheKey);
    });

  WEB_IMAGE_INFLIGHT.set(cacheKey, task);
  return task;
}

export async function transcribeVoiceBlob(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const audioBase64 = btoa(binary);

  const res = await apiFetch('/api/ai/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType: blob.type || 'audio/webm',
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Voice transcription failed.');
  }
  return String(data.text ?? '');
}

export async function synthesizeVoiceAudio(
  text: string,
  voiceName: VoiceName,
  voiceStyle: VoiceStyleId = 'warm'
): Promise<string> {
  const res = await apiFetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voiceName, voiceStyle }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Speech synthesis failed.');
  }
  return `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
}

export async function generateVectorVisual(params: {
  prompt: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4';
  style: string;
}): Promise<{
  title: string;
  description: string;
  svg: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4';
  realPhotoUrl?: string;
  realPhotoCredit?: string;
}> {
  const personalGemini = getActivePersonalKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (personalGemini) {
    headers['x-user-gemini-key'] = personalGemini;
  }
  const res = await apiFetch('/api/ai/generate-vector', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Visual generation failed.');
  }
  return data;
}

export async function requestSmartTitle(firstMessage: string): Promise<string> {
  try {
    const res = await apiFetch('/api/ai/title', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstMessage }),
    });
    const data = await res.json();
    return typeof data.title === 'string' && data.title.trim() ? data.title.trim() : firstMessage.slice(0, 48);
  } catch {
    return firstMessage.slice(0, 48);
  }
}

export async function requestMemoryExtraction(
  userMessage: string,
  existingMemories: string[]
): Promise<Array<{ content: string; category: 'preference' | 'fact' | 'project' | 'style' }>> {
  try {
    const res = await apiFetch('/api/ai/extract-memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userMessage, existingMemories }),
    });
    const data = await res.json();
    return Array.isArray(data.memories) ? data.memories : [];
  } catch {
    return [];
  }
}

export async function requestCalmPlannerAdvice(params: {
  energy: EnergyLevel;
  date: string;
  tasks: PlannerTask[];
}): Promise<{
  overloadLevel: 'calm' | 'balanced' | 'near_capacity' | 'overloaded';
  summary: string;
  proposals: PlannerProposal[];
}> {
  const res = await apiFetch('/api/ai/planner/advise', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not analyze your schedule.');
  }
  return data;
}

export async function requestCalmDayBuild(params: {
  text: string;
  date: string;
  energy: EnergyLevel;
}): Promise<{
  rationale: string;
  tasks: Array<{
    title: string;
    notes: string;
    startTime: string;
    durationMinutes: number;
    bufferMinutes: number;
    energy: EnergyLevel;
    kind: 'focus' | 'meeting' | 'admin' | 'breathing';
  }>;
}> {
  const res = await apiFetch('/api/ai/planner/build', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not build your schedule.');
  }
  return data;
}

export async function requestPromptAssist(params: {
  prompt: string;
  action: PromptAssistAction;
  mode: AIModeId;
}): Promise<PromptAssistResult> {
  const res = await apiFetch('/api/ai/prompt-assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not refine your prompt right now.');
  }
  return data as PromptAssistResult;
}

export async function requestInteractiveLesson(params: {
  topic: string;
  level: LearningLevel;
  preferredLanguage?: string;
}): Promise<LearningLesson> {
  const res = await apiFetch('/api/ai/learn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate interactive lesson.');
  }
  return data as LearningLesson;
}

export async function requestCheckLearningAnswer(params: {
  topic: string;
  level: LearningLevel;
  question: string;
  userAnswer: string;
  rubric: string;
  sampleAnswer: string;
}): Promise<LearningCheckResult> {
  const res = await apiFetch('/api/ai/learn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'check',
      ...params,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not check your answer right now.');
  }
  return data as LearningCheckResult;
}

export async function requestStudioCodeAssist(params: {
  action: StudioAction;
  prompt: string;
  files: StudioFile[];
  activeFilePath?: string;
  consoleErrors?: string[];
  avoidanceLessons?: string[];
}): Promise<StudioAIResponse> {
  const res = await apiFetch('/api/ai/studio/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ApexNova Studio request failed.');
  }
  return data as StudioAIResponse;
}

export async function executeStudioCodeInSandbox(params: {
  files: StudioFile[];
  entryFile?: string;
  timeoutMs?: number;
}): Promise<StudioSandboxExecutionResult> {
  const res = await apiFetch('/api/studio/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<StudioSandboxExecutionResult>;
  if (!res.ok && !data.executed) {
    throw new Error(data.error || 'Sandbox execution request failed.');
  }
  return data as StudioSandboxExecutionResult;
}

export async function downloadStudioProjectZip(
  projectName: string,
  files: StudioFile[]
): Promise<void> {
  const res = await apiFetch('/api/export/studio-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectName, files }),
  });
  if (!res.ok) {
    let errMsg = 'Failed to export Studio ZIP.';
    try {
      const json = await res.json();
      if (json.error) errMsg = json.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  const safeName =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 60) || 'apexnova-studio-project';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function requestDeepResearchReport(params: {
  topic: string;
  depth: 'brief' | 'deep';
  researchMode?: 'quick' | 'detailed' | 'academic' | 'technical';
  preferredLanguage?: string;
}): Promise<Omit<ResearchReport, 'id' | 'createdAt'>> {
  const res = await apiFetch('/api/ai/research/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Deep Research failed.');
  }
  return data as Omit<ResearchReport, 'id' | 'createdAt'>;
}

export async function requestCreativeBrainstorm(params: {
  category: string;
  prompt: string;
}): Promise<{ ideas: CreativeBrainstormIdea[] }> {
  const res = await apiFetch('/api/ai/create/brainstorm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Creative brainstorming failed.');
  }
  return data as { ideas: CreativeBrainstormIdea[] };
}

export async function requestProductivityAssist(params: {
  kind: 'brainstorm' | 'checklist' | 'summary';
  prompt: string;
}): Promise<{
  summary?: string;
  cards?: Array<{ title: string; notes: string; column: 'ideas' | 'exploring' | 'ready' }>;
  checklist?: Array<{ text: string; category: string }>;
}> {
  const res = await apiFetch('/api/ai/productivity/assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Productivity assistant failed.');
  }
  return data;
}

// =============================================================================
// GitHub Sync Client API (Popup OAuth + Repo / Branch / Atomic Commit Push/Pull)
// =============================================================================
export async function fetchGitHubStatus(): Promise<GitHubStatusResponse> {
  const res = await apiFetch('/api/github/status', { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not check GitHub Sync status.');
  }
  return data as GitHubStatusResponse;
}

export async function fetchGitHubAuthUrl(): Promise<string> {
  const res = await apiFetch('/api/github/auth/url', { credentials: 'include' });
  const data = await res.json();
  if (!res.ok || typeof data.url !== 'string') {
    throw new Error(data.error || 'Could not start GitHub sign-in.');
  }
  return data.url;
}

export async function disconnectGitHub(): Promise<void> {
  const res = await apiFetch('/api/github/disconnect', {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to disconnect GitHub.');
  }
}

export async function fetchGitHubRepos(): Promise<GitHubRepo[]> {
  const res = await apiFetch('/api/github/repos', { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load GitHub repositories.');
  }
  return Array.isArray(data.repos) ? (data.repos as GitHubRepo[]) : [];
}

export async function fetchGitHubBranches(owner: string, repo: string): Promise<string[]> {
  const params = new URLSearchParams({ owner, repo });
  const res = await apiFetch(`/api/github/branches?${params.toString()}`, {
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load repository branches.');
  }
  return Array.isArray(data.branches) ? (data.branches as string[]) : ['main'];
}

export async function createGitHubRepo(params: {
  name: string;
  description?: string;
  isPrivate: boolean;
}): Promise<GitHubRepo> {
  const res = await apiFetch('/api/github/repos/create', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data.repo) {
    throw new Error(data.error || 'Failed to create repository.');
  }
  return data.repo as GitHubRepo;
}

export async function pullGitHubRepoFiles(params: {
  owner: string;
  repo: string;
  branch: string;
  basePath?: string;
}): Promise<StudioFile[]> {
  const res = await apiFetch('/api/github/pull', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to pull files from GitHub.');
  }
  return Array.isArray(data.files) ? (data.files as StudioFile[]) : [];
}

export async function pushFilesToGitHub(params: {
  owner: string;
  repo: string;
  branch: string;
  baseBranch?: string;
  createNewBranch?: boolean;
  basePath?: string;
  commitMessage: string;
  files: StudioFile[];
}): Promise<{
  commitSha: string;
  commitUrl: string;
  branch: string;
  filesPushed: number;
  repoUrl: string;
}> {
  const res = await apiFetch('/api/github/push', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to push code to GitHub.');
  }
  return data;
}

// =============================================================================
// Multimodal Creation, Deliverables & Google Maps Client APIs
// =============================================================================
export interface VisualEditResult {
  title: string;
  description: string;
  filter: {
    brightness: number;
    contrast: number;
    saturate: number;
    hueRotate: number;
    sepia: number;
    vignette: number;
    tintColor: string;
    tintOpacity: number;
  };
  overlayHeadline: string;
  overlaySubtext: string;
  accentColor: string;
  svgRemix: string;
}

export async function requestVisualEdit(params: {
  imageBase64: string;
  mimeType: string;
  instruction: string;
  style?: string;
}): Promise<VisualEditResult> {
  const res = await apiFetch('/api/ai/visual/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Image edit failed.');
  return data as VisualEditResult;
}

export interface VideoStoryboardScene {
  id: string;
  headline: string;
  caption: string;
  visualQuery?: string;
  productionPrompt?: string;
  transition?: string;
  sceneSvg?: string;
  imageUrl?: string;
  imageCredit?: string;
  durationSec: number;
  bgStart: string;
  bgEnd: string;
  accent: string;
  motion: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'orbit' | 'pulse';
  visualMotif: 'particles' | 'waves' | 'grid' | 'rings' | 'stars' | 'aurora';
}

export interface VideoStoryboard {
  title: string;
  mood: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  visualBible?: {
    subjectDesign: string;
    environment: string;
    lightingAndPalette: string;
    pacingStyle: string;
  };
  qualityCheck?: {
    totalScenes: number;
    verifiedSvgScenes: number;
    matchedPhotoScenes: number;
    renderEngine: 'canvas-webm-audio';
    honestNote: string;
  };
  scenes: VideoStoryboardScene[];
}

export async function requestVideoStoryboard(params: {
  prompt: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  durationSec: number;
  imageBase64?: string;
  imageMimeType?: string;
  visualMode?: 'hybrid' | 'photo' | 'illustrated';
}): Promise<VideoStoryboard> {
  const personalGemini = getActivePersonalKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (personalGemini) {
    headers['x-user-gemini-key'] = personalGemini;
  }
  const res = await apiFetch('/api/ai/video/storyboard', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Video generation failed.');
  return data as VideoStoryboard;
}

export interface MusicTrackScore {
  title: string;
  genre: string;
  mood: string;
  bpm: number;
  keySignature: string;
  synthType: 'warm_pad' | 'cyber_synth' | 'lofi_keys' | 'orchestral_bell' | 'arcade_chip';
  chords: number[][];
  melody: number[];
  bass: number[];
  kickPattern: number[];
  snarePattern: number[];
  hatPattern: number[];
  lyrics: string;
}

export async function requestMusicComposition(params: {
  prompt: string;
  genre: string;
  durationSec: number;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<MusicTrackScore> {
  const res = await apiFetch('/api/ai/music/compose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Music composition failed.');
  return data as MusicTrackScore;
}

export interface PresentationSlide {
  slideNumber: number;
  layout: 'title' | 'bullets' | 'metrics' | 'comparison' | 'timeline' | 'closing';
  heading: string;
  subheading: string;
  bullets: string[];
  metrics: Array<{ label: string; value: string; note: string }>;
  speakerNotes: string;
}

export interface PresentationDeck {
  title: string;
  subtitle: string;
  theme: 'midnight' | 'editorial' | 'slate';
  slides: PresentationSlide[];
}

export async function requestPresentationDeck(params: {
  topic: string;
  audience?: string;
  slideCount?: number;
}): Promise<PresentationDeck> {
  const res = await apiFetch('/api/ai/presentation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Presentation generation failed.');
  return data as PresentationDeck;
}

export interface ExecutiveReportResult {
  title: string;
  reportType: string;
  generatedAt: string;
  executiveSummary: string;
  markdownBody: string;
  sources: SourceCitation[];
}

export async function requestExecutiveReport(params: {
  topic: string;
  reportType: 'executive' | 'market' | 'technical' | 'academic';
  useWebSearch?: boolean;
}): Promise<ExecutiveReportResult> {
  const res = await apiFetch('/api/ai/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Report generation failed.');
  return data as ExecutiveReportResult;
}

export interface GoogleMapsPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: string[];
}

export interface GoogleMapsExplorerResult {
  answer: string;
  places: GoogleMapsPlace[];
  groundedWith: 'google_maps' | 'google_search';
}

export async function requestGoogleMapsSearch(params: {
  query: string;
  latitude?: number;
  longitude?: number;
}): Promise<GoogleMapsExplorerResult> {
  const res = await apiFetch('/api/ai/maps', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Maps search failed.');
  return data as GoogleMapsExplorerResult;
}

export interface SpreadsheetSheet {
  name: string;
  description: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}

export interface SpreadsheetWorkbookResult {
  title: string;
  summary: string;
  highlights: Array<{ label: string; value: string }>;
  sheets: SpreadsheetSheet[];
}

export async function requestSpreadsheetWorkbook(params: {
  topic: string;
  sheetCount?: number;
}): Promise<SpreadsheetWorkbookResult> {
  const res = await apiFetch('/api/ai/spreadsheet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Spreadsheet generation failed.');
  return data as SpreadsheetWorkbookResult;
}

export interface RichDocumentSection {
  heading: string;
  paragraphs: string[];
  bullets: string[];
}

export interface RichDocumentResult {
  title: string;
  subtitle: string;
  docType: string;
  generatedAt: string;
  sections: RichDocumentSection[];
  markdown: string;
}

export async function requestRichDocument(params: {
  topic: string;
  docType: 'proposal' | 'resume' | 'business_plan' | 'study_guide' | 'letter' | 'spec';
  tone?: string;
}): Promise<RichDocumentResult> {
  const res = await apiFetch('/api/ai/document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Document generation failed.');
  return data as RichDocumentResult;
}

// =============================================================================
// Owner 2-Step Verification Client API (Server-Backed RFC 6238 TOTP)
// =============================================================================
export interface OwnerTwoFactorStatus {
  email: string;
  enabled: boolean;
  method?: 'pin' | 'totp';
  enabledAt: number | null;
  lastVerifiedAt: number | null;
  remainingRecoveryCodes: number;
  sessionVerified: boolean;
}

export interface OwnerTwoFactorSetupPayload {
  secret: string;
  formattedSecret: string;
  otpauthUri: string;
  recoveryCodes: string[];
  issuer: string;
  account: string;
}

export async function fetchOwnerTwoFactorStatus(
  idToken: string,
  twoFactorToken?: string | null
): Promise<OwnerTwoFactorStatus> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${idToken}`,
  };
  if (twoFactorToken) headers['X-Apex-2FA-Token'] = twoFactorToken;
  const res = await apiFetch('/api/auth/2fa/status', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load 2-Step Verification status.');
  return data as OwnerTwoFactorStatus;
}

export async function startOwnerTwoFactorSetup(idToken: string): Promise<OwnerTwoFactorSetupPayload> {
  const res = await apiFetch('/api/auth/2fa/setup', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start 2-Step Verification setup.');
  return data as OwnerTwoFactorSetupPayload;
}

export async function enableOwnerTwoFactor(
  idToken: string,
  code: string
): Promise<{ sessionToken: string; expiresAt: number; remainingRecoveryCodes: number }> {
  const res = await apiFetch('/api/auth/2fa/enable', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Verification code did not match.');
  return data;
}

export async function enableOwnerTwoFactorPinApi(
  idToken: string,
  pin: string
): Promise<{
  method: 'pin';
  sessionToken: string;
  expiresAt: number;
  recoveryCodes: string[];
  remainingRecoveryCodes: number;
}> {
  const res = await apiFetch('/api/auth/2fa/enable-pin', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ pin }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not enable Founder Security PIN.');
  return data;
}

export async function verifyOwnerTwoFactor(
  idToken: string,
  code: string
): Promise<{
  sessionToken: string;
  expiresAt: number;
  usedRecoveryCode: boolean;
  remainingRecoveryCodes: number;
}> {
  const res = await apiFetch('/api/auth/2fa/verify', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Invalid verification code.');
  return data;
}

export async function disableOwnerTwoFactorApi(idToken: string, code: string): Promise<void> {
  const res = await apiFetch('/api/auth/2fa/disable', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not disable 2-Step Verification.');
}

// ─── APEX COUNCIL: 3-Mind Live Debate & Consensus Client ───
export interface ApexCouncilAdvisorResult {
  id: 'architect' | 'skeptic' | 'visionary';
  name: string;
  role: string;
  headline: string;
  verdict: string;
  keyPoints: string[];
  confidence: number;
  durationMs: number;
}

export interface ApexCouncilSynthesis {
  consensusScore: number;
  agreements: string[];
  clashes: string[];
  masterVerdict: string;
  actionPlan: string[];
  durationMs: number;
}

export async function streamApexCouncil(params: {
  prompt: string;
  preset: string;
  advisors?: Array<{ id: 'architect' | 'skeptic' | 'visionary'; name: string; role: string }>;
  preferredLanguage?: string;
  signal?: AbortSignal;
  onAdvisorStart?: (info: { advisorId: string; name: string; role: string }) => void;
  onAdvisorDone: (output: ApexCouncilAdvisorResult) => void;
  onSynthesisStart?: () => void;
  onSynthesisDone: (synthesis: ApexCouncilSynthesis) => void;
  onDone?: (totalMs: number) => void;
  onError: (message: string) => void;
}): Promise<void> {
  let response: Response;
  try {
    response = await apiFetch('/api/ai/council', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: params.prompt,
        preset: params.preset,
        advisors: params.advisors,
        preferredLanguage: params.preferredLanguage || 'auto',
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (params.signal?.aborted) return;
    params.onError(err instanceof Error ? err.message : 'Could not reach APEXNOVA Council.');
    return;
  }

  if (!response.ok || !response.body) {
    let message = 'Could not start Apex Council.';
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    params.onError(message);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchBlock = (block: string) => {
    const trimmed = block.trim();
    if (!trimmed) return;
    let eventName = 'message';
    let dataStr = '';
    for (const rawLine of trimmed.split('\n')) {
      const line = rawLine.replace(/\r$/, '');
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
    }
    if (!dataStr) return;
    try {
      const payload = JSON.parse(dataStr);
      if (eventName === 'advisor_start') {
        params.onAdvisorStart?.({
          advisorId: String(payload.advisorId || ''),
          name: String(payload.name || ''),
          role: String(payload.role || ''),
        });
      } else if (eventName === 'advisor_done' && payload.output) {
        params.onAdvisorDone(payload.output as ApexCouncilAdvisorResult);
      } else if (eventName === 'synthesis_start') {
        params.onSynthesisStart?.();
      } else if (eventName === 'synthesis_done' && payload.synthesis) {
        params.onSynthesisDone(payload.synthesis as ApexCouncilSynthesis);
      } else if (eventName === 'done') {
        params.onDone?.(typeof payload.totalMs === 'number' ? payload.totalMs : 0);
      } else if (eventName === 'error') {
        params.onError(String(payload.message || 'Council error'));
      }
    } catch {
      // ignore malformed SSE block
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        dispatchBlock(buffer.slice(0, idx));
        buffer = buffer.slice(idx + 2);
      }
    }
    if (buffer.trim()) dispatchBlock(buffer);
  } catch (err) {
    if (!params.signal?.aborted) {
      params.onError(err instanceof Error ? err.message : 'Council stream interrupted.');
    }
  }
}

// ─── Copy Conversation Summary (Notion & Slack Markdown) ───
export async function requestConversationSummary(params: {
  title: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  preferredLanguage?: string;
}): Promise<string> {
  const res = await apiFetch('/api/ai/summarize-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || typeof data?.markdown !== 'string') {
    throw new Error(data?.error || 'Could not generate conversation summary.');
  }
  return data.markdown;
}

// ─── Google Play Mandatory AI Content Safety Report ───
export type SafetyReportCategory = 'inaccurate' | 'harmful' | 'offensive' | 'privacy' | 'other';

export async function reportAiSafetyFlag(params: {
  category: SafetyReportCategory;
  messageId?: string;
  note?: string;
}): Promise<{ ok: boolean; reportId: string }> {
  const res = await apiFetch('/api/safety/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: params.category,
      messageId: params.messageId,
      note: params.note?.slice(0, 300),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not submit safety report.');
  }
  return { ok: Boolean(data.ok), reportId: String(data.reportId || 'RPT-OK') };
}

// ─── APEX TRUTH SHIELD: Live Claim-by-Claim Verification & 1-Click Auto-Correction ───
export interface TruthShieldClaim {
  claim: string;
  status: 'verified' | 'caution' | 'corrected';
  evidence: string;
}

export interface TruthShieldReport {
  truthScore: number;
  verdict: 'verified' | 'mostly_accurate' | 'needs_correction';
  summary: string;
  claims: TruthShieldClaim[];
  correctedAnswer: string | null;
  sources: SourceCitation[];
  durationMs: number;
  verifiedAt: number;
}

export async function runApexTruthShield(params: {
  question?: string;
  answer: string;
  preferredLanguage?: string;
}): Promise<TruthShieldReport> {
  const res = await apiFetch('/api/ai/truth-shield', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || typeof data?.truthScore !== 'number') {
    throw new Error(data?.error || 'APEX Truth Shield verification failed.');
  }
  return data as TruthShieldReport;
}

// ─── APEXNOVA INTELLIGENCE CORE 2.0: Autonomous Multi-Agent Orchestrator ───
export type AutonomousAgentRole =
  | 'project_manager'
  | 'research_agent'
  | 'coding_agent'
  | 'game_dev_agent'
  | 'creative_agent'
  | 'analysis_agent'
  | 'qa_agent';

export type AutonomousTargetModule =
  | 'gameforge'
  | 'coding_studio'
  | 'research_studio'
  | 'creator_lab'
  | 'documents'
  | 'genius_chat';

export interface AutonomousPlanStep {
  id: string;
  title: string;
  agent: AutonomousAgentRole;
  agentLabel: string;
  actionDetail: string;
  toolUsed: string;
}

export interface AutonomousExecutionPlan {
  objective: string;
  targetModule: AutonomousTargetModule;
  targetModuleLabel: string;
  complexity: 'focused' | 'multi_step' | 'full_project';
  requiresUserApproval: boolean;
  approvalReason: string;
  clarifyingQuestion?: string;
  selectedAgents: Array<{
    role: AutonomousAgentRole;
    label: string;
    responsibility: string;
  }>;
  steps: AutonomousPlanStep[];
  verificationStrategy: string;
}

export interface AutonomousExecutionResult {
  plan: AutonomousExecutionPlan;
  status: 'completed' | 'partial' | 'failed';
  executedModule: AutonomousTargetModule;
  summary: string;
  deliverableMarkdown: string;
  studioDeliverable?: StudioAIResponse;
  researchDeliverable?: Omit<ResearchReport, 'id' | 'createdAt'>;
  qaAssessment: {
    verifiedItems: string[];
    limitations: string[];
    confidenceLabel: 'verified' | 'partially_verified' | 'requires_user_review';
  };
  durationMs: number;
}

export async function requestAutonomousPlan(params: {
  goal: string;
  projectContext?: string;
  preferredLanguage?: string;
}): Promise<AutonomousExecutionPlan> {
  const res = await apiFetch('/api/ai/agent/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not generate autonomous execution plan.');
  }
  return data as AutonomousExecutionPlan;
}

export async function requestAutonomousExecute(params: {
  goal: string;
  plan: AutonomousExecutionPlan;
  projectContext?: string;
  preferredLanguage?: string;
  approved: boolean;
  signal?: AbortSignal;
}): Promise<AutonomousExecutionResult> {
  const res = await apiFetch('/api/ai/agent/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      goal: params.goal,
      plan: params.plan,
      projectContext: params.projectContext,
      preferredLanguage: params.preferredLanguage,
      approved: params.approved,
    }),
    signal: params.signal,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Autonomous agent execution failed.');
  }
  return data as AutonomousExecutionResult;
}

// =============================================================================
// Confidential Server-Verified 100% Direct UPI Checkout & Owner Payout Vault
// =============================================================================
export interface PublicUpiStatusResponse {
  upiConfigured: boolean;
  payoutMode: 'upi_direct_100';
  payeeDisplayName: string;
  feePercent: 0;
  enforceUpiOnly: boolean;
}

export interface VerifiedUpiIntentResponse {
  ok: true;
  intentId: string;
  orderRef: string;
  amountInrPaise: number;
  amountInrRupees: string;
  formattedInr: string;
  payeeName: string;
  upiUri: string;
  qrDataUrl: string;
  priceSource: 'catalog_verified' | 'custom_store_item';
  feePercent: 0;
}

export interface VerifiedUtrSubmissionResponse {
  ok: true;
  normalizedUtr: string;
  orderRef: string;
  expectedInrPaise: number;
  formattedInr: string;
  isStandard12DigitUtr: boolean;
}

export interface OwnerPayoutSummaryResponse {
  configured: boolean;
  maskedUpi: string;
  payeeName: string;
  enforceUpiOnly: boolean;
  source: 'env' | 'vault' | 'none';
  updatedAt: number | null;
}

export async function fetchPublicUpiStatus(): Promise<PublicUpiStatusResponse> {
  const res = await apiFetch('/api/payments/upi-status');
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to load payment status.');
  }
  return data as PublicUpiStatusResponse;
}

export async function createVerifiedUpiIntent(params: {
  idToken: string;
  itemId: string;
  itemName?: string;
  billingCycle: string;
  quantity: number;
  customItemUsdCents?: number;
}): Promise<VerifiedUpiIntentResponse> {
  const res = await apiFetch('/api/payments/upi-intent', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      itemId: params.itemId,
      itemName: params.itemName,
      billingCycle: params.billingCycle,
      quantity: params.quantity,
      customItemUsdCents: params.customItemUsdCents,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to generate verified UPI payment QR.');
  }
  return data as VerifiedUpiIntentResponse;
}

export async function verifyUtrSubmission(params: {
  idToken: string;
  intentId: string;
  utr: string;
}): Promise<VerifiedUtrSubmissionResponse> {
  const res = await apiFetch('/api/payments/verify-utr-submission', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      intentId: params.intentId,
      utr: params.utr,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to validate UPI UTR reference.');
  }
  return data as VerifiedUtrSubmissionResponse;
}

export async function fetchOwnerPayoutConfig(idToken: string): Promise<OwnerPayoutSummaryResponse> {
  const res = await apiFetch('/api/payments/owner-payout-config', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to load Owner payout vault.');
  }
  return data.payout as OwnerPayoutSummaryResponse;
}

export async function saveOwnerPayoutConfig(params: {
  idToken: string;
  upiId: string;
  payeeName?: string;
  enforceUpiOnly?: boolean;
}): Promise<OwnerPayoutSummaryResponse> {
  const res = await apiFetch('/api/payments/owner-payout-config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      upiId: params.upiId,
      payeeName: params.payeeName,
      enforceUpiOnly: params.enforceUpiOnly !== false,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to save encrypted UPI payout configuration.');
  }
  return data.payout as OwnerPayoutSummaryResponse;
}

// =============================================================================
// Financials Ledger (UPI + Web3 Crypto) & Payment Verification Client APIs
// =============================================================================
export interface SupportedCryptoChainInfo {
  chainId: number;
  hexChainId: string;
  name: string;
  symbol: string;
  explorerTxBase: string;
  approxInrPerNative: number;
}

export interface CryptoPayoutConfigResponse {
  configured: boolean;
  walletAddress: string;
  maskedWallet: string;
  label: string;
  preferredChainId: number;
  source: 'env' | 'file' | 'none';
  updatedAt: number | null;
  supportedChains: SupportedCryptoChainInfo[];
}

export interface FinancialTransactionRecord {
  id: string;
  transactionId: string;
  orderRef: string;
  buyerUid: string;
  buyerEmail: string;
  itemId: string;
  itemName: string;
  amountInrPaise: number;
  amountInrRupees: string;
  currency: string;
  payoutAccountMasked: string;
  paymentMethod: 'upi' | 'crypto';
  walletAddress?: string | null;
  chainName?: string | null;
  tokenSymbol?: string | null;
  cryptoAmount?: string | null;
  status: 'completed' | 'pending_owner_confirmation' | 'rejected' | string;
  gatewayStatusNote: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface FinancialsTransactionsResponse {
  ok: true;
  isOwnerAdmin: boolean;
  payout: {
    configured: boolean;
    maskedUpi: string;
    payeeName: string;
    enforceUpiOnly: boolean;
    feePercent: 0;
  };
  cryptoPayout?: CryptoPayoutConfigResponse;
  transactions: FinancialTransactionRecord[];
  summary: {
    totalCount: number;
    completedCount: number;
    pendingCount: number;
    upiCount?: number;
    cryptoCount?: number;
    completedTotalPaise: number;
    completedTotalInr: string;
    pendingTotalPaise: number;
    pendingTotalInr: string;
  };
}

export interface UpiGatewayVerificationResult {
  ok: boolean;
  found?: boolean;
  paymentMethod?: 'upi' | 'crypto';
  status: 'completed' | 'pending_owner_confirmation' | 'rejected' | 'not_found' | 'invalid_format' | string;
  transactionId: string;
  orderRef?: string;
  itemName?: string;
  amountInrPaise?: number;
  amountInrRupees?: string;
  payoutAccountMasked?: string;
  walletAddress?: string | null;
  chainName?: string | null;
  tokenSymbol?: string | null;
  cryptoAmount?: string | null;
  explorerUrl?: string;
  isStandard12DigitUtr?: boolean;
  verifiedAt?: string | null;
  createdAt?: string;
  gatewayStatusNote?: string;
  message?: string;
}

export async function fetchFinancialTransactions(params: {
  idToken: string;
  status?: string;
  method?: 'all' | 'upi' | 'crypto';
  search?: string;
}): Promise<FinancialsTransactionsResponse> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.method && params.method !== 'all') qs.set('method', params.method);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiFetch(`/api/payments/transactions${suffix}`, {
    headers: { Authorization: `Bearer ${params.idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load financial transactions.');
  return data as FinancialsTransactionsResponse;
}

export async function fetchCryptoPayoutConfig(): Promise<CryptoPayoutConfigResponse> {
  const res = await apiFetch('/api/payments/crypto/config');
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load crypto wallet configuration.');
  return data.crypto as CryptoPayoutConfigResponse;
}

export async function saveOwnerCryptoPayoutConfigApi(params: {
  idToken: string;
  walletAddress: string;
  label?: string;
  preferredChainId?: number;
}): Promise<CryptoPayoutConfigResponse> {
  const res = await apiFetch('/api/payments/crypto/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      walletAddress: params.walletAddress,
      label: params.label,
      preferredChainId: params.preferredChainId,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to save Owner crypto wallet.');
  return data.crypto as CryptoPayoutConfigResponse;
}

export async function recordCryptoWalletTransactionApi(params: {
  idToken: string;
  txHash: string;
  walletAddress: string;
  chainId: number;
  tokenSymbol: string;
  cryptoAmount: string;
  amountInrRupees: number;
  itemId?: string;
  itemName?: string;
}): Promise<{
  ok: true;
  transaction: FinancialTransactionRecord;
  onChain: {
    checked: boolean;
    confirmed: boolean;
    reverted: boolean;
    blockNumber: string | null;
    explorerUrl: string;
    chainName: string;
    note: string;
  };
}> {
  const res = await apiFetch('/api/payments/crypto/record', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      txHash: params.txHash,
      walletAddress: params.walletAddress,
      chainId: params.chainId,
      tokenSymbol: params.tokenSymbol,
      cryptoAmount: params.cryptoAmount,
      amountInrRupees: params.amountInrRupees,
      itemId: params.itemId,
      itemName: params.itemName,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to record crypto transaction.');
  return data;
}

export async function verifyUpiGatewayStatus(params: {
  idToken: string;
  transactionId: string;
  chainId?: number;
}): Promise<UpiGatewayVerificationResult> {
  const res = await apiFetch('/api/payments/verify-gateway-status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      transactionId: params.transactionId,
      chainId: params.chainId,
    }),
  });
  const data = await res.json();
  if (!res.ok && data?.status !== 'invalid_format') {
    throw new Error(data?.error || data?.message || 'Unable to verify payment status.');
  }
  return data as UpiGatewayVerificationResult;
}

export async function ownerConfirmUpiTransaction(params: {
  idToken: string;
  transactionId: string;
  status: 'completed' | 'rejected';
  amountInrRupees?: number;
  itemName?: string;
  note?: string;
}): Promise<{ ok: true; transaction: FinancialTransactionRecord }> {
  const res = await apiFetch('/api/payments/transactions/confirm', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to update transaction confirmation.');
  return data;
}

// =============================================================================
// Multiplayer Announcements, Shared Showcase, Chat Servers & Free Rewards APIs
// =============================================================================
export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  tag: string;
  pinned: boolean;
  authorUid: string;
  authorEmail: string;
  authorName: string;
  createdAt: string;
}

export interface SharedShowcaseItem {
  id: string;
  kind: 'prompt' | 'chat';
  title: string;
  description: string;
  category: string;
  promptText: string | null;
  messagesJson: Array<{ role: 'user' | 'assistant'; content: string }> | null;
  authorUid: string;
  authorName: string;
  likesCount: number;
  likedByUids: string[];
  viewsCount: number;
  createdAt: string;
}

export interface ChatServerSummary {
  id: string;
  name: string;
  description: string;
  iconEmoji: string;
  avatarUrl?: string;
  inviteCode: string;
  ownerUid: string;
  ownerName: string;
  aiCoHostEnabled: boolean;
  isDirectMessage?: boolean;
  dmPairKey?: string | null;
  myRole: string;
  memberCount: number;
  onlineCount: number;
  unreadCount?: number;
  lastMessagePreview?: string;
  lastMessageAt?: string | null;
  muted?: boolean;
  members: Array<{ userUid: string; displayName: string; role: string }>;
  liveRoomMembers?: Array<{ uid: string; displayName: string }>;
  createdAt: string;
}

export interface ChatServerMessageItem {
  id: string;
  serverId: string;
  senderUid: string;
  senderName: string;
  senderUsername?: string;
  senderKind: 'user' | 'ai' | 'system';
  content: string;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | 'audio' | 'file' | 'sticker' | 'gif' | null;
  mediaName?: string | null;
  mediaSizeBytes?: number | null;
  reactionsJson?: Record<string, string[]> | null;
  replyToMessageId?: string | null;
  replyToPreview?: string | null;
  stickerPayload?: string | null;
  createdAt: string;
}

export interface RewardStatusPayload {
  referralCode: string;
  onlineSeconds: number;
  requiredOnlineSeconds: number;
  hasTwentyMinutesOnline: boolean;
  feedbackRating: number | null;
  feedbackComment: string;
  hasFiveStarFeedback: boolean;
  invitedFriendsCount: number;
  onlineNowFriendsCount: number;
  verifiedFriendsCount: number;
  minRequiredFriends: number;
  targetFriends: number;
  hasEnoughFriends: boolean;
  friends: Array<{
    id: string;
    inviteeName: string;
    onlineNow: boolean;
    verifiedActive: boolean;
    onlineSeconds: number;
    lastSeenAt: string | null;
  }>;
  eligibleToClaim: boolean;
  alreadyClaimed: boolean;
  rewardClaimedAt: string | null;
  rewardExpiresAt: string | null;
  bonusCredits: number;
  totalPlatformOnlineCount: number;
}

export async function fetchAnnouncements(): Promise<{
  announcements: AnnouncementItem[];
  onlineUsersCount: number;
}> {
  const res = await apiFetch('/api/announcements');
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load announcements.');
  return {
    announcements: Array.isArray(data.announcements) ? data.announcements : [],
    onlineUsersCount: Number(data.onlineUsersCount || 1),
  };
}

export async function publishAnnouncement(params: {
  idToken: string;
  displayName?: string;
  title: string;
  body: string;
  tag: string;
  pinned: boolean;
}): Promise<AnnouncementItem> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/announcements', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: params.title,
      body: params.body,
      tag: params.tag,
      pinned: params.pinned,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not publish announcement.');
  return data.announcement as AnnouncementItem;
}

export async function removeAnnouncement(idToken: string, id: string): Promise<void> {
  const res = await apiFetch(`/api/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not delete announcement.');
  }
}

export async function fetchSharedShowcase(params?: {
  kind?: string;
  category?: string;
  search?: string;
}): Promise<SharedShowcaseItem[]> {
  const qs = new URLSearchParams();
  if (params?.kind && params.kind !== 'all') qs.set('kind', params.kind);
  if (params?.category && params.category !== 'All') qs.set('category', params.category);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiFetch(`/api/showcase${suffix}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load shared hub.');
  return Array.isArray(data.items) ? (data.items as SharedShowcaseItem[]) : [];
}

export async function publishSharedShowcase(params: {
  idToken: string;
  displayName?: string;
  kind: 'prompt' | 'chat';
  title: string;
  description?: string;
  category?: string;
  promptText?: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<SharedShowcaseItem> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/showcase', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      kind: params.kind,
      title: params.title,
      description: params.description,
      category: params.category,
      promptText: params.promptText,
      messages: params.messages,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not publish shared item.');
  return data.item as SharedShowcaseItem;
}

export async function toggleLikeSharedShowcase(
  idToken: string,
  id: string
): Promise<{ item: SharedShowcaseItem; liked: boolean }> {
  const res = await apiFetch(`/api/showcase/${encodeURIComponent(id)}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update like.');
  return { item: data.item as SharedShowcaseItem, liked: Boolean(data.liked) };
}

export async function removeSharedShowcase(idToken: string, id: string): Promise<void> {
  const res = await apiFetch(`/api/showcase/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not delete shared item.');
  }
}

export async function fetchChatServers(
  idToken: string,
  displayName?: string
): Promise<ChatServerSummary[]> {
  const headers: Record<string, string> = { Authorization: `Bearer ${idToken}` };
  if (displayName) headers['X-Apex-Display-Name'] = displayName;
  const res = await apiFetch('/api/servers', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load chat servers.');
  return Array.isArray(data.servers) ? (data.servers as ChatServerSummary[]) : [];
}

export async function createChatServerApi(params: {
  idToken: string;
  displayName?: string;
  name: string;
  description?: string;
  iconEmoji?: string;
  aiCoHostEnabled?: boolean;
}): Promise<ChatServerSummary> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/servers', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: params.name,
      description: params.description,
      iconEmoji: params.iconEmoji,
      aiCoHostEnabled: params.aiCoHostEnabled !== false,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to create chat server.');
  return data.server as ChatServerSummary;
}

export async function joinChatServerApi(params: {
  idToken: string;
  displayName?: string;
  inviteCode: string;
}): Promise<ChatServerSummary> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/servers/join', {
    method: 'POST',
    headers,
    body: JSON.stringify({ inviteCode: params.inviteCode }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not join chat server.');
  return data.server as ChatServerSummary;
}

export async function fetchServerMessagesApi(
  idToken: string,
  serverId: string
): Promise<{
  messages: ChatServerMessageItem[];
  onlineMembers: Array<{ uid: string; displayName: string }>;
  members: Array<{ uid: string; displayName: string; role: string; joinedAt: number }>;
  readReceipts: Record<string, number>;
}> {
  const res = await apiFetch(`/api/servers/${encodeURIComponent(serverId)}/messages`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load server messages.');
  return {
    messages: Array.isArray(data.messages) ? (data.messages as ChatServerMessageItem[]) : [],
    onlineMembers: Array.isArray(data.onlineMembers) ? data.onlineMembers : [],
    members: Array.isArray(data.members) ? data.members : [],
    readReceipts:
      data.readReceipts && typeof data.readReceipts === 'object'
        ? (data.readReceipts as Record<string, number>)
        : {},
  };
}

export async function sendServerMessageApi(params: {
  idToken: string;
  displayName?: string;
  serverId: string;
  content: string;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | 'audio' | 'file' | 'sticker' | 'gif' | null;
  mediaName?: string | null;
  mediaSizeBytes?: number | null;
  replyToMessageId?: string | null;
  replyToPreview?: string | null;
  stickerPayload?: string | null;
}): Promise<{ message: ChatServerMessageItem; aiMessage: ChatServerMessageItem | null }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch(`/api/servers/${encodeURIComponent(params.serverId)}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      content: params.content,
      mediaUrl: params.mediaUrl ?? null,
      mediaType: params.mediaType ?? null,
      mediaName: params.mediaName ?? null,
      mediaSizeBytes: params.mediaSizeBytes ?? null,
      replyToMessageId: params.replyToMessageId ?? null,
      replyToPreview: params.replyToPreview ?? null,
      stickerPayload: params.stickerPayload ?? null,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to send message.');
  return {
    message: data.message as ChatServerMessageItem,
    aiMessage: (data.aiMessage as ChatServerMessageItem | null) ?? null,
  };
}

export async function fetchRewardStatusApi(
  idToken: string,
  displayName?: string
): Promise<RewardStatusPayload> {
  const headers: Record<string, string> = { Authorization: `Bearer ${idToken}` };
  if (displayName) headers['X-Apex-Display-Name'] = displayName;
  const res = await apiFetch('/api/rewards/status', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load reward status.');
  return data.reward as RewardStatusPayload;
}

export async function registerReferralCodeApi(params: {
  idToken: string;
  displayName?: string;
  referralCode: string;
}): Promise<{ ok: boolean; referrerName?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/rewards/register-referral', {
    method: 'POST',
    headers,
    body: JSON.stringify({ referralCode: params.referralCode }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not apply invite code.');
  return data;
}

export async function sendPresenceHeartbeatApi(
  idToken: string,
  displayName?: string
): Promise<{ totalOnlineSeconds: number; addedSeconds: number }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
  if (displayName) headers['X-Apex-Display-Name'] = displayName;
  const res = await apiFetch('/api/rewards/heartbeat', {
    method: 'POST',
    headers,
    body: '{}',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Heartbeat failed.');
  return {
    totalOnlineSeconds: Number(data.totalOnlineSeconds || 0),
    addedSeconds: Number(data.addedSeconds || 0),
  };
}

export async function submitRewardFeedbackApi(params: {
  idToken: string;
  displayName?: string;
  rating: number;
  comment: string;
}): Promise<RewardStatusPayload> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/rewards/feedback', {
    method: 'POST',
    headers,
    body: JSON.stringify({ rating: params.rating, comment: params.comment }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to submit feedback.');
  return data.reward as RewardStatusPayload;
}

export async function claimFreeRewardApi(
  idToken: string,
  displayName?: string
): Promise<{
  ok: true;
  rewardTitle: string;
  rewardClaimedAt: string;
  rewardExpiresAt: string;
  bonusCreditsAwarded: number;
}> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
  if (displayName) headers['X-Apex-Display-Name'] = displayName;
  const res = await apiFetch('/api/rewards/claim', {
    method: 'POST',
    headers,
    body: '{}',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Reward requirements not yet met.');
  return data;
}

// =============================================================================
// Media Uploads & Creator Publishing Hub (Infinite Channels + Videos/Games)
// =============================================================================
export interface UploadedMediaResult {
  url: string;
  filename: string;
  originalName: string;
  mimeType: string;
  mediaType: 'image' | 'video' | 'audio' | 'file';
  sizeBytes: number;
}

export interface UploadMediaProgress {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
}

const MEDIA_CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB chunks stay safely below Cloud Run 32 MiB request cap

function uploadChunkSlice(params: {
  idToken: string;
  uploadId: string;
  chunkIndex: number;
  blob: Blob;
  alreadyLoadedBytes: number;
  totalBytes: number;
  onProgress?: (progress: UploadMediaProgress) => void;
  signal?: AbortSignal;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      apiUrl(
        `/api/uploads/media/chunk/${encodeURIComponent(params.uploadId)}/${params.chunkIndex}`
      ),
      true
    );
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    if (params.idToken) {
      xhr.setRequestHeader('X-Apex-Auth-Token', `Bearer ${params.idToken}`);
      xhr.setRequestHeader('Authorization', `Bearer ${params.idToken}`);
    }

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      reject(new Error('Upload cancelled.'));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        reject(new Error('Upload cancelled.'));
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (params.signal) {
        params.signal.removeEventListener('abort', onAbort);
      }
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && params.totalBytes > 0) {
        const combined = Math.min(params.totalBytes, params.alreadyLoadedBytes + ev.loaded);
        const percent = Math.min(99, Math.max(1, Math.round((combined / params.totalBytes) * 100)));
        params.onProgress?.({
          percent,
          loadedBytes: combined,
          totalBytes: params.totalBytes,
        });
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
        } catch {
          // ignore
        }
        reject(
          new Error(
            (typeof parsed.error === 'string' && parsed.error) ||
              `Failed to upload media chunk (HTTP ${xhr.status}).`
          )
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Network error while uploading chunk.'));
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(new Error('Upload chunk timed out.'));
    };

    xhr.send(params.blob);
  });
}

async function uploadMediaFileChunked(
  idToken: string,
  file: File,
  options?: {
    onProgress?: (progress: UploadMediaProgress) => void;
    signal?: AbortSignal;
  }
): Promise<UploadedMediaResult> {
  if (options?.signal?.aborted) {
    throw new Error('Upload cancelled.');
  }

  const totalChunks = Math.max(1, Math.ceil(file.size / MEDIA_CHUNK_SIZE_BYTES));
  const initRes = await apiFetch('/api/uploads/media/chunk/init', {
    method: 'POST',
    signal: options?.signal,
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}`, 'X-Apex-Auth-Token': `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      totalChunks,
    }),
  });
  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initData?.uploadId) {
    throw new Error(
      (initData as { error?: string })?.error ||
        `Failed to initialize upload (HTTP ${initRes.status}).`
    );
  }

  const uploadId = String(initData.uploadId);
  const chunkSize = Number(initData.chunkSize) || MEDIA_CHUNK_SIZE_BYTES;

  for (let i = 0; i < totalChunks; i++) {
    if (options?.signal?.aborted) {
      throw new Error('Upload cancelled.');
    }
    const start = i * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const slice = file.slice(start, end);

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await uploadChunkSlice({
          idToken,
          uploadId,
          chunkIndex: i,
          blob: slice,
          alreadyLoadedBytes: start,
          totalBytes: file.size,
          onProgress: options?.onProgress,
          signal: options?.signal,
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (options?.signal?.aborted || (err instanceof Error && err.message === 'Upload cancelled.')) {
          throw new Error('Upload cancelled.');
        }
      }
    }
    if (lastErr) {
      throw lastErr instanceof Error ? lastErr : new Error('Media chunk upload failed.');
    }
  }

  const completeRes = await apiFetch(
    `/api/uploads/media/chunk/${encodeURIComponent(uploadId)}/complete`,
    {
      method: 'POST',
      signal: options?.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}`, 'X-Apex-Auth-Token': `Bearer ${idToken}` } : {}),
      },
      body: '{}',
    }
  );
  const completeData = await completeRes.json().catch(() => ({}));
  if (!completeRes.ok) {
    throw new Error(
      (completeData as { error?: string })?.error ||
        `Failed to finalize upload (HTTP ${completeRes.status}).`
    );
  }

  options?.onProgress?.({
    percent: 100,
    loadedBytes: file.size,
    totalBytes: file.size,
  });
  return completeData as UploadedMediaResult;
}

export function uploadMediaFileApi(
  idToken: string,
  file: File,
  options?: {
    onProgress?: (progress: UploadMediaProgress) => void;
    signal?: AbortSignal;
  }
): Promise<UploadedMediaResult> {
  // Any file over 4 MB automatically uses 4 MB chunked uploads so Google Cloud Run's 32 MiB limit never triggers HTTP 413
  if (file.size > MEDIA_CHUNK_SIZE_BYTES) {
    return uploadMediaFileChunked(idToken, file, options);
  }

  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl('/api/uploads/media'), true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (idToken) {
      xhr.setRequestHeader('X-Apex-Auth-Token', `Bearer ${idToken}`);
      xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    }

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      reject(new Error('Upload cancelled.'));
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        reject(new Error('Upload cancelled.'));
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const percent = Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)));
        options?.onProgress?.({
          percent,
          loadedBytes: ev.loaded,
          totalBytes: ev.total,
        });
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status === 413 && file.size <= 150 * 1024 * 1024) {
        uploadMediaFileChunked(idToken, file, options).then(resolve, reject);
        return;
      }
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        // non-JSON error body
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        options?.onProgress?.({
          percent: 100,
          loadedBytes: file.size,
          totalBytes: file.size,
        });
        resolve(parsed as unknown as UploadedMediaResult);
      } else {
        reject(
          new Error(
            (typeof parsed.error === 'string' && parsed.error) ||
              `Failed to upload media file (HTTP ${xhr.status}).`
          )
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Network error while uploading file. Check your connection and try again.'));
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(new Error('Upload timed out. Try a smaller file or faster connection.'));
    };

    xhr.send(form);
  });
}

export interface CreatorChannelItem {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  handle: string;
  bio: string;
  avatarEmoji: string;
  iconUrl: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bannerGradient: string;
  category: string;
  isOfficial: boolean;
  followersCount: number;
  isFollowing?: boolean;
  creationsCount?: number;
  createdAt: string;
}

export interface CreationEndScreen {
  enabled: boolean;
  headline: string;
  ctaLabel: string;
  ctaUrl?: string;
  recommendedCreationId?: string;
  showSubscribeButton?: boolean;
}

export interface CreationCommentItem {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export type StudioCreationKind =
  | 'video'
  | 'game'
  | 'image'
  | 'audio'
  | 'document'
  | 'code'
  | 'prompt'
  | 'other';

export interface PublishedCreationItem {
  id: string;
  channelId: string;
  authorUid: string;
  kind: StudioCreationKind;
  title: string;
  description: string;
  category: string;
  tagsJson: string[];
  mediaUrl: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  mediaSizeBytes?: number | null;
  thumbnailUrl: string | null;
  htmlGameCode: string | null;
  promptText: string | null;
  madeOutsideApex: boolean;
  endScreenJson: CreationEndScreen | null;
  viewsCount: number;
  likesCount: number;
  flagsCount?: number;
  moderationStatus?: 'approved' | 'draft' | 'removed';
  likedByUids: string[];
  commentsJson: CreationCommentItem[];
  createdAt: string;
  channel: {
    id: string;
    name: string;
    handle: string;
    avatarEmoji: string;
    iconUrl: string | null;
    avatarUrl: string | null;
    bannerUrl: string | null;
    bannerGradient: string;
    isOfficial: boolean;
    followersCount: number;
    ownerUid: string;
    ownerEmail: string;
  };
}

export async function fetchCreatorChannelsApi(params?: {
  idToken?: string | null;
  mine?: boolean;
  search?: string;
}): Promise<CreatorChannelItem[]> {
  const qs = new URLSearchParams();
  if (params?.mine) qs.set('mine', 'true');
  if (params?.search) qs.set('search', params.search);
  const headers: Record<string, string> = {};
  if (params?.idToken) headers.Authorization = `Bearer ${params.idToken}`;
  const res = await apiFetch(`/api/creator/channels?${qs.toString()}`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load creator channels.');
  return Array.isArray(data.channels) ? (data.channels as CreatorChannelItem[]) : [];
}

export async function createCreatorChannelApi(params: {
  idToken: string;
  name: string;
  handle?: string;
  bio?: string;
  avatarEmoji?: string;
  iconUrl?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bannerGradient?: string;
  category?: string;
}): Promise<CreatorChannelItem> {
  const res = await apiFetch('/api/creator/channels', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      name: params.name,
      handle: params.handle,
      bio: params.bio,
      avatarEmoji: params.avatarEmoji,
      iconUrl: params.iconUrl,
      avatarUrl: params.avatarUrl,
      bannerUrl: params.bannerUrl,
      bannerGradient: params.bannerGradient,
      category: params.category,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not create channel.');
  return data.channel as CreatorChannelItem;
}

export async function updateCreatorChannelApi(params: {
  idToken: string;
  channelId: string;
  name?: string;
  handle?: string;
  bio?: string;
  avatarEmoji?: string;
  iconUrl?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bannerGradient?: string;
  category?: string;
}): Promise<CreatorChannelItem> {
  const res = await apiFetch(`/api/creator/channels/${encodeURIComponent(params.channelId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      name: params.name,
      handle: params.handle,
      bio: params.bio,
      avatarEmoji: params.avatarEmoji,
      iconUrl: params.iconUrl,
      avatarUrl: params.avatarUrl,
      bannerUrl: params.bannerUrl,
      bannerGradient: params.bannerGradient,
      category: params.category,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update channel.');
  return data.channel as CreatorChannelItem;
}

export async function toggleFollowChannelApi(
  idToken: string,
  channelId: string,
  displayName?: string
): Promise<{ following: boolean; followersCount: number }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
  if (displayName) headers['X-Apex-Display-Name'] = displayName;
  const res = await apiFetch(`/api/creator/channels/${encodeURIComponent(channelId)}/follow`, {
    method: 'POST',
    headers,
    body: '{}',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update follow status.');
  return { following: Boolean(data.following), followersCount: Number(data.followersCount || 0) };
}

export async function fetchPublishedCreationsApi(params?: {
  kind?: string;
  category?: string;
  tag?: string;
  channelId?: string;
  channel?: string;
  search?: string;
  dateRange?: 'any' | 'today' | 'week' | 'month';
  sourceFilter?: 'all' | 'apexnova' | 'external';
  minLikes?: number;
  minViews?: number;
  sort?: 'trending' | 'popular' | 'newest' | 'views';
  includeDrafts?: boolean;
  mine?: boolean;
  idToken?: string | null;
}): Promise<PublishedCreationItem[]> {
  const qs = new URLSearchParams();
  if (params?.kind && params.kind !== 'all') qs.set('kind', params.kind);
  if (params?.category && params.category !== 'All') qs.set('category', params.category);
  if (params?.tag) qs.set('tag', params.tag);
  if (params?.channelId) qs.set('channelId', params.channelId);
  if (params?.channel) qs.set('channel', params.channel);
  if (params?.search) qs.set('search', params.search);
  if (params?.dateRange && params.dateRange !== 'any') qs.set('dateRange', params.dateRange);
  if (params?.sourceFilter && params.sourceFilter !== 'all') qs.set('sourceFilter', params.sourceFilter);
  if (params?.minLikes && params.minLikes > 0) qs.set('minLikes', String(params.minLikes));
  if (params?.minViews && params.minViews > 0) qs.set('minViews', String(params.minViews));
  if (params?.sort) qs.set('sort', params.sort);
  if (params?.includeDrafts) qs.set('includeDrafts', 'true');
  if (params?.mine) qs.set('mine', 'true');
  const headers: Record<string, string> = {};
  if (params?.idToken) {
    headers.Authorization = `Bearer ${params.idToken}`;
    headers['X-Apex-Auth-Token'] = `Bearer ${params.idToken}`;
  }
  const res = await apiFetch(`/api/creator/creations?${qs.toString()}`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load published creations.');
  return Array.isArray(data.creations) ? (data.creations as PublishedCreationItem[]) : [];
}

export async function fetchPublishedCreationByIdApi(
  id: string,
  idToken?: string | null
): Promise<PublishedCreationItem> {
  const headers: Record<string, string> = {};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
    headers['X-Apex-Auth-Token'] = `Bearer ${idToken}`;
  }
  const res = await apiFetch(`/api/creator/creations/${encodeURIComponent(id)}`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Creation not found.');
  return data.creation as PublishedCreationItem;
}

export interface StudioModerationError extends Error {
  moderationBlocked?: boolean;
  studioBanned?: boolean;
  strikesCount?: number;
  maxStrikes?: number;
}

export async function publishCreationApi(params: {
  idToken: string;
  channelId: string;
  kind: StudioCreationKind;
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  mediaSizeBytes?: number | null;
  thumbnailUrl?: string | null;
  htmlGameCode?: string | null;
  promptText?: string | null;
  madeOutsideApex?: boolean;
  endScreen?: CreationEndScreen | null;
  isDraft?: boolean;
}): Promise<PublishedCreationItem> {
  const res = await apiFetch('/api/creator/creations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error || 'Could not publish creation.') as StudioModerationError;
    if (data?.moderationBlocked) err.moderationBlocked = true;
    if (data?.studioBanned) err.studioBanned = true;
    if (typeof data?.strikesCount === 'number') err.strikesCount = data.strikesCount;
    if (typeof data?.maxStrikes === 'number') err.maxStrikes = data.maxStrikes;
    throw err;
  }
  return data.creation as PublishedCreationItem;
}

export interface StudioModerationStatus {
  strikesCount: number;
  maxStrikes: number;
  remainingBeforeBan: number;
  isBanned: boolean;
  bannedAt: string | null;
  banReason: string | null;
  recentStrikes: Array<{
    id: string;
    category: string;
    reason: string;
    source: string;
    createdAt: string;
  }>;
}

export async function fetchStudioModerationStatusApi(
  idToken: string
): Promise<StudioModerationStatus> {
  const res = await apiFetch('/api/creator/moderation/status', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load Studio safety status.');
  const raw = (data?.status || data) as Partial<StudioModerationStatus>;
  return {
    strikesCount: Number(raw.strikesCount ?? 0),
    maxStrikes: Number(raw.maxStrikes ?? 8),
    remainingBeforeBan: Number(raw.remainingBeforeBan ?? 8),
    isBanned: Boolean(raw.isBanned),
    bannedAt: raw.bannedAt ?? null,
    banReason: raw.banReason ?? null,
    recentStrikes: Array.isArray(raw.recentStrikes) ? raw.recentStrikes : [],
  };
}

export async function flagPublishedCreationApi(params: {
  idToken: string;
  creationId: string;
  category: 'nudity' | 'explicit' | 'violence' | 'hate' | 'illegal' | 'harassment' | 'spam';
  reason?: string;
}): Promise<{
  alreadyFlagged: boolean;
  flagsCount: number;
  removed: boolean;
  uploaderStrikesCount: number;
  uploaderBanned: boolean;
  maxStrikes: number;
}> {
  const res = await apiFetch(
    `/api/creator/creations/${encodeURIComponent(params.creationId)}/flag`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({
        category: params.category,
        reason: params.reason,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not submit safety flag.');
  return {
    alreadyFlagged: Boolean(data.alreadyFlagged),
    flagsCount: Number(data.flagsCount || 0),
    removed: Boolean(data.removed),
    uploaderStrikesCount: Number(data.uploaderStrikesCount || 0),
    uploaderBanned: Boolean(data.uploaderBanned),
    maxStrikes: Number(data.maxStrikes || 8),
  };
}

export async function toggleLikeCreationApi(
  idToken: string,
  creationId: string
): Promise<{ liked: boolean; likesCount: number }> {
  const res = await apiFetch(`/api/creator/creations/${encodeURIComponent(creationId)}/like`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: '{}',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update like.');
  return { liked: Boolean(data.liked), likesCount: Number(data.item?.likesCount ?? 0) };
}

export async function addCreationCommentApi(params: {
  idToken: string;
  displayName?: string;
  creationId: string;
  text: string;
}): Promise<{ comment: CreationCommentItem; comments: CreationCommentItem[] }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch(
    `/api/creator/creations/${encodeURIComponent(params.creationId)}/comments`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ text: params.text }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not post comment.');
  return {
    comment: data.comment as CreationCommentItem,
    comments: Array.isArray(data.comments) ? (data.comments as CreationCommentItem[]) : [],
  };
}

export async function updatePublishedCreationApi(params: {
  idToken: string;
  creationId: string;
  title?: string;
  description?: string;
  category?: string;
  tags?: string[];
  thumbnailUrl?: string | null;
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  mediaSizeBytes?: number | null;
  kind?: StudioCreationKind;
  endScreen?: CreationEndScreen | null;
  isDraft?: boolean;
}): Promise<PublishedCreationItem> {
  const res = await apiFetch(`/api/creator/creations/${encodeURIComponent(params.creationId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      title: params.title,
      description: params.description,
      category: params.category,
      tags: params.tags,
      thumbnailUrl: params.thumbnailUrl,
      mediaUrl: params.mediaUrl,
      mediaMimeType: params.mediaMimeType,
      mediaFileName: params.mediaFileName,
      mediaSizeBytes: params.mediaSizeBytes,
      kind: params.kind,
      endScreen: params.endScreen,
      isDraft: params.isDraft,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not save edits.');
  return data.creation as PublishedCreationItem;
}

export async function deletePublishedCreationApi(
  idToken: string,
  creationId: string
): Promise<void> {
  const res = await apiFetch(`/api/creator/creations/${encodeURIComponent(creationId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error || 'Could not delete creation.');
}

// =============================================================================
// Social Graph: Unique @Usernames, People Search, Friends & Trusted Friends,
// Direct Chats, Reactions, 24h Stories & Translation
// =============================================================================
export interface SocialProfilePayload {
  id: string;
  username: string | null;
  displayName: string;
  bio: string;
  statusNote: string;
  photoUrl: string | null;
  needsUsernameSetup: boolean;
  isOfficialFounder: boolean;
}

export interface SocialPersonEntry {
  uid: string;
  username: string | null;
  displayName: string;
  bio: string;
  statusNote: string;
  photoUrl: string | null;
  isOfficial: boolean;
  isOnline: boolean;
  friendshipStatus?: 'none' | 'pending_outgoing' | 'pending_incoming' | 'accepted';
  isTrustedFriend: boolean;
  theyTrustMe?: boolean;
  friendshipId?: string;
}

export interface SocialStoryItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  caption: string;
  mediaUrl: string | null;
  bgGradient: string;
  trustedOnly: boolean;
  viewsCount: number;
  expiresAt: string;
  createdAt: string;
}

export async function fetchSocialProfileApi(
  idToken: string,
  displayName?: string
): Promise<SocialProfilePayload> {
  const headers: Record<string, string> = { Authorization: `Bearer ${idToken}` };
  if (displayName) headers['X-Apex-Display-Name'] = displayName;
  const res = await apiFetch('/api/social/profile', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load social profile.');
  return data.profile as SocialProfilePayload;
}

export async function checkUsernameAvailabilityApi(
  username: string,
  idToken?: string | null
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const headers: Record<string, string> = {};
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  const res = await apiFetch(
    `/api/social/username/check?username=${encodeURIComponent(username)}`,
    { headers }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to check username.');
  return {
    available: Boolean(data.available),
    normalized: String(data.normalized || ''),
    reason: typeof data.reason === 'string' ? data.reason : undefined,
  };
}

export async function updateSocialProfileApi(params: {
  idToken: string;
  username?: string;
  displayName?: string;
  bio?: string;
  statusNote?: string;
}): Promise<SocialProfilePayload> {
  const res = await apiFetch('/api/social/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      username: params.username,
      displayName: params.displayName,
      bio: params.bio,
      statusNote: params.statusNote,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not save profile.');
  return data.profile as SocialProfilePayload;
}

export async function searchPeopleApi(
  idToken: string,
  query: string
): Promise<SocialPersonEntry[]> {
  const res = await apiFetch(`/api/social/search?q=${encodeURIComponent(query)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to search users.');
  return Array.isArray(data.people) ? (data.people as SocialPersonEntry[]) : [];
}

export async function fetchFriendsApi(idToken: string): Promise<{
  friends: SocialPersonEntry[];
  trustedFriends: SocialPersonEntry[];
  incomingRequests: SocialPersonEntry[];
  outgoingRequests: SocialPersonEntry[];
}> {
  const res = await apiFetch('/api/social/friends', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load friends.');
  return {
    friends: Array.isArray(data.friends) ? (data.friends as SocialPersonEntry[]) : [],
    trustedFriends: Array.isArray(data.trustedFriends) ? (data.trustedFriends as SocialPersonEntry[]) : [],
    incomingRequests: Array.isArray(data.incomingRequests) ? (data.incomingRequests as SocialPersonEntry[]) : [],
    outgoingRequests: Array.isArray(data.outgoingRequests) ? (data.outgoingRequests as SocialPersonEntry[]) : [],
  };
}

export async function sendFriendRequestApi(
  idToken: string,
  targetUid: string
): Promise<{ status: string }> {
  const res = await apiFetch('/api/social/friends/request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ targetUid }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not send friend request.');
  return { status: String(data.status || 'pending_outgoing') };
}

export async function respondFriendRequestApi(
  idToken: string,
  requesterUid: string,
  action: 'accept' | 'decline'
): Promise<{ status: string }> {
  const res = await apiFetch('/api/social/friends/respond', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ requesterUid, action }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update friend request.');
  return { status: String(data.status || action) };
}

export async function toggleTrustedFriendApi(
  idToken: string,
  targetUid: string
): Promise<{ isTrustedFriend: boolean }> {
  const res = await apiFetch('/api/social/friends/trusted', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ targetUid }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update Trusted Friend status.');
  return { isTrustedFriend: Boolean(data.isTrustedFriend) };
}

export async function removeFriendshipApi(idToken: string, targetUid: string): Promise<void> {
  const res = await apiFetch(`/api/social/friends/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || 'Could not remove friend.');
  }
}

export async function openDirectMessageApi(params: {
  idToken: string;
  displayName?: string;
  targetUid: string;
}): Promise<{ server: ChatServerSummary }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.idToken}`,
  };
  if (params.displayName) headers['X-Apex-Display-Name'] = params.displayName;
  const res = await apiFetch('/api/social/dm/open', {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetUid: params.targetUid }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not open direct chat.');
  return { server: data.server as ChatServerSummary };
}

export async function reactToServerMessageApi(params: {
  idToken: string;
  serverId: string;
  messageId: string;
  emoji: string;
}): Promise<{ reactions: Record<string, string[]> }> {
  const res = await apiFetch(
    `/api/servers/${encodeURIComponent(params.serverId)}/messages/${encodeURIComponent(params.messageId)}/react`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({ emoji: params.emoji }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not react to message.');
  return { reactions: (data.reactions || {}) as Record<string, string[]> };
}

export async function fetchSocialStoriesApi(idToken: string): Promise<SocialStoryItem[]> {
  const res = await apiFetch('/api/social/stories', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Unable to load stories.');
  return Array.isArray(data.stories) ? (data.stories as SocialStoryItem[]) : [];
}

export async function createSocialStoryApi(params: {
  idToken: string;
  caption?: string;
  mediaUrl?: string | null;
  bgGradient?: string;
  trustedOnly?: boolean;
}): Promise<SocialStoryItem> {
  const res = await apiFetch('/api/social/stories', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      caption: params.caption,
      mediaUrl: params.mediaUrl ?? null,
      bgGradient: params.bgGradient,
      trustedOnly: Boolean(params.trustedOnly),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not post story.');
  return data.story as SocialStoryItem;
}

export async function translateMessageTextApi(params: {
  idToken: string;
  text: string;
  targetLanguage: string;
}): Promise<{ translatedText: string; targetLanguage: string }> {
  const res = await apiFetch('/api/social/translate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      text: params.text,
      targetLanguage: params.targetLanguage,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Translation failed.');
  return {
    translatedText: String(data.translatedText || params.text),
    targetLanguage: String(data.targetLanguage || params.targetLanguage),
  };
}

// ============================================================================
// Communications Suite APIs (Group Admin, Delete, Read Receipts, Calls, Privacy)
// ============================================================================
export interface CommsPreferences {
  whoCanMessage: 'everyone' | 'friends_only' | 'nobody';
  showOnlineStatus: boolean;
  showLastActive: boolean;
  notifyDms: boolean;
  notifyGroups: boolean;
  notifyCalls: boolean;
  notifyAiReplies: boolean;
  updatedAt?: number;
}

export interface CommsCallHistoryItem {
  id: string;
  serverId: string;
  serverName: string;
  isDirectMessage: boolean;
  callerUid: string;
  callerName: string;
  participantUids: string[];
  videoEnabled: boolean;
  status: 'ringing' | 'active' | 'completed' | 'missed' | 'declined';
  startedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  durationSec: number;
}

export async function deleteServerMessageApi(params: {
  idToken: string;
  serverId: string;
  messageId: string;
}): Promise<void> {
  const res = await apiFetch(
    `/api/servers/${encodeURIComponent(params.serverId)}/messages/${encodeURIComponent(params.messageId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${params.idToken}` },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not delete message.');
}

export async function markServerReadApi(params: {
  idToken: string;
  serverId: string;
}): Promise<Record<string, number>> {
  const res = await apiFetch(`/api/servers/${encodeURIComponent(params.serverId)}/read`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${params.idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  return (data?.readReceipts || {}) as Record<string, number>;
}

export async function updateServerDetailsApi(params: {
  idToken: string;
  serverId: string;
  name?: string;
  description?: string;
  iconEmoji?: string;
  avatarUrl?: string;
}): Promise<void> {
  const res = await apiFetch(`/api/servers/${encodeURIComponent(params.serverId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      name: params.name,
      description: params.description,
      iconEmoji: params.iconEmoji,
      ...(params.avatarUrl !== undefined ? { avatarUrl: params.avatarUrl } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not update group details.');
}

export async function toggleServerMuteApi(params: {
  idToken: string;
  serverId: string;
  muted: boolean;
}): Promise<{ muted: boolean; mutedServerIds: string[] }> {
  const res = await apiFetch(`/api/servers/${encodeURIComponent(params.serverId)}/mute`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({ muted: params.muted }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not update notification mute setting.');
  return {
    muted: Boolean(data.muted),
    mutedServerIds: Array.isArray(data.mutedServerIds) ? (data.mutedServerIds as string[]) : [],
  };
}

export async function addServerMemberApi(params: {
  idToken: string;
  serverId: string;
  targetUid: string;
}): Promise<void> {
  const res = await apiFetch(`/api/servers/${encodeURIComponent(params.serverId)}/members`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({ targetUid: params.targetUid }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not add member.');
}

export async function updateServerMemberRoleApi(params: {
  idToken: string;
  serverId: string;
  targetUid: string;
  role: 'admin' | 'member';
}): Promise<void> {
  const res = await apiFetch(
    `/api/servers/${encodeURIComponent(params.serverId)}/members/${encodeURIComponent(params.targetUid)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({ role: params.role }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not update member role.');
}

export async function removeOrLeaveServerMemberApi(params: {
  idToken: string;
  serverId: string;
  targetUid: string;
}): Promise<void> {
  const res = await apiFetch(
    `/api/servers/${encodeURIComponent(params.serverId)}/members/${encodeURIComponent(params.targetUid)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${params.idToken}` },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not update membership.');
}

export async function fetchCommsIceConfig(idToken: string): Promise<{
  iceServers: RTCIceServer[];
  turnConfigured: boolean;
  zeroCostMode: boolean;
  note: string;
  turnRequiredMessage: string;
}> {
  const res = await apiFetch('/api/comms/ice-config', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(data.iceServers)) {
    return {
      iceServers: [
        {
          urls: [
            'stun:stun.l.google.com:19302',
            'stun:stun1.l.google.com:19302',
            'stun:stun2.l.google.com:19302',
            'stun:stun3.l.google.com:19302',
          ],
        },
      ],
      turnConfigured: false,
      zeroCostMode: true,
      note: 'Zero-Cost Mode: using free public STUN servers only.',
      turnRequiredMessage:
        'Direct peer-to-peer call could not connect through your network firewall/NAT using free STUN servers. A TURN relay would be required — no paid service was activated.',
    };
  }
  return {
    iceServers: data.iceServers as RTCIceServer[],
    turnConfigured: Boolean(data.turnConfigured),
    zeroCostMode: data.zeroCostMode !== false && !data.turnConfigured,
    note: String(data.note || ''),
    turnRequiredMessage: String(
      data.turnRequiredMessage ||
        'Direct peer-to-peer call could not connect through your network firewall/NAT using free STUN servers.'
    ),
  };
}

export async function fetchCommsCallHistory(idToken: string): Promise<CommsCallHistoryItem[]> {
  const res = await apiFetch('/api/comms/calls', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return Array.isArray(data.calls) ? (data.calls as CommsCallHistoryItem[]) : [];
}

export async function fetchCommsPreferences(idToken: string): Promise<CommsPreferences> {
  const res = await apiFetch('/api/comms/preferences', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.preferences) {
    return {
      whoCanMessage: 'everyone',
      showOnlineStatus: true,
      showLastActive: true,
      notifyDms: true,
      notifyGroups: true,
      notifyCalls: true,
      notifyAiReplies: true,
    };
  }
  return data.preferences as CommsPreferences;
}

export async function saveCommsPreferences(
  idToken: string,
  patch: Partial<CommsPreferences>
): Promise<CommsPreferences> {
  const res = await apiFetch('/api/comms/preferences', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not save preferences.');
  return data.preferences as CommsPreferences;
}

export async function fetchBlockedUsersApi(idToken: string): Promise<string[]> {
  const res = await apiFetch('/api/comms/blocks', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.blockedUids) ? (data.blockedUids as string[]) : [];
}

export async function blockUserApi(idToken: string, targetUid: string): Promise<string[]> {
  const res = await apiFetch('/api/comms/blocks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ targetUid }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not block user.');
  return Array.isArray(data.blockedUids) ? (data.blockedUids as string[]) : [];
}

export async function unblockUserApi(idToken: string, targetUid: string): Promise<string[]> {
  const res = await apiFetch(`/api/comms/blocks/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not unblock user.');
  return Array.isArray(data.blockedUids) ? (data.blockedUids as string[]) : [];
}

export async function reportUserApi(params: {
  idToken: string;
  targetUid: string;
  serverId?: string;
  messageId?: string;
  category?: 'spam' | 'harassment' | 'impersonation' | 'inappropriate' | 'other';
  details: string;
}): Promise<string> {
  const res = await apiFetch('/api/comms/reports', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      targetUid: params.targetUid,
      serverId: params.serverId,
      messageId: params.messageId,
      category: params.category || 'other',
      details: params.details,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not submit report.');
  return String(data.reportId || '');
}

// ============================================================================
// Encrypted Per-User API Key Vault (remembers Gemini & OpenAI keys across logout/re-login)
// ============================================================================
export interface SavedUserApiKeysResponse {
  ok: boolean;
  openrouterKey: string | null;
  geminiKey: string | null;
  openaiKey: string | null;
  updatedAt: number | null;
}

export async function fetchUserSavedApiKeys(idToken: string): Promise<SavedUserApiKeysResponse> {
  const res = await apiFetch('/api/user/api-keys', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<SavedUserApiKeysResponse>;
  if (!res.ok) {
    return { ok: false, openrouterKey: null, geminiKey: null, openaiKey: null, updatedAt: null };
  }
  return {
    ok: true,
    openrouterKey:
      typeof data.openrouterKey === 'string' && data.openrouterKey.trim()
        ? data.openrouterKey.trim()
        : null,
    geminiKey: typeof data.geminiKey === 'string' && data.geminiKey.trim() ? data.geminiKey.trim() : null,
    openaiKey: typeof data.openaiKey === 'string' && data.openaiKey.trim() ? data.openaiKey.trim() : null,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
  };
}

export async function saveUserApiKeysApi(
  idToken: string,
  payload: { openrouterKey?: string | null; geminiKey?: string | null; openaiKey?: string | null }
): Promise<boolean> {
  const res = await apiFetch('/api/user/api-keys', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export async function deleteUserApiKeyApi(
  idToken: string,
  provider: 'openrouter' | 'gemini' | 'openai' | 'all'
): Promise<boolean> {
  const res = await apiFetch(`/api/user/api-keys/${encodeURIComponent(provider)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return res.ok;
}

// ============================================================================
// Lyria 3 Studio AI Song Generation (Full Songs + Vocals + Licensing)
// ============================================================================
export interface LyriaSongResult {
  title: string;
  genre: string;
  mood: string;
  bpm: number;
  instrumental: boolean;
  modelUsed: string;
  audioBase64: string;
  audioMimeType: string;
  lyrics: string;
  licenseType: 'commercial_sovereign_max' | 'personal_non_commercial';
  licenseLabel: string;
  licenseNotice: string;
  createdAt: string;
}

export async function requestLyriaSong(params: {
  prompt: string;
  title?: string;
  genre?: string;
  mood?: string;
  bpm?: number;
  instrumental?: boolean;
  customLyrics?: string;
  mode?: 'pro' | 'clip';
  imageBase64?: string;
  imageMimeType?: string;
  authToken?: string | null;
  userGeminiKey?: string | null;
}): Promise<LyriaSongResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
    headers['X-Apex-Auth-Token'] = `Bearer ${params.authToken}`;
  }
  const founderToken = getFounderCodeToken();
  if (founderToken) {
    headers['X-Apex-Founder-Token'] = founderToken;
  }
  if (params.userGeminiKey && params.userGeminiKey.trim().length >= 10) {
    headers['x-user-gemini-key'] = params.userGeminiKey.trim();
  }

  const res = await apiFetch('/api/ai/music/song', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      prompt: params.prompt,
      title: params.title,
      genre: params.genre,
      mood: params.mood,
      bpm: params.bpm,
      instrumental: Boolean(params.instrumental),
      customLyrics: params.customLyrics,
      mode: params.mode === 'clip' ? 'clip' : 'pro',
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<LyriaSongResult> & { error?: string };
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || `AI song generation failed (${res.status}).`);
  }
  return data as LyriaSongResult;
}

export async function generateNanoBanana3Visual(params: {
  prompt: string;
  mode: 'svg_layering' | 'transparent_png' | 'upscale';
  aspectRatio?: string;
  imageSize?: '1K' | '2K' | '4K';
  sourceImageBase64?: string;
  sourceImageMimeType?: string;
}): Promise<{
  ok: boolean;
  mode: string;
  modelUsed: string;
  svgMarkup?: string;
  imageDataUrl?: string;
  mimeType: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const userKey = getActivePersonalKey();
  if (userKey && userKey.trim().length >= 10) headers['x-user-gemini-key'] = userKey.trim();
  const res = await apiFetch('/api/ai/nano-banana-3', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Nano Banana 3 generation failed.');
  return data;
}

export async function runDecisionScoring(params: {
  input: string;
  questions: Record<string, unknown>;
}): Promise<{ ok: boolean; modelUsed: string; answers: Record<string, unknown> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const userKey = getActivePersonalKey();
  if (userKey && userKey.trim().length >= 10) headers['x-user-gemini-key'] = userKey.trim();
  const res = await apiFetch('/api/ai/decide', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Decisions API evaluation failed.');
  return data;
}

export async function embedTexts(texts: string[]): Promise<{ ok: boolean; modelUsed: string; embeddings: number[][] }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const userKey = getActivePersonalKey();
  if (userKey && userKey.trim().length >= 10) headers['x-user-gemini-key'] = userKey.trim();
  const res = await apiFetch('/api/ai/embed', {
    method: 'POST',
    headers,
    body: JSON.stringify({ texts }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Semantic embedding failed.');
  return data;
}

export async function createGenieWorldToken(): Promise<{
  ok: boolean;
  interactionId: string;
  authToken: string;
  modelUsed: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const userKey = getActivePersonalKey();
  if (userKey && userKey.trim().length >= 10) headers['x-user-gemini-key'] = userKey.trim();
  const res = await apiFetch('/api/ai/genie/token', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Genie 4 ephemeral token request failed.');
  return data;
}

export async function startDeepResearch(query: string): Promise<{
  ok: boolean;
  interactionId: string;
  status: string;
  agent: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const userKey = getActivePersonalKey();
  if (userKey && userKey.trim().length >= 10) headers['x-user-gemini-key'] = userKey.trim();
  const res = await apiFetch('/api/ai/deep-research', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to start Deep Research.');
  return data;
}

export async function getDeepResearchStatus(interactionId: string): Promise<{
  ok: boolean;
  interactionId: string;
  status: string;
  outputText: string;
  stepsSummary: Array<{ type: string; detail: string }>;
  error?: string;
}> {
  const headers: Record<string, string> = {};
  const userKey = getActivePersonalKey();
  if (userKey && userKey.trim().length >= 10) headers['x-user-gemini-key'] = userKey.trim();
  const res = await apiFetch(`/api/ai/deep-research/${encodeURIComponent(interactionId)}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to check Deep Research progress.');
  return data;
}

export interface LiveNewsArticle {
  id: string;
  title: string;
  url: string;
  publishedAt: string;
  source: string;
  topic: string;
}

export async function fetchLatestNews(params?: { topic?: string; q?: string }): Promise<{
  ok: boolean;
  source: string;
  fetchedAt: string;
  topic: string;
  articles: LiveNewsArticle[];
  error?: string;
}> {
  const qs = new URLSearchParams();
  if (params?.topic) qs.set('topic', params.topic);
  if (params?.q) qs.set('q', params.q);
  const res = await apiFetch(`/api/news/latest?${qs.toString()}`);
  const data = await res.json().catch(() => ({ ok: false, articles: [], error: 'News service unreachable.' }));
  if (!res.ok && !Array.isArray(data.articles)) {
    throw new Error(data.error || 'Unable to fetch live news.');
  }
  return data;
}

export async function promoteCreatorCreation(
  authToken: string,
  creationId: string,
  payload: {
    tier: 'boost_starter' | 'boost_pro' | 'boost_viral';
    billingChannel: 'web_upi' | 'google_play';
    paymentReference: string;
  }
): Promise<{
  ok: boolean;
  pendingVerification?: boolean;
  message?: string;
  promotion?: Record<string, unknown>;
  creation?: PublishedCreationItem;
  error?: string;
}> {
  const res = await apiFetch(`/api/creator/creations/${encodeURIComponent(creationId)}/promote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to promote video.');
  return data;
}

// ──────────────────────────────────────────────────────────────────────────
// ApexNova GamePilot — Client API Wrappers
// ──────────────────────────────────────────────────────────────────────────

export type GamePilotGameId =
  | 'chess'
  | 'lol'
  | 'dota2'
  | 'minecraft'
  | 'custom_permitted';

export type GamePilotModeId =
  | 'victory_coach'
  | 'live_assistant'
  | 'strategy_planner'
  | 'practice_training'
  | 'automation';

export type GamePilotIntegrationMethod =
  | 'official_api'
  | 'local_telemetry'
  | 'telemetry_webhook'
  | 'official_modding'
  | 'screen_capture';

export interface GamePilotCatalogEntry {
  id: GamePilotGameId;
  name: string;
  genre: string;
  tagline: string;
  integrations: Array<{
    method: GamePilotIntegrationMethod;
    label: string;
    detail: string;
    isOfficial: boolean;
  }>;
  capabilities: string[];
  supportsAutomation: boolean;
  automationScopeNote: string;
  sampleTelemetryHint: string;
}

export interface GamePilotModeDef {
  id: GamePilotModeId;
  code: string;
  name: string;
  summary: string;
}

export interface GamePilotAccessInfo {
  entitled: boolean;
  tier: string;
  source: string;
  reason: string;
  expiresAt: string | null;
}

export interface GamePilotNormalizedTelemetry {
  gameId: GamePilotGameId;
  receivedAt: number;
  sourceLabel: string;
  summaryLines: string[];
  metrics: Record<string, string | number | boolean>;
  chessEval?: {
    fen: string;
    sideToMove: 'White' | 'Black';
    materialBalancePawns: number;
    lichessDepth?: number;
    lichessBestMove?: string;
    lichessScoreCp?: number;
    lichessMate?: number;
    lichessSource: 'lichess_cloud_eval' | 'local_parser';
  };
}

export interface GamePilotPracticeEntry {
  id: string;
  gameId: GamePilotGameId;
  drillTopic: string;
  score: number;
  strengths: string;
  focusNext: string;
  createdAt: number;
}

export interface GamePilotAutomationPlan {
  id: string;
  gameId: GamePilotGameId;
  title: string;
  steps: Array<{ index: number; action: string; safetyCheck: string; approved: boolean }>;
  status: 'awaiting_approval' | 'approved' | 'emergency_stopped';
  createdAt: number;
  updatedAt: number;
}

export interface GamePilotSessionRecord {
  uid: string;
  connected: boolean;
  gameId: GamePilotGameId;
  integrationMethod: GamePilotIntegrationMethod;
  mode: GamePilotModeId;
  telemetryToken: string;
  connectedAt: number | null;
  lastTelemetry: GamePilotNormalizedTelemetry | null;
  practiceHistory: GamePilotPracticeEntry[];
  automationPlan: GamePilotAutomationPlan | null;
  recentAdvice: Array<{
    id: string;
    mode: GamePilotModeId;
    gameId: GamePilotGameId;
    prompt: string;
    response: string;
    modelUsed: string;
    createdAt: number;
  }>;
}

function buildGamePilotHeaders(authToken?: string | null, json = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  return headers;
}

export async function fetchGamePilotCatalog(authToken?: string | null): Promise<{
  ok: boolean;
  tagline: string;
  catalog: GamePilotCatalogEntry[];
  modes: GamePilotModeDef[];
  access: GamePilotAccessInfo;
}> {
  const res = await apiFetch('/api/gamepilot/catalog', {
    method: 'GET',
    headers: buildGamePilotHeaders(authToken, false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to load GamePilot catalog.');
  return data;
}

export async function fetchGamePilotSession(authToken: string): Promise<{
  ok: boolean;
  session: GamePilotSessionRecord;
  access: GamePilotAccessInfo;
}> {
  const res = await apiFetch('/api/gamepilot/session', {
    method: 'GET',
    headers: buildGamePilotHeaders(authToken, false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to load GamePilot session.');
  return data;
}

export async function connectGamePilot(
  authToken: string,
  params: {
    gameId: GamePilotGameId;
    integrationMethod?: GamePilotIntegrationMethod;
    mode?: GamePilotModeId;
  }
): Promise<{ ok: boolean; session: GamePilotSessionRecord }> {
  const res = await apiFetch('/api/gamepilot/connect', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to connect game.');
  return data;
}

export async function disconnectGamePilot(
  authToken: string
): Promise<{ ok: boolean; session: GamePilotSessionRecord }> {
  const res = await apiFetch('/api/gamepilot/disconnect', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to disconnect game.');
  return data;
}

export async function pushGamePilotTelemetry(
  authToken: string,
  params: {
    gameId: GamePilotGameId;
    payload: Record<string, unknown>;
    sourceLabel?: string;
  }
): Promise<{ ok: boolean; telemetry: GamePilotNormalizedTelemetry }> {
  const res = await apiFetch('/api/gamepilot/telemetry', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Telemetry ingestion failed.');
  return data;
}

export async function analyzeWithGamePilot(
  authToken: string,
  params: {
    gameId: GamePilotGameId;
    mode: GamePilotModeId;
    prompt: string;
    screenshotBase64?: string;
    screenshotMime?: string;
  }
): Promise<{
  ok: boolean;
  advice: string;
  modelUsed: string;
  fairPlayChecked: boolean;
  telemetryUsed: GamePilotNormalizedTelemetry | null;
  session: GamePilotSessionRecord;
}> {
  const res = await apiFetch('/api/gamepilot/analyze', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'GamePilot analysis failed.');
  return data;
}

export async function recordGamePilotPractice(
  authToken: string,
  params: {
    gameId: GamePilotGameId;
    drillTopic: string;
    score: number;
    strengths?: string;
    focusNext?: string;
  }
): Promise<{
  ok: boolean;
  entry: GamePilotPracticeEntry;
  practiceHistory: GamePilotPracticeEntry[];
}> {
  const res = await apiFetch('/api/gamepilot/practice/session', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to save practice drill.');
  return data;
}

export async function createGamePilotAutomationPlan(
  authToken: string,
  params: {
    gameId: GamePilotGameId;
    goal: string;
  }
): Promise<{ ok: boolean; plan: GamePilotAutomationPlan }> {
  const res = await apiFetch('/api/gamepilot/automation/plan', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to create automation plan.');
  return data;
}

export async function actOnGamePilotAutomationPlan(
  authToken: string,
  params: {
    action: 'approve_step' | 'approve_all' | 'emergency_stop';
    stepIndex?: number;
  }
): Promise<{ ok: boolean; plan: GamePilotAutomationPlan | null }> {
  const res = await apiFetch('/api/gamepilot/automation/action', {
    method: 'POST',
    headers: buildGamePilotHeaders(authToken, true),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Unable to update automation step.');
  return data;
}



