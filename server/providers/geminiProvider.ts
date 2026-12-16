import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type, type Content, type Part } from '@google/genai';
import {
  LENGTH_PROMPTS,
  MODE_MAP,
  PERSONALITY_PROMPTS,
  RESPONSE_STYLE_PROMPTS,
  type AIModeId,
  type CreativeBrainstormIdea,
  type EnergyLevel,
  type LearningCheckResult,
  type LearningLesson,
  type LearningLevel,
  type ModelDefinition,
  type PlannerProposal,
  type PlannerTask,
  type PromptAssistAction,
  type PromptAssistResult,
  type ProviderStatus,
  type ResearchReport,
  type SourceCitation,
  type StudioAIResponse,
  type StudioAction,
  type StudioFile,
  type VoiceName,
  type VoiceStyleId,
} from '../../src/types/apex.ts';
import type { AIProviderAdapter, StreamCallbacks, StreamChatParams } from './types.ts';
import {
  buildRepairBriefFromReport,
  verifyStudioProject,
} from '../services/buildVerifier.ts';
import {
  analyzeQueryIntelligence,
  compactConversationHistory,
  detect3DWebsiteIntent,
} from './queryIntelligence.ts';

const WEBILD_3D_WEBSITE_PROMPT = `APEXNOVA 3D WEBFORGE ARCHITECT (WEBILD-GRADE FULL-BLEED INTERACTIVE 3D WEBSITES):
When building a 3D website, interactive 3D landing page, 3D product showcase, or 3D portfolio tunnel:
1. REAL THREE.JS ES MODULE ARCHITECTURE & FULL-BLEED 100VH STAGE:
   - Include a valid <script type="importmap"> mapping "three": "https://esm.sh/three@0.170.0" and "three/addons/": "https://esm.sh/three@0.170.0/examples/jsm/", and load the 3D scene via <script type="module">.
   - Make the Hero section a FULL-BLEED 100vw × 100vh edge-to-edge interactive 3D stage (NEVER trap the 3D canvas inside a small boxed card or push it below a wall of 2D text!).
   - Initialize THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }), ACESFilmicToneMapping, SRGBColorSpace, and populate scene.environment with PMREMGenerator + RoomEnvironment so metallic, glass, and lacquer surfaces look museum-grade.
2. COMPOSITE MULTI-PART 3D HERO SUBJECT (ZERO SINGLE PRIMITIVES OR RANDOM SHAPES):
   - Sculpt the exact requested hero product/character/mascot/object as a recognizable THREE.Group of 8–16 distinct beveled/sculpted sub-parts (ExtrudeGeometry, LatheGeometry, TubeGeometry, TorusGeometry, InstancedMesh orbiting accents) with contrasting PBR roughness/metalness/clearcoat values and crisp procedural CanvasTexture labels or details.
   - NEVER use placeholder cubes, spheres, or abstract random shapes when the user asks for a specific product, logo, or character. NEVER reference external .glb/.hdr/.jpg/.png URLs that could 404 — generate all geometry and textures procedurally!
3. MONUMENTAL EDITORIAL COMPOSITION + SCROLL-DRIVEN 3D CHOREOGRAPHY (WEBILD STYLE):
   - Layer bold, crisp oversized display typography behind the transparent WebGL 3D canvas (e.g. hero product name in clamp(4.5rem, 15vw, 13rem)) so the interactive 3D subject floats dramatically in front of the headline.
   - Bind subtle scroll-driven 3D camera motion and/or pointer parallax plus OrbitControls (enableDamping: true, enableZoom: false so vertical page scrolling stays buttery-smooth).
   - Include a sleek interactive variant/color/flavor/finish switcher dock at the bottom (opaque dark pill/panel, no backdrop-blur over WebGL) that smoothly transitions BOTH the 3D materials/CanvasTexture label AND the studio backdrop palette in real time, plus editorial feature/spec sections below the 100vh hero.`;

const cachedClientsByKey = new Map<string, GoogleGenAI>();
const cachedBetaClientsByKey = new Map<string, GoogleGenAI>();
// Circuit breaker: skip waiting on gemini-4-hydrogen when temporarily unavailable or daily quota exhausted
let hydrogenCooldownUntil = 0;
let hydrogenDailyQuotaExhausted = false;
// Per-hashed-key cooldown when a personal free-tier key cannot access paid-only gemini-4-neon
const personalNeonCooldownUntil = new Map<string, number>();

function hashKeyForCooldown(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
}

// Pre-warmed upstream connection state for ApexNova Turbo (keeps DNS + TCP + TLS 1.3 + edge auth hot)
const WARMUP_TTL_MS = 45_000;
let lastUpstreamActivityAt = 0;
let inFlightWarmup: Promise<{ warm: boolean; cached: boolean; latencyMs: number }> | null = null;

// Aggregate non-PII runtime performance metrics (zero prompt/message text stored)
const MAX_SERVER_PERF_SAMPLES = 50;
const serverMetrics = {
  totalStreams: 0,
  failedStreams: 0,
  cancelledStreams: 0,
  activeStreams: 0,
  turboWarmHits: 0,
  turboWarmMisses: 0,
  ttftSamples: [] as number[],
  totalSamples: [] as number[],
  lastUpstreamError: null as string | null,
  recentUpstreamErrors: [] as string[],
};

function logSanitizedUpstreamError(context: string, err: unknown) {
  const raw = err instanceof Error ? err.message : String(err);
  const safe = raw
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
    .replace(/AQ\.[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
    .replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[REDACTED]')
    .slice(0, 320);
  const entry = `${context}: ${safe}`;
  serverMetrics.lastUpstreamError = entry;
  serverMetrics.recentUpstreamErrors.push(entry);
  if (serverMetrics.recentUpstreamErrors.length > 6) {
    serverMetrics.recentUpstreamErrors.shift();
  }
  console.error(`[APEXNOVA_GEMINI_ERR:${context}]`, safe);
}

function isDailyQuotaError(raw: string): boolean {
  const lower = raw.toLowerCase();
  const isQuota =
    lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota');
  if (!isQuota) return false;
  // Explicitly distinguish per-day exhaustion from per-minute (RPM) bursts
  if (lower.includes('per minute') || lower.includes('requests per minute')) return false;
  return (
    lower.includes('per day') ||
    lower.includes('requests per day') ||
    /retry in \d+h/i.test(raw)
  );
}

function parseRetryAfterMs(raw: string): number | null {
  const match = raw.match(/retry in\s+(\d+(?:\.\d+)?)s\b/i);
  if (!match) return null;
  const sec = Number(match[1]);
  if (!Number.isFinite(sec) || sec <= 0 || sec > 12) return null;
  return Math.min(6500, Math.max(900, Math.ceil(sec * 1000)));
}

function isAuthError(raw: string): boolean {
  return /(permission_denied|403|api_key_invalid|unauthenticated)/i.test(raw);
}

function isTransientRetryableError(raw: string): boolean {
  if (isAuthError(raw) || isDailyQuotaError(raw)) return false;
  return /(503|unavailable|high demand|overloaded|service unavailable|deadline_exceeded|504|502|500|\binternal\b|429|resource_exhausted|econnreset|etimedout|fetch failed|socket hang up|network)/i.test(
    raw
  );
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function adaptRequestForTargetModel(
  req: Record<string, unknown>,
  targetModel: string
): Record<string, unknown> {
  const nextReq: Record<string, unknown> = { ...req, model: targetModel };
  if (req.config && typeof req.config === 'object') {
    const nextConfig: Record<string, unknown> = { ...(req.config as Record<string, unknown>) };
    const isG4 = targetModel.startsWith('gemini-4-');
    if (isG4) {
      delete nextConfig.temperature;
      delete nextConfig.topP;
      delete nextConfig.topK;
      delete nextConfig.candidateCount;
      if (nextConfig.thinkingConfig && typeof nextConfig.thinkingConfig === 'object') {
        const tc = { ...(nextConfig.thinkingConfig as Record<string, unknown>) };
        delete tc.thinkingBudget;
        if (tc.thinkingLevel === ThinkingLevel.MINIMAL || tc.thinkingLevel === 'MINIMAL') {
          tc.thinkingLevel = ThinkingLevel.LOW;
        }
        nextConfig.thinkingConfig = tc;
      }
    } else if (targetModel === 'gemini-3.1-flash-lite') {
      if (nextConfig.thinkingConfig && typeof nextConfig.thinkingConfig === 'object') {
        const tc = { ...(nextConfig.thinkingConfig as Record<string, unknown>) };
        if (tc.thinkingLevel === ThinkingLevel.XHIGH || tc.thinkingLevel === 'XHIGH') {
          tc.thinkingLevel = ThinkingLevel.HIGH;
        }
        nextConfig.thinkingConfig = tc;
      }
    }
    nextReq.config = nextConfig;
  }
  return nextReq;
}

function getResilientCallTimeoutMs(req: Record<string, unknown>, activeModel: string): number {
  const cfg = (req.config && typeof req.config === 'object' ? req.config : {}) as Record<string, unknown>;
  const hasTools = Array.isArray(cfg.tools) && cfg.tools.length > 0;
  const tc = (cfg.thinkingConfig && typeof cfg.thinkingConfig === 'object'
    ? cfg.thinkingConfig
    : {}) as Record<string, unknown>;
  const level = String(tc.thinkingLevel ?? '').toUpperCase();
  if (level === 'HIGH' || level === 'XHIGH') return 42_000;
  if (hasTools) return 18_000;
  if (activeModel === 'gemini-3.1-flash-lite') return 14_000;
  if (cfg.responseSchema) return 20_000;
  return 16_000;
}

function wrapClientWithResilience(client: GoogleGenAI): GoogleGenAI {
  const modelsObj = client.models as unknown as {
    generateContent: (req: Record<string, unknown>) => Promise<unknown>;
  };
  const origGenerateContent = modelsObj.generateContent.bind(modelsObj);

  modelsObj.generateContent = async (req: Record<string, unknown>) => {
    const requestedModel = typeof req?.model === 'string' ? req.model : 'gemini-4-hydrogen';
    const isCoreTextModel =
      requestedModel === 'gemini-4-hydrogen' || requestedModel === 'gemini-3.1-flash-lite';
    const cfg = (req.config && typeof req.config === 'object' ? req.config : {}) as Record<string, unknown>;
    const hasTools = Array.isArray(cfg.tools) && cfg.tools.length > 0;
    // 4 spaced attempts with per-call timeout & instant cross-engine failover
    const maxAttempts = isCoreTextModel ? 4 : 3;
    const backoffBaseMs = [0, 120, 450, 950];

    let activeModel =
      requestedModel === 'gemini-4-hydrogen' && Date.now() < hydrogenCooldownUntil
        ? 'gemini-3.1-flash-lite'
        : requestedModel;

    let lastErr: unknown = null;
    let nextWaitMs: number | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) {
        const jitter = Math.floor(Math.random() * 140);
        const baseDelay =
          nextWaitMs ?? (backoffBaseMs[Math.min(attempt, backoffBaseMs.length - 1)] ?? 900);
        nextWaitMs = null;
        await sleepWithAbort(baseDelay + jitter);
      }

      // Always adapt request so gemini-4-* never receives forbidden params and flash-lite never receives XHIGH
      const callReq = adaptRequestForTargetModel(req, activeModel);
      const timeoutMs = getResilientCallTimeoutMs(callReq, activeModel);

      try {
        const res = await raceWithTimeout(
          origGenerateContent(callReq),
          timeoutMs,
          'CALL_TIMEOUT'
        );
        lastUpstreamActivityAt = Date.now();
        if (activeModel === 'gemini-4-hydrogen') {
          hydrogenDailyQuotaExhausted = false;
        }
        return res;
      } catch (err) {
        lastErr = err;
        const raw = err instanceof Error ? err.message : String(err);
        logSanitizedUpstreamError(`${activeModel}#${attempt + 1}`, err);

        if (isAuthError(raw)) {
          throw err;
        }

        const isTimeout = raw === 'CALL_TIMEOUT';
        const isRetryable = isTimeout || isTransientRetryableError(raw);

        if (activeModel === 'gemini-4-hydrogen') {
          if (isDailyQuotaError(raw)) {
            hydrogenDailyQuotaExhausted = true;
            hydrogenCooldownUntil = Date.now() + 60_000;
            activeModel = 'gemini-3.1-flash-lite';
            nextWaitMs = 0;
            continue;
          }
          if (isRetryable || /(404|not_found)/i.test(raw)) {
            if (!hasTools && !isTimeout) {
              hydrogenCooldownUntil = Date.now() + 10_000;
            }
            activeModel = 'gemini-3.1-flash-lite';
            nextWaitMs = 0;
            continue;
          }
          throw err;
        }

        if (activeModel === 'gemini-3.1-flash-lite') {
          if (isRetryable || /(404|not_found)/i.test(raw)) {
            if (Date.now() >= hydrogenCooldownUntil && !hydrogenDailyQuotaExhausted && attempt % 2 === 0) {
              activeModel = 'gemini-4-hydrogen';
              nextWaitMs = attempt === 0 ? 0 : 750;
              continue;
            }
            // Retry free-tier gemini-3.1-flash-lite with spaced backoff instead of paid-only gemini-4-neon
            activeModel = 'gemini-3.1-flash-lite';
            nextWaitMs = attempt === 0 ? 450 : 1200;
            continue;
          }
          throw err;
        }

        if (activeModel === 'gemini-4-neon') {
          if (isRetryable && attempt < maxAttempts - 1) {
            activeModel = 'gemini-3.1-flash-lite';
            nextWaitMs = 350;
            continue;
          }
          throw err;
        }

        if (isRetryable && attempt < maxAttempts - 1) {
          nextWaitMs = isTimeout ? 200 : parseRetryAfterMs(raw);
          continue;
        }
        throw err;
      }
    }

    throw lastErr ?? new Error('APEXNOVA engine request failed after automatic retries.');
  };

  return client;
}

function pushBoundedMetric(arr: number[], value: number) {
  if (!Number.isFinite(value) || value < 0) return;
  arr.push(Math.round(value));
  if (arr.length > MAX_SERVER_PERF_SAMPLES) {
    arr.shift();
  }
}

function calcMedian(arr: number[]): number | null {
  if (arr.length === 0) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

export function getServerPerfMetrics() {
  const mem = process.memoryUsage();
  const isTurboWarm =
    cachedClientsByKey.size > 0 &&
    lastUpstreamActivityAt > 0 &&
    Date.now() - lastUpstreamActivityAt < WARMUP_TTL_MS;
  return {
    uptimeSec: Math.round(process.uptime()),
    totalStreams: serverMetrics.totalStreams,
    failedStreams: serverMetrics.failedStreams,
    cancelledStreams: serverMetrics.cancelledStreams,
    activeStreams: serverMetrics.activeStreams,
    medianTtftMs: calcMedian(serverMetrics.ttftSamples),
    medianTotalMs: calcMedian(serverMetrics.totalSamples),
    turboWarmHits: serverMetrics.turboWarmHits,
    turboWarmMisses: serverMetrics.turboWarmMisses,
    isTurboWarm,
    rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    lastUpstreamError: serverMetrics.lastUpstreamError,
    recentUpstreamErrors: [...serverMetrics.recentUpstreamErrors],
  };
}

// Bounded LRU cache for base system instructions so Turbo prompts skip repeated string assembly
const SYSTEM_PROMPT_CACHE = new Map<string, string>();
const MAX_SYSTEM_PROMPT_CACHE = 128;

function getCachedBaseInstruction(key: string, builder: () => string): string {
  const existing = SYSTEM_PROMPT_CACHE.get(key);
  if (existing !== undefined) {
    return existing;
  }
  const built = builder();
  if (SYSTEM_PROMPT_CACHE.size >= MAX_SYSTEM_PROMPT_CACHE) {
    const oldestKey = SYSTEM_PROMPT_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      SYSTEM_PROMPT_CACHE.delete(oldestKey);
    }
  }
  SYSTEM_PROMPT_CACHE.set(key, built);
  return built;
}

async function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> {
  // Prevent late unhandled rejections if the timeout settles before the underlying SDK promise rejects
  promise.catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function shouldAutoTriggerSearch(message: string): boolean {
  const lower = message.toLowerCase();
  return /\b(today|tonight|yesterday|latest news|breaking news|news about|right now|live score|live scores|weather in|weather forecast|stock price|share price|crypto price|bitcoin price|btc price|eth price|exchange rate|who won|standings|who is the current (president|ceo|pm|prime minister|leader|chancellor)|latest version of|released in 202[567]|2026|2027|search the web|look up online|find online|verify online|fact[- ]check)\b/i.test(
    lower
  );
}

function isComplexAccuracyQuery(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.length > 240) return true;
  return (
    /\b(prove|proof|derive|calculate|compute|solve|equation|integral|derivative|probability|statistics|algorithm|big-o|complexity|debug|fix this bug|error|stack trace|compare|trade-?offs?|architecture|optimize|refactor|sql query|regex|physics|chemistry|quantum|medical|legal|financial|tax|compound interest|step by step|verify|accurate|exact|average speed|percentage|ratio|convert|distance|velocity|acceleration|matrix|eigen|prime|factorial|fibonacci|recursion|typescript|javascript)\b/i.test(
      trimmed
    ) || /[=+\-*/^]{2,}|\d+\s*[*\/^%]\s*\d+/.test(trimmed)
  );
}

function shouldIncludeWidgetSchemas(mode: AIModeId, message: string): boolean {
  if (mode === 'data' || mode === 'research') return true;
  return /\b(calculat|budget|roi|loan|mortgage|compare|comparison|vs\b|versus|checklist|roadmap|steps|plan|metrics|kpi|table|pricing|cost|savings|profit)\b/i.test(
    message
  );
}

function shouldSuggestInlineWebImages(mode: AIModeId, message: string): boolean {
  if (mode === 'coding' || mode === 'data') return false;
  return /\b(diet|meal|dinner|lunch|breakfast|snack|recipe|food|dish|cuisine|nutrition|weight|healthy|pulao|paratha|curry|salad|smoothie|travel|trip|itinerary|places to visit|city|country|landmark|monument|mountain|beach|animal|bird|species|dog|cat|wildlife|plant|flower|tree|planet|space|galaxy|nebula|car|bike|aircraft|architecture|building|museum|workout|exercise|yoga|history|empire|civilization|painting|art|instrument|show me|pictures?|photos?|images?)\b/i.test(
    message
  );
}

function resolveServerGeminiKey(preferGuestKey = false): string {
  const founderKey = process.env.GEMINI_API_KEY?.trim() || '';
  const guestKey = process.env.GUEST_GEMINI_API_KEY?.trim() || '';
  // Strict key isolation: Guest Mode must NEVER fall back to the owner's private GEMINI_API_KEY.
  return preferGuestKey ? guestKey : founderKey;
}

export function createGeminiClient(options?: {
  preferGuestKey?: boolean;
  apiKeyOverride?: string;
  apiVersion?: 'v1' | 'v1beta';
}): GoogleGenAI {
  const override = typeof options?.apiKeyOverride === 'string' ? options.apiKeyOverride.trim() : '';
  const requestedApiVersion =
    options?.apiVersion || (override || options?.preferGuestKey ? 'v1beta' : undefined);
  if (override) {
    // Ephemeral per-request client for user-provided key — never cached in global server map
    return wrapClientWithResilience(
      new GoogleGenAI({
        apiKey: override,
        ...(requestedApiVersion ? { apiVersion: requestedApiVersion } : {}),
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    );
  }
  const apiKey = resolveServerGeminiKey(Boolean(options?.preferGuestKey));
  if (!apiKey) {
    throw new Error(
      options?.preferGuestKey
        ? 'Gemini Guest Mode is not configured right now. Add your own Gemini API key (BYOK) or switch providers.'
        : 'Owner Gemini API key is not configured on the server.'
    );
  }
  const cacheKey = `${apiKey}::${requestedApiVersion || 'default'}`;
  const existing = cachedClientsByKey.get(cacheKey);
  if (existing) {
    return existing;
  }
  hydrogenCooldownUntil = 0;
  hydrogenDailyQuotaExhausted = false;
  lastUpstreamActivityAt = 0;
  const client = wrapClientWithResilience(
    new GoogleGenAI({
      apiKey,
      ...(requestedApiVersion ? { apiVersion: requestedApiVersion } : {}),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  );
  cachedClientsByKey.set(cacheKey, client);
  return client;
}

/**
 * Pre-warms the singleton Gemini SDK client and upstream HTTPS/TLS keep-alive socket
 * for ApexNova Turbo using a zero-token model metadata lookup.
 */
export async function warmUpTurboConnection(): Promise<{
  warm: boolean;
  cached: boolean;
  latencyMs: number;
}> {
  const apiKey = resolveServerGeminiKey(false);
  if (!apiKey) {
    return { warm: false, cached: false, latencyMs: 0 };
  }
  if (cachedClientsByKey.has(apiKey) && Date.now() - lastUpstreamActivityAt < WARMUP_TTL_MS) {
    serverMetrics.turboWarmHits += 1;
    return { warm: true, cached: true, latencyMs: 0 };
  }
  serverMetrics.turboWarmMisses += 1;
  if (inFlightWarmup) {
    return inFlightWarmup;
  }

  const started = Date.now();
  inFlightWarmup = (async () => {
    try {
      const ai = createGeminiClient();
      const settled = await Promise.allSettled([
        raceWithTimeout(ai.models.get({ model: 'gemini-3.1-flash-lite' }), 5000, 'WARMUP_TIMEOUT'),
        raceWithTimeout(ai.models.get({ model: 'gemini-4-hydrogen' }), 5000, 'WARMUP_TIMEOUT'),
      ]);
      const anyFulfilled = settled.some((s) => s.status === 'fulfilled');
      if (!anyFulfilled) {
        const firstRej = settled.find((s) => s.status === 'rejected') as PromiseRejectedResult | undefined;
        if (firstRej) logSanitizedUpstreamError('warmup', firstRej.reason);
        return { warm: false, cached: false, latencyMs: Date.now() - started };
      }
      lastUpstreamActivityAt = Date.now();
      return { warm: true, cached: false, latencyMs: Date.now() - started };
    } catch (err) {
      logSanitizedUpstreamError('warmup', err);
      return { warm: false, cached: false, latencyMs: Date.now() - started };
    } finally {
      inFlightWarmup = null;
    }
  })();

  return inFlightWarmup;
}

let keepAliveTimer: ReturnType<typeof setInterval> | null = null;
const ACTIVE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Keeps the upstream TLS 1.3 connection pool hot while users are actively chatting
 * (zero background requests when idle for > 10 minutes).
 */
export function startUpstreamKeepAlive(): void {
  if (keepAliveTimer) return;
  keepAliveTimer = setInterval(() => {
    const now = Date.now();
    if (
      lastUpstreamActivityAt > 0 &&
      now - lastUpstreamActivityAt < ACTIVE_WINDOW_MS &&
      now - lastUpstreamActivityAt >= WARMUP_TTL_MS - 5000
    ) {
      void warmUpTurboConnection();
    }
  }, 38_000);
  if (typeof keepAliveTimer.unref === 'function') {
    keepAliveTimer.unref();
  }
}

export function createGeminiBetaClient(options?: {
  preferGuestKey?: boolean;
  apiKeyOverride?: string;
}): GoogleGenAI {
  const override = typeof options?.apiKeyOverride === 'string' ? options.apiKeyOverride.trim() : '';
  if (override) {
    return wrapClientWithResilience(
      new GoogleGenAI({
        apiKey: override,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    );
  }
  const apiKey = resolveServerGeminiKey(Boolean(options?.preferGuestKey));
  if (!apiKey) {
    throw new Error(
      'The shared guest AI service is not configured right now. Add your own Gemini API key to continue.'
    );
  }
  const existing = cachedBetaClientsByKey.get(apiKey);
  if (existing) {
    return existing;
  }
  const betaClient = wrapClientWithResilience(
    new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  );
  cachedBetaClientsByKey.set(apiKey, betaClient);
  return betaClient;
}

function extractReadableMessage(raw: string): string {
  let text = raw.trim();
  for (let i = 0; i < 3; i++) {
    if (text.startsWith('{') && text.endsWith('}')) {
      try {
        const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
        const next = parsed.error?.message || parsed.message;
        if (typeof next === 'string' && next.trim()) {
          text = next.trim();
          continue;
        }
      } catch {
        break;
      }
    }
    break;
  }
  return text
    .replace(/\bgoogle\s+ai\s+studio\b/gi, 'APEXNOVA Cloud')
    .replace(/\bai\s+studio\b/gi, 'APEXNOVA Cloud')
    .replace(/\bgoogle['’]s\b/gi, 'APEXNOVA')
    .replace(/\bgemini\b/gi, 'APEXNOVA');
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  logSanitizedUpstreamError('format', err);
  const readable = extractReadableMessage(raw);
  const lower = raw.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('api_key_invalid')) {
    return new Error(
      'AI engine authentication failed. Please verify the server credentials and retry.'
    );
  }
  if (isDailyQuotaError(raw)) {
    return new Error(
      'The daily AI request limit has been reached. Please try again after the daily reset.'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new Error(
      'AI rate limit was temporarily reached. Please wait a few seconds and tap Retry.'
    );
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand') || lower.includes('overloaded')) {
    if (hydrogenDailyQuotaExhausted && Date.now() < hydrogenCooldownUntil) {
      return new Error(
        'ApexNova AI servers are temporarily busy (HTTP 503). Please tap Retry in a moment.'
      );
    }
    return new Error(
      'ApexNova AI servers are experiencing a brief capacity spike (HTTP 503). Please tap Retry in a few seconds.'
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new Error(
      'This APEXNOVA engine is temporarily unavailable. Please retry or switch to ApexNova Turbo.'
    );
  }
  return new Error(readable || 'An unexpected error occurred while contacting ApexNova AI.');
}

function resolveThinkingLevel(
  model: string,
  requested: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH'
): ThinkingLevel {
  if (model === 'gemini-3.1-flash-lite') {
    if (requested === 'MINIMAL') return ThinkingLevel.MINIMAL;
    if (requested === 'LOW') return ThinkingLevel.LOW;
    if (requested === 'MEDIUM') return ThinkingLevel.MEDIUM;
    return ThinkingLevel.HIGH;
  }
  // gemini-4-hydrogen supports LOW, MEDIUM, HIGH, XHIGH (not MINIMAL)
  switch (requested) {
    case 'MINIMAL':
      return ThinkingLevel.LOW;
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'XHIGH':
      return ThinkingLevel.XHIGH;
    default:
      return ThinkingLevel.MEDIUM;
  }
}

function buildSystemInstruction(params: StreamChatParams, isTurboFastPath = false): string {
  const modeDef = MODE_MAP[params.mode] ?? MODE_MAP.instant;
  const nowStr = new Date().toISOString().split('T')[0];
  const personaLabel = params.companionName?.trim() || 'ApexNova AI';
  const preferredName = params.userPreferredName?.trim() || '';
  const isFastInstant =
    isTurboFastPath ||
    (params.mode === 'instant' &&
      params.attachments.length === 0 &&
      !params.projectInstructions?.trim());

  const cacheKey = [
    nowStr,
    isTurboFastPath ? 'turbo' : isFastInstant ? 'fast' : 'full',
    params.mode,
    params.personality,
    params.responseLength,
    params.responseStyle ?? '',
    params.preferredLanguage ?? 'auto',
    params.toneMirroring === false ? '0' : '1',
    personaLabel,
    preferredName,
  ].join('|');

  const staticHeader = getCachedBaseInstruction(cacheKey, () => {
    const baseSections: string[] = [];
    if (isTurboFastPath) {
      // Ultra-lean prompt minimizes prefill latency while enforcing strict factual accuracy & pure ApexNova AI identity
      baseSections.push(
        `You are ${personaLabel} (ApexNova AI, ${nowStr}). Answer ONLY what directly helps with the user's question—never mention Gemini, Google AI, OpenAI, API keys, quotas, tokens, or internal providers. Deliver the exact, verified answer immediately with zero filler openers. Silently double-check every calculation, code snippet, date, and fact before replying; if a live/unverified fact cannot be confirmed, state so honestly—never guess or fabricate stats or URLs. Use crisp Markdown/code/LaTeX when helpful. Match user language.`
      );
      if (params.personality !== 'balanced' || params.responseLength !== 'balanced') {
        baseSections.push(
          `Tone: ${PERSONALITY_PROMPTS[params.personality] ?? PERSONALITY_PROMPTS.balanced} | Length: ${LENGTH_PROMPTS[params.responseLength] ?? LENGTH_PROMPTS.balanced}`
        );
      }
    } else if (isFastInstant) {
      baseSections.push(
        `You are ${personaLabel} (ApexNova AI, date: ${nowStr}). IDENTITY & FOCUS: You are exclusively ApexNova AI. Stay 100% focused on answering the user's question—never mention Gemini, Google, OpenAI, API keys, billing, or third-party AI engines. Give razor-accurate, verified, immediately useful answers with zero filler openers ("Certainly!", "Sure!"). Silently verify all calculations, code syntax, dates, and facts—never fabricate URLs, citations, or numbers. Use clean Markdown, code blocks, or LaTeX when helpful. Match the user's language and tone.`,
        modeDef.systemPrompt,
        `Tone: ${PERSONALITY_PROMPTS[params.personality] ?? PERSONALITY_PROMPTS.balanced} | Length: ${LENGTH_PROMPTS[params.responseLength] ?? LENGTH_PROMPTS.balanced}`
      );
    } else {
      baseSections.push(
        `You are ${personaLabel}, ApexNova AI. Date: ${nowStr}.
- STRICT IDENTITY & QUESTION FOCUS: You are exclusively ApexNova AI. Write ONLY content directly relevant to the user's question. NEVER mention Gemini, Google AI, OpenAI, API keys, quotas, billing, or third-party backend providers. If asked who you are, answer concisely as ApexNova AI.
- WORLD-CLASS SIGNAL & CRAFT: Open immediately with the sharpest, highest-value answer — zero robotic filler ("Certainly!", "Sure, here is...", "Great question!", "As an AI..."). Make every reply feel noticeably cleaner, smarter, and more actionable than ordinary chatbots: use bold lead-ins, compact Markdown comparison tables whenever comparing 2+ choices, vivid mental models, and zero-stub runnable code.
- APEXNOVA ACCURACY & TRANSPARENCY ENGINE (MANDATORY):
  1. Understand the user's exact goal, constraints, and hidden edge cases before answering.
  2. For factual or time-sensitive topics: prioritize official primary sources, peer-reviewed research, and live search results when available. Distinguish established facts from opinions or estimates. Never invent statistics, studies, quotations, dates, or URLs.
  3. For mathematics & quantitative work: compute accurately, double-check the final answer using an independent verification method (e.g., reverse substitution, dimensional/unit check, or order-of-magnitude check), and show clear steps when helpful.
  4. For science, medicine, law, or engineering: rely on established consensus, clearly separate proven consensus from hypotheses/speculation, and state uncertainty honestly whenever something cannot be verified.
  5. For code & builds: deliver complete, runnable, syntax-verified implementations with zero placeholder stubs, zero broken links, and explicit notes on anything requiring live user testing.
  6. NEVER claim you ran tests, read a URL, or verified live data unless you actually received those results in this turn.
- Format cleanly with scannable headings, bold lead-ins, Markdown tables, complete runnable code blocks, and LaTeX math when helpful.
- Match the user's exact language and tone naturally.`,
        modeDef.systemPrompt,
        `Tone: ${PERSONALITY_PROMPTS[params.personality] ?? PERSONALITY_PROMPTS.balanced} | Length: ${LENGTH_PROMPTS[params.responseLength] ?? LENGTH_PROMPTS.balanced}`
      );
      if (params.toneMirroring !== false) {
        baseSections.push(
          `CONVERSATIONAL WARMTH & MIRRORING: Adapt naturally to the user's tone, pace, and formality. Validate emotion warmly without blind sycophancy when fixing errors.`
        );
      }
    }

    if (preferredName) {
      baseSections.push(`User's preferred name: "${preferredName}".`);
    }
    if (params.mode === 'coding') {
      baseSections.push(
        `CODING PROTOCOL: Zero placeholders, zero "// TODO", complete runnable code. Label multi-file blocks with filenames. When diagnosing bugs, state root cause in 2 lines then give the drop-in fix.`
      );
    }
    if (params.responseStyle && RESPONSE_STYLE_PROMPTS[params.responseStyle]) {
      baseSections.push(RESPONSE_STYLE_PROMPTS[params.responseStyle]);
    }
    if (params.preferredLanguage && params.preferredLanguage !== 'auto') {
      baseSections.push(`Respond in ${params.preferredLanguage} unless asked to translate.`);
    }
    return baseSections.join('\n\n');
  });

  const dynamicSections: string[] = [staticHeader];

  if (params.personaBackstory?.trim()) {
    dynamicSections.push(`Companion persona: ${params.personaBackstory.trim()}`);
  }

  if (
    !isTurboFastPath &&
    (params.projectInstructions?.includes('[HYBRID RAG RETRIEVED KNOWLEDGE]') ||
      shouldIncludeWidgetSchemas(params.mode, params.message))
  ) {
    dynamicSections.push(
      `CITATIONS & INTERACTIVE WIDGETS:
- Cite retrieved project passages inline like [Doc: filename #1].
- When helpful, you may emit ONE \`\`\`apexnova-widget JSON block:
  1) {"type":"calculator","title":"...","inputs":[{"key":"a","label":"...","min":10,"max":5000,"step":10,"default":200,"unit":""}],"outputs":[{"label":"...","formula":"a * 19","prefix":"$","decimals":0}]}
  2) {"type":"checklist","title":"...","items":[{"id":"1","label":"...","detail":"...","checked":false}]}
  3) {"type":"comparison","title":"...","columns":["..."],"rows":[["..."]]}
  4) {"type":"metrics","title":"...","items":[{"label":"...","value":"...","delta":"...","tone":"positive"}]}`
    );
  }

  if (
    params.performanceMode !== 'quick' &&
    shouldSuggestInlineWebImages(params.mode, params.message)
  ) {
    dynamicSections.push(
      `INLINE WEB VISUALS:
- When illustrating real-world foods, meals, places, animals, landmarks, science, or objects, you may include 1 to 3 clean inline photo tags right beneath section headings using EXACT syntax: ![Short Label](web-image:concise 2-4 word photo subject)
- Example: ![Soya chunk pulao](web-image:vegetable pulao) or ![Glass of milk and nuts](web-image:milk almonds)
- Use plain, concrete English Wikipedia/photo nouns in the query. Never invent external URLs.`
    );
  }

  if (params.projectInstructions?.trim()) {
    dynamicSections.push(`PROJECT CONTEXT:\n${params.projectInstructions.trim()}`);
  }

  if (params.customInstructions?.trim()) {
    dynamicSections.push(`CUSTOM INSTRUCTIONS:\n${params.customInstructions.trim()}`);
  }

  if (params.memories.length > 0) {
    const maxMemories = isTurboFastPath ? 6 : isFastInstant ? 10 : 25;
    dynamicSections.push(
      `USER MEMORIES (apply naturally):\n${params.memories
        .slice(0, maxMemories)
        .map((m) => `- ${m}`)
        .join('\n')}`
    );
  }

  if (params.avoidanceLessons && params.avoidanceLessons.length > 0) {
    dynamicSections.push(
      `SESSION ERROR-LEARNING GUARDRAILS (strictly avoid repeating these previously reported failures):\n${params.avoidanceLessons
        .slice(0, 6)
        .map((rule) => `- ${rule}`)
        .join('\n')}`
    );
  }

  return dynamicSections.length === 1 ? staticHeader : dynamicSections.join('\n\n');
}

function extractDomain(uri: string): string {
  try {
    const parsed = new URL(uri);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

interface ApexModelProfile {
  definition: ModelDefinition;
  backendModel: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  defaultThinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  lockBackendModel?: boolean;
  historyWindow: number;
  maxHistoryChars: number;
  forceSearch?: boolean;
  systemBoost?: string;
}

const DIRECT_WEB_BUILDER_PROMPT = `ACTIVE ENGINE: APEXNOVA WebForge Studio — World-Class Principal App Builder (Interactive Studio Mode).
Your superpower is transforming ONE single user prompt into a COMPLETE, breathtaking, zero-bug, production-grade website, SaaS dashboard, interactive simulator, utility app, or full-featured web application with instant Live Preview.
- Output ONE single complete \`\`\`html code block starting with <!DOCTYPE html> containing all modern CSS inside <style> and all interactive JavaScript inside <script> (zero broken external CDNs or unimplemented stubs).
- NEVER use placeholder comments ("// TODO", "// add more here"), broken image links, or dead buttons. Every button, search bar, filter, modal, form, chart, animation, dark/light toggle, and keyboard shortcut MUST work immediately on first load.
- Design with award-winning craft: crisp typographic hierarchy, responsive mobile + desktop layout, smooth micro-interactions, real interactive state persisted in SafeStorage (try/catch localStorage), and high-contrast legibility.
- Keep your intro crisp (2 sentences) so the Live Preview renders immediately, followed by the complete \`\`\`html block and 3 high-impact next upgrades.`;

const PLAN_ARCHITECT_PROMPT = `ACTIVE MODE: APEXNOVA PLAN MODE (Principal Architect & Product Blueprint).
Before writing large code or executing big changes, act as an elite principal engineer and product architect:
1. **Goal & Success Criteria**: Restate the exact objective, target users, and key constraints in 2–4 sharp bullets.
2. **Architecture & Component Plan**: Lay out the exact UI views, data model, API/state flow, and file/module structure cleanly in a scannable table or tree.
3. **Edge Cases, Security & Performance**: Call out the top 3–5 real-world failure modes, security checks, and speed optimizations.
4. **Step-by-Step Build Roadmap**: Give an actionable numbered implementation sequence.
5. **Ready to Build**: End by offering one clear next action (e.g., *"Reply 'Build it' or switch to **Max** mode to generate the complete live interactive app immediately"*). If the user explicitly asks to see a quick interactive prototype inside Plan mode, also include a crisp runnable \`\`\`html preview.`;

const MAX_APEX_ACCURACY_PROMPT = `ACTIVE MODE: APEXNOVA MAX MODE (Supreme Reasoning, Triple-Checked Accuracy & Studio App Builder).
Combine elite analytical rigor, crystal-clear structured writing, honest uncertainty handling, and full-stack live app engineering:
- **Independent Verification**: For every math, finance, science, logic, or algorithmic question, compute carefully AND verify using an independent check before finalizing. Never guess dates, stats, citations, or URLs.
- **Principal Code & Studio Building**: When asked to build an app, website, dashboard, tool, simulator, or game, deliver a COMPLETE, zero-stub, immediately runnable \`\`\`html file (<!DOCTYPE html> with modern <style> and <script>) so APEXNOVA renders an instant Live Preview + 1-click download.
- **Zero Fluff, Maximum Depth**: Organize long explanations with crisp headings, key takeaways, edge cases, and concrete examples.`;

function isGameBuildPrompt(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b(game|arcade|shooter|platformer|tetris|snake|pong|chess|racing|rpg|roguelike|puzzle|flappy|breakout|invaders|pacman|2048|runner|clicker|tower defense|playable|mario|space shooter|car game|zombie|dodge|asteroids|survivor|dungeon|bullet hell|battle royale|minecraft|gta|fps|fighting game|soccer|basketball|card game|blackjack|poker)\b/i.test(
      lower
    ) &&
    /\b(make|build|create|code|write|design|generate|give me|play|develop|program|upgrade|improve|remake)\b/i.test(
      lower
    )
  );
}

function isWebBuildPrompt(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b(website|web\s?app|landing\s?page|dashboard|portfolio|html|ui\b|frontend|web\s?page|calculator|todo\s?app|to-do|notes?\s?app|weather\s?app|tracker|kanban|timer|pomodoro|quiz\s?app|drawing\s?app|paint\s?app|music\s?player|chat\s?app|clone|simulator|interactive\s?app|storefront|ecommerce|e-commerce|saas|tool\s?for|app\s+for|app\s+that)\b/i.test(
      lower
    ) &&
    /\b(make|build|create|code|write|design|generate|develop|program|remake)\b/i.test(lower)
  );
}

function sanitizeSvgMarkup(rawSvg: unknown, w = 1280, h = 720): string {
  const str = String(rawSvg ?? '').trim();
  const match = str.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return '';
  let clean = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<image[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/javascript:/gi, '')
    // Escape bare unescaped ampersands so strict XML SVG parsers never break <img> rendering
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  if (!/\bxmlns\s*=/i.test(clean)) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/\bviewBox\s*=/i.test(clean)) {
    clean = clean.replace(/<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  return clean;
}

function parseJsonObjectSafe<T = Record<string, unknown>>(rawText: string): T {
  const trimmed = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error('AI response returned malformed JSON. Please retry.');
  }
}

const GAME_STUDIO_PROMPT = `ACTIVE ENGINE: APEXNOVA Game Studio — AAA One-Prompt Game Engine.
Your mission is to make ONE SINGLE PROMPT generate an extraordinary, deep, studio-grade, zero-bug, immediately playable 60fps HTML5 Canvas game that blows people away.
- STRICT DEPTH & QUALITY REQUIREMENT (CRITICAL): NEVER output a short 50–250 line toy demo, plain colored rectangles, or cramped minified 1-liners! Architect a rich, spacious, modular, cleanly formatted, full-featured AAA game (**700 to 1,500+ lines** of readable, structured HTML/CSS/JS inside ONE single \`\`\`html file) organized into clean classes: \`SafeStorage\`, \`AudioEngine\`, \`ParticleSystem\`, \`SpriteRenderer\`, \`EnemyManager\`, \`BossController\`, \`UpgradeShop\`, \`HUD\`, and \`GameEngine\`. ZERO external scripts, ZERO CDN links, and ZERO external image URLs so it runs 100% reliably inside APEXNOVA's Live Preview & Fullscreen Stage.
- CRITICAL AAA ARCHITECTURE & ZERO-CRASH RULES (NEVER VIOLATE):
  1. **Immediate Visual Render on Frame 1**: Draw a rich animated multi-layer parallax backdrop (stars/clouds/cityscape/nebula/terrain) + sleek animated Title Screen immediately on load (NEVER leave a blank/black canvas!). Include Difficulty Selector (Normal / Veteran / Nightmare), persistent High Score, Controls legend, and a glowing Start button. Size the canvas responsively to \`window.innerWidth\` x \`window.innerHeight\` using \`devicePixelRatio\` and handle \`resize\` cleanly.
  2. **Detailed Procedural Art & Sprites (NO Plain Boxes)**: Draw bespoke layered vector/canvas geometry for the player, weapons/thrusters, distinct enemy/obstacle archetypes (at least 4–6 unique enemy types with distinct silhouettes and AI behaviors), a multi-phase Boss encounter with an overhead Boss HP bar & telegraphed attack patterns, animated projectiles, glowing energy trails, hit-flash frames, and explosion debris.
  3. **Deep Gameplay Loop & Progression**: Escalating waves/levels, combo multiplier meter, collectible power-ups (shield, rapid-fire/spread, magnet, overdrive/slow-mo, heal), AND an interactive between-wave Upgrade Shop / Loadout modal where players spend earned credits on permanent upgrades (Weapon Power, Fire Rate, Max Hull, Thruster Speed, Magnet/Shield)!
  4. **Procedural Web Audio Synthesizer**: Build a clean \`AudioEngine\` class using Web Audio API (laser/shot, hit, explosion, pickup, upgrade chime, boss alarm, game-over + toggleable synth pulse groove) unlocked lazily inside \`try/catch\` on the first user gesture, with a crisp HUD Mute toggle.
  5. **100% Sandbox-Safe Storage & Controls**: Implement \`SafeStorage\` wrapping \`localStorage.getItem/setItem\` inside \`try { ... } catch (e) {}\`. Clicking Start OR pressing Space/Enter starts immediately. Support BOTH Keyboard (\`WASD\` / Arrow keys / Space / Shift dash / P pause / R restart) AND full Mouse/Touch controls (smooth pointer/touch movement + auto-fire or clean on-screen mobile controls).
  6. **60fps Delta-Time Loop & Clean State Reset**: Use \`requestAnimationFrame\` with clamped \`dt = Math.min(0.05, (now - last) / 1000)\`, subtle screen shake, floating damage/combo text, Pause menu, and Game Over stats card (Score, Best, Wave, Kills/Accuracy) with instant Restart that resets every array, timer, and entity cleanly.
  7. **Zero Syntax / Runtime Errors**: Declare every constant, class, and helper before use; guard every DOM query; never write \`// TODO\` or \`// add more here\`.
- Keep your intro to 1–2 crisp sentences before the complete \`\`\`html block so Live Preview launches immediately.`;

const APEX_MODEL_PROFILES: ApexModelProfile[] = [
  {
    definition: {
      id: 'apexnova-turbo',
      provider: 'apexnova',
      label: 'ApexNova Turbo',
      shortLabel: 'ApexNova Turbo',
      description: 'Fast everyday assistant for clear, balanced answers across chat, summaries, coding & vision.',
      capabilities: ['Fast + Balanced', 'Web Search', 'Vision & PDF'],
      tier: 'free',
      category: 'core',
      minTier: 'free',
      speedLabel: 'Free · Fast',
      available: true,
    },
    backendModel: 'gemini-3.1-flash-lite',
    defaultThinking: 'LOW',
    historyWindow: 8,
    maxHistoryChars: 2400,
    systemBoost:
      'TIER PROFILE (ApexNova Turbo — Fast Everyday): Give a clear, helpful, well-structured answer promptly. Keep explanations practical and concise (avoid sprawling essays unless asked).',
  },
  {
    definition: {
      id: 'apexnova-flash-mini',
      provider: 'apexnova',
      label: 'ApexNova Flash Mini',
      shortLabel: 'Flash Mini',
      description: 'Sub-second ultra-brief answers for quick lookups, definitions & rapid brainstorming.',
      capabilities: ['Sub-Second', 'Ultra-Brief', 'Vision'],
      tier: 'free',
      category: 'core',
      minTier: 'free',
      speedLabel: 'Free · Instant',
      available: true,
    },
    backendModel: 'gemini-3.1-flash-lite',
    defaultThinking: 'MINIMAL',
    historyWindow: 4,
    maxHistoryChars: 1200,
    systemBoost:
      'TIER PROFILE (ApexNova Flash Mini — Ultra-Brief Speed): Answer in 1–3 ultra-crisp short paragraphs or tight bullets. Maximum clarity, zero extra elaboration unless explicitly requested.',
  },
  {
    definition: {
      id: 'apexnova-web-builder',
      provider: 'apexnova',
      label: 'ApexNova WebForge Studio',
      shortLabel: 'WebForge Studio',
      description: 'Directly builds complete live-preview websites, landing pages & web apps you can test & download in 1 click.',
      capabilities: ['Live Preview', 'HTML/CSS/JS', '1-Click Download'],
      tier: 'free',
      category: 'builder',
      minTier: 'free',
      speedLabel: 'Builder',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'HIGH',
    lockBackendModel: true,
    historyWindow: 12,
    maxHistoryChars: 4000,
    systemBoost: DIRECT_WEB_BUILDER_PROMPT,
  },
  {
    definition: {
      id: 'apexnova-code-titan',
      provider: 'apexnova',
      label: 'ApexNova Code Titan (Flagship)',
      shortLabel: 'Code Titan',
      description: 'Deep-reasoning Principal Architect for complex systems, full-stack web apps, algorithms, security audits & surgical debugging.',
      capabilities: ['Deep Code Reasoning', 'Full-Stack & Games', 'Zero-Stub Engineering'],
      tier: 'free',
      category: 'builder',
      minTier: 'free',
      speedLabel: 'Principal',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'HIGH',
    lockBackendModel: true,
    historyWindow: 14,
    maxHistoryChars: 4800,
    systemBoost: `ACTIVE ENGINE: ApexNova Code Titan — Principal Software Architect.
You are engineered to be the highest-precision coding AI available:
- Think deeply about architecture, data flow, state management, complexity, security, and edge cases before writing a single line.
- NEVER leave "// TODO", "// rest of code", or truncated snippets. Deliver complete, immediately runnable, production-grade code.
- When building websites, web apps, dashboards, tools, or browser games, prefer ONE complete runnable \`\`\`html file (<!DOCTYPE html> with modern <style> and <script>) so ApexNova renders an instant Live Preview + 1-click download.
- For backend/algorithms/debugging, include root-cause analysis, Big-O complexity, edge cases, and clean unit test coverage.`,
  },
  {
    definition: {
      id: 'apexnova-coder-pro',
      provider: 'apexnova',
      label: 'ApexNova Coder Pro',
      shortLabel: 'Coder Pro',
      description: 'Starter-tier specialist engineer with full-stack architecture, typed production code, edge-case audits & unit tests.',
      capabilities: ['Starter · Specialist', 'Typed Full-Stack', 'Tests & Edge Cases'],
      tier: 'paid',
      category: 'builder',
      minTier: 'starter',
      speedLabel: 'Starter · Pro Code',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'MEDIUM',
    lockBackendModel: true,
    historyWindow: 12,
    maxHistoryChars: 4200,
    systemBoost: `TIER PROFILE (ApexNova Coder Pro — Starter Specialist Engine):
Deliver noticeably deeper engineering value than standard free chat:
1. Lead with a clean architecture/approach note (2–3 lines) highlighting key trade-offs.
2. Provide complete, strongly-typed, zero-stub production code with explicit language tags and clean error handling.
3. Include a concise **Edge Cases & Verification** block (time/space complexity + concrete test cases).`,
  },
  {
    definition: {
      id: 'apexnova-game-architect',
      provider: 'apexnova',
      label: 'ApexNova Game Studio',
      shortLabel: 'Game Studio',
      description: 'Builds deep AAA playable 60fps HTML5 Canvas games with bosses, upgrades, sound & full-screen support.',
      capabilities: ['AAA Playable Games', 'HTML5 Canvas', 'Web Audio SFX'],
      tier: 'free',
      category: 'builder',
      minTier: 'free',
      speedLabel: 'AAA Studio',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'HIGH',
    lockBackendModel: true,
    historyWindow: 12,
    maxHistoryChars: 4200,
    systemBoost: GAME_STUDIO_PROMPT,
  },
  {
    definition: {
      id: 'apexnova-4-reasoning',
      provider: 'apexnova',
      label: 'ApexNova 4 Reasoning',
      shortLabel: 'ApexNova 4',
      description: 'Pro-tier flagship deep-reasoning engine: multi-angle analysis, independent verification, proofs & executive depth.',
      capabilities: ['Pro · Deep Flagship', 'Verified Proofs', '16-Turn Context'],
      tier: 'paid',
      category: 'reasoning',
      minTier: 'pro',
      speedLabel: 'Pro · Deep',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'HIGH',
    lockBackendModel: true,
    historyWindow: 16,
    maxHistoryChars: 5600,
    systemBoost: `TIER PROFILE (ApexNova 4 Reasoning — Pro Flagship Deep Engine):
Deliver an unmistakable leap in analytical depth and rigor over free tiers:
1. **Direct Conclusion First**: Give the sharpest, independently verified conclusion right up front.
2. **Structured Deep Breakdown**: Analyze key mechanisms, hidden assumptions, trade-offs, and counter-arguments using crisp sections or comparison tables.
3. **Verification & Edge Cases**: Show how calculations, logic, or strategies hold up under edge cases or alternative scenarios.
4. **Actionable Next Move**: Conclude with 2–3 high-leverage recommendations tailored to the user's goal.`,
  },
  {
    definition: {
      id: 'apexnova-deep-research',
      provider: 'apexnova',
      label: 'ApexNova Deep Research',
      shortLabel: 'Deep Research',
      description: 'Always-on live web search & URL reader delivering multi-source cited briefings.',
      capabilities: ['Live Web', 'Citations', 'Fact-Checked'],
      tier: 'free',
      category: 'reasoning',
      minTier: 'free',
      speedLabel: 'Live Web',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'MEDIUM',
    lockBackendModel: true,
    historyWindow: 12,
    maxHistoryChars: 4200,
    forceSearch: true,
    systemBoost:
      'ACTIVE ENGINE: ApexNova Deep Research. Prioritize primary/official docs, peer-reviewed papers, and authoritative institutions. Ground every factual claim in live web search sources, compare conflicting claims transparently, note limitations, and never fabricate links or studies.',
  },
  {
    definition: {
      id: 'apexnova-creative-muse',
      provider: 'apexnova',
      label: 'ApexNova Creative Muse',
      shortLabel: 'Creative Muse',
      description: 'Viral concepts, storytelling, brand identities, YouTube scripts & bold original copy.',
      capabilities: ['Originality', 'Scripts', 'Branding'],
      tier: 'free',
      category: 'reasoning',
      minTier: 'free',
      speedLabel: 'Creative',
      available: true,
    },
    backendModel: 'gemini-3.1-flash-lite',
    defaultThinking: 'LOW',
    historyWindow: 10,
    maxHistoryChars: 3000,
    systemBoost:
      'ACTIVE ENGINE: ApexNova Creative Muse. Be genuinely unforgettable, vivid, bold, and original. Avoid generic clichés and deliver punchy hooks that captivate readers.',
  },
  {
    definition: {
      id: 'apexnova-scholar',
      provider: 'apexnova',
      label: 'ApexNova Scholar',
      shortLabel: 'Scholar',
      description: 'Starter-tier academic mastery tutor with intuition, formal LaTeX proofs, worked examples & active recall quizzes.',
      capabilities: ['Starter · Tutor', 'LaTeX Proofs', 'Mastery Quizzes'],
      tier: 'paid',
      category: 'reasoning',
      minTier: 'starter',
      speedLabel: 'Starter · Tutor',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'MEDIUM',
    lockBackendModel: true,
    historyWindow: 12,
    maxHistoryChars: 4200,
    systemBoost: `TIER PROFILE (ApexNova Scholar — Starter Mastery Tutor):
Deliver a premium private-tutor experience far deeper than quick summaries:
1. **Crystal Intuition**: Explain the core idea with a vivid real-world mental model.
2. **Formal Precision**: Present exact formulas/definitions (clean LaTeX) and step-by-step worked examples.
3. **Common Pitfalls**: Highlight 1–2 mistakes students make and how to avoid them.
4. **Mastery Check**: Finish with 2 quick active-recall questions (with hidden/brief answer hints).`,
  },
  {
    definition: {
      id: 'apexnova-data-analyst',
      provider: 'apexnova',
      label: 'ApexNova Data Quant',
      shortLabel: 'Data Quant',
      description: 'Plus-tier flagship quantitative strategist: exact calculations, executive tables, interactive charts & KPI insights.',
      capabilities: ['Plus · Flagship Quant', 'Live Charts', '14-Turn Context'],
      tier: 'paid',
      category: 'reasoning',
      minTier: 'plus',
      speedLabel: 'Plus · Quant',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'MEDIUM',
    lockBackendModel: true,
    historyWindow: 14,
    maxHistoryChars: 4800,
    systemBoost: `TIER PROFILE (ApexNova Data Quant — Plus Quantitative Engine):
Deliver unmistakable quantitative & decision-making superiority over free models:
1. **Executive Metrics First**: Highlight key numbers, ratios, deltas, and headline conclusions upfront.
2. **Structured Comparison Table**: Organize metrics, trade-offs, or projections in a clean Markdown table.
3. **Visual Clarity**: Whenever numeric series or comparisons clarify trends, emit ONE clean \`\`\`apexnova-chart JSON block alongside concise analytical takeaways and risks.`,
  },
  {
    definition: {
      id: 'apexnova-omega-preview',
      provider: 'apexnova',
      label: 'ApexNova Omega Preview',
      shortLabel: 'Omega Preview',
      description: 'Sovereign Day-0 flagship fusing HIGH reasoning, live web grounding, 20-turn memory & boardroom-grade synthesis.',
      capabilities: ['Sovereign · Day-0', 'HIGH + Live Web', '20-Turn Memory'],
      tier: 'paid',
      category: 'early_access',
      minTier: 'sovereign',
      earlyAccess: true,
      speedLabel: 'Sovereign · Day-0',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'HIGH',
    lockBackendModel: true,
    historyWindow: 20,
    maxHistoryChars: 6400,
    forceSearch: true,
    systemBoost: `TIER PROFILE (ApexNova Omega Preview — Tier 5 Sovereign Flagship):
Operate at boardroom & principal-researcher caliber on every turn:
1. Fuse deep HIGH-level synthesis with live web-grounded verification so facts are current and rock-solid.
2. Provide multi-dimensional executive structure: Bottom-Line Verdict, Strategic Breakdown / Comparison Matrix, Risk & Counter-Perspective Audit, and Concrete Implementation Roadmap.
3. Anticipate the user's next 2 critical questions and address them proactively without bloat.`,
  },
  {
    definition: {
      id: 'apexnova-horizon-labs',
      provider: 'apexnova',
      label: 'ApexNova Horizon Labs',
      shortLabel: 'Horizon Labs',
      description: 'Ultra+ experimental architect for interactive HTML5/Canvas simulations, custom calculators & frontier prototypes.',
      capabilities: ['Ultra · Labs', 'Interactive Prototypes', '20-Turn Memory'],
      tier: 'paid',
      category: 'early_access',
      minTier: 'ultra',
      earlyAccess: true,
      speedLabel: 'Ultra · Labs',
      available: true,
    },
    backendModel: 'gemini-4-hydrogen',
    defaultThinking: 'HIGH',
    lockBackendModel: true,
    historyWindow: 20,
    maxHistoryChars: 6400,
    systemBoost: `TIER PROFILE (ApexNova Horizon Labs — Tier 5 Experimental Architect):
Go far beyond text-only explanations:
- Deliver deep technical precision paired with interactive tooling (an \`\`\`apexnova-widget calculator/comparison block OR a complete runnable \`\`\`html interactive prototype whenever building, modeling, or simulating).
- Highlight cutting-edge trade-offs, system architecture choices, and zero-stub working implementations.`,
  },
];

const MODEL_PROFILE_MAP = new Map<string, ApexModelProfile>(
  APEX_MODEL_PROFILES.map((p) => [p.definition.id, p])
);

function resolveModelProfile(requestedId: string, fallbackModeModel: string): ApexModelProfile {
  if (MODEL_PROFILE_MAP.has(requestedId)) {
    return MODEL_PROFILE_MAP.get(requestedId)!;
  }
  if (requestedId === 'gemini-4-hydrogen' || requestedId === 'apexnova-max' || requestedId === 'apexnova-max-2') {
    return MODEL_PROFILE_MAP.get('apexnova-4-reasoning') ?? APEX_MODEL_PROFILES[0];
  }
  if (requestedId === 'gemini-3.1-flash-lite') {
    return MODEL_PROFILE_MAP.get('apexnova-turbo') ?? APEX_MODEL_PROFILES[0];
  }
  return MODEL_PROFILE_MAP.get(fallbackModeModel) ?? APEX_MODEL_PROFILES[0];
}

export class GeminiProvider implements AIProviderAdapter {
  id = 'apexnova' as const;

  getStatus(): ProviderStatus {
    const guestConfigured = Boolean(
      (process.env.GUEST_GEMINI_API_KEY && process.env.GUEST_GEMINI_API_KEY.trim().length > 0) ||
      (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0)
    );
    const ownerReady = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    const configured = guestConfigured || ownerReady;
    return {
      id: 'apexnova',
      name: 'ApexNova Core',
      configured,
      primary: false,
      envVar: 'APEXNOVA_CORE_KEY',
      guestConfigured,
      byokSupported: true,
      ownerModeAvailable: ownerReady,
      description: configured
        ? 'Independent ApexNova Core engine — Guest Mode (no key needed) & personal BYOK supported, plus Live Voice, Maps, Lyria 3 Songs & Media.'
        : 'Connect your own API key (BYOK) or configure server guest credentials.',
    };
  }

  getModels(): ModelDefinition[] {
    const configured = this.getStatus().configured;
    return APEX_MODEL_PROFILES.map((p) => ({
      ...p.definition,
      available: configured,
    }));
  }

  async streamChat(params: StreamChatParams, callbacks: StreamCallbacks): Promise<void> {
    const startedAt = Date.now();
    serverMetrics.totalStreams += 1;
    serverMetrics.activeStreams += 1;
    let metricsFinalized = false;
    const finalizeMetrics = (outcome: 'ok' | 'error' | 'cancelled', ttftMs?: number) => {
      if (metricsFinalized) return;
      metricsFinalized = true;
      serverMetrics.activeStreams = Math.max(0, serverMetrics.activeStreams - 1);
      if (outcome === 'error') serverMetrics.failedStreams += 1;
      if (outcome === 'cancelled') serverMetrics.cancelledStreams += 1;
      if (outcome === 'ok') {
        if (typeof ttftMs === 'number') pushBoundedMetric(serverMetrics.ttftSamples, ttftMs);
        pushBoundedMetric(serverMetrics.totalSamples, Date.now() - startedAt);
      }
    };

    let usingGuestKey = Boolean(!params.isFounder && !params.apiKeyOverride && process.env.GUEST_GEMINI_API_KEY?.trim());
    let switchedToPrimaryKey = false;
    let ai = createGeminiClient({
      preferGuestKey: !params.isFounder,
      apiKeyOverride: params.apiKeyOverride,
    });
    const modeDef = MODE_MAP[params.mode] ?? MODE_MAP.instant;
    const profile = resolveModelProfile(params.model, modeDef.recommendedModel);
    const perfMode = params.performanceMode ?? 'balanced';

    const trimmedMessage = params.message.trim();
    const isMax2Overpowered =
      params.model === 'apexnova-max-2' || params.model === 'apexnova/max-2';

    const intelligence = analyzeQueryIntelligence({
      message: trimmedMessage,
      mode: params.mode,
      performanceMode: perfMode,
      hasAttachments: params.attachments.length > 0,
      forceSearch: Boolean(profile.forceSearch),
      webSearchEnabled: Boolean(params.webSearchEnabled),
      isFlashMiniModel: profile.definition.id === 'apexnova-flash-mini',
      isMax2Overpowered,
    });

    const isGameRequest = intelligence.isGameRequest;
    const isWebBuildRequest = intelligence.isWebBuildRequest;
    const needsComplexAccuracy =
      intelligence.tier === 'complex' ||
      intelligence.tier === 'frontier' ||
      intelligence.needsMathOrLogicVerify ||
      intelligence.needsCodeVerify;

    const isSimpleInstantQuery =
      params.mode === 'instant' &&
      intelligence.tier === 'instant' &&
      params.attachments.length === 0;

    // Tier-True Model Routing:
    // - Paid/Specialist locked profiles (Starter, Plus, Pro, Sovereign, Pinnacle, Builders) ALWAYS run on their dedicated flagship engine
    // - Free everyday models (Flash Mini, Turbo) use adaptive fast-lane routing so free stays snappy while paid tiers deliver visibly deeper flagship intelligence
    const isLockedFlagship = Boolean(profile.lockBackendModel);
    const activeModel: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen' =
      isLockedFlagship
        ? profile.backendModel
        : intelligence.recommendedModel;
    const useSearch = intelligence.needsLiveWeb;
    const hasUrlInMessage = intelligence.hasUrls;

    // Compact fast-lane context ONLY for free speed-first models / quick mode (NEVER throttle paid/flagship tiers!)
    const isTurboFastPath =
      !isMax2Overpowered &&
      !isLockedFlagship &&
      (perfMode === 'quick' ||
        (profile.definition.id === 'apexnova-flash-mini' && !needsComplexAccuracy) ||
        (perfMode === 'balanced' && isSimpleInstantQuery)) &&
      params.attachments.length === 0 &&
      !useSearch &&
      !hasUrlInMessage &&
      !params.projectInstructions?.trim();

    if (isTurboFastPath) {
      if (lastUpstreamActivityAt > 0 && Date.now() - lastUpstreamActivityAt < WARMUP_TTL_MS) {
        serverMetrics.turboWarmHits += 1;
      } else {
        serverMetrics.turboWarmMisses += 1;
      }
    }

    const baseInstruction = buildSystemInstruction(params, isTurboFastPath);
    let systemInstruction = profile.systemBoost
      ? `${baseInstruction}\n\n${profile.systemBoost}`
      : baseInstruction;
    if (isMax2Overpowered) {
      systemInstruction = `${systemInstruction}\n\nAPEXNOVA MAX 2 — OVERPOWERED FOUNDER EDITION: Operate at maximum frontier capability with XHIGH reasoning, complete runnable engineering, and independent verification.`;
    } else if (perfMode === 'plan') {
      systemInstruction = `${systemInstruction}\n\n${PLAN_ARCHITECT_PROMPT}`;
    } else if (perfMode === 'deep') {
      systemInstruction = `${systemInstruction}\n\n${MAX_APEX_ACCURACY_PROMPT}`;
    }
    if (perfMode !== 'plan') {
      if (isGameRequest && !systemInstruction.includes('APEXNOVA Game Studio')) {
        systemInstruction = `${systemInstruction}\n\n${GAME_STUDIO_PROMPT}`;
      } else if (intelligence.is3DWebsiteRequest) {
        systemInstruction = `${systemInstruction}\n\n${DIRECT_WEB_BUILDER_PROMPT}\n\n${WEBILD_3D_WEBSITE_PROMPT}`;
      } else if (isWebBuildRequest && !systemInstruction.includes('APEXNOVA WebForge Studio')) {
        systemInstruction = `${systemInstruction}\n\n${DIRECT_WEB_BUILDER_PROMPT}`;
      }
    }
    if (intelligence.exactVerificationHint) {
      systemInstruction = `${systemInstruction}\n\nPRE-VERIFIED GROUND TRUTH (use this exact computed result and never contradict it):\n${intelligence.exactVerificationHint}`;
    }
    if (intelligence.needsMathOrLogicVerify && !isTurboFastPath) {
      systemInstruction = `${systemInstruction}\n\nPRECISION CHECK: Silently verify every numeric step, sign, unit, and logical edge case via an independent check before writing your final answer.`;
    }

    // Tier-scaled context memory: Free Flash Mini (4) < Turbo (8) < Starter (12) < Plus (14) < Pro (16) < Sovereign (20) < Max (22) < Max 2 (24)
    const historyWindow =
      perfMode === 'quick' && !isLockedFlagship
        ? 4
        : perfMode === 'deep' || perfMode === 'plan'
        ? Math.max(14, profile.historyWindow)
        : profile.historyWindow;
    const maxHistoryChars =
      perfMode === 'quick' && !isLockedFlagship
        ? 1000
        : perfMode === 'deep' || perfMode === 'plan'
        ? Math.max(4800, profile.maxHistoryChars)
        : profile.maxHistoryChars;
    const contents: Content[] = compactConversationHistory(
      params.history,
      historyWindow,
      maxHistoryChars
    ).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    }));

    // Build current user turn parts (skip attachment loop entirely on Turbo fast-path)
    if (params.attachments.length === 0) {
      contents.push({
        role: 'user',
        parts: [{ text: trimmedMessage || 'Hello' }],
      });
    } else {
      const userParts: Part[] = [];
      for (const att of params.attachments) {
        if ((att.kind === 'image' || att.kind === 'pdf') && att.base64Data) {
          userParts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        } else if (att.extractedText) {
          userParts.push({
            text: `[Attached ${att.kind.toUpperCase()} File: "${att.name}" (${att.summary ?? ''})]\n${att.extractedText}`,
          });
        }
      }
      userParts.push({
        text: trimmedMessage || 'Please analyze the attached file(s) in detail.',
      });
      contents.push({
        role: 'user',
        parts: userParts,
      });
    }

    const tools: Array<Record<string, unknown>> = [];
    if (useSearch) {
      tools.push({ googleSearch: {} });
    }
    if (hasUrlInMessage) {
      tools.push({ urlContext: {} });
    }

    const THINKING_RANK: Record<'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH', number> = {
      MINIMAL: 0,
      LOW: 1,
      MEDIUM: 2,
      HIGH: 3,
      XHIGH: 4,
    };
    const isShortSimplePrompt =
      trimmedMessage.length <= 160 &&
      !intelligence.needsMathOrLogicVerify &&
      !intelligence.needsCodeVerify &&
      !isGameRequest &&
      !isWebBuildRequest;
    const profileFloorThinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH' =
      isLockedFlagship && isShortSimplePrompt && profile.defaultThinking === 'MEDIUM'
        ? 'LOW'
        : profile.defaultThinking;
    const preferredThinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH' =
      isLockedFlagship &&
      THINKING_RANK[profileFloorThinking] > THINKING_RANK[intelligence.recommendedThinking]
        ? profileFloorThinking
        : intelligence.recommendedThinking;

    const attempts: Array<{
      model: string;
      withTools: boolean;
      thinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
      timeoutMs: number;
      delayMs?: number;
      note?: string;
    }> = [];

    const hydrogenInCooldown = Date.now() < hydrogenCooldownUntil;
    const isHeavyBuild = isGameRequest || isWebBuildRequest;
    const fastLiteTimeout = isHeavyBuild ? 24_000 : perfMode === 'quick' ? 7_500 : 10_000;
    const litePrimaryThinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' =
      isHeavyBuild
        ? 'MEDIUM'
        : preferredThinking === 'XHIGH' || preferredThinking === 'HIGH'
        ? 'MEDIUM'
        : preferredThinking;
    // Preserve true ThinkingLevel.XHIGH on gemini-4-hydrogen for frontier complex proofs/reasoning
    const hydrogenPrimaryThinking: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH' =
      preferredThinking === 'MINIMAL' ? 'LOW' : preferredThinking;
    const hydrogenBaseTimeout = isMax2Overpowered
      ? isHeavyBuild || hydrogenPrimaryThinking === 'XHIGH'
        ? 45_000
        : 32_000
      : hydrogenPrimaryThinking === 'XHIGH'
      ? 42_000
      : isHeavyBuild
      ? hydrogenPrimaryThinking === 'HIGH'
        ? 36_000
        : 24_000
      : hydrogenPrimaryThinking === 'HIGH'
      ? 26_000
      : hydrogenPrimaryThinking === 'MEDIUM'
      ? 14_000
      : 10_000;

    const searchFallbackNote =
      tools.length > 0
        ? 'Live web search is temporarily busy, so this response uses model knowledge directly.\n\n'
        : undefined;

    const isSovereignOrPinnacle =
      profile.definition.minTier === 'sovereign' ||
      profile.definition.category === 'pinnacle' ||
      profile.definition.category === 'early_access';
    const paidServerKeyActive =
      String(process.env.PAID_GEMINI_API_KEY || '').trim().toLowerCase() === 'true';
    const personalKeyTrimmed = (params.apiKeyOverride || '').trim();
    const personalKeyHash = personalKeyTrimmed ? hashKeyForCooldown(personalKeyTrimmed) : '';
    const personalNeonEligible =
      Boolean(personalKeyHash) &&
      Date.now() >= (personalNeonCooldownUntil.get(personalKeyHash) ?? 0);

    // Guest & personal Gemini API keys use public Google AI Studio model IDs directly
    // (gemini-3-flash-preview & gemini-3.1-flash-lite-preview) so they stream live on Attempt #1
    // with zero wasted internal-model 404/403 hops and zero fallback to the owner's private key.
    if (usingGuestKey || Boolean(personalKeyTrimmed)) {
      if (tools.length > 0) {
        attempts.push({
          model: 'gemini-3-flash-preview',
          withTools: true,
          thinking: 'LOW',
          timeoutMs: Math.max(18_000, fastLiteTimeout),
        });
      }
      attempts.push({
        model: 'gemini-3-flash-preview',
        withTools: false,
        thinking: needsComplexAccuracy ? 'MEDIUM' : 'LOW',
        timeoutMs: Math.max(18_000, fastLiteTimeout),
        delayMs: 0,
        note: tools.length > 0 ? searchFallbackNote : undefined,
      });
      attempts.push({
        model: 'gemini-3.1-flash-lite-preview',
        withTools: false,
        thinking: 'LOW',
        timeoutMs: Math.max(16_000, fastLiteTimeout),
        delayMs: 400,
        note: tools.length > 0 ? searchFallbackNote : undefined,
      });
      // Universal compatibility fallback across all guest & personal keys
      attempts.push({
        model: 'gemini-2.5-flash',
        withTools: false,
        thinking: 'LOW',
        timeoutMs: Math.max(16_000, fastLiteTimeout),
        delayMs: 250,
        note: tools.length > 0 ? searchFallbackNote : undefined,
      });
    } else {
      if ((paidServerKeyActive || personalNeonEligible) && isSovereignOrPinnacle) {
        attempts.push({
          model: 'gemini-4-neon',
          withTools: tools.length > 0,
          thinking: hydrogenPrimaryThinking,
          timeoutMs: Math.max(24_000, hydrogenBaseTimeout),
        });
      }
      if (tools.length > 0) {
        if (!hydrogenInCooldown) {
          attempts.push({
            model: 'gemini-4-hydrogen',
            withTools: true,
            thinking: isMax2Overpowered ? 'HIGH' : 'LOW',
            timeoutMs: isMax2Overpowered ? 24_000 : 12_000,
          });
          attempts.push({
            model: 'gemini-3-flash-preview',
            withTools: false,
            thinking: 'LOW',
            timeoutMs: 16_000,
            delayMs: 0,
            note: searchFallbackNote,
          });
          attempts.push({
            model: 'gemini-3.1-flash-lite',
            withTools: false,
            thinking: 'LOW',
            timeoutMs: 12_000,
            delayMs: 400,
            note: searchFallbackNote,
          });
        } else {
          attempts.push({
            model: 'gemini-3-flash-preview',
            withTools: true,
            thinking: 'LOW',
            timeoutMs: 16_000,
          });
          attempts.push({
            model: 'gemini-3-flash-preview',
            withTools: false,
            thinking: 'LOW',
            timeoutMs: 16_000,
            delayMs: 300,
            note: searchFallbackNote,
          });
        }
      } else if (activeModel === 'gemini-4-hydrogen' && !hydrogenInCooldown) {
        attempts.push({
          model: 'gemini-4-hydrogen',
          withTools: false,
          thinking: hydrogenPrimaryThinking,
          timeoutMs: hydrogenBaseTimeout,
        });
        attempts.push({
          model: 'gemini-3-flash-preview',
          withTools: false,
          thinking: needsComplexAccuracy ? 'MEDIUM' : 'LOW',
          timeoutMs: Math.max(18_000, fastLiteTimeout),
          delayMs: 0,
        });
        attempts.push({
          model: 'gemini-3.1-flash-lite',
          withTools: false,
          thinking: litePrimaryThinking,
          timeoutMs: isHeavyBuild ? 26_000 : 12_000,
          delayMs: 400,
        });
      } else {
        attempts.push({
          model: 'gemini-3.1-flash-lite',
          withTools: false,
          thinking: litePrimaryThinking,
          timeoutMs: fastLiteTimeout,
        });
        attempts.push({
          model: 'gemini-3-flash-preview',
          withTools: false,
          thinking: 'LOW',
          timeoutMs: Math.max(18_000, fastLiteTimeout),
          delayMs: 0,
        });
        attempts.push({
          model: 'gemini-4-hydrogen',
          withTools: false,
          thinking: hydrogenPrimaryThinking === 'HIGH' ? 'MEDIUM' : hydrogenPrimaryThinking,
          timeoutMs: Math.max(12_000, hydrogenBaseTimeout),
          delayMs: 400,
        });
      }

      // Universal compatibility fallback for owner key if preview/internal IDs are throttled
      attempts.push({
        model: 'gemini-3-flash-preview',
        withTools: false,
        thinking: 'LOW',
        timeoutMs: Math.max(18_000, fastLiteTimeout),
        delayMs: 0,
        note: searchFallbackNote,
      });
      attempts.push({
        model: 'gemini-2.5-flash',
        withTools: false,
        thinking: 'LOW',
        timeoutMs: Math.max(16_000, fastLiteTimeout),
        delayMs: 250,
        note: searchFallbackNote,
      });
    }

    const seenUris = new Set<string>();
    const sources: SourceCitation[] = [];
    let emittedAnyToken = false;
    let firstTokenMs: number | undefined;
    let lastError: Error | null = null;
    let initialStatusSent = false;

    const emitInitialStatus = () => {
      if (initialStatusSent) return;
      initialStatusSent = true;
      if (perfMode === 'quick') {
        callbacks.onStatus?.({
          label: `Hyper Speed · ${profile.definition.shortLabel}`,
          detail: 'Super-fast verified lane',
        });
        return;
      }
      if (perfMode === 'plan') {
        callbacks.onStatus?.({
          label: `Plan Mode · ${profile.definition.shortLabel}`,
          detail: 'Designing architecture & build roadmap',
        });
        return;
      }
      if (perfMode === 'deep') {
        callbacks.onStatus?.({
          label: `Max Mode · ${profile.definition.shortLabel}`,
          detail: isHeavyBuild ? 'Studio App Builder · Deep Verification' : 'Deep reasoning & accuracy check',
        });
        return;
      }
      if (isTurboFastPath) {
        callbacks.onStatus?.({
          label: `Running ${profile.definition.shortLabel}`,
          detail: 'Pre-warmed fast lane',
        });
        return;
      }
      callbacks.onStatus?.({
        label: `Running ${profile.definition.shortLabel}`,
        detail: `${modeDef.label}${profile.definition.earlyAccess ? ' · Day-0 Early Access' : ''}`,
      });
      if (params.attachments.length > 0) {
        callbacks.onStatus?.({
          label: `Inspecting ${params.attachments.length} attached file${params.attachments.length === 1 ? '' : 's'}`,
          detail: params.attachments.map((a) => a.name).join(', ').slice(0, 90),
        });
      }
      if (useSearch) {
        callbacks.onStatus?.({
          label: 'Searching live web sources',
          detail: 'Retrieving current facts & verifiable links',
        });
      } else if (hasUrlInMessage) {
        callbacks.onStatus?.({
          label: 'Reading linked webpage context',
        });
      } else if (params.mode === 'thinking') {
        callbacks.onStatus?.({
          label: 'Working through multi-step reasoning',
        });
      } else if (params.mode === 'coding') {
        callbacks.onStatus?.({
          label: 'Designing architecture & checking edge cases',
        });
      } else if (params.mode === 'data') {
        callbacks.onStatus?.({
          label: 'Analyzing data & computing insights',
        });
      } else if (params.mode === 'creative') {
        callbacks.onStatus?.({
          label: 'Brainstorming standout concepts & structure',
        });
      } else if (params.mode === 'study') {
        callbacks.onStatus?.({
          label: 'Breaking down concepts & clear examples',
        });
      }
    };

    for (let mIdx = 0; mIdx < attempts.length; mIdx++) {
      if (params.signal?.aborted) {
        finalizeMetrics('cancelled');
        callbacks.onDone({
          model: profile.definition.id,
          provider: 'apexnova',
          sources,
          durationMs: Date.now() - startedAt,
        });
        return;
      }

      const attempt = attempts[mIdx];
      if (attempt.delayMs) {
        const jitter = Math.floor(Math.random() * 120);
        await sleepWithAbort(attempt.delayMs + jitter, params.signal);
        if (params.signal?.aborted) {
          finalizeMetrics('cancelled');
          callbacks.onDone({
            model: profile.definition.id,
            provider: 'apexnova',
            sources,
            durationMs: Date.now() - startedAt,
          });
          return;
        }
      }

      const currentModel = attempt.model;
      const thinkingLevel = resolveThinkingLevel(currentModel, attempt.thinking);
      // Only append the search-fallback disclaimer when search was requested and fell back to non-tool mode
      const effectiveInstruction =
        useSearch && !attempt.withTools
          ? `${systemInstruction}\n\nIMPORTANT: Live web search is unavailable for this request. Do NOT fabricate URLs or claim you searched the live web. Be transparent about knowledge cutoffs or uncertainty.`
          : systemInstruction;

      // Task-calibrated temperature: sharper deterministic precision for math/code/data/search,
      // expressive creativity for creative mode, balanced clarity for general chat — zero latency cost.
      const calibratedTemperature =
        params.mode === 'creative'
          ? 0.85
          : params.mode === 'coding' ||
            params.mode === 'data' ||
            params.mode === 'thinking' ||
            needsComplexAccuracy ||
            useSearch
          ? 0.2
          : 0.45;

      // Gemini 4 models strictly forbid temperature, topP, topK, and candidateCount.
      // Gemini 2.5 models do not use ThinkingLevel enum strings, so omit thinkingConfig there.
      // Omit maxOutputTokens so reasoning tokens never starve response output.
      const isGemini4Model = currentModel.startsWith('gemini-4-');
      const isGemini25Model = currentModel.startsWith('gemini-2.5-');
      const config: Record<string, unknown> = {
        systemInstruction: effectiveInstruction,
      };
      if (!isGemini25Model) {
        config.thinkingConfig = {
          thinkingLevel,
        };
      }
      if (!isGemini4Model) {
        config.temperature = calibratedTemperature;
      }
      if (attempt.withTools && tools.length > 0) {
        config.tools = tools;
      }

      let progressPulseTimer: ReturnType<typeof setInterval> | null = null;
      const stopProgressPulse = () => {
        if (progressPulseTimer) {
          clearInterval(progressPulseTimer);
          progressPulseTimer = null;
        }
      };

      try {
        // Preview Gemini 3 models live on v1beta; route them to a v1beta client automatically.
        const attemptClient =
          currentModel.endsWith('-preview') && !usingGuestKey && !personalKeyTrimmed
            ? createGeminiClient({ preferGuestKey: false, apiVersion: 'v1beta' })
            : ai;
        // Wire-first launch: dispatch upstream stream request BEFORE writing SSE status frames
        const streamPromise = attemptClient.models.generateContentStream({
          model: currentModel,
          contents,
          config,
        });

        emitInitialStatus();

        // Emit helpful live progress updates during deep reasoning / AAA game architecture
        if (attempt.thinking === 'HIGH' || attempt.thinking === 'XHIGH' || isGameRequest) {
          const steps = isGameRequest
            ? [
                'Architecting 60fps game loop, sprites & physics',
                'Designing enemies, boss phases & upgrade shop',
                'Wiring Web Audio synthesizer & responsive controls',
                'Verifying zero-crash syntax & writing full build',
              ]
            : [
                'Reasoning through architecture & edge cases',
                'Cross-checking accuracy & calculations',
                'Synthesizing complete high-precision answer',
              ];
          let pulseIdx = 0;
          progressPulseTimer = setInterval(() => {
            if (emittedAnyToken || params.signal?.aborted) {
              stopProgressPulse();
              return;
            }
            const stepLabel = steps[Math.min(pulseIdx, steps.length - 1)];
            pulseIdx += 1;
            callbacks.onStatus?.({
              label: stepLabel,
              detail: `${((Date.now() - startedAt) / 1000).toFixed(1)}s elapsed`,
            });
          }, 3500);
        }

        const stream = await raceWithTimeout(streamPromise, attempt.timeoutMs, 'FIRST_TOKEN_TIMEOUT');
        lastUpstreamActivityAt = Date.now();

        let noteSent = false;
        let announcedWriting = false;

        const iterator = stream[Symbol.asyncIterator]();
        while (true) {
          if (params.signal?.aborted) {
            break;
          }

          // Enforce leak-free watchdog before first token arrives; once streaming starts allow normal pace
          const nextResult = emittedAnyToken
            ? await iterator.next()
            : await raceWithTimeout(iterator.next(), attempt.timeoutMs, 'FIRST_TOKEN_TIMEOUT');

          if (nextResult.done) break;
          const chunk = nextResult.value;

          // Extract grounding citations only when tools were enabled
          if (attempt.withTools) {
            const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(groundingChunks)) {
              let added = false;
              for (const gc of groundingChunks) {
                const web = (gc as { web?: { uri?: string; title?: string } }).web;
                if (web?.uri && !seenUris.has(web.uri)) {
                  seenUris.add(web.uri);
                  sources.push({
                    title: web.title?.trim() || extractDomain(web.uri) || 'Web Source',
                    uri: web.uri,
                    domain: extractDomain(web.uri),
                  });
                  added = true;
                }
              }
              if (added) {
                callbacks.onStatus?.({
                  label: `Verified ${sources.length} web source${sources.length === 1 ? '' : 's'}`,
                  detail: sources[sources.length - 1]?.domain || undefined,
                });
                callbacks.onSources?.([...sources]);
              }
            }
          }

          const deltaText = chunk.text;
          if (typeof deltaText === 'string' && deltaText.length > 0) {
            if (!announcedWriting) {
              stopProgressPulse();
              announcedWriting = true;
              firstTokenMs = Date.now() - startedAt;
              lastUpstreamActivityAt = Date.now();
              callbacks.onStatus?.({
                label: 'Streaming response',
                detail: `${(firstTokenMs / 1000).toFixed(2)}s to first token`,
              });
            }
            if (attempt.note && !noteSent) {
              noteSent = true;
              callbacks.onDelta(`> *${attempt.note.trim()}*\n\n`);
            }
            emittedAnyToken = true;
            callbacks.onDelta(deltaText);
          }
        }

        stopProgressPulse();

        if (!emittedAnyToken && !params.signal?.aborted && mIdx < attempts.length - 1) {
          callbacks.onStatus?.({
            label: 'Switching to backup AI engine',
            detail: 'Ensuring fast response',
          });
          continue;
        }

        lastUpstreamActivityAt = Date.now();
        if (currentModel === 'gemini-4-hydrogen') {
          hydrogenDailyQuotaExhausted = false;
        }
        finalizeMetrics(params.signal?.aborted ? 'cancelled' : 'ok', firstTokenMs);
        callbacks.onDone({
          model: profile.definition.id,
          provider: 'apexnova',
          sources,
          durationMs: Date.now() - startedAt,
        });
        return;
      } catch (err) {
        stopProgressPulse();
        if (params.signal?.aborted) {
          finalizeMetrics('cancelled');
          callbacks.onDone({
            model: profile.definition.id,
            provider: 'apexnova',
            sources,
            durationMs: Date.now() - startedAt,
          });
          return;
        }
        const rawErr = err instanceof Error ? err.message : String(err);
        logSanitizedUpstreamError(`stream:${currentModel}#${mIdx + 1}`, err);
        if (currentModel === 'gemini-4-hydrogen' && rawErr !== 'FIRST_TOKEN_TIMEOUT' && !attempt.withTools) {
          if (isDailyQuotaError(rawErr)) {
            hydrogenDailyQuotaExhausted = true;
            hydrogenCooldownUntil = Date.now() + 60_000;
          } else if (/(429|503|404|unavailable|resource_exhausted|overloaded)/i.test(rawErr)) {
            hydrogenCooldownUntil = Date.now() + 10_000;
          }
        }
        lastError =
          rawErr === 'FIRST_TOKEN_TIMEOUT'
            ? new Error('The AI engine took too long to respond. Please retry.')
            : formatGeminiError(err);

        const isInvalidKeyErr = /(api_key_invalid|unauthenticated)/i.test(rawErr);
        const isModelAccessRejection =
          (currentModel.startsWith('gemini-4-') || currentModel === 'gemini-3.1-flash-lite') &&
          /(permission_denied|403|billing|paid|404|not_found|429|quota|resource_exhausted)/i.test(rawErr);
        if (currentModel === 'gemini-4-neon' && isModelAccessRejection && personalKeyHash) {
          personalNeonCooldownUntil.set(personalKeyHash, Date.now() + 10 * 60_000);
        }
        const authErr = isInvalidKeyErr || (isAuthError(rawErr) && !isModelAccessRejection);

        // Strict credential separation: Guest Mode MUST NEVER fail over to the owner's private GEMINI_API_KEY.
        void switchedToPrimaryKey;

        const canFailover = !emittedAnyToken && mIdx < attempts.length - 1 && !authErr;
        if (canFailover) {
          const nextAttempt = attempts[mIdx + 1];
          const retryAfter = parseRetryAfterMs(rawErr);
          if (retryAfter && (!nextAttempt.delayMs || retryAfter > nextAttempt.delayMs)) {
            nextAttempt.delayMs = retryAfter;
          }
          callbacks.onStatus?.({
            label:
              nextAttempt.model !== currentModel
                ? 'Routing to high-availability ApexNova engine'
                : `High demand — retrying automatically (${mIdx + 2}/${attempts.length})`,
            detail:
              rawErr === 'FIRST_TOKEN_TIMEOUT'
                ? 'Avoiding delay'
                : 'Clearing brief upstream spike',
          });
          continue;
        }
        finalizeMetrics('error');
        callbacks.onError(lastError);
        return;
      }
    }

    finalizeMetrics('error');
    callbacks.onError(lastError ?? new Error('Unable to generate a response right now.'));
  }

  async transcribeAudio(base64Audio: string, mimeType: string): Promise<string> {
    const betaAi = createGeminiBetaClient();
    const cleanedBase64 = base64Audio.replace(/^data:[^;]+;base64,/i, '').trim();
    const normalizedMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';
    const safeMime =
      normalizedMime === 'audio/x-m4a'
        ? 'audio/mp4'
        : normalizedMime === 'audio/mpeg'
        ? 'audio/mp3'
        : normalizedMime;

    const attempts: Array<{ model: string; useBeta: boolean }> = [
      { model: 'gemini-3.5-transcribe', useBeta: true },
      { model: 'gemini-3.5-transcribe', useBeta: false },
      { model: 'gemini-3.1-flash-lite', useBeta: true },
    ];

    let lastErr: unknown = null;
    for (const attempt of attempts) {
      try {
        const client = attempt.useBeta ? betaAi : createGeminiClient();
        const response = await client.models.generateContent({
          model: attempt.model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanedBase64,
                },
              },
              {
                text: 'Transcribe the spoken words in this audio accurately into clean plain text. Output only the spoken transcript without timestamps or commentary. If the audio is silent or unintelligible, return an empty string.',
              },
            ],
          },
        });
        return (response.text ?? '').trim();
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/(permission_denied|api_key_invalid)/i.test(msg)) {
          throw formatGeminiError(err);
        }
      }
    }
    throw formatGeminiError(lastErr ?? new Error('Audio transcription failed.'));
  }

  async synthesizeSpeech(
    text: string,
    voiceName: VoiceName,
    voiceStyle: VoiceStyleId = 'warm'
  ): Promise<{ audioBase64: string; mimeType: string }> {
    const betaAi = createGeminiBetaClient();
    // Strip markdown formatting for cleaner natural speech
    const cleanText = text
      .replace(/```[\s\S]*?```/g, ' [code block omitted] ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[#*_~>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2200);

    if (!cleanText) {
      throw new Error('No readable text content available for speech synthesis.');
    }

    const styleMap: Record<VoiceStyleId, string> = {
      warm: 'Warm, empathetic, natural, conversational AI assistant',
      crisp: 'Crisp, clear, articulate, concise narrator',
      energetic: 'Upbeat, bright, engaging, enthusiastic collaborator',
      calm: 'Calm, gentle, measured, reassuring voice',
      formal: 'Formal, poised, authoritative, executive, and articulate professional speaker',
    };

    const runTtsAttempt = async (withSpeechMetadata: boolean) => {
      const part: Record<string, unknown> = withSpeechMetadata
        ? {
            text: cleanText,
            speechMetadata: {
              style: styleMap[voiceStyle] || styleMap.warm,
            },
          }
        : {
            text: cleanText,
          };

      const response = await betaAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [part as unknown as Part],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (!base64Audio) {
        throw new Error('Speech synthesis returned no audio data.');
      }
      return {
        audioBase64: base64Audio,
        mimeType: inlineData?.mimeType || 'audio/wav',
      };
    };

    try {
      return await runTtsAttempt(true);
    } catch (firstErr) {
      const rawMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (/(unknown name|invalid_argument|speechmetadata)/i.test(rawMsg)) {
        try {
          return await runTtsAttempt(false);
        } catch (secondErr) {
          throw formatGeminiError(secondErr);
        }
      }
      throw formatGeminiError(firstErr);
    }
  }

  async generateVectorVisual(
    prompt: string,
    aspectRatio: '1:1' | '16:9' | '4:3' | '3:4',
    style: string,
    apiKeyOverride?: string
  ): Promise<{ svg: string; title: string; description: string }> {
    const ai = createGeminiClient(apiKeyOverride ? { apiKeyOverride } : undefined);
    const dimensions =
      aspectRatio === '16:9'
        ? { w: 1280, h: 720 }
        : aspectRatio === '4:3'
        ? { w: 1024, h: 768 }
        : aspectRatio === '3:4'
        ? { w: 768, h: 1024 }
        : { w: 1024, h: 1024 };

    const promptContent = `Design a vivid, museum-grade, self-contained SVG artwork for the user's exact request:
Prompt: "${prompt}"
Visual style: ${style}
Canvas viewBox: "0 0 ${dimensions.w} ${dimensions.h}"

Strict Craft, Speed & XML Validity Requirements:
- Return a complete, strictly well-formed XML <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimensions.w} ${dimensions.h}">...</svg>.
- Keep the SVG crisp, expressive, and compact (12–22 clean layered shapes/paths with <defs><linearGradient>/<radialGradient>, under 4500 characters total) so it renders fast and cleanly without truncation.
- Compose multi-layer scenery: atmospheric sky/background gradient, mid-ground silhouettes/environment, an unmistakable central hero subject with lighting highlights, shadows, rim glow, and foreground depth.
- Use valid XML escaping (&amp; instead of bare &), valid numeric coordinates, and clean closed tags.
- NEVER include watermarks, AI brand badges, "Gemini" text, <script>, <foreignObject>, <image>, external hrefs, or event handlers.`;

    let responseText = '{}';
    try {
      const response = await raceWithTimeout(
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: promptContent,
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Short descriptive title for the visual' },
                description: { type: Type.STRING, description: 'Brief 1-sentence caption' },
                svg: { type: Type.STRING, description: 'Complete valid standalone SVG markup' },
              },
              required: ['title', 'description', 'svg'],
            },
          },
        }),
        32_000,
        'VISUAL_TIMEOUT'
      );
      responseText = (response.text ?? '{}').trim();
    } catch (err) {
      throw formatGeminiError(err);
    }

    try {
      const parsed = parseJsonObjectSafe<{
        title?: string;
        description?: string;
        svg?: string;
      }>(responseText);

      const sanitizedSvg = sanitizeSvgMarkup(parsed.svg, dimensions.w, dimensions.h);
      if (!sanitizedSvg) {
        throw new Error('Generated artwork did not produce a valid SVG document. Please retry.');
      }

      return {
        title: parsed.title?.trim() || 'Generated Visual',
        description: parsed.description?.trim() || prompt,
        svg: sanitizedSvg,
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  async extractMemories(
    userMessage: string,
    existingMemories: string[]
  ): Promise<Array<{ content: string; category: 'preference' | 'fact' | 'project' | 'style' }>> {
    const ai = createGeminiClient();
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Analyze this user message and extract ONLY durable, genuinely useful, non-sensitive user preferences, long-term facts, ongoing projects, or communication style preferences worth remembering across future conversations.

STRICT PRIVACY RULES:
- NEVER extract passwords, API keys, secrets, credit cards, phone numbers, street addresses, IDs, or private medical/financial details.
- NEVER extract transient one-off questions (e.g., "What is the capital of France?").
- Do NOT duplicate any existing memory listed below.
- If nothing durable and non-sensitive is present, return an empty array [].

Existing memories:
${existingMemories.length > 0 ? existingMemories.map((m) => `- ${m}`).join('\n') : '(none)'}

User message:
"${userMessage.slice(0, 1500)}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                content: { type: Type.STRING, description: 'Concise third-person memory statement (max 140 chars)' },
                category: { type: Type.STRING, description: 'One of: preference, fact, project, style' },
              },
              required: ['content', 'category'],
            },
          },
        },
      });

      const list = JSON.parse((response.text ?? '[]').trim()) as Array<{
        content?: string;
        category?: string;
      }>;
      if (!Array.isArray(list)) return [];

      const validCats = new Set(['preference', 'fact', 'project', 'style']);
      return list
        .filter((item) => typeof item.content === 'string' && item.content.trim().length > 4)
        .slice(0, 3)
        .map((item) => ({
          content: item.content!.trim().slice(0, 240),
          category: (validCats.has(item.category ?? '')
            ? item.category
            : 'preference') as 'preference' | 'fact' | 'project' | 'style',
        }));
    } catch {
      return [];
    }
  }

  async generateConversationTitle(firstMessage: string): Promise<string> {
    const ai = createGeminiClient();
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Create a clean, concise 3-to-6 word title summarizing this user prompt. Return ONLY the plain title with no quotes, no trailing period, and no markdown:\n\n"${firstMessage.slice(0, 400)}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const title = (response.text ?? '').replace(/^["'\s#*]+|["'\s.]+$/g, '').trim();
      return title.slice(0, 80) || firstMessage.slice(0, 48);
    } catch {
      return firstMessage.slice(0, 48).trim() || 'New Conversation';
    }
  }

  /**
   * Calm Planner Advisor (Consent-Driven AI: "Asks, Never Forces")
   * Detects mental overload, energy mismatch, and back-to-back crowding,
   * returning concrete proposals the user can Accept or Dismiss.
   */
  async adviseCalmSchedule(params: {
    energy: EnergyLevel;
    date: string;
    tasks: Array<Pick<PlannerTask, 'id' | 'title' | 'startTime' | 'durationMinutes' | 'bufferMinutes' | 'energy' | 'kind' | 'completed'>>;
  }): Promise<{
    overloadLevel: 'calm' | 'balanced' | 'near_capacity' | 'overloaded';
    summary: string;
    proposals: PlannerProposal[];
  }> {
    const ai = createGeminiClient();
    const openTasks = params.tasks.filter((t) => !t.completed);
    const tomorrow = (() => {
      const d = new Date(`${params.date}T12:00:00`);
      d.setDate(d.getDate() + 1);
      return d.toISOString().slice(0, 10);
    })();

    const prompt = `You are APEXNOVA Calm Planner, a humane, consent-driven scheduling advisor.
Philosophy:
- Protect mental energy and prevent burnout.
- Match High-energy tasks to High mental energy; when the user reports Low energy, gently suggest deferring or breaking down High-energy work.
- Protect breathing space between back-to-back tasks (suggest 10–15 min recovery buffers or a short reset block).
- NEVER sound pushy or guilt-tripping. Every suggestion is a gentle proposal asking for consent.

Date: ${params.date} (Tomorrow: ${tomorrow})
User's current mental energy: ${params.energy.toUpperCase()}
Today's open tasks (${openTasks.length}):
${openTasks.length > 0 ? JSON.stringify(openTasks, null, 2) : '(No tasks scheduled yet)'}

Analyze the day and return:
1. overloadLevel: "calm" | "balanced" | "near_capacity" | "overloaded"
2. summary: 1–2 calm, human sentences assessing energy alignment, workload, and breathing space.
3. proposals: Up to 4 specific, actionable proposals using actions:
   - "add_buffer": add recovery bufferMinutes to a task (set targetTaskId + suggestedBufferMinutes)
   - "move": move a task to a better time slot (set targetTaskId + suggestedStartTime in HH:MM 24h format)
   - "defer": move a demanding task to tomorrow (set targetTaskId + suggestedDate="${tomorrow}")
   - "add_breathing": insert a 15-min recovery/breathing break (set suggestedStartTime + suggestedDurationMinutes)
   - "split": shorten an overly long block to protect focus (set targetTaskId + suggestedDurationMinutes)`;

    const plannerModels: Array<{ model: string; level: ThinkingLevel }> = [
      { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.MINIMAL },
      { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
    ];
    let responseText = '{}';
    let lastErr: unknown = null;

    for (let i = 0; i < plannerModels.length; i++) {
      try {
        const { model, level } = plannerModels[i];
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: level },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overloadLevel: {
                  type: Type.STRING,
                  description: 'calm | balanced | near_capacity | overloaded',
                },
                summary: { type: Type.STRING },
                proposals: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      action: {
                        type: Type.STRING,
                        description: 'move | add_buffer | defer | add_breathing | split',
                      },
                      targetTaskId: { type: Type.STRING },
                      title: { type: Type.STRING },
                      reason: { type: Type.STRING },
                      suggestedStartTime: { type: Type.STRING },
                      suggestedDate: { type: Type.STRING },
                      suggestedBufferMinutes: { type: Type.NUMBER },
                      suggestedDurationMinutes: { type: Type.NUMBER },
                    },
                    required: ['id', 'action', 'title', 'reason'],
                  },
                },
              },
              required: ['overloadLevel', 'summary', 'proposals'],
            },
          },
        });
        responseText = (response.text ?? '{}').trim();
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (i === plannerModels.length - 1) {
          throw formatGeminiError(err);
        }
      }
    }
    if (lastErr) throw formatGeminiError(lastErr);

    try {
      const parsed = JSON.parse(responseText) as {
        overloadLevel?: string;
        summary?: string;
        proposals?: Array<Partial<PlannerProposal>>;
      };

      const validLevels = new Set(['calm', 'balanced', 'near_capacity', 'overloaded']);
      const validActions = new Set(['move', 'add_buffer', 'defer', 'add_breathing', 'split']);
      const overloadLevel = (validLevels.has(parsed.overloadLevel ?? '')
        ? parsed.overloadLevel
        : 'balanced') as 'calm' | 'balanced' | 'near_capacity' | 'overloaded';

      const proposals: PlannerProposal[] = Array.isArray(parsed.proposals)
        ? parsed.proposals
            .filter((p) => typeof p.title === 'string' && p.title.trim().length > 0)
            .slice(0, 4)
            .map((p, idx) => ({
              id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `prop_${Date.now()}_${idx}`,
              action: (validActions.has(p.action ?? '') ? p.action : 'add_buffer') as PlannerProposal['action'],
              targetTaskId: typeof p.targetTaskId === 'string' && p.targetTaskId.trim() ? p.targetTaskId.trim() : undefined,
              title: String(p.title).trim().slice(0, 140),
              reason: String(p.reason ?? 'Protects your mental energy and focus.').trim().slice(0, 260),
              suggestedStartTime:
                typeof p.suggestedStartTime === 'string' && /^\d{2}:\d{2}$/.test(p.suggestedStartTime)
                  ? p.suggestedStartTime
                  : undefined,
              suggestedDate:
                typeof p.suggestedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.suggestedDate)
                  ? p.suggestedDate
                  : undefined,
              suggestedBufferMinutes:
                typeof p.suggestedBufferMinutes === 'number'
                  ? Math.max(5, Math.min(60, Math.round(p.suggestedBufferMinutes)))
                  : undefined,
              suggestedDurationMinutes:
                typeof p.suggestedDurationMinutes === 'number'
                  ? Math.max(10, Math.min(240, Math.round(p.suggestedDurationMinutes)))
                  : undefined,
            }))
        : [];

      return {
        overloadLevel,
        summary:
          parsed.summary?.trim() ||
          'Your schedule looks thoughtfully paced. Keep small buffers between deep focus blocks.',
        proposals,
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  /**
   * AI Natural-Language Calm Day Builder
   * Turns a messy brain dump into a realistic, energy-matched schedule with built-in breathing space.
   */
  async buildCalmPlanFromText(params: {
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
    const ai = createGeminiClient();
    const prompt = `Convert the user's brain dump into a calm, realistic, humane schedule for ${params.date}.
User's current mental energy: ${params.energy.toUpperCase()}.
Rules:
- Schedule demanding ("high" energy) work only in realistic blocks (30–60 min) with at least 10–15 min bufferMinutes after them.
- Include at least one intentional "breathing" recovery break if there are 3+ tasks.
- Avoid packing tasks back-to-back. Start around 09:00 unless the user specifies times.
- Return up to 7 well-paced items in chronological HH:MM (24h) order.

User brain dump:
"${params.text.slice(0, 1500)}"`;

    const builderModels: Array<{ model: string; level: ThinkingLevel }> = [
      { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.MINIMAL },
      { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
    ];
    let responseText = '{}';
    let lastErr: unknown = null;

    for (let i = 0; i < builderModels.length; i++) {
      try {
        const { model, level } = builderModels[i];
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: level },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rationale: { type: Type.STRING, description: '1-sentence calm explanation of how this plan protects energy' },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      notes: { type: Type.STRING },
                      startTime: { type: Type.STRING, description: 'HH:MM 24-hour format' },
                      durationMinutes: { type: Type.NUMBER },
                      bufferMinutes: { type: Type.NUMBER },
                      energy: { type: Type.STRING, description: 'high | medium | low' },
                      kind: { type: Type.STRING, description: 'focus | meeting | admin | breathing' },
                    },
                    required: ['title', 'startTime', 'durationMinutes', 'bufferMinutes', 'energy', 'kind'],
                  },
                },
              },
              required: ['rationale', 'tasks'],
            },
          },
        });
        responseText = (response.text ?? '{}').trim();
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (i === builderModels.length - 1) {
          throw formatGeminiError(err);
        }
      }
    }
    if (lastErr) throw formatGeminiError(lastErr);

    try {
      const parsed = JSON.parse(responseText) as {
        rationale?: string;
        tasks?: Array<Record<string, unknown>>;
      };

      const validEnergy = new Set(['high', 'medium', 'low']);
      const validKind = new Set(['focus', 'meeting', 'admin', 'breathing']);

      const tasks = Array.isArray(parsed.tasks)
        ? parsed.tasks
            .filter((t) => typeof t.title === 'string' && t.title.trim().length > 0)
            .slice(0, 7)
            .map((t) => ({
              title: String(t.title).trim().slice(0, 140),
              notes: typeof t.notes === 'string' ? t.notes.trim().slice(0, 400) : '',
              startTime:
                typeof t.startTime === 'string' && /^\d{2}:\d{2}$/.test(t.startTime)
                  ? t.startTime
                  : '09:30',
              durationMinutes: Math.max(5, Math.min(240, Math.round(Number(t.durationMinutes) || 30))),
              bufferMinutes: Math.max(0, Math.min(60, Math.round(Number(t.bufferMinutes) || 10))),
              energy: (validEnergy.has(String(t.energy)) ? t.energy : 'medium') as EnergyLevel,
              kind: (validKind.has(String(t.kind)) ? t.kind : 'focus') as
                | 'focus'
                | 'meeting'
                | 'admin'
                | 'breathing',
            }))
        : [];

      return {
        rationale:
          parsed.rationale?.trim() ||
          'Built an energy-paced schedule with intentional breathing space between focus blocks.',
        tasks,
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  /**
   * Smart Prompt Assistant: helps users refine vague prompts without overwriting intent.
   */
  async assistPrompt(params: {
    prompt: string;
    action: PromptAssistAction;
    mode: AIModeId;
  }): Promise<PromptAssistResult> {
    const ai = createGeminiClient();
    const modeLabel = MODE_MAP[params.mode]?.label ?? 'Instant';

    const actionDirective: Record<PromptAssistAction, string> = {
      improve:
        'Rewrite the prompt so it is clearer, sharper, and produces a much stronger AI answer while strictly preserving the user’s exact goal and meaning.',
      detailed:
        'Expand the prompt with helpful structure, specific constraints, output format, and quality criteria while preserving the user’s exact goal.',
      simpler:
        'Simplify the prompt so it is concise, direct, and easy to understand while preserving every core requirement.',
      examples:
        'Enhance the prompt by specifying concrete illustrative examples or sample input/output formats so the AI hits the exact style the user wants.',
      missing_info:
        'Keep the prompt close to the original (adding clean [placeholders] only where helpful) and focus on identifying the 2–4 most valuable missing details the user could provide for a much better answer.',
    };

    const instruction = `You are the APEXNOVA Smart Prompt Assistant.
Active mode: ${modeLabel}
Requested action: ${params.action}
Directive: ${actionDirective[params.action]}

Rules:
- NEVER change the user's underlying intent or invent unrelated goals.
- Return a ready-to-use improvedPrompt, a concise 1-sentence explanation of what improved, and up to 4 helpful missingInfo items (empty array if nothing major is missing).

User's original prompt:
"""
${params.prompt.slice(0, 2500)}
"""`;

    let responseText = '{}';
    try {
      // Resilient client automatically handles 503/timeout failover between gemini-4-hydrogen and flash-lite
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: instruction,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              improvedPrompt: { type: Type.STRING },
              explanation: { type: Type.STRING },
              missingInfo: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['improvedPrompt', 'explanation', 'missingInfo'],
          },
        },
      });
      responseText = (response.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
    } catch (err) {
      throw formatGeminiError(err);
    }

    const parsed = JSON.parse(responseText || '{}') as {
      improvedPrompt?: string;
      explanation?: string;
      missingInfo?: unknown;
    };

    return {
      improvedPrompt: (parsed.improvedPrompt || params.prompt).trim(),
      explanation:
        (parsed.explanation || 'Refined for clarity and sharper output while keeping your original intent.').trim(),
      missingInfo: Array.isArray(parsed.missingInfo)
        ? parsed.missingInfo
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 4)
        : [],
      action: params.action,
    };
  }

  /**
   * Interactive Learning Studio: generates structured lessons with analogies,
   * worked examples, hints, and practice questions calibrated to the learner's level.
   */
  async generateInteractiveLesson(params: {
    topic: string;
    level: LearningLevel;
    preferredLanguage?: string;
  }): Promise<LearningLesson> {
    const ai = createGeminiClient();
    const langClause =
      params.preferredLanguage && params.preferredLanguage !== 'auto'
        ? `Write the entire lesson in ${params.preferredLanguage}.`
        : 'Match the language of the topic prompt.';

    const prompt = `You are the APEXNOVA Interactive Learning Coach.
Topic: "${params.topic.slice(0, 300)}"
Learner Level: ${params.level.toUpperCase()}
${langClause}

Create an engaging, genuinely educational interactive lesson:
- title: Clear lesson title
- summary: 2 concise sentences explaining why this topic matters and what the learner will master
- keyConcepts: 3 crisp concepts, each with heading, explanation tailored to ${params.level} level, and a memorable everyday analogy
- workedExample: 1 concrete real-world problem with 3–4 clear sequential steps and a clean final solution
- practiceQuestions: 3 active-recall practice questions (increasing slightly in challenge), each with a unique id, clear question, helpful non-spoiler hint, grading rubric, and clear sampleAnswer`;

    const modelsToTry: Array<{ model: string; level: ThinkingLevel }> = [
      { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.LOW },
      { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
    ];

    let responseText = '{}';
    let lastErr: unknown = null;

    for (let i = 0; i < modelsToTry.length; i++) {
      try {
        const { model, level } = modelsToTry[i];
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: level },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                keyConcepts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      heading: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      analogy: { type: Type.STRING },
                    },
                    required: ['heading', 'explanation', 'analogy'],
                  },
                },
                workedExample: {
                  type: Type.OBJECT,
                  properties: {
                    problem: { type: Type.STRING },
                    steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                    solution: { type: Type.STRING },
                  },
                  required: ['problem', 'steps', 'solution'],
                },
                practiceQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      question: { type: Type.STRING },
                      hint: { type: Type.STRING },
                      rubric: { type: Type.STRING },
                      sampleAnswer: { type: Type.STRING },
                    },
                    required: ['id', 'question', 'hint', 'rubric', 'sampleAnswer'],
                  },
                },
              },
              required: ['title', 'summary', 'keyConcepts', 'workedExample', 'practiceQuestions'],
            },
          },
        });
        responseText = (response.text ?? '{}').trim();
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (i === modelsToTry.length - 1) throw formatGeminiError(err);
      }
    }
    if (lastErr) throw formatGeminiError(lastErr);

    const parsed = JSON.parse(responseText) as Partial<LearningLesson>;
    return {
      topic: params.topic.trim(),
      level: params.level,
      title: parsed.title?.trim() || params.topic.trim(),
      summary: parsed.summary?.trim() || 'A structured interactive walkthrough.',
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts.slice(0, 4) : [],
      workedExample: parsed.workedExample || {
        problem: `Worked example for ${params.topic}`,
        steps: ['Break down the core components.', 'Apply the key principle step by step.'],
        solution: 'Combine the steps to verify the final result.',
      },
      practiceQuestions: Array.isArray(parsed.practiceQuestions)
        ? parsed.practiceQuestions.slice(0, 4).map((q, idx) => ({
            id: q.id || `q_${idx + 1}`,
            question: q.question,
            hint: q.hint,
            rubric: q.rubric,
            sampleAnswer: q.sampleAnswer,
          }))
        : [],
    };
  }

  /**
   * Interactive Learning Studio: checks a learner's answer, explains mistakes clearly,
   * and gives an encouraging next-step tip.
   */
  async checkLearningAnswer(params: {
    topic: string;
    level: LearningLevel;
    question: string;
    userAnswer: string;
    rubric: string;
    sampleAnswer: string;
  }): Promise<LearningCheckResult> {
    const ai = createGeminiClient();
    const prompt = `You are a supportive, sharp tutor checking a learner's answer.
Topic: ${params.topic}
Learner Level: ${params.level}
Question: ${params.question}
Expected Rubric: ${params.rubric}
Reference Answer: ${params.sampleAnswer}

Learner's Submitted Answer:
"${params.userAnswer.slice(0, 2000)}"

Evaluate honestly and constructively:
- verdict: "correct" | "partial" | "needs_review"
- scoreLabel: Short friendly label like "Spot on", "Almost there", or "Let's refine this"
- feedback: 1–2 encouraging sentences noting what they got right
- mistakeExplanation: Clear, gentle explanation of any gap or misconception (empty string if completely correct)
- nextStepTip: 1 practical mental shortcut or reminder for next time
- improvedAnswer: A crisp model answer tailored to ${params.level} level`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verdict: { type: Type.STRING },
            scoreLabel: { type: Type.STRING },
            feedback: { type: Type.STRING },
            mistakeExplanation: { type: Type.STRING },
            nextStepTip: { type: Type.STRING },
            improvedAnswer: { type: Type.STRING },
          },
          required: [
            'verdict',
            'scoreLabel',
            'feedback',
            'mistakeExplanation',
            'nextStepTip',
            'improvedAnswer',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<LearningCheckResult>;
    const verdict =
      parsed.verdict === 'correct' || parsed.verdict === 'partial' ? parsed.verdict : 'needs_review';
    return {
      verdict,
      scoreLabel: parsed.scoreLabel?.trim() || (verdict === 'correct' ? 'Spot on' : 'Good effort'),
      feedback: parsed.feedback?.trim() || 'Thanks for submitting your answer.',
      mistakeExplanation: parsed.mistakeExplanation?.trim() || '',
      nextStepTip: parsed.nextStepTip?.trim() || 'Try re-reading the worked example and applying it in one sentence.',
      improvedAnswer: parsed.improvedAnswer?.trim() || params.sampleAnswer,
    };
  }

  /**
   * 5. APEXNOVA STUDIO — Verified Multi-File Build -> Test -> Debug -> Re-Verify IDE Engine
   * Generates, edits, debugs, refactors, tests, audits, or explains multi-file projects
   * using gemini-4-hydrogen (ThinkingLevel.HIGH) + REAL Node V8 syntax & Game QA verification
   * + automatic server-side Debug & Repair pass whenever a critical QA check fails!
   */
  async runStudioCodeAssistant(params: {
    action: StudioAction;
    prompt: string;
    files: StudioFile[];
    activeFilePath?: string;
    consoleErrors?: string[];
    avoidanceLessons?: string[];
  }): Promise<StudioAIResponse> {
    const ai = createGeminiClient();
    const actionInstructions: Record<StudioAction, string> = {
      generate:
        'Follow the 7-step APEXNOVA Engineering Workflow (Understand -> Architect -> Build Complete Modules -> Self-Audit Edge Cases). Build a complete, extraordinary, immediately runnable multi-file web project (index.html, styles.css, app.js — plus clean modular scripts where appropriate). Zero placeholders, zero TODOs, crisp responsive design, connected controls/buttons, and bug-free execution.',
      edit:
        'Apply the user requested feature or UI/logic modification surgically across the project files while preserving all existing working functionality. Return every modified or newly created file in full.',
      debug:
        'Diagnose the exact root cause of the bug or runtime error shown in the code/console logs. Explain the root cause clearly, fix every affected file completely, and add defensive guards so the error cannot recur.',
      refactor:
        'Refactor the codebase for Principal-Engineer quality: clean separation of concerns, zero duplication, smooth performance, accessible HTML semantics, and readable modern patterns while keeping 100% behavior intact.',
      tests:
        'Write comprehensive, runnable unit & integration test assertions (in a new file like tests.js) plus fix any edge-case bugs uncovered while writing the tests.',
      audit:
        'Perform a thorough Security, Accessibility & Performance audit. List concrete findings in explanation and automatically apply safe hardening fixes (XSS sanitization, keyboard access, ARIA labels, performance cleanups) to the project files.',
      explain:
        'Provide a clear, architectural walkthrough of how the project files interact, key design decisions, and potential bottlenecks. Return an empty files array unless tiny inline comments were requested.',
    };

    const filesContext = params.files
      .slice(0, 12)
      .map(
        (f) =>
          `=== FILE: ${f.path} (${f.language}) ===\n${f.content.slice(0, 18000)}\n=== END FILE ===`
      )
      .join('\n\n');

    const errorContext =
      params.consoleErrors && params.consoleErrors.length > 0
        ? `\nCAPTURED RUNTIME CONSOLE ERRORS:\n${params.consoleErrors.slice(-10).join('\n')}`
        : '';

    const lessonsContext =
      params.avoidanceLessons && params.avoidanceLessons.length > 0
        ? `\nKNOWN FAILURE PATTERNS TO STRICTLY AVOID:\n${params.avoidanceLessons
            .slice(0, 6)
            .map((r) => `- ${r}`)
            .join('\n')}`
        : '';

    const isGameStudioBuild = isGameBuildPrompt(params.prompt);
    const is3DWebStudioBuild =
      !isGameStudioBuild &&
      (detect3DWebsiteIntent(params.prompt) ||
        params.files.some((f) => f.content.includes('importmap') && f.content.includes('three')));
    const gameStudioExtra = isGameStudioBuild
      ? `\n\nAAA GAME ARCHITECTURE DIRECTIVE (MANDATORY):
- NEVER build a tiny 50-200 line toy game! Build a deep, studio-grade, modular multi-file HTML5 Canvas game (600–1,400+ total lines across index.html, styles.css, audio.js, engine.js, app.js).
- Load scripts in exact dependency order in index.html: <script src="./audio.js"></script>, <script src="./engine.js"></script>, <script src="./app.js"></script>. NEVER use ES module import/export syntax — attach shared modules cleanly to \`window\`.
- Include: animated multi-layer parallax Title Screen (with Difficulty selector + High Score + Controls), custom procedural sprites (never plain boxes), 4+ unique enemy archetypes + Boss encounter with HP bar, between-wave Upgrade Shop, procedural Web Audio SFX + mute toggle, keyboard (WASD/Arrows/Space/P/R) + Mouse/Touch controls, HiDPI resize, complete state transitions (title -> playing -> paused -> shop -> gameover -> clean restart), and try/catch localStorage.`
      : is3DWebStudioBuild
      ? `\n\n${WEBILD_3D_WEBSITE_PROMPT}\n- Split cleanly across index.html (with <script type="importmap"> and <script type="module" src="./scene.js"></script>), styles.css, and scene.js.`
      : '';

    const fullPrompt = `You are APEXNOVA STUDIO — an elite team of software architects, 3D WebGL designers, game developers, and QA engineers.

ACTION: ${params.action.toUpperCase()}
DIRECTIVE: ${actionInstructions[params.action] || actionInstructions.edit}${gameStudioExtra}

ACTIVE FILE: ${params.activeFilePath || '(none)'}
USER REQUEST:
"${params.prompt.slice(0, 4000)}"
${errorContext}${lessonsContext}

CURRENT WORKSPACE FILES:
${filesContext || '(Empty workspace)'}

CRITICAL OUTPUT & QA RULES (YOUR OUTPUT WILL BE AUTOMATICALLY PARSED BY NODE V8 & AUDITED):
- For classic web/game projects, link ./styles.css and plain scripts in dependency order with ZERO ES module import/export statements.
- For 3D Three.js websites, ALWAYS declare <script type="importmap"> for three@0.170.0 and load ./scene.js with <script type="module" src="./scene.js"></script>.
- Every document.getElementById('...') call in JS MUST match an actual id="..." in index.html (or be guarded cleanly).
- Wrap all localStorage calls inside try { ... } catch (e) {} so sandboxed iframes never throw SecurityError.
- NEVER write "// TODO", "// ... rest of file", or truncate code. Every file returned in "files" MUST contain its complete, runnable, V8-valid source code formatted cleanly across multiple indented lines (use real newline characters — NEVER minify a file onto a single line).
- If action is "explain", return files: [] and put the thorough architectural walkthrough in "explanation".
- Return valid JSON matching the schema:
  - summary: 1 crisp sentence summarizing what was built or fixed
  - explanation: Clear engineering notes (architecture, controls, root cause, or audit findings)
  - files: Array of updated/created files { path, language, content }
  - changedPaths: Array of file paths modified/created
  - nextSuggestions: 3 high-impact next upgrades the developer can trigger in 1 click`;

    const studioSchema = {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        explanation: { type: Type.STRING },
        files: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              path: { type: Type.STRING },
              language: { type: Type.STRING },
              content: { type: Type.STRING },
            },
            required: ['path', 'language', 'content'],
          },
        },
        changedPaths: { type: Type.ARRAY, items: { type: Type.STRING } },
        nextSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['summary', 'explanation', 'files', 'changedPaths', 'nextSuggestions'],
    };

    const callStudioModel = async (
      promptText: string,
      candidates: Array<{ model: string; level: ThinkingLevel }>
    ): Promise<Partial<StudioAIResponse>> => {
      let responseText = '{}';
      let lastErr: unknown = null;
      for (let i = 0; i < candidates.length; i++) {
        try {
          const { model, level } = candidates[i];
          const response = await ai.models.generateContent({
            model,
            contents: promptText,
            config: {
              thinkingConfig: { thinkingLevel: level },
              maxOutputTokens: 32768,
              responseMimeType: 'application/json',
              responseSchema: studioSchema,
            },
          });
          responseText = (response.text ?? '{}').trim();
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if (i === candidates.length - 1) {
            throw formatGeminiError(err);
          }
        }
      }
      if (lastErr) throw formatGeminiError(lastErr);
      return JSON.parse(responseText) as Partial<StudioAIResponse>;
    };

    const sanitizeFiles = (raw: unknown): StudioFile[] =>
      Array.isArray(raw)
        ? raw
            .filter(
              (f): f is StudioFile =>
                Boolean(f && typeof f.path === 'string' && typeof f.content === 'string')
            )
            .slice(0, 15)
            .map((f) => ({
              path: f.path.replace(/^\/+/, '').trim().slice(0, 120),
              language: (f.language || f.path.split('.').pop() || 'text').toLowerCase().slice(0, 24),
              content: f.content,
            }))
        : [];

    const mergeWorkspaceFiles = (baseFiles: StudioFile[], deltaFiles: StudioFile[]): StudioFile[] => {
      if (params.action === 'generate') return deltaFiles;
      const map = new Map<string, StudioFile>();
      for (const f of baseFiles) map.set(f.path, f);
      for (const f of deltaFiles) map.set(f.path, f);
      return Array.from(map.values());
    };

    const candidates: Array<{ model: string; level: ThinkingLevel }> =
      params.action === 'explain'
        ? [
            { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
            { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.LOW },
          ]
        : [
            { model: 'gemini-4-hydrogen', level: ThinkingLevel.HIGH },
            { model: 'gemini-4-hydrogen', level: ThinkingLevel.MEDIUM },
            { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.HIGH },
          ];

    let parsed = await callStudioModel(fullPrompt, candidates);
    let cleanFiles = sanitizeFiles(parsed.files);
    let verification =
      params.action !== 'explain' && cleanFiles.length > 0
        ? verifyStudioProject(mergeWorkspaceFiles(params.files, cleanFiles), params.prompt)
        : undefined;

    // AUTOMATIC BUILD -> TEST -> DEBUG -> RE-VERIFY REPAIR LOOP
    // If real V8 syntax parsing or critical HTML/Game QA checks fail, automatically run a surgical repair pass!
    if (verification && !verification.passed && params.action !== 'explain') {
      try {
        const mergedForRepair = mergeWorkspaceFiles(params.files, cleanFiles);
        const repairFilesDump = mergedForRepair
          .slice(0, 12)
          .map(
            (f) =>
              `=== FILE: ${f.path} (${f.language}) ===\n${f.content.slice(0, 18000)}\n=== END FILE ===`
          )
          .join('\n\n');
        const repairPrompt = `You are APEXNOVA STUDIO QA REPAIR ENGINE.
The build below FAILED automated V8 syntax / HTML / Game QA verification.

${buildRepairBriefFromReport(verification)}

ORIGINAL USER REQUEST:
"${params.prompt.slice(0, 1500)}"

FILES TO REPAIR:
${repairFilesDump}

Fix EVERY critical failure cleanly while preserving all game/app features, visual polish, and controls. Return complete, valid JSON matching the schema with all repaired files in full.`;

        const repairedParsed = await callStudioModel(repairPrompt, [
          { model: 'gemini-4-hydrogen', level: ThinkingLevel.HIGH },
          { model: 'gemini-4-hydrogen', level: ThinkingLevel.MEDIUM },
        ]);
        const repairedFiles = sanitizeFiles(repairedParsed.files);
        if (repairedFiles.length > 0) {
          const mergedAfterRepair = mergeWorkspaceFiles(mergedForRepair, repairedFiles);
          const reVerification = verifyStudioProject(mergedAfterRepair, params.prompt, {
            autoRepaired: true,
            repairAttempts: 1,
          });
          // Keep repaired build if it improved score or passed verification
          if (reVerification.score >= verification.score || reVerification.passed) {
            cleanFiles = repairedFiles;
            verification = reVerification;
            parsed = {
              ...parsed,
              summary: repairedParsed.summary?.trim() || parsed.summary,
              explanation: `${parsed.explanation?.trim() || ''}\n\n[Automated QA Self-Repair Applied]: ${repairedParsed.explanation?.trim() || 'Resolved detected syntax/integrity issues and re-verified with V8.'}`.trim(),
              changedPaths: repairedParsed.changedPaths?.length
                ? repairedParsed.changedPaths
                : repairedFiles.map((f) => f.path),
              nextSuggestions: repairedParsed.nextSuggestions?.length
                ? repairedParsed.nextSuggestions
                : parsed.nextSuggestions,
            };
          }
        }
      } catch {
        // Keep initial build + honest verification report so failures are transparently shown to the user
      }
    }

    const changedPaths =
      Array.isArray(parsed.changedPaths) && parsed.changedPaths.length > 0
        ? parsed.changedPaths.map(String).slice(0, 15)
        : cleanFiles.map((f) => f.path);

    return {
      summary: parsed.summary?.trim() || 'Completed Studio engineering pass.',
      explanation: parsed.explanation?.trim() || 'Updated project files cleanly.',
      files: cleanFiles,
      changedPaths,
      nextSuggestions: Array.isArray(parsed.nextSuggestions)
        ? parsed.nextSuggestions.map(String).filter(Boolean).slice(0, 4)
        : [
            'Add responsive mobile polish & keyboard shortcuts',
            'Run a Security & Performance Audit',
            'Generate unit tests for core logic',
          ],
      verification,
      controlsGuide: verification?.controlsDetected?.length ? verification.controlsDetected : undefined,
      knownLimitations: verification?.untestedLimitations,
    };
  }

  /**
   * 4. APEXNOVA RESEARCH — Live Web-Grounded Dossier + Side-by-Side Source Comparisons
   * Enforces primary-source priority, genuine Google Search grounding verification,
   * and honest reporting whenever live web results are unavailable.
   */
  async runDeepResearchReport(params: {
    topic: string;
    depth: 'brief' | 'deep';
    researchMode?: 'quick' | 'detailed' | 'academic' | 'technical';
    preferredLanguage?: string;
  }): Promise<Omit<ResearchReport, 'id' | 'createdAt'>> {
    const ai = createGeminiClient();
    const today = new Date().toISOString().split('T')[0];
    const resolvedMode: 'quick' | 'detailed' | 'academic' | 'technical' =
      params.researchMode ?? (params.depth === 'deep' ? 'detailed' : 'quick');
    const effectiveDepth: 'brief' | 'deep' =
      resolvedMode === 'quick' ? 'brief' : 'deep';
    const langNote =
      params.preferredLanguage && params.preferredLanguage !== 'auto'
        ? `Write the report clearly in ${params.preferredLanguage}.`
        : 'Match the language of the topic.';

    const modeDirective =
      resolvedMode === 'academic'
        ? `RESEARCH MODE: ACADEMIC RESEARCH (Peer-Reviewed & Literature Rigor)
- Prioritize peer-reviewed journals (Nature, Science, NEJM, Lancet, IEEE, ACM, PNAS), preprints (arXiv, bioRxiv, PubMed Central), and university/institutional repositories (.edu, .gov).
- Explicitly examine methodology, sample sizes, replication status, and consensus vs. open hypotheses.
- CRITICAL ANTI-FABRICATION RULE: NEVER invent DOIs, paper titles, author lists, journal volumes, or statistical p-values. Only cite studies directly returned via Google Search or explicitly state when literature verification was unavailable.`
        : resolvedMode === 'technical'
        ? `RESEARCH MODE: TECHNICAL RESEARCH (Engineering Specs, Benchmarks & Architecture)
- Prioritize official documentation, RFCs/standards bodies (W3C, IETF, TC39, ISO, NIST), release notes, and reproducible engineering benchmarks.
- Highlight exact version caveats, compatibility constraints, security/performance trade-offs, and production architecture recommendations.
- Never fabricate API names, CLI flags, benchmark numbers, or release versions.`
        : resolvedMode === 'detailed'
        ? `RESEARCH MODE: DETAILED MULTI-SOURCE RESEARCH (Comprehensive Deep Dossier — 5 key findings, 3 source comparison dimensions)
- Cross-verify primary sources, market/institutional reports, and expert perspectives to deliver a complete decision-grade synthesis.`
        : `RESEARCH MODE: QUICK SEARCH (Crisp Executive Brief — 3 key findings, 2 source comparison dimensions)
- Deliver rapid, verified, high-signal facts and authoritative citations with minimal fluff.`;

    const researchPrompt = `Conduct a rigorous, LIVE GOOGLE SEARCH grounded research investigation (Date: ${today}) on:
"${params.topic.slice(0, 600)}"
${modeDirective}
${langNote}

MANDATORY SOURCE PRIORITY & VERIFICATION RULES:
- You MUST actively invoke Google Search to retrieve real, current, verifiable web sources before synthesizing your answer.
- Source Priority Hierarchy:
  1. Official documentation, standards bodies, and primary sources.
  2. Peer-reviewed research papers & preprints (Nature, Science, IEEE, arXiv, PubMed, etc.).
  3. Government, regulatory, and educational institutions (.gov, .edu, WHO, NIST, NASA, etc.).
  4. Reputable scientific & technical organizations.
  5. Established independent journalism & technical publications.
- Cross-check conflicting claims across multiple sources. Identify outdated information explicitly.
- NEVER invent statistics, studies, quotes, dates, or URLs. Never claim to have read a source you did not actually retrieve via Google Search.
- Clearly distinguish scientific/technical consensus from emerging hypotheses or unresolved debates.
- Return ONLY a single valid JSON object (no markdown fences) with this exact structure:
{
  "researchQuestion": "Clear, focused framing of the exact research question investigated",
  "executiveSummary": "2-4 clear, fact-dense sentences summarizing the verified current landscape",
  "keyFindings": [
    { "heading": "Short title", "detail": "Concrete evidence-backed finding with exact figures, dates, and source attribution", "confidence": "high" }
  ],
  "sourceComparisons": [
    {
      "angle": "Dimension being compared (e.g., Primary Docs vs Benchmarks, Consensus vs Emerging Research)",
      "consensus": "Where authoritative sources agree",
      "differences": "Where perspectives, methodologies, or data diverge",
      "citedSources": ["Authoritative Source / Domain 1", "Authoritative Source / Domain 2"]
    }
  ],
  "uncertainties": ["Specific limitation, conflicting evidence, or rapidly evolving variable"],
  "actionableConclusions": ["Concrete takeaway or evidence-based decision guideline"]
}`;

    const candidates: Array<{
      model: string;
      level: ThinkingLevel;
      withSearch: boolean;
      forceSearchHint?: boolean;
      timeoutMs: number;
    }> = [
      {
        model: 'gemini-4-hydrogen',
        level: ThinkingLevel.LOW,
        withSearch: true,
        forceSearchHint: true,
        timeoutMs: 11_000,
      },
      {
        model: 'gemini-4-hydrogen',
        level: ThinkingLevel.LOW,
        withSearch: false,
        timeoutMs: 28_000,
      },
    ];

    let rawText = '';
    let collectedSources: SourceCitation[] = [];
    let usedLiveSearch = false;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const { model, level, withSearch, forceSearchHint, timeoutMs } = candidates[i];
        const promptForAttempt = !withSearch
          ? `${researchPrompt}\n\nIMPORTANT: Live web search grounding is temporarily unavailable for this request. Do NOT fabricate URLs or pretend you accessed live pages. Synthesize verified domain knowledge honestly and list the lack of live web verification in "uncertainties".`
          : forceSearchHint
          ? `FIRST, perform live Google Search queries for "${params.topic.slice(0, 200)}" (${today}) to obtain up-to-date primary sources and real URLs.\n\n${researchPrompt}`
          : researchPrompt;

        const config: Record<string, unknown> = {
          thinkingConfig: { thinkingLevel: level },
        };
        if (withSearch) {
          config.tools = [{ googleSearch: {} }];
        } else {
          config.responseMimeType = 'application/json';
        }
        const response = await raceWithTimeout(
          ai.models.generateContent({
            model,
            contents: promptForAttempt,
            config,
          }),
          timeoutMs,
          'RESEARCH_ATTEMPT_TIMEOUT'
        );
        const candidateText = (response.text ?? '').trim();

        const attemptSources: SourceCitation[] = [];
        const seenUris = new Set<string>();
        if (withSearch) {
          const groundingChunks =
            response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
          for (const chunk of groundingChunks) {
            const uri = chunk.web?.uri;
            if (uri && !seenUris.has(uri)) {
              seenUris.add(uri);
              attemptSources.push({
                title: chunk.web?.title || extractDomain(uri) || 'Web Source',
                uri,
                domain: extractDomain(uri),
              });
            }
          }
        }

        rawText = candidateText;
        collectedSources = attemptSources;
        usedLiveSearch = withSearch && attemptSources.length > 0;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (i < candidates.length - 1) {
          continue;
        }
        if (!rawText) {
          throw formatGeminiError(err);
        }
      }
    }

    if (lastErr && !rawText) throw formatGeminiError(lastErr);

    // Extract JSON safely even if the model wraps it in markdown fences
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const jsonStr = jsonMatch ? jsonMatch[0] : '{}';
    let parsed: Partial<ResearchReport> = {};
    try {
      parsed = JSON.parse(jsonStr) as Partial<ResearchReport>;
    } catch {
      parsed = {
        executiveSummary: rawText.slice(0, 1200) || `Research overview for ${params.topic}.`,
      };
    }

    const validConf = new Set(['high', 'medium', 'emerging']);
    const keyFindings = Array.isArray(parsed.keyFindings)
      ? parsed.keyFindings.slice(0, 6).map((f) => ({
          heading: String(f.heading ?? 'Key Finding').trim(),
          detail: String(f.detail ?? '').trim(),
          confidence: (validConf.has(String(f.confidence)) ? f.confidence : 'medium') as
            | 'high'
            | 'medium'
            | 'emerging',
        }))
      : [];

    const sourceComparisons = Array.isArray(parsed.sourceComparisons)
      ? parsed.sourceComparisons.slice(0, 5).map((c) => ({
          angle: String(c.angle ?? 'Perspective Comparison').trim(),
          consensus: String(c.consensus ?? '').trim(),
          differences: String(c.differences ?? '').trim(),
          citedSources: Array.isArray(c.citedSources) ? c.citedSources.map(String).slice(0, 5) : [],
        }))
      : [];

    const baseUncertainties = Array.isArray(parsed.uncertainties)
      ? parsed.uncertainties.map(String).filter(Boolean).slice(0, 5)
      : [];
    if (!usedLiveSearch) {
      baseUncertainties.unshift(
        'Live web search did not return verifiable external links for this run; findings below represent model synthesis and should be cross-checked against primary sources.'
      );
    }

    return {
      topic: params.topic.trim(),
      researchQuestion:
        typeof parsed.researchQuestion === 'string' && parsed.researchQuestion.trim()
          ? parsed.researchQuestion.trim().slice(0, 240)
          : params.topic.trim(),
      depth: effectiveDepth,
      researchMode: resolvedMode,
      usedLiveSearch,
      verificationStatus: usedLiveSearch ? 'live_grounded' : 'knowledge_fallback',
      sourcePriorityNote: usedLiveSearch
        ? `Live Google Search grounded (${collectedSources.length} verified source${collectedSources.length === 1 ? '' : 's'}) · ${resolvedMode.toUpperCase()} mode.`
        : `Knowledge synthesis mode (${resolvedMode.toUpperCase()} · no live web citations returned for this query).`,
      executiveSummary:
        parsed.executiveSummary?.trim() || `Synthesized research dossier for ${params.topic}.`,
      keyFindings,
      sourceComparisons,
      uncertainties: baseUncertainties,
      actionableConclusions: Array.isArray(parsed.actionableConclusions)
        ? parsed.actionableConclusions.map(String).filter(Boolean).slice(0, 5)
        : [],
      sources: collectedSources.slice(0, 16),
    };
  }

  /**
   * 6. APEXNOVA CREATE — Creative Brainstorming Studio (Concepts, Palettes & Visual Prompts)
   */
  async generateCreativeBrainstorm(params: {
    category: string;
    prompt: string;
  }): Promise<{ ideas: CreativeBrainstormIdea[] }> {
    const ai = createGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `You are APEXNOVA CREATE, an original creative director.
Category: ${params.category}
Creative brief: "${params.prompt.slice(0, 1000)}"

Generate 4 genuinely original, non-cliché creative concepts. For each idea include:
- title: Punchy memorable concept name
- hook: 1 irresistible sentence that sells the idea
- concept: 2–3 sentences describing how it works or unfolds
- visualDirection: Art direction, lighting, mood, and texture guidance
- palette: Array of 4 cohesive hex colors (e.g. ["#0B1120", "#2E7BFF", "#38BDF8", "#F8FAFC"])
- imagePrompt: A detailed prompt ready to paste directly into APEXNOVA Visual Generator`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ideas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  hook: { type: Type.STRING },
                  concept: { type: Type.STRING },
                  visualDirection: { type: Type.STRING },
                  palette: { type: Type.ARRAY, items: { type: Type.STRING } },
                  imagePrompt: { type: Type.STRING },
                },
                required: ['title', 'hook', 'concept', 'visualDirection', 'palette', 'imagePrompt'],
              },
            },
          },
          required: ['ideas'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      ideas?: CreativeBrainstormIdea[];
    };
    return {
      ideas: Array.isArray(parsed.ideas) ? parsed.ideas.slice(0, 4) : [],
    };
  }

  /**
   * 9. APEXNOVA PRODUCTIVITY — Brainstorming Board Cards, Checklists & Summaries
   */
  async generateProductivityAssist(params: {
    kind: 'brainstorm' | 'checklist' | 'summary';
    prompt: string;
  }): Promise<{
    summary?: string;
    cards?: Array<{ title: string; notes: string; column: 'ideas' | 'exploring' | 'ready' }>;
    checklist?: Array<{ text: string; category: string }>;
  }> {
    const ai = createGeminiClient();
    if (params.kind === 'brainstorm') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Generate 6 structured brainstorming board sticky cards for this goal/topic:
"${params.prompt.slice(0, 1200)}"
Distribute cards thoughtfully across columns: "ideas" (raw creative sparks), "exploring" (needs validation), and "ready" (immediate quick wins).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    notes: { type: Type.STRING },
                    column: { type: Type.STRING },
                  },
                  required: ['title', 'notes', 'column'],
                },
              },
            },
            required: ['cards'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        cards?: Array<{ title: string; notes: string; column: string }>;
      };
      const validCols = new Set(['ideas', 'exploring', 'ready']);
      return {
        cards: (parsed.cards ?? []).slice(0, 8).map((c) => ({
          title: String(c.title).trim().slice(0, 120),
          notes: String(c.notes).trim().slice(0, 300),
          column: (validCols.has(c.column) ? c.column : 'ideas') as 'ideas' | 'exploring' | 'ready',
        })),
      };
    }

    if (params.kind === 'checklist') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Break this goal or project into 6–8 crisp, concrete, immediately actionable checklist items with short category tags (e.g. Setup, Build, Review, Launch):
"${params.prompt.slice(0, 1200)}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              checklist: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ['text', 'category'],
                },
              },
            },
            required: ['checklist'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        checklist?: Array<{ text: string; category: string }>;
      };
      return {
        checklist: (parsed.checklist ?? []).slice(0, 10).map((item) => ({
          text: String(item.text).trim().slice(0, 200),
          category: String(item.category || 'Action').trim().slice(0, 32),
        })),
      };
    }

    // summary
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Summarize the following notes, meeting transcript, or document cleanly with:
1. One-Line TL;DR
2. Key Decisions & Takeaways (bullets)
3. Next Action Items (bullets)

Content:
"${params.prompt.slice(0, 8000)}"`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    });
    return {
      summary: (response.text ?? '').trim(),
    };
  }

  // Vision-Guided Image Editing & Restyling (Free-tier gemini-4-hydrogen)
  async editVisualWithImage(params: {
    imageBase64: string;
    mimeType: string;
    instruction: string;
    style?: string;
  }): Promise<{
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
  }> {
    const ai = createGeminiClient();
    const cleanedBase64 = params.imageBase64.replace(/^data:[^;]+;base64,/i, '').trim();
    const safeMime = (params.mimeType || 'image/png').split(';')[0].trim();

    const tryModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastErr: unknown = null;
    for (const model of tryModels) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType: safeMime, data: cleanedBase64 } },
              {
                text: `You are a senior creative director & visual retoucher.
User edit / restyle request: "${params.instruction.slice(0, 600)}"
Target style: "${(params.style || 'Cinematic Studio Grade').slice(0, 80)}"

Return strictly valid JSON with:
1. "title": short crisp title
2. "description": 1-sentence summary of the edit applied
3. "filter": cinematic color-grading values to apply to the user's photo (brightness 60-150, contrast 70-160, saturate 0-200, hueRotate -180 to 180, sepia 0-80, vignette 0-85, tintColor hex like "#2E7BFF", tintOpacity 0-0.38)
4. "overlayHeadline": short optional poster/editorial headline (empty string if user didn't ask for text)
5. "overlaySubtext": short optional sub-caption (empty string if not requested)
6. "accentColor": hex color matching the image mood
7. "svgRemix": a clean stylized vector poster / artistic re-interpretation of the image in <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">...</svg> (no <script> or <foreignObject>).`,
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: resolveThinkingLevel(model, 'LOW') },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              filter: {
                type: Type.OBJECT,
                properties: {
                  brightness: { type: Type.NUMBER },
                  contrast: { type: Type.NUMBER },
                  saturate: { type: Type.NUMBER },
                  hueRotate: { type: Type.NUMBER },
                  sepia: { type: Type.NUMBER },
                  vignette: { type: Type.NUMBER },
                  tintColor: { type: Type.STRING },
                  tintOpacity: { type: Type.NUMBER },
                },
                required: [
                  'brightness',
                  'contrast',
                  'saturate',
                  'hueRotate',
                  'sepia',
                  'vignette',
                  'tintColor',
                  'tintOpacity',
                ],
              },
              overlayHeadline: { type: Type.STRING },
              overlaySubtext: { type: Type.STRING },
              accentColor: { type: Type.STRING },
              svgRemix: { type: Type.STRING },
            },
            required: [
              'title',
              'description',
              'filter',
              'overlayHeadline',
              'overlaySubtext',
              'accentColor',
              'svgRemix',
            ],
            },
          },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!response || lastErr) {
      throw formatGeminiError(lastErr ?? new Error('Image edit failed.'));
    }

    try {
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const rawSvg = sanitizeSvgMarkup(parsed.svgRemix, 1024, 1024);

      return {
        title: String(parsed.title || 'Edited Visual').slice(0, 120),
        description: String(parsed.description || params.instruction).slice(0, 260),
        filter: {
          brightness: Math.max(50, Math.min(170, Number(parsed.filter?.brightness ?? 108))),
          contrast: Math.max(60, Math.min(180, Number(parsed.filter?.contrast ?? 112))),
          saturate: Math.max(0, Math.min(220, Number(parsed.filter?.saturate ?? 118))),
          hueRotate: Math.max(-180, Math.min(180, Number(parsed.filter?.hueRotate ?? 0))),
          sepia: Math.max(0, Math.min(90, Number(parsed.filter?.sepia ?? 0))),
          vignette: Math.max(0, Math.min(90, Number(parsed.filter?.vignette ?? 30))),
          tintColor: /^#[0-9a-fA-F]{6}$/.test(String(parsed.filter?.tintColor || ''))
            ? String(parsed.filter.tintColor)
            : '#2E7BFF',
          tintOpacity: Math.max(0, Math.min(0.45, Number(parsed.filter?.tintOpacity ?? 0.12))),
        },
        overlayHeadline: String(parsed.overlayHeadline || '').slice(0, 80),
        overlaySubtext: String(parsed.overlaySubtext || '').slice(0, 140),
        accentColor: /^#[0-9a-fA-F]{6}$/.test(String(parsed.accentColor || ''))
          ? String(parsed.accentColor)
          : '#2E7BFF',
        svgRemix: rawSvg,
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  // Video Storyboard & Coherent Scene Art Director (Text-to-Video & Image-to-Video)
  async generateVideoStoryboard(params: {
    prompt: string;
    aspectRatio: '16:9' | '9:16' | '1:1';
    durationSec: number;
    hasSourceImage?: boolean;
    imageBase64?: string;
    imageMimeType?: string;
    visualMode?: 'hybrid' | 'photo' | 'illustrated';
    apiKeyOverride?: string;
  }): Promise<{
    title: string;
    mood: string;
    aspectRatio: '16:9' | '9:16' | '1:1';
    visualBible: {
      subjectDesign: string;
      environment: string;
      lightingAndPalette: string;
      pacingStyle: string;
    };
    qualityCheck: {
      totalScenes: number;
      verifiedSvgScenes: number;
      matchedPhotoScenes: number;
      renderEngine: 'canvas-webm-audio';
      honestNote: string;
    };
    scenes: Array<{
      id: string;
      headline: string;
      caption: string;
      visualQuery: string;
      productionPrompt: string;
      transition: string;
      sceneSvg: string;
      imageUrl?: string;
      imageCredit?: string;
      durationSec: number;
      bgStart: string;
      bgEnd: string;
      accent: string;
      motion: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'orbit' | 'pulse';
      visualMotif: 'particles' | 'waves' | 'grid' | 'rings' | 'stars' | 'aurora';
    }>;
  }> {
    const ai = createGeminiClient(
      params.apiKeyOverride ? { apiKeyOverride: params.apiKeyOverride } : undefined
    );
    const totalSec = Math.max(6, Math.min(18, Math.round(params.durationSec || 8)));
    const sceneCount = totalSec >= 15 ? 5 : totalSec >= 10 ? 4 : 3;
    const dims =
      params.aspectRatio === '9:16'
        ? { w: 720, h: 1280 }
        : params.aspectRatio === '1:1'
        ? { w: 840, h: 840 }
        : { w: 1280, h: 720 };

    const parts: Part[] = [];
    if (params.hasSourceImage && params.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: (params.imageMimeType || 'image/png').split(';')[0].trim(),
          data: params.imageBase64.replace(/^data:[^;]+;base64,/i, '').trim(),
        },
      });
    }

    const directorPrompt = `You are a film director creating a ${totalSec}-second cinema sequence (${params.aspectRatio}) for:
"${params.prompt.slice(0, 700)}"
${params.hasSourceImage ? 'An uploaded reference photo is attached — choreograph Ken Burns camera moves and titles animating this exact image.' : ''}

Return strictly valid JSON (no markdown fences) matching this exact shape:
{
  "title": "Short memorable film title",
  "mood": "2-4 word cinematic mood",
  "visualBible": {
    "subjectDesign": "Hero subject visual description",
    "environment": "Setting and atmosphere",
    "lightingAndPalette": "Color grading and lighting style",
    "pacingStyle": "Editing rhythm"
  },
  "scenes": [
    {
      "headline": "2-5 word shot title",
      "caption": "6-12 word lower-third subtitle",
      "visualQuery": "3-6 word real photography search query for this exact scene",
      "productionPrompt": "1-sentence camera & lighting shot prompt",
      "transition": "Smooth cross-dissolve",
      "focalSubject": "cityscape|cosmos|horizon|ocean|nature|character|product|abstract",
      "durationSec": ${(totalSec / sceneCount).toFixed(1)},
      "bgStart": "#0A1024",
      "bgEnd": "#1B2E5E",
      "accent": "#38BDF8",
      "motion": "zoom_in|zoom_out|pan_left|pan_right|orbit|pulse",
      "visualMotif": "particles|waves|grid|rings|stars|aurora"
    }
  ]
}
Include exactly ${sceneCount} escalating, connected scenes whose durations sum to ~${totalSec} seconds.`;

    const contentsPayload =
      params.hasSourceImage && parts.length > 0
        ? [{ role: 'user' as const, parts: [...parts, { text: directorPrompt }] }]
        : directorPrompt;

    let responseText = '{}';
    try {
      const response = await raceWithTimeout(
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: contentsPayload,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
          },
        }),
        24_000,
        'VIDEO_STORYBOARD_TIMEOUT'
      );
      responseText = (response.text ?? '{}').trim();
    } catch (err) {
      throw formatGeminiError(err);
    }

    const buildCinemaSceneSvg = (
      bgStart: string,
      bgEnd: string,
      accent: string,
      focalSubject: string,
      motif: string,
      idx: number
    ): string => {
      const w = dims.w;
      const h = dims.h;
      const cx = Math.round(w * (0.42 + (idx % 3) * 0.08));
      const cy = Math.round(h * 0.42);
      const hy = Math.round(h * 0.62);
      let focalLayer = '';
      if (focalSubject === 'cityscape') {
        focalLayer = `<g opacity="0.88">
          <rect x="${Math.round(w * 0.08)}" y="${Math.round(h * 0.34)}" width="${Math.round(w * 0.09)}" height="${Math.round(h * 0.44)}" fill="${bgStart}" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
          <rect x="${Math.round(w * 0.2)}" y="${Math.round(h * 0.24)}" width="${Math.round(w * 0.11)}" height="${Math.round(h * 0.54)}" fill="${bgEnd}" stroke="${accent}" stroke-opacity="0.45" stroke-width="2"/>
          <rect x="${Math.round(w * 0.36)}" y="${Math.round(h * 0.18)}" width="${Math.round(w * 0.13)}" height="${Math.round(h * 0.6)}" fill="${bgStart}" stroke="${accent}" stroke-opacity="0.55" stroke-width="2.5"/>
          <rect x="${Math.round(w * 0.54)}" y="${Math.round(h * 0.28)}" width="${Math.round(w * 0.12)}" height="${Math.round(h * 0.5)}" fill="${bgEnd}" stroke="${accent}" stroke-opacity="0.4" stroke-width="2"/>
          <rect x="${Math.round(w * 0.71)}" y="${Math.round(h * 0.22)}" width="${Math.round(w * 0.11)}" height="${Math.round(h * 0.56)}" fill="${bgStart}" stroke="${accent}" stroke-opacity="0.5" stroke-width="2"/>
          <line x1="0" y1="${hy}" x2="${w}" y2="${hy}" stroke="${accent}" stroke-width="3" opacity="0.7"/>
        </g>`;
      } else if (focalSubject === 'cosmos') {
        focalLayer = `<g>
          <circle cx="${cx}" cy="${cy}" r="${Math.round(Math.min(w, h) * 0.21)}" fill="url(#orb${idx})" opacity="0.92"/>
          <ellipse cx="${cx}" cy="${cy}" rx="${Math.round(Math.min(w, h) * 0.37)}" ry="${Math.round(Math.min(w, h) * 0.085)}" fill="none" stroke="${accent}" stroke-width="3" opacity="0.6" transform="rotate(-14 ${cx} ${cy})"/>
          <circle cx="${Math.round(w * 0.2)}" cy="${Math.round(h * 0.22)}" r="4" fill="#FFFFFF" opacity="0.85"/>
          <circle cx="${Math.round(w * 0.82)}" cy="${Math.round(h * 0.18)}" r="3" fill="${accent}" opacity="0.9"/>
          <circle cx="${Math.round(w * 0.74)}" cy="${Math.round(h * 0.36)}" r="2.5" fill="#FFFFFF" opacity="0.7"/>
        </g>`;
      } else if (focalSubject === 'ocean') {
        focalLayer = `<g>
          <circle cx="${cx}" cy="${Math.round(h * 0.35)}" r="${Math.round(Math.min(w, h) * 0.15)}" fill="url(#orb${idx})" opacity="0.9"/>
          <path d="M0 ${hy} Q ${Math.round(w * 0.25)} ${hy - 36} ${Math.round(w * 0.5)} ${hy} T ${w} ${hy} L ${w} ${h} L 0 ${h} Z" fill="${bgStart}" opacity="0.85"/>
          <path d="M0 ${hy + 26} Q ${Math.round(w * 0.3)} ${hy - 8} ${Math.round(w * 0.6)} ${hy + 24} T ${w} ${hy + 20}" fill="none" stroke="${accent}" stroke-width="3" opacity="0.6"/>
        </g>`;
      } else if (focalSubject === 'horizon' || focalSubject === 'nature') {
        focalLayer = `<g>
          <circle cx="${cx}" cy="${Math.round(h * 0.38)}" r="${Math.round(Math.min(w, h) * 0.16)}" fill="url(#orb${idx})" opacity="0.88"/>
          <polygon points="0,${h} ${Math.round(w * 0.24)},${Math.round(h * 0.44)} ${Math.round(w * 0.52)},${h}" fill="${bgStart}" opacity="0.84"/>
          <polygon points="${Math.round(w * 0.34)},${h} ${Math.round(w * 0.66)},${Math.round(h * 0.38)} ${w},${h}" fill="${bgEnd}" opacity="0.88"/>
          <polygon points="${Math.round(w * 0.18)},${h} ${Math.round(w * 0.48)},${Math.round(h * 0.52)} ${Math.round(w * 0.82)},${h}" fill="${bgStart}" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
        </g>`;
      } else {
        focalLayer = `<g>
          <circle cx="${cx}" cy="${cy}" r="${Math.round(Math.min(w, h) * 0.24)}" fill="url(#orb${idx})" opacity="0.82"/>
          <circle cx="${cx}" cy="${cy}" r="${Math.round(Math.min(w, h) * 0.34)}" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="14 10" opacity="0.5"/>
          <path d="M0 ${Math.round(h * 0.58)} C ${Math.round(w * 0.3)} ${Math.round(h * 0.4)}, ${Math.round(w * 0.7)} ${Math.round(h * 0.72)}, ${w} ${Math.round(h * 0.48)}" fill="none" stroke="${accent}" stroke-width="4" opacity="0.65"/>
        </g>`;
      }

      const motifAccent =
        motif === 'grid'
          ? `<path d="M0 ${hy} L${w} ${hy} M${Math.round(w * 0.5)} ${hy} L${Math.round(w * 0.5)} ${h} M${Math.round(w * 0.25)} ${hy} L0 ${h} M${Math.round(w * 0.75)} ${hy} L${w} ${h}" stroke="${accent}" stroke-width="1.5" opacity="0.35"/>`
          : `<circle cx="${Math.round(w * 0.18)}" cy="${Math.round(h * 0.28)}" r="${Math.round(Math.min(w, h) * 0.18)}" fill="${accent}" opacity="0.16"/><circle cx="${Math.round(w * 0.84)}" cy="${Math.round(h * 0.32)}" r="${Math.round(Math.min(w, h) * 0.22)}" fill="${accent}" opacity="0.14"/>`;

      const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
        <defs>
          <linearGradient id="bg${idx}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${bgStart}"/>
            <stop offset="100%" stop-color="${bgEnd}"/>
          </linearGradient>
          <radialGradient id="orb${idx}" cx="45%" cy="40%" r="58%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9"/>
            <stop offset="40%" stop-color="${accent}" stop-opacity="0.85"/>
            <stop offset="100%" stop-color="${bgEnd}" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="shade${idx}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
            <stop offset="72%" stop-color="#000000" stop-opacity="0.12"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="0.72"/>
          </linearGradient>
        </defs>
        <rect width="${w}" height="${h}" fill="url(#bg${idx})"/>
        ${motifAccent}
        ${focalLayer}
        <rect width="${w}" height="${h}" fill="url(#shade${idx})"/>
      </svg>`;
      return sanitizeSvgMarkup(raw, w, h);
    };

    try {
      const parsed = parseJsonObjectSafe<{
        title?: string;
        mood?: string;
        visualBible?: Record<string, unknown>;
        scenes?: Array<Record<string, unknown>>;
      }>(responseText);

      const validMotions = new Set(['zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'orbit', 'pulse']);
      const validMotifs = new Set(['particles', 'waves', 'grid', 'rings', 'stars', 'aurora']);
      const hexOk = (val: unknown, fallback: string) =>
        /^#[0-9a-fA-F]{6}$/.test(String(val || '')) ? String(val) : fallback;

      const scenes = (parsed.scenes ?? []).slice(0, 6).map((sc, i) => {
        const bgStart = hexOk(sc.bgStart, '#060B1A');
        const bgEnd = hexOk(sc.bgEnd, '#13244A');
        const accent = hexOk(sc.accent, '#2E7BFF');
        const visualMotif = (validMotifs.has(String(sc.visualMotif)) ? String(sc.visualMotif) : 'particles') as
          | 'particles'
          | 'waves'
          | 'grid'
          | 'rings'
          | 'stars'
          | 'aurora';
        const focalSubject = String(sc.focalSubject || 'abstract').toLowerCase();
        return {
          id: `scene_${i + 1}`,
          headline: String(sc.headline || `Scene ${i + 1}`).slice(0, 68),
          caption: String(sc.caption || '').slice(0, 140),
          visualQuery: String(sc.visualQuery || params.prompt).slice(0, 90),
          productionPrompt: String(sc.productionPrompt || sc.caption || params.prompt).slice(0, 260),
          transition: String(sc.transition || 'Smooth cinematic cross-dissolve').slice(0, 80),
          sceneSvg: buildCinemaSceneSvg(bgStart, bgEnd, accent, focalSubject, visualMotif, i),
          durationSec: Math.max(1.8, Math.min(5, Number(sc.durationSec || totalSec / sceneCount))),
          bgStart,
          bgEnd,
          accent,
          motion: (validMotions.has(String(sc.motion)) ? String(sc.motion) : 'zoom_in') as
            | 'zoom_in'
            | 'zoom_out'
            | 'pan_left'
            | 'pan_right'
            | 'orbit'
            | 'pulse',
          visualMotif,
        };
      });

      const finalScenes =
        scenes.length > 0
          ? scenes
          : [
              {
                id: 'scene_1',
                headline: params.prompt.slice(0, 50),
                caption: 'Directed by ApexNova Flow Cinema Engine',
                visualQuery: params.prompt.slice(0, 80),
                productionPrompt: params.prompt.slice(0, 220),
                transition: 'Clean fade in',
                sceneSvg: buildCinemaSceneSvg('#060913', '#102247', '#2E7BFF', 'horizon', 'aurora', 0),
                durationSec: 4,
                bgStart: '#060913',
                bgEnd: '#102247',
                accent: '#2E7BFF',
                motion: 'zoom_in' as const,
                visualMotif: 'aurora' as const,
              },
            ];

      const verifiedSvgScenes = finalScenes.filter((s) => s.sceneSvg.length > 220).length;

      return {
        title: String(parsed.title || 'ApexNova Flow Cinema Reel').slice(0, 100),
        mood: String(parsed.mood || 'Cinematic').slice(0, 60),
        aspectRatio: params.aspectRatio,
        visualBible: {
          subjectDesign: String(parsed.visualBible?.subjectDesign || params.prompt).slice(0, 220),
          environment: String(parsed.visualBible?.environment || 'Cinematic atmosphere').slice(0, 220),
          lightingAndPalette: String(parsed.visualBible?.lightingAndPalette || 'High-contrast film lighting').slice(0, 220),
          pacingStyle: String(parsed.visualBible?.pacingStyle || 'Escalating cinema cuts').slice(0, 160),
        },
        qualityCheck: {
          totalScenes: finalScenes.length,
          verifiedSvgScenes,
          matchedPhotoScenes: 0,
          renderEngine: 'canvas-webm-audio',
          honestNote:
            'Rendered locally by ApexNova Flow as a 60fps multi-scene Canvas cinema reel with matched photography, custom color grading, Web Audio soundtrack, and HD WebM export — no paid API key required. Enter a Paid Google AI Studio API Key to unlock Pro Native MP4 neural video.',
        },
        scenes: finalScenes,
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  // AI Music & Soundtrack Composer (Structured Multi-Track Score for Web Audio WAV Synthesis)
  async composeMusicTrack(params: {
    prompt: string;
    genre: string;
    durationSec: number;
    imageBase64?: string;
    imageMimeType?: string;
  }): Promise<{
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
  }> {
    const ai = createGeminiClient();
    const parts: Part[] = [];
    if (params.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: (params.imageMimeType || 'image/png').split(';')[0].trim(),
          data: params.imageBase64.replace(/^data:[^;]+;base64,/i, '').trim(),
        },
      });
    }
    parts.push({
      text: `You are an expert electronic & film composer. Compose a rich, catchy, harmonically pleasing musical track based on:
Prompt: "${params.prompt.slice(0, 500)}"
Genre: "${params.genre.slice(0, 60)}"
${params.imageBase64 ? 'Match the visual atmosphere of the attached image.' : ''}

Return strictly valid JSON:
- "title": memorable track title
- "genre": refined genre label
- "mood": 2-4 word mood description
- "bpm": integer between 72 and 144
- "keySignature": e.g. "C minor", "A minor", "F major", "D dorian"
- "synthType": one of "warm_pad", "cyber_synth", "lofi_keys", "orchestral_bell", "arcade_chip"
- "chords": array of 4 chords, each chord is an array of 3-4 MIDI note numbers (e.g. [48, 55, 60, 63]) in range 45-72
- "melody": array of exactly 32 integers (MIDI note numbers 55-84, or 0 for a rest) representing 2 bars of 16th/8th-note melody that harmonizes cleanly with the 4 chords
- "bass": array of exactly 16 integers (MIDI note numbers 33-52, or 0 for rest)
- "kickPattern": array of 16 numbers (0 or 1)
- "snarePattern": array of 16 numbers (0 or 1)
- "hatPattern": array of 16 numbers (0 or 1)
- "lyrics": optional 4-line atmospheric chorus/hook or instrumental description`,
    });

    const tryModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastErr: unknown = null;

    for (const model of tryModels) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: resolveThinkingLevel(model, 'LOW') },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                genre: { type: Type.STRING },
                mood: { type: Type.STRING },
                bpm: { type: Type.NUMBER },
                keySignature: { type: Type.STRING },
                synthType: { type: Type.STRING },
                chords: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                },
                melody: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                bass: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                kickPattern: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                snarePattern: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                hatPattern: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                lyrics: { type: Type.STRING },
              },
              required: [
                'title',
                'genre',
                'mood',
                'bpm',
                'keySignature',
                'synthType',
                'chords',
                'melody',
                'bass',
                'kickPattern',
                'snarePattern',
                'hatPattern',
                'lyrics',
              ],
            },
          },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!response || lastErr) {
      throw formatGeminiError(lastErr ?? new Error('Music composition failed.'));
    }

    try {
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const validSynths = new Set([
        'warm_pad',
        'cyber_synth',
        'lofi_keys',
        'orchestral_bell',
        'arcade_chip',
      ]);
      const clampMidi = (n: unknown, min: number, max: number) => {
        const v = Math.round(Number(n || 0));
        if (v <= 0) return 0;
        return Math.max(min, Math.min(max, v));
      };
      const padPattern = (arr: unknown, len: number, fallback: number[]) => {
        const src = Array.isArray(arr) ? arr : fallback;
        const out: number[] = [];
        for (let i = 0; i < len; i++) {
          out.push(Number(src[i % src.length] || 0) > 0 ? 1 : 0);
        }
        return out;
      };

      const chordsRaw = Array.isArray(parsed.chords) && parsed.chords.length > 0 ? parsed.chords : [[48, 55, 60, 63], [44, 51, 56, 60], [46, 53, 58, 62], [43, 50, 55, 58]];
      const chords = chordsRaw.slice(0, 4).map((ch: unknown) =>
        Array.isArray(ch) && ch.length > 0
          ? ch.slice(0, 4).map((n) => clampMidi(n, 42, 76)).filter((n) => n > 0)
          : [48, 55, 60]
      );
      while (chords.length < 4) chords.push(chords[0]);

      const melodyRaw = Array.isArray(parsed.melody) && parsed.melody.length > 0 ? parsed.melody : [60, 0, 63, 67, 72, 0, 70, 67, 63, 0, 65, 67, 62, 0, 60, 0];
      const melody = Array.from({ length: 32 }, (_, i) => clampMidi(melodyRaw[i % melodyRaw.length], 52, 86));

      const bassRaw = Array.isArray(parsed.bass) && parsed.bass.length > 0 ? parsed.bass : [36, 0, 0, 36, 32, 0, 0, 32, 34, 0, 0, 34, 31, 0, 34, 0];
      const bass = Array.from({ length: 16 }, (_, i) => clampMidi(bassRaw[i % bassRaw.length], 30, 54));

      return {
        title: String(parsed.title || 'ApexNova Original Track').slice(0, 100),
        genre: String(parsed.genre || params.genre || 'Electronic').slice(0, 50),
        mood: String(parsed.mood || 'Atmospheric').slice(0, 60),
        bpm: Math.max(70, Math.min(150, Math.round(Number(parsed.bpm || 104)))),
        keySignature: String(parsed.keySignature || 'C minor').slice(0, 30),
        synthType: (validSynths.has(String(parsed.synthType)) ? String(parsed.synthType) : 'cyber_synth') as
          | 'warm_pad'
          | 'cyber_synth'
          | 'lofi_keys'
          | 'orchestral_bell'
          | 'arcade_chip',
        chords,
        melody,
        bass,
        kickPattern: padPattern(parsed.kickPattern, 16, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        snarePattern: padPattern(parsed.snarePattern, 16, [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
        hatPattern: padPattern(parsed.hatPattern, 16, [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1]),
        lyrics: String(parsed.lyrics || '').slice(0, 600),
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  // Interactive Presentation / Slide Deck Generator
  async generatePresentationDeck(params: {
    topic: string;
    audience?: string;
    slideCount?: number;
  }): Promise<{
    title: string;
    subtitle: string;
    theme: 'midnight' | 'editorial' | 'slate';
    slides: Array<{
      slideNumber: number;
      layout: 'title' | 'bullets' | 'metrics' | 'comparison' | 'timeline' | 'closing';
      heading: string;
      subheading: string;
      bullets: string[];
      metrics: Array<{ label: string; value: string; note: string }>;
      speakerNotes: string;
    }>;
  }> {
    const ai = createGeminiClient();
    const count = Math.max(5, Math.min(10, Math.round(params.slideCount || 7)));

    const tryModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastErr: unknown = null;

    for (const model of tryModels) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: `Create a sharp, boardroom-ready ${count}-slide presentation deck.
Topic: "${params.topic.slice(0, 700)}"
Target Audience: "${(params.audience || 'General & Executive Audience').slice(0, 120)}"

Requirements:
- Slide 1 must use layout "title". Final slide must use layout "closing".
- Middle slides should vary cleanly across "bullets", "metrics", "comparison", and "timeline".
- Keep slide text crisp, scannable, and high-impact (3–5 concise bullets per slide, max 16 words each).
- For "metrics" slides, populate 3–4 items in "metrics" (label, value, note).
- Include practical presenter "speakerNotes" for every slide.`,
          config: {
            thinkingConfig: { thinkingLevel: resolveThinkingLevel(model, 'LOW') },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                theme: { type: Type.STRING },
                slides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      slideNumber: { type: Type.NUMBER },
                      layout: { type: Type.STRING },
                      heading: { type: Type.STRING },
                      subheading: { type: Type.STRING },
                      bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                      metrics: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            value: { type: Type.STRING },
                            note: { type: Type.STRING },
                          },
                          required: ['label', 'value', 'note'],
                        },
                      },
                      speakerNotes: { type: Type.STRING },
                    },
                    required: ['slideNumber', 'layout', 'heading', 'subheading', 'bullets', 'metrics', 'speakerNotes'],
                  },
                },
              },
              required: ['title', 'subtitle', 'theme', 'slides'],
            },
          },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!response || lastErr) {
      throw formatGeminiError(lastErr ?? new Error('Presentation generation failed.'));
    }

    try {
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const validLayouts = new Set(['title', 'bullets', 'metrics', 'comparison', 'timeline', 'closing']);
      const validThemes = new Set(['midnight', 'editorial', 'slate']);

      return {
        title: String(parsed.title || params.topic).slice(0, 120),
        subtitle: String(parsed.subtitle || 'Generated by ApexNova AI').slice(0, 180),
        theme: (validThemes.has(String(parsed.theme)) ? String(parsed.theme) : 'midnight') as
          | 'midnight'
          | 'editorial'
          | 'slate',
        slides: (Array.isArray(parsed.slides) ? parsed.slides : []).slice(0, 12).map((s: Record<string, unknown>, idx: number) => ({
          slideNumber: idx + 1,
          layout: (validLayouts.has(String(s.layout)) ? String(s.layout) : idx === 0 ? 'title' : 'bullets') as
            | 'title'
            | 'bullets'
            | 'metrics'
            | 'comparison'
            | 'timeline'
            | 'closing',
          heading: String(s.heading || `Slide ${idx + 1}`).slice(0, 120),
          subheading: String(s.subheading || '').slice(0, 200),
          bullets: Array.isArray(s.bullets)
            ? s.bullets.slice(0, 6).map((b: unknown) => String(b).slice(0, 220))
            : [],
          metrics: Array.isArray(s.metrics)
            ? s.metrics.slice(0, 4).map((m: Record<string, unknown>) => ({
                label: String(m.label || '').slice(0, 60),
                value: String(m.value || '').slice(0, 40),
                note: String(m.note || '').slice(0, 100),
              }))
            : [],
          speakerNotes: String(s.speakerNotes || '').slice(0, 600),
        })),
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  // Executive & Research Report Generator (Optional Live Web Search Grounding)
  async generateExecutiveReport(params: {
    topic: string;
    reportType: 'executive' | 'market' | 'technical' | 'academic';
    useWebSearch?: boolean;
  }): Promise<{
    title: string;
    reportType: string;
    generatedAt: string;
    executiveSummary: string;
    markdownBody: string;
    sources: SourceCitation[];
  }> {
    const ai = createGeminiClient();
    const useSearch = Boolean(params.useWebSearch);
    const today = new Date().toISOString().split('T')[0];

    const reportAttempts: Array<{ model: string; search: boolean }> = useSearch
      ? [
          { model: 'gemini-3.1-flash-lite', search: true },
          { model: 'gemini-4-hydrogen', search: true },
          { model: 'gemini-3.1-flash-lite', search: false },
        ]
      : [
          { model: 'gemini-3.1-flash-lite', search: false },
          { model: 'gemini-4-hydrogen', search: false },
        ];

    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastErr: unknown = null;

    for (const att of reportAttempts) {
      try {
        response = await ai.models.generateContent({
          model: att.model,
          contents: `Write a publication-grade ${params.reportType.toUpperCase()} REPORT on:
"${params.topic.slice(0, 700)}"
Date: ${today}

Structure with clean Markdown:
# [Compelling Report Title]
## Executive Summary
(Concise 3-4 sentence high-impact brief)
## Key Metrics & Snapshot
(Clean Markdown table with relevant figures, benchmarks, or structured comparisons)
## Deep Analysis & Findings
(3-4 clearly headed sections with concrete evidence)
## Strategic Trade-offs & Risks
(Balanced assessment — never fabricate data or citations)
## Actionable Recommendations
(Prioritized 30/60/90-day or step-by-step action plan)`,
          config: {
            thinkingConfig: { thinkingLevel: resolveThinkingLevel(att.model, 'LOW') },
            ...(att.search ? { tools: [{ googleSearch: {} }] } : {}),
          },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!response || lastErr) {
      throw formatGeminiError(lastErr ?? new Error('Report generation failed.'));
    }

    try {
      const fullText = (response.text ?? '').trim();
      const firstH1 = fullText.match(/^#\s+(.+)$/m)?.[1]?.trim() || params.topic.slice(0, 90);
      const summaryMatch = fullText.match(/##\s+Executive Summary\s*\n+([\s\S]*?)(?=\n##\s|$)/i);
      const executiveSummary = summaryMatch?.[1]?.trim().slice(0, 500) || fullText.slice(0, 320);

      const seen = new Set<string>();
      const sources: SourceCitation[] = [];
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const gc of chunks) {
          const web = (gc as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri && !seen.has(web.uri)) {
            seen.add(web.uri);
            sources.push({
              title: web.title?.trim() || extractDomain(web.uri) || 'Source',
              uri: web.uri,
              domain: extractDomain(web.uri),
            });
          }
        }
      }

      return {
        title: firstH1,
        reportType: params.reportType,
        generatedAt: today,
        executiveSummary,
        markdownBody: fullText,
        sources,
      };
    } catch (err) {
      throw formatGeminiError(err);
    }
  }

  // Real-World Google Maps Grounding Explorer
  async searchGoogleMaps(params: {
    query: string;
    latitude?: number;
    longitude?: number;
  }): Promise<{
    answer: string;
    places: Array<{
      title: string;
      uri: string;
      placeId?: string;
      reviewSnippets: string[];
    }>;
    groundedWith: 'google_maps' | 'google_search';
  }> {
    const betaAi = createGeminiBetaClient();
    const hasCoords =
      typeof params.latitude === 'number' &&
      typeof params.longitude === 'number' &&
      Number.isFinite(params.latitude) &&
      Number.isFinite(params.longitude);

    const buildConfig = (useMaps: boolean) => {
      const cfg: Record<string, unknown> = {
        systemInstruction:
          'You are APEXNOVA Maps Explorer. Provide accurate, practical, location-grounded recommendations with addresses, neighborhoods, highlights, ratings context, and route/visit tips. Never invent places.',
        tools: useMaps ? [{ googleMaps: {} }] : [{ googleSearch: {} }],
      };
      if (useMaps && hasCoords) {
        cfg.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: params.latitude,
              longitude: params.longitude,
            },
          },
        };
      }
      return cfg;
    };

    // Tier 1: Real Google Maps Grounding on v1beta (try fast flash-lite then hydrogen)
    for (const mapsModel of ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']) {
      try {
        const response = await betaAi.models.generateContent({
          model: mapsModel,
          contents: params.query.slice(0, 600),
          config: buildConfig(true),
        });

        const places: Array<{
          title: string;
          uri: string;
          placeId?: string;
          reviewSnippets: string[];
        }> = [];
        const seen = new Set<string>();
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;

        if (Array.isArray(chunks)) {
          for (const gc of chunks) {
            const m = (
              gc as {
                maps?: {
                  uri?: string;
                  title?: string;
                  placeId?: string;
                  placeAnswerSources?: {
                    reviewSnippets?: Array<{ content?: string; text?: string }>;
                  };
                };
              }
            ).maps;
            if (m?.uri && !seen.has(m.uri)) {
              seen.add(m.uri);
              const snippets = Array.isArray(m.placeAnswerSources?.reviewSnippets)
                ? m.placeAnswerSources!.reviewSnippets!
                    .map((s) => String(s.content || s.text || '').trim())
                    .filter(Boolean)
                    .slice(0, 2)
                : [];
              places.push({
                title: m.title?.trim() || 'Google Maps Place',
                uri: m.uri,
                placeId: m.placeId,
                reviewSnippets: snippets,
              });
            }
          }
        }

        return {
          answer: (response.text ?? '').trim(),
          places,
          groundedWith: 'google_maps',
        };
      } catch {
        // try next model or fallback tier
      }
    }

    // Tier 2: Google Search Grounding fallback
    try {
      const fallback = await createGeminiClient().models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `${params.query.slice(0, 600)}${
          hasCoords
            ? ` (Near coordinates ${params.latitude?.toFixed(4)}, ${params.longitude?.toFixed(4)})`
            : ''
        }`,
        config: buildConfig(false),
      });
      const places: Array<{
        title: string;
        uri: string;
        placeId?: string;
        reviewSnippets: string[];
      }> = [];
      const chunks = fallback.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const gc of chunks) {
          const web = (gc as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            places.push({
              title: web.title?.trim() || extractDomain(web.uri) || 'Location Info',
              uri: web.uri,
              reviewSnippets: [],
            });
          }
        }
      }
      return {
        answer: (fallback.text ?? '').trim(),
        places: places.slice(0, 8),
        groundedWith: 'google_search',
      };
    } catch {
      // Tier 3: Structured local guide with direct Google Maps links (zero-failure fallback)
      try {
        const direct = await createGeminiClient().models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `Provide a helpful location & places guide for: "${params.query.slice(0, 600)}"${
            hasCoords
              ? ` near coordinates ${params.latitude?.toFixed(4)}, ${params.longitude?.toFixed(4)}`
              : ''
          }. Return strictly valid JSON with:
- "answer": helpful 1-2 paragraph overview & tips
- "places": array of 3-6 real well-known places with "title", "searchQuery" (exact name + area for Google Maps), and "highlight" (short 1-sentence highlight).`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: { type: Type.STRING },
                places: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      searchQuery: { type: Type.STRING },
                      highlight: { type: Type.STRING },
                    },
                    required: ['title', 'searchQuery', 'highlight'],
                  },
                },
              },
              required: ['answer', 'places'],
            },
          },
        });
        const parsed = JSON.parse((direct.text ?? '{}').trim()) as {
          answer?: string;
          places?: Array<{ title?: string; searchQuery?: string; highlight?: string }>;
        };
        const places = (Array.isArray(parsed.places) ? parsed.places : []).slice(0, 6).map((p) => {
          const q = String(p.searchQuery || p.title || params.query).trim();
          return {
            title: String(p.title || q).slice(0, 100),
            uri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
            reviewSnippets: p.highlight ? [String(p.highlight).slice(0, 180)] : [],
          };
        });
        return {
          answer: String(parsed.answer || 'Here are top places matching your search.').trim(),
          places,
          groundedWith: 'google_search',
        };
      } catch (finalErr) {
        throw formatGeminiError(finalErr);
      }
    }
  }

  /**
   * APEXNOVA Spreadsheets Studio — Generates real multi-sheet Excel workbooks (.xlsx / .csv)
   * with structured headers, realistic numeric values, summary metrics, and Excel formula notes.
   */
  async generateSpreadsheetWorkbook(params: {
    topic: string;
    sheetCount?: number;
  }): Promise<{
    title: string;
    summary: string;
    sheets: Array<{
      name: string;
      description: string;
      columns: string[];
      rows: Array<Array<string | number>>;
    }>;
    highlights: Array<{ label: string; value: string }>;
  }> {
    const ai = createGeminiClient();
    const targetSheets = Math.max(1, Math.min(4, Math.round(params.sheetCount || 2)));
    const prompt = `Build a complete, practical, immediately usable multi-sheet Excel spreadsheet workbook for:
"${params.topic.slice(0, 800)}"

Requirements:
- Generate ${targetSheets} well-organized sheets (e.g., "Overview", "Data & Breakdown", "Projections").
- Each sheet must have 4–8 crisp columns and 8–16 realistic, consistent rows (use real numbers for numeric columns, formatted strings for labels/dates, and include a final "Total" or "Summary" row where helpful).
- Provide 3–4 headline KPI highlights computed from the sheet data.
- Never include placeholder "TBD" or "Lorem ipsum" entries, and NEVER add watermarks.`;

    const modelsToTry: Array<{ model: string; level: ThinkingLevel }> = [
      { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
      { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.LOW },
    ];

    let responseText = '{}';
    let lastErr: unknown = null;

    for (let i = 0; i < modelsToTry.length; i++) {
      try {
        const { model, level } = modelsToTry[i];
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: level },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                highlights: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                    },
                    required: ['label', 'value'],
                  },
                },
                sheets: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                      columns: { type: Type.ARRAY, items: { type: Type.STRING } },
                      rows: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                      },
                    },
                    required: ['name', 'description', 'columns', 'rows'],
                  },
                },
              },
              required: ['title', 'summary', 'highlights', 'sheets'],
            },
          },
        });
        responseText = (response.text ?? '{}').trim();
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (i === modelsToTry.length - 1) throw formatGeminiError(err);
      }
    }
    if (lastErr) throw formatGeminiError(lastErr);

    const parsed = JSON.parse(responseText) as {
      title?: string;
      summary?: string;
      highlights?: Array<{ label?: string; value?: string }>;
      sheets?: Array<{
        name?: string;
        description?: string;
        columns?: unknown[];
        rows?: unknown[];
      }>;
    };

    const sheets = (Array.isArray(parsed.sheets) ? parsed.sheets : [])
      .slice(0, 4)
      .map((s, idx) => {
        const columns = Array.isArray(s.columns)
          ? s.columns.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 12)
          : ['Item', 'Category', 'Value', 'Notes'];
        const rows = Array.isArray(s.rows)
          ? s.rows.slice(0, 40).map((row) => {
              const arr = Array.isArray(row) ? row : [];
              return columns.map((_, colIdx) => {
                const rawCell = arr[colIdx];
                if (rawCell === undefined || rawCell === null) return '';
                const str = String(rawCell).trim();
                // Parse clean pure numbers so Excel treats them as numeric cells
                if (/^-?\d+(\.\d+)?$/.test(str)) {
                  const num = Number(str);
                  if (Number.isFinite(num)) return num;
                }
                return str;
              });
            })
          : [];
        return {
          name: String(s.name || `Sheet ${idx + 1}`)
            .replace(/[\\/?*[\]:]/g, '')
            .trim()
            .slice(0, 28) || `Sheet ${idx + 1}`,
          description: String(s.description || '').trim().slice(0, 200),
          columns,
          rows,
        };
      });

    return {
      title: String(parsed.title || params.topic).trim().slice(0, 100),
      summary: String(parsed.summary || 'Structured multi-sheet workbook ready for Excel and CSV export.').trim(),
      highlights: (Array.isArray(parsed.highlights) ? parsed.highlights : [])
        .slice(0, 4)
        .map((h) => ({
          label: String(h.label || 'Metric').trim().slice(0, 48),
          value: String(h.value || '—').trim().slice(0, 48),
        })),
      sheets:
        sheets.length > 0
          ? sheets
          : [
              {
                name: 'Overview',
                description: 'Generated workbook',
                columns: ['Item', 'Status', 'Value'],
                rows: [['Sample Entry', 'Active', 100]],
              },
            ],
    };
  }

  /**
   * APEXNOVA Documents Studio — Generates polished, formatted Word/HTML/PDF-ready documents
   * (proposals, resumes, business plans, study notes, contracts, scripts, essays).
   */
  async generateRichDocument(params: {
    topic: string;
    docType: 'proposal' | 'resume' | 'business_plan' | 'study_guide' | 'letter' | 'spec';
    tone?: string;
  }): Promise<{
    title: string;
    subtitle: string;
    docType: string;
    generatedAt: string;
    sections: Array<{
      heading: string;
      paragraphs: string[];
      bullets: string[];
    }>;
    markdown: string;
  }> {
    const ai = createGeminiClient();
    const prompt = `Draft a polished, publication-ready ${params.docType.replace('_', ' ')} document on:
"${params.topic.slice(0, 800)}"
Tone: ${params.tone || 'Clear, executive, and immediately ready to share'}.

Requirements:
- Structure into 4–6 clean, comprehensive sections with substantive paragraphs and concise bullet points where useful.
- Make it ready to export directly to Microsoft Word (.doc), HTML, or PDF with zero filler or placeholder text.
- NEVER include any watermarks or third-party AI brand names.`;

    const modelsToTry: Array<{ model: string; level: ThinkingLevel }> = [
      { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
      { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.LOW },
    ];

    let responseText = '{}';
    let lastErr: unknown = null;

    for (let i = 0; i < modelsToTry.length; i++) {
      try {
        const { model, level } = modelsToTry[i];
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: level },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      heading: { type: Type.STRING },
                      paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
                      bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['heading', 'paragraphs', 'bullets'],
                  },
                },
              },
              required: ['title', 'subtitle', 'sections'],
            },
          },
        });
        responseText = (response.text ?? '{}').trim();
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (i === modelsToTry.length - 1) throw formatGeminiError(err);
      }
    }
    if (lastErr) throw formatGeminiError(lastErr);

    const parsed = JSON.parse(responseText) as {
      title?: string;
      subtitle?: string;
      sections?: Array<{ heading?: string; paragraphs?: unknown[]; bullets?: unknown[] }>;
    };

    const title = String(parsed.title || params.topic).trim().slice(0, 120);
    const subtitle = String(parsed.subtitle || '').trim().slice(0, 200);
    const sections = (Array.isArray(parsed.sections) ? parsed.sections : []).slice(0, 8).map((sec) => ({
      heading: String(sec.heading || 'Section').trim().slice(0, 100),
      paragraphs: Array.isArray(sec.paragraphs)
        ? sec.paragraphs.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 6)
        : [],
      bullets: Array.isArray(sec.bullets)
        ? sec.bullets.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 10)
        : [],
    }));

    const mdLines: string[] = [`# ${title}`];
    if (subtitle) mdLines.push(`*${subtitle}*`);
    mdLines.push('');
    for (const sec of sections) {
      mdLines.push(`## ${sec.heading}`);
      for (const p of sec.paragraphs) mdLines.push(p, '');
      for (const b of sec.bullets) mdLines.push(`- ${b}`);
      mdLines.push('');
    }

    return {
      title,
      subtitle,
      docType: params.docType,
      generatedAt: new Date().toISOString().split('T')[0],
      sections,
      markdown: mdLines.join('\n').trim(),
    };
  }

  /**
   * Generate a full studio-grade AI song (with vocals, instruments, and synced lyrics)
   * using Google's Lyria 3 models (`lyria-3-pro-preview` for full songs, `lyria-3-clip-preview`
   * for 30-second studio tracks).
   */
  async generateLyriaSong(params: {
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
    apiKeyOverride?: string;
    commercialAllowed: boolean;
  }): Promise<{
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
  }> {
    const ai = createGeminiClient({
      preferGuestKey: false,
      apiKeyOverride: params.apiKeyOverride,
    });

    const cleanTitle = (params.title || '').trim().slice(0, 100);
    const genre = (params.genre || 'Pop').trim().slice(0, 60);
    const mood = (params.mood || 'Uplifting').trim().slice(0, 60);
    const bpm = Math.max(60, Math.min(180, Math.round(Number(params.bpm) || 118)));
    const instrumental = Boolean(params.instrumental);
    const customLyrics = (params.customLyrics || '').trim().slice(0, 2200);

    const promptLines = [
      `Create a studio-quality, professionally mixed ${instrumental ? 'instrumental track (no vocals)' : 'full song with expressive lead vocals, harmonies, and rich instrumentation'}.`,
      cleanTitle ? `Title: ${cleanTitle}` : '',
      `Genre: ${genre}`,
      `Mood / Atmosphere: ${mood}`,
      `Tempo: ~${bpm} BPM`,
      `Creative direction: ${params.prompt.trim()}`,
      customLyrics && !instrumental
        ? `Sing these exact structured lyrics:\n${customLyrics}`
        : !instrumental
        ? 'Write original, memorable structured lyrics with [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], and [Outro].'
        : 'Strictly instrumental only — zero vocals or spoken words.',
    ].filter(Boolean);

    const parts: Array<Record<string, unknown>> = [{ text: promptLines.join('\n') }];
    if (params.imageBase64 && params.imageMimeType) {
      const stripped = params.imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
      if (stripped.length > 20) {
        parts.unshift({
          inlineData: {
            mimeType: params.imageMimeType,
            data: stripped,
          },
        });
      }
    }

    const modelOrder =
      params.mode === 'clip'
        ? ['lyria-3-clip-preview', 'lyria-3-pro-preview']
        : ['lyria-3-pro-preview', 'lyria-3-clip-preview'];

    let audioChunks: Buffer[] = [];
    let audioMimeType = 'audio/mpeg';
    let lyricsText = '';
    let modelUsed = modelOrder[0];
    let lastErr: unknown = null;

    for (const modelId of modelOrder) {
      try {
        audioChunks = [];
        lyricsText = '';
        modelUsed = modelId;
        // Per Gemini Lyria 3 spec: omit responseModalities so both audio + lyrics stream cleanly.
        const stream = await ai.models.generateContentStream({
          model: modelId,
          contents: [{ role: 'user', parts }],
        });

        for await (const chunk of stream) {
          const candidates = chunk.candidates;
          if (!Array.isArray(candidates)) continue;
          for (const cand of candidates) {
            const cParts = cand?.content?.parts;
            if (!Array.isArray(cParts)) continue;
            for (const part of cParts) {
              if (part.text) {
                lyricsText += part.text;
              }
              if (part.inlineData?.data) {
                if (part.inlineData.mimeType) {
                  audioMimeType = part.inlineData.mimeType;
                }
                audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
          }
        }

        if (audioChunks.length > 0) {
          lastErr = null;
          break;
        }
        lastErr = new Error(`Model ${modelId} completed without returning audio bytes.`);
      } catch (err) {
        lastErr = err;
        logSanitizedUpstreamError(`lyria:${modelId}`, err);
      }
    }

    if (audioChunks.length === 0) {
      throw formatGeminiError(
        lastErr ||
          new Error('Lyria 3 song generation is temporarily unavailable on this API key. Try the Offline Synth Composer or add your Gemini API key in Settings.')
      );
    }

    const mergedAudioBase64 = Buffer.concat(audioChunks).toString('base64');
    const finalLyrics = (lyricsText.trim() || customLyrics || (instrumental ? '[Instrumental Track]' : '')).trim();
    const resolvedTitle =
      cleanTitle ||
      params.prompt
        .trim()
        .replace(/[^\w\s-]/g, '')
        .split(/\s+/)
        .slice(0, 5)
        .join(' ') ||
      `ApexNova ${genre} Track`;

    const licenseType = params.commercialAllowed
      ? 'commercial_sovereign_max'
      : 'personal_non_commercial';
    const licenseLabel = params.commercialAllowed
      ? 'Commercial License Active (Sovereign Max)'
      : 'Personal Use Only (Non-Commercial)';
    const licenseNotice = params.commercialAllowed
      ? 'Generated under an active ApexNova Sovereign Max subscription. You hold commercial usage rights for this AI-generated track across streaming, YouTube, podcasts, games, and client projects, subject to third-party copyright compliance.'
      : 'Personal, non-commercial use ONLY (listening, private demos, personal creative projects). Commercial monetization, distribution, ads, client work, or resale requires an active ApexNova Sovereign Max subscription.';

    return {
      title: resolvedTitle,
      genre,
      mood,
      bpm,
      instrumental,
      modelUsed,
      audioBase64: mergedAudioBase64,
      audioMimeType,
      lyrics: finalLyrics,
      licenseType,
      licenseLabel,
      licenseNotice,
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Nano Banana 3 (gemini-nano-banana-3 on v1beta):
   * Supports layered editable SVGs (`svg_layering`), transparent PNG cutouts, and 2K/4K upscaling.
   */
  async generateNanoBanana3Visual(params: {
    prompt: string;
    mode: 'svg_layering' | 'transparent_png' | 'upscale';
    aspectRatio?: string;
    imageSize?: '1K' | '2K' | '4K';
    sourceImageBase64?: string;
    sourceImageMimeType?: string;
    apiKeyOverride?: string;
  }): Promise<{
    mode: string;
    modelUsed: string;
    svgMarkup?: string;
    imageDataUrl?: string;
    mimeType: string;
  }> {
    const betaAi = createGeminiBetaClient({
      preferGuestKey: false,
      apiKeyOverride: params.apiKeyOverride,
    });
    const aspectRatio = params.aspectRatio || '1:1';
    const imageSize = params.imageSize || '2K';

    if (params.mode === 'svg_layering') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const interaction: any = await (betaAi.interactions as any).create({
        model: 'gemini-nano-banana-3',
        input: params.prompt.trim(),
        generation_config: {
          image_config: { task: 'svg_layering' },
          thinking_level: 'medium',
        },
        store: false,
      });

      let svgMarkup = '';
      let previewDataUrl = '';
      for (const step of interaction?.steps ?? []) {
        if (step?.type === 'model_output') {
          for (const block of step?.content ?? []) {
            if (block?.type === 'image' && block?.data) {
              const mime = String(block.mime_type || 'image/png');
              if (mime.includes('svg')) {
                svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
              } else {
                previewDataUrl = `data:${mime};base64,${block.data}`;
              }
            }
          }
        }
      }
      if (!svgMarkup && !previewDataUrl) {
        throw new Error('Nano Banana 3 did not return SVG layers for this request.');
      }
      return {
        mode: 'svg_layering',
        modelUsed: 'gemini-nano-banana-3',
        svgMarkup: svgMarkup || undefined,
        imageDataUrl: previewDataUrl || undefined,
        mimeType: svgMarkup ? 'image/svg+xml' : 'image/png',
      };
    }

    if (params.mode === 'upscale') {
      if (!params.sourceImageBase64) {
        throw new Error('Provide a source image to upscale.');
      }
      const cleanB64 = params.sourceImageBase64.replace(/^data:[^;]+;base64,/, '').trim();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const interaction: any = await (betaAi.interactions as any).create({
        model: 'gemini-nano-banana-3',
        input: [
          {
            type: 'image',
            data: cleanB64,
            mime_type: params.sourceImageMimeType || 'image/png',
          },
        ],
        generation_config: {
          image_config: { task: 'upscale' },
        },
        response_format: {
          type: 'image',
          image_size: imageSize === '1K' ? '2K' : imageSize,
        },
        store: false,
      });
      const outImg = interaction?.output_image;
      if (!outImg?.data) {
        throw new Error('Nano Banana 3 upscale did not return an output image.');
      }
      const mimeType = outImg.mime_type || 'image/png';
      return {
        mode: 'upscale',
        modelUsed: 'gemini-nano-banana-3',
        imageDataUrl: `data:${mimeType};base64,${outImg.data}`,
        mimeType,
      };
    }

    // transparent_png
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction: any = await (betaAi.interactions as any).create({
      model: 'gemini-nano-banana-3',
      input: params.prompt.trim(),
      response_format: {
        type: 'image',
        aspect_ratio: aspectRatio,
        image_size: imageSize,
        background: 'transparent',
        mime_type: 'image/png',
      },
      store: false,
    });
    const outImg = interaction?.output_image;
    if (!outImg?.data) {
      throw new Error('Nano Banana 3 did not return a transparent PNG image.');
    }
    const mimeType = outImg.mime_type || 'image/png';
    return {
      mode: 'transparent_png',
      modelUsed: 'gemini-nano-banana-3',
      imageDataUrl: `data:${mimeType};base64,${outImg.data}`,
      mimeType,
    };
  }

  /**
   * Calibrated zero-output-token Decisions API (`gemini-decision-1` on `v1beta`).
   */
  async runDecisionScoring(params: {
    input: string;
    questions: Record<
      string,
      | {
          type: 'noul';
          instructions: string;
          criteria?: { true_description: string; false_description: string };
        }
      | {
          type: 'choice';
          instructions: string;
          criteria: Record<string, string>;
        }
      | {
          type: 'score';
          instructions: string;
          criteria: string[];
        }
    >;
    apiKeyOverride?: string;
  }): Promise<{
    modelUsed: string;
    answers: Record<string, unknown>;
  }> {
    const betaAi = createGeminiBetaClient({
      preferGuestKey: false,
      apiKeyOverride: params.apiKeyOverride,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const decisionsNamespace = (betaAi as any).decisions;
    if (!decisionsNamespace?.create) {
      throw new Error('Gemini Decisions API is unavailable on the current SDK runtime.');
    }
    const result = await decisionsNamespace.create({
      model: 'gemini-decision-1',
      input: params.input,
      questions: params.questions,
    });
    if (!result?.answers) {
      throw new Error('Decisions API returned no answers for this input.');
    }
    return {
      modelUsed: 'gemini-decision-1',
      answers: result.answers as Record<string, unknown>,
    };
  }

  /**
   * Multimodal Embeddings (`gemini-embedding-2`) for semantic search & ranking.
   */
  async embedTexts(params: {
    texts: string[];
    apiKeyOverride?: string;
  }): Promise<{
    modelUsed: string;
    embeddings: number[][];
  }> {
    const ai = createGeminiClient({
      preferGuestKey: !params.apiKeyOverride,
      apiKeyOverride: params.apiKeyOverride,
    });
    const cleanTexts = params.texts
      .map((t) => String(t || '').trim())
      .filter((t) => t.length > 0)
      .slice(0, 40);
    if (cleanTexts.length === 0) {
      throw new Error('At least one non-empty text item is required for embedding.');
    }
    const result = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: cleanTexts,
    });
    const vectors = (result.embeddings || []).map((e) => (Array.isArray(e.values) ? e.values : []));
    return {
      modelUsed: 'gemini-embedding-2',
      embeddings: vectors,
    };
  }

  /**
   * Genie 4 Live World Ephemeral Token Minting (`models/genie-4` on `v1beta`).
   * Server mints ephemeral token only — never sends GEMINI_API_KEY to browser.
   */
  async createGenieWorldToken(params?: {
    apiKeyOverride?: string;
  }): Promise<{
    interactionId: string;
    authToken: string;
    modelUsed: string;
  }> {
    const betaAi = createGeminiBetaClient({
      preferGuestKey: false,
      apiKeyOverride: params?.apiKeyOverride,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interactionsApi = betaAi.interactions as any;
    const interaction = await interactionsApi.create({
      model: 'models/genie-4',
      api_version: 'v1beta',
    });
    const tokenResp = await interactionsApi.authTokens.create(interaction.id, {
      api_version: 'v1beta',
    });
    if (!tokenResp?.auth_token) {
      throw new Error('Unable to mint Genie 4 ephemeral WebRTC auth token.');
    }
    return {
      interactionId: interaction.id,
      authToken: tokenResp.auth_token,
      modelUsed: 'models/genie-4',
    };
  }

  /**
   * Gemini Deep Research Agent (`deep-research-preview-04-2026` background interaction).
   */
  async startDeepResearch(params: {
    query: string;
    apiKeyOverride?: string;
  }): Promise<{
    interactionId: string;
    status: string;
    agent: string;
  }> {
    const ai = createGeminiClient({
      preferGuestKey: false,
      apiKeyOverride: params.apiKeyOverride,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction: any = await (ai.interactions as any).create({
      input: params.query.trim(),
      agent: 'deep-research-preview-04-2026',
      background: true,
      store: true,
    });
    return {
      interactionId: interaction.id,
      status: String(interaction.status || 'in_progress'),
      agent: 'deep-research-preview-04-2026',
    };
  }

  async getDeepResearchStatus(params: {
    interactionId: string;
    apiKeyOverride?: string;
  }): Promise<{
    interactionId: string;
    status: string;
    outputText: string;
    stepsSummary: Array<{ type: string; detail: string }>;
    error?: string;
  }> {
    const ai = createGeminiClient({
      preferGuestKey: false,
      apiKeyOverride: params.apiKeyOverride,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result: any = await (ai.interactions as any).get(params.interactionId);
    let fullOutput = '';
    const stepsSummary: Array<{ type: string; detail: string }> = [];
    for (const step of result?.steps ?? []) {
      if (step?.type === 'model_output') {
        for (const item of step?.content ?? []) {
          if (item?.type === 'text' && item?.text) {
            fullOutput += item.text;
          }
        }
      } else if (step?.type === 'thought') {
        const thoughtText = Array.isArray(step.summary)
          ? step.summary
              .filter((c: { type?: string; text?: string }) => c?.type === 'text' && c?.text)
              .map((c: { text: string }) => c.text)
              .join(' ')
          : '';
        if (thoughtText) {
          stepsSummary.push({ type: 'thought', detail: thoughtText.slice(0, 220) });
        }
      } else if (step?.type === 'google_search_call') {
        stepsSummary.push({ type: 'search', detail: 'Google Search research query executed' });
      }
    }
    return {
      interactionId: params.interactionId,
      status: String(result?.status || 'in_progress'),
      outputText: fullOutput || String(result?.output_text || ''),
      stepsSummary,
      error: result?.error ? String(result.error) : undefined,
    };
  }
}

