/**
 * ApexNova AI — Primary OpenRouter AI Provider
 *
 * STRICT CREDENTIAL SEPARATION INVARIANTS:
 * 1. Owner Private Key (`MY_OPENROUTER_API_KEY` or `OPENROUTER_API_KEY`) is ONLY EVER
 *    accessible when `isFounder === true` (backend-verified Owner Firebase Auth or verified Founder token).
 * 2. Guest Key (`GUEST_OPENROUTER_API_KEY`) powers guests and platform users who do not supply BYOK.
 *    It NEVER falls back to `MY_OPENROUTER_API_KEY` or `OPENROUTER_API_KEY` under ANY circumstance.
 * 3. BYOK Key (`apiKeyOverride` from `x-user-openrouter-key`) uses ONLY the user's own key with zero fallback.
 * 4. Neither key is ever returned in API responses, error messages, logs, or frontend bundles.
 */
import type { ModelDefinition, ProviderStatus } from '../../src/types/apex.ts';
import type { AIProviderAdapter, StreamCallbacks, StreamChatParams } from './types.ts';
import { analyzeQueryIntelligence } from './queryIntelligence.ts';

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';

export interface OpenRouterCatalogModel {
  id: string;
  name: string;
  description: string;
  contextLength: number;
  supportsVision: boolean;
  supportsTools: boolean;
  supportsReasoning: boolean;
  supportsImageGen: boolean;
  isFree: boolean;
  promptPricePerMillion: number | null;
  completionPricePerMillion: number | null;
  providerSlug: string;
}

export function getOwnerOpenRouterApiKey(): string {
  return (
    process.env.MY_OPENROUTER_API_KEY?.trim() ||
    process.env.OPENROUTER_API_KEY?.trim() ||
    ''
  );
}

export function getGuestOpenRouterApiKey(): string {
  // HARD SECURITY BOUNDARY: Never fall back to MY_OPENROUTER_API_KEY or OPENROUTER_API_KEY!
  return process.env.GUEST_OPENROUTER_API_KEY?.trim() || '';
}

export function isOwnerOpenRouterConfigured(): boolean {
  return getOwnerOpenRouterApiKey().length >= 16;
}

export function isGuestOpenRouterConfigured(): boolean {
  return getGuestOpenRouterApiKey().length >= 16;
}

export function isPlausibleOpenRouterKey(key: string): boolean {
  const clean = (key || '').trim();
  return clean.length >= 20 && clean.length <= 256 && /^sk-or-[A-Za-z0-9_\-]+$/.test(clean);
}

export function sanitizeOpenRouterErrorMessage(raw: string, extraSecretToRedact?: string): string {
  let cleaned = String(raw || '')
    .replace(/sk-or-v1-[A-Za-z0-9_\-]{8,}/gi, '[REDACTED_OPENROUTER_KEY]')
    .replace(/sk-or-[A-Za-z0-9_\-]{8,}/gi, '[REDACTED_OPENROUTER_KEY]')
    .replace(/sk-[A-Za-z0-9_\-]{12,}/g, '[REDACTED_KEY]')
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED]');

  if (extraSecretToRedact && extraSecretToRedact.length >= 8) {
    cleaned = cleaned.split(extraSecretToRedact).join('[REDACTED_KEY]');
  }

  const lower = cleaned.toLowerCase();
  if (
    lower.includes('no auth credentials') ||
    lower.includes('invalid api key') ||
    lower.includes('user not found') ||
    lower.includes('(401)')
  ) {
    return 'OpenRouter rejected the API key (401). Check that the key is active and valid, or switch to Gemini or OpenAI.';
  }
  if (
    lower.includes('insufficient credits') ||
    lower.includes('more credits') ||
    lower.includes('afford') ||
    lower.includes('(402)')
  ) {
    return 'This OpenRouter key has insufficient credits (402). Add OpenRouter credits, switch to a free OpenRouter model, or switch providers (Gemini / OpenAI).';
  }
  if (lower.includes('(403)') || lower.includes('moderation') || lower.includes('flagged')) {
    return 'OpenRouter declined this request due to provider access or moderation policy (403).';
  }
  if (
    lower.includes('no endpoints found') ||
    lower.includes('model not found') ||
    lower.includes('is not a valid model') ||
    lower.includes('(404)')
  ) {
    return 'The selected OpenRouter model is currently unavailable or discontinued (404). Please pick another model from the OpenRouter catalogue.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('(429)')) {
    return 'OpenRouter rate limit reached right now (429). Please wait a few seconds, pick another OpenRouter model, or switch to Gemini/OpenAI.';
  }
  if (lower.includes('(502)') || lower.includes('(503)') || lower.includes('provider returned error')) {
    return 'The upstream OpenRouter model provider is temporarily overloaded (503). Try again in a moment or select another model.';
  }
  if (lower.includes('abort') || lower.includes('timeout')) {
    return 'The OpenRouter request timed out or was cancelled. Please try again.';
  }
  return cleaned.slice(0, 300) || 'OpenRouter could not complete this request right now.';
}

/**
 * Reliable curated top picks used immediately on boot and as resilient fallback
 * whenever the live OpenRouter /models catalogue is still loading or unreachable.
 */
export const CURATED_OPENROUTER_MODELS: OpenRouterCatalogModel[] = [
  {
    id: 'openrouter/auto',
    name: 'OpenRouter Auto (Smart Best Model)',
    description: 'Automatically picks the fastest, highest-accuracy available model via OpenRouter.',
    contextLength: 200_000,
    supportsVision: true,
    supportsTools: true,
    supportsReasoning: true,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: null,
    completionPricePerMillion: null,
    providerSlug: 'openrouter',
  },
  {
    id: 'google/gemini-2.5-flash',
    name: 'Gemini 2.5 Flash (via OpenRouter)',
    description: 'Ultra-fast multimodal reasoning, coding, and 1M-token context via OpenRouter.',
    contextLength: 1_048_576,
    supportsVision: true,
    supportsTools: true,
    supportsReasoning: true,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 0.15,
    completionPricePerMillion: 0.6,
    providerSlug: 'google',
  },
  {
    id: 'openai/gpt-4o-mini',
    name: 'GPT-4o Mini (via OpenRouter)',
    description: 'Fast, accurate everyday intelligence with vision and tool calling via OpenRouter.',
    contextLength: 128_000,
    supportsVision: true,
    supportsTools: true,
    supportsReasoning: false,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 0.15,
    completionPricePerMillion: 0.6,
    providerSlug: 'openai',
  },
  {
    id: 'anthropic/claude-sonnet-4',
    name: 'Claude Sonnet 4 (via OpenRouter)',
    description: 'Flagship coding, architecture, and nuanced writing model via OpenRouter.',
    contextLength: 200_000,
    supportsVision: true,
    supportsTools: true,
    supportsReasoning: true,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 3.0,
    completionPricePerMillion: 15.0,
    providerSlug: 'anthropic',
  },
  {
    id: 'deepseek/deepseek-chat-v3-0324',
    name: 'DeepSeek V3 (via OpenRouter)',
    description: 'High-accuracy coding, math, and technical reasoning at low latency.',
    contextLength: 163_840,
    supportsVision: false,
    supportsTools: true,
    supportsReasoning: true,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 0.27,
    completionPricePerMillion: 1.1,
    providerSlug: 'deepseek',
  },
  {
    id: 'deepseek/deepseek-r1',
    name: 'DeepSeek R1 Reasoning (via OpenRouter)',
    description: 'Deep step-by-step STEM, math, and complex logic reasoning via OpenRouter.',
    contextLength: 163_840,
    supportsVision: false,
    supportsTools: false,
    supportsReasoning: true,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 0.55,
    completionPricePerMillion: 2.19,
    providerSlug: 'deepseek',
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    name: 'Llama 3.3 70B Instruct (via OpenRouter)',
    description: 'Fast open-weights general intelligence & instruction following via OpenRouter.',
    contextLength: 131_072,
    supportsVision: false,
    supportsTools: true,
    supportsReasoning: false,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 0.12,
    completionPricePerMillion: 0.3,
    providerSlug: 'meta-llama',
  },
  {
    id: 'qwen/qwen-2.5-coder-32b-instruct',
    name: 'Qwen 2.5 Coder 32B (via OpenRouter)',
    description: 'Specialized software engineering, debugging, and code generation via OpenRouter.',
    contextLength: 32_768,
    supportsVision: false,
    supportsTools: true,
    supportsReasoning: false,
    supportsImageGen: false,
    isFree: false,
    promptPricePerMillion: 0.07,
    completionPricePerMillion: 0.16,
    providerSlug: 'qwen',
  },
  {
    id: 'openrouter/free',
    name: 'OpenRouter Free Router',
    description: 'Automatically routes to live free-tier OpenRouter models with zero credit spend.',
    contextLength: 128_000,
    supportsVision: false,
    supportsTools: false,
    supportsReasoning: false,
    supportsImageGen: false,
    isFree: true,
    promptPricePerMillion: 0,
    completionPricePerMillion: 0,
    providerSlug: 'openrouter',
  },
];

let cachedLiveCatalog: OpenRouterCatalogModel[] | null = null;
let cachedCatalogFetchedAt = 0;
let inFlightCatalogPromise: Promise<OpenRouterCatalogModel[]> | null = null;
const CATALOG_TTL_MS = 10 * 60 * 1000;

interface RawOpenRouterModel {
  id?: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: { prompt?: string | number; completion?: string | number };
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  supported_parameters?: string[];
}

function parseRawOpenRouterModel(raw: RawOpenRouterModel): OpenRouterCatalogModel | null {
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id || !id.includes('/')) return null;

  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id;
  const desc =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim().slice(0, 220)
      : `Available via OpenRouter (${id}).`;

  const inputMods = Array.isArray(raw.architecture?.input_modalities)
    ? raw.architecture.input_modalities.map((m) => String(m).toLowerCase())
    : [];
  const outputMods = Array.isArray(raw.architecture?.output_modalities)
    ? raw.architecture.output_modalities.map((m) => String(m).toLowerCase())
    : [];
  const modalityStr = String(raw.architecture?.modality || '').toLowerCase();
  const params = Array.isArray(raw.supported_parameters)
    ? raw.supported_parameters.map((p) => String(p).toLowerCase())
    : [];

  const supportsVision =
    inputMods.includes('image') || modalityStr.includes('image->') || modalityStr.includes('+image');
  const supportsImageGen =
    outputMods.includes('image') || modalityStr.endsWith('->image') || modalityStr.includes('->text+image');
  const supportsTools = params.includes('tools') || params.includes('tool_choice');
  const supportsReasoning =
    params.includes('reasoning') ||
    params.includes('include_reasoning') ||
    /\b(r1|o1|o3|o4|reason|thinking|qwq)\b/i.test(id);

  const promptPrice =
    raw.pricing?.prompt !== undefined && Number.isFinite(Number(raw.pricing.prompt))
      ? Number(raw.pricing.prompt) * 1_000_000
      : null;
  const completionPrice =
    raw.pricing?.completion !== undefined && Number.isFinite(Number(raw.pricing.completion))
      ? Number(raw.pricing.completion) * 1_000_000
      : null;

  const isFree =
    id.endsWith(':free') ||
    id === 'openrouter/free' ||
    (promptPrice === 0 && completionPrice === 0);

  return {
    id,
    name,
    description: desc,
    contextLength:
      typeof raw.context_length === 'number' && raw.context_length > 0
        ? raw.context_length
        : 32_768,
    supportsVision,
    supportsTools,
    supportsReasoning,
    supportsImageGen,
    isFree,
    promptPricePerMillion:
      promptPrice !== null ? Math.round(promptPrice * 1000) / 1000 : null,
    completionPricePerMillion:
      completionPrice !== null ? Math.round(completionPrice * 1000) / 1000 : null,
    providerSlug: id.split('/')[0] || 'openrouter',
  };
}

export async function fetchLiveOpenRouterCatalog(forceRefresh = false): Promise<{
  models: OpenRouterCatalogModel[];
  source: 'live_openrouter_api' | 'curated_fallback';
  fetchedAt: number;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedLiveCatalog && now - cachedCatalogFetchedAt < CATALOG_TTL_MS) {
    return {
      models: cachedLiveCatalog,
      source: 'live_openrouter_api',
      fetchedAt: cachedCatalogFetchedAt,
    };
  }

  if (!inFlightCatalogPromise) {
    inFlightCatalogPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8_000);
      try {
        const res = await fetch(`${OPENROUTER_API_BASE}/models`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'X-Title': 'ApexNova AI',
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`OpenRouter catalog HTTP ${res.status}`);
        }
        const json = (await res.json()) as { data?: RawOpenRouterModel[] };
        const rawList = Array.isArray(json.data) ? json.data : [];
        const parsedMap = new Map<string, OpenRouterCatalogModel>();

        // Ensure openrouter/auto is always listed first for reliable default routing
        parsedMap.set(CURATED_OPENROUTER_MODELS[0].id, CURATED_OPENROUTER_MODELS[0]);

        for (const item of rawList) {
          const parsed = parseRawOpenRouterModel(item);
          if (parsed) {
            parsedMap.set(parsed.id, parsed);
          }
        }

        const merged = Array.from(parsedMap.values());
        if (merged.length > 5) {
          cachedLiveCatalog = merged;
          cachedCatalogFetchedAt = Date.now();
          return merged;
        }
        return CURATED_OPENROUTER_MODELS;
      } catch {
        return cachedLiveCatalog || CURATED_OPENROUTER_MODELS;
      } finally {
        clearTimeout(timeout);
        inFlightCatalogPromise = null;
      }
    })();
  }

  const list = await inFlightCatalogPromise;
  const isLive = Boolean(cachedLiveCatalog && list === cachedLiveCatalog);
  return {
    models: list,
    source: isLive ? 'live_openrouter_api' : 'curated_fallback',
    fetchedAt: isLive ? cachedCatalogFetchedAt : Date.now(),
  };
}

export function getCachedOpenRouterModelCapabilities(modelId: string): OpenRouterCatalogModel | null {
  const clean = (modelId || '').trim();
  if (!clean) return null;
  const pool = cachedLiveCatalog || CURATED_OPENROUTER_MODELS;
  return pool.find((m) => m.id === clean) || CURATED_OPENROUTER_MODELS.find((m) => m.id === clean) || null;
}

export function catalogModelToDefinition(
  m: OpenRouterCatalogModel,
  requiresNote?: string
): ModelDefinition {
  const caps: string[] = [];
  if (m.supportsReasoning) caps.push('Reasoning');
  if (m.supportsTools) caps.push('Tools');
  if (m.supportsVision) caps.push('Vision');
  if (m.supportsImageGen) caps.push('Image Gen');
  if (m.contextLength >= 100_000) caps.push(`${Math.round(m.contextLength / 1000)}k ctx`);
  if (m.isFree) caps.push('Free');
  if (caps.length === 0) caps.push('Streaming');

  const shortName =
    m.name.length > 26
      ? m.name.replace(/\s*\(via OpenRouter\)/i, '').slice(0, 26).trim()
      : m.name.replace(/\s*\(via OpenRouter\)/i, '');

  return {
    id: m.id,
    provider: 'openrouter',
    label: m.name,
    shortLabel: shortName || m.id,
    description: m.description,
    capabilities: caps.slice(0, 4),
    tier: 'free',
    category: 'openrouter',
    minTier: 'free',
    speedLabel: m.isFree ? 'FREE' : m.supportsReasoning ? 'SMART' : 'FAST',
    available: true,
    requiresNote,
    contextLength: m.contextLength,
    supportsVision: m.supportsVision,
    supportsTools: m.supportsTools,
    supportsReasoning: m.supportsReasoning,
    supportsImageGen: m.supportsImageGen,
    isFreeTier: m.isFree,
  };
}

export function isOpenRouterModelId(modelId: string): boolean {
  const clean = (modelId || '').trim();
  if (!clean) return false;
  if (clean.startsWith('openrouter/')) return true;
  if (clean.includes('/') && !clean.startsWith('http')) return true;
  return false;
}

export async function validateOpenRouterKeyLive(
  apiKey: string
): Promise<{
  valid: boolean;
  label?: string;
  isFreeTier?: boolean;
  limitRemaining?: number | null;
  code?: string;
  error?: string;
}> {
  const cleanKey = (apiKey || '').trim();
  if (!isPlausibleOpenRouterKey(cleanKey)) {
    return {
      valid: false,
      code: 'INVALID_KEY_FORMAT',
      error: 'Enter a valid OpenRouter API key starting with "sk-or-".',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${OPENROUTER_API_BASE}/auth/key`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanKey}`,
        'X-Title': 'ApexNova AI',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        valid: false,
        code: res.status === 401 || res.status === 403 ? 'INVALID_API_KEY' : res.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        error: sanitizeOpenRouterErrorMessage(`OpenRouter auth check (${res.status}): ${errText.slice(0, 240)}`, cleanKey),
      };
    }

    const json = (await res.json().catch(() => ({}))) as {
      data?: { label?: string; is_free_tier?: boolean; limit_remaining?: number | null };
    };
    return {
      valid: true,
      label: typeof json.data?.label === 'string' ? json.data.label : undefined,
      isFreeTier: Boolean(json.data?.is_free_tier),
      limitRemaining:
        typeof json.data?.limit_remaining === 'number' ? json.data.limit_remaining : null,
    };
  } catch (err) {
    return {
      valid: false,
      code: 'NETWORK_ERROR',
      error: sanitizeOpenRouterErrorMessage(
        err instanceof Error ? err.message : 'Unable to reach OpenRouter API.',
        cleanKey
      ),
    };
  } finally {
    clearTimeout(timeout);
  }
}

function buildOpenRouterSystemPrompt(params: StreamChatParams, exactVerificationHint?: string): string {
  const perfMode = params.performanceMode || 'balanced';
  const perfGuide =
    perfMode === 'quick'
      ? 'HYPER SPEED & ACCURACY: Give the exact, verified answer immediately with zero filler openers. Double-check numbers, code, and facts silently.'
      : perfMode === 'plan'
      ? 'PLAN MODE (ARCHITECT BLUEPRINT): Lay out a crisp architectural plan (Goal & Constraints, File/Component Structure, Edge Cases, Verification Steps) ready to implement.'
      : perfMode === 'deep'
      ? 'MAX ACCURACY & ENGINEERING MODE: Deliver deep multi-step analysis, verify every calculation and edge case, and produce complete, zero-stub runnable code. When asked to build a website, interactive app, 3D WebGL scene, or browser game, output ONE complete runnable ```html file (<!DOCTYPE html> with modern CSS and JS) so ApexNova renders an instant Live Preview.'
      : 'BALANCED INTELLIGENCE MODE: Be clear, accurate, honest about uncertainty, and avoid inventing facts or claiming code was executed unless executed in the sandbox. When asked to build a website or game, output a complete runnable ```html file ready for Live Preview.';

  const parts: string[] = [
    'You are ApexNova AI ("Intelligence Beyond Limits") — a high-accuracy, fast, honest AI assistant and full-stack coding studio.',
    perfGuide,
    `Active mode: ${params.mode}. Response length: ${params.responseLength}. Style: ${params.personality}.`,
    'HONESTY RULES: Never claim to have run code, accessed private files, or generated images/videos unless actually performed by a real tool. Distinguish verified facts from assumptions.',
  ];

  if (exactVerificationHint) {
    parts.push(
      `EXACT DETERMINISTIC PRE-VERIFICATION (100% verified by ApexNova compute engine — use this exact result):\n${exactVerificationHint}`
    );
  }
  if (params.projectInstructions?.trim()) {
    parts.push(`Project workspace instructions:\n${params.projectInstructions.trim()}`);
  }
  if (params.customInstructions?.trim()) {
    parts.push(`User custom instructions:\n${params.customInstructions.trim()}`);
  }
  if (params.memories && params.memories.length > 0) {
    parts.push(
      `Remembered user context:\n${params.memories
        .slice(0, 14)
        .map((m) => `- ${m}`)
        .join('\n')}`
    );
  }
  if (params.preferredLanguage && params.preferredLanguage !== 'auto') {
    parts.push(`Respond in ${params.preferredLanguage} unless the user explicitly writes in another language.`);
  }
  return parts.join('\n\n');
}

export class OpenRouterProvider implements AIProviderAdapter {
  id = 'openrouter' as const;

  getStatus(): ProviderStatus {
    const ownerReady = isOwnerOpenRouterConfigured();
    const guestReady = isGuestOpenRouterConfigured();
    const configured = guestReady || ownerReady;
    return {
      id: 'openrouter',
      name: 'OpenRouter (Primary)',
      configured,
      primary: true,
      envVar: 'GUEST_OPENROUTER_API_KEY',
      guestConfigured: guestReady,
      byokSupported: true,
      ownerModeAvailable: ownerReady,
      description: guestReady
        ? 'Primary AI engine with live multi-model catalog, Guest Mode (no key required), BYOK, and isolated Owner Mode.'
        : 'Primary AI engine supporting BYOK personal OpenRouter keys and isolated Owner Mode.',
    };
  }

  getModels(): ModelDefinition[] {
    const guestReady = isGuestOpenRouterConfigured();
    const note = guestReady
      ? 'Ready via OpenRouter Guest Mode (no key needed) or your own OpenRouter BYOK key'
      : 'Connect your own OpenRouter API key (BYOK)';
    return CURATED_OPENROUTER_MODELS.map((m) => catalogModelToDefinition(m, note));
  }

  async streamChat(params: StreamChatParams, callbacks: StreamCallbacks): Promise<void> {
    // STRICT 3-WAY CREDENTIAL RESOLUTION — ZERO MIXING, ZERO OWNER FALLBACK FOR GUESTS!
    let apiKey = '';
    let credentialMode: 'owner' | 'guest' | 'byok' = 'guest';

    if (params.apiKeyOverride && params.apiKeyOverride.trim()) {
      apiKey = params.apiKeyOverride.trim();
      credentialMode = 'byok';
    } else if (params.isFounder === true) {
      apiKey = getOwnerOpenRouterApiKey();
      credentialMode = 'owner';
      if (!apiKey) {
        callbacks.onError(
          new Error(
            'Owner OpenRouter key (MY_OPENROUTER_API_KEY / OPENROUTER_API_KEY) is not configured in server secrets. Switch to Gemini or OpenAI, or add the secret.'
          )
        );
        return;
      }
    } else {
      // Guest / non-owner path: EXCLUSIVELY uses GUEST_OPENROUTER_API_KEY.
      // NEVER falls back to MY_OPENROUTER_API_KEY or OPENROUTER_API_KEY!
      apiKey = getGuestOpenRouterApiKey();
      credentialMode = 'guest';
      if (!apiKey) {
        callbacks.onError(
          new Error(
            'OpenRouter Guest Mode is not configured on this server right now. Connect your own OpenRouter API key (BYOK), or switch to Gemini Guest or OpenAI Guest.'
          )
        );
        return;
      }
    }

    const requestedModel =
      typeof params.model === 'string' && isOpenRouterModelId(params.model)
        ? params.model.trim()
        : 'openrouter/auto';

    // Check model capability metadata (if known from catalog) before building multimodal payload
    const modelMeta = getCachedOpenRouterModelCapabilities(requestedModel);
    const modelAllowsVision = modelMeta ? modelMeta.supportsVision : requestedModel === 'openrouter/auto';

    const qi = analyzeQueryIntelligence({
      message: params.message,
      mode: params.mode,
      performanceMode: params.performanceMode || 'balanced',
      hasAttachments: params.attachments.length > 0,
      webSearchEnabled: params.webSearchEnabled,
    });

    const systemPrompt = buildOpenRouterSystemPrompt(params, qi.exactVerificationHint ?? undefined);

    // Build user content (multimodal parts when model supports vision & images are attached)
    const textSections: string[] = [params.message];
    const imageAttachments: Array<{ mimeType: string; base64Data: string; name: string }> = [];

    for (const att of params.attachments || []) {
      if (att.extractedText && att.extractedText.trim()) {
        textSections.push(`\n\n[Attached File: ${att.name}]\n${att.extractedText.slice(0, 20_000)}`);
      }
      if (att.kind === 'image' && att.base64Data && att.mimeType) {
        if (modelAllowsVision) {
          imageAttachments.push({
            mimeType: att.mimeType,
            base64Data: att.base64Data,
            name: att.name,
          });
        } else {
          textSections.push(
            `\n\n[Note: Image "${att.name}" was attached, but "${requestedModel}" is a text-only model. Mention that the user can switch to a Vision-capable model such as google/gemini-2.5-flash or openai/gpt-4o-mini to inspect the image.]`
          );
        }
      }
    }

    const userContent:
      | string
      | Array<
          | { type: 'text'; text: string }
          | { type: 'image_url'; image_url: { url: string } }
        > =
      imageAttachments.length > 0
        ? [
            { type: 'text', text: textSections.join('') },
            ...imageAttachments.slice(0, 3).map((img) => ({
              type: 'image_url' as const,
              image_url: { url: `data:${img.mimeType};base64,${img.base64Data}` },
            })),
          ]
        : textSections.join('');

    const historyLimit = params.performanceMode === 'quick' ? 8 : 16;
    const messages = [
      { role: 'system', content: systemPrompt },
      ...params.history
        .slice(-historyLimit)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 12_000) })),
      { role: 'user', content: userContent },
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90_000);
    const onExternalAbort = () => controller.abort();
    params.signal?.addEventListener('abort', onExternalAbort, { once: true });

    const startedAt = Date.now();
    const appOrigin = (process.env.APP_URL || 'https://apexnova-ai.ai.studio').trim();

    try {
      callbacks.onStatus?.({
        label:
          credentialMode === 'owner'
            ? `OpenRouter Owner Engine (${requestedModel})`
            : credentialMode === 'byok'
            ? `OpenRouter BYOK (${requestedModel})`
            : `OpenRouter (${requestedModel})`,
        detail:
          credentialMode === 'owner'
            ? 'Private Owner Key · Isolated Session'
            : credentialMode === 'byok'
            ? 'Your Personal OpenRouter Key'
            : 'Guest Mode · Ready',
      });

      let effectiveModelToCall = requestedModel;
      let upstream = await fetch(`${OPENROUTER_API_BASE}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': appOrigin,
          'X-Title': 'ApexNova AI',
        },
        body: JSON.stringify({
          model: effectiveModelToCall,
          messages,
          stream: true,
        }),
        signal: controller.signal,
      });

      // If the active key is on OpenRouter's free tier ($0 paid credit balance) and 'openrouter/auto'
      // returned HTTP 402, automatically retry ONCE using OpenRouter's official free router ('openrouter/free')
      // with the EXACT SAME API key (zero key mixing, zero cross-provider switching).
      if (upstream.status === 402 && effectiveModelToCall === 'openrouter/auto') {
        await upstream.text().catch(() => '');
        effectiveModelToCall = 'openrouter/free';
        callbacks.onStatus?.({
          label: 'OpenRouter Free Router (openrouter/free)',
          detail:
            credentialMode === 'owner'
              ? 'Private Owner Key · Free-tier auto-routing'
              : credentialMode === 'byok'
              ? 'Your OpenRouter Key · Free-tier auto-routing'
              : 'Guest Mode · Free-tier OpenRouter router',
        });
        upstream = await fetch(`${OPENROUTER_API_BASE}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'HTTP-Referer': appOrigin,
            'X-Title': 'ApexNova AI',
          },
          body: JSON.stringify({
            model: effectiveModelToCall,
            messages,
            stream: true,
          }),
          signal: controller.signal,
        });
      }

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => '');
        throw new Error(
          sanitizeOpenRouterErrorMessage(
            `OpenRouter API error (${upstream.status}): ${errText.slice(0, 320)}`,
            apiKey
          )
        );
      }

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let resolvedModelId = effectiveModelToCall;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload) as {
              model?: string;
              error?: { message?: string; code?: number | string };
              choices?: Array<{
                delta?: {
                  content?: string | null;
                  reasoning?: string | null;
                  reasoning_content?: string | null;
                };
              }>;
            };

            if (parsed.error?.message) {
              throw new Error(
                sanitizeOpenRouterErrorMessage(
                  `OpenRouter stream error (${parsed.error.code ?? 'error'}): ${parsed.error.message}`,
                  apiKey
                )
              );
            }

            if (typeof parsed.model === 'string' && parsed.model.trim()) {
              resolvedModelId = parsed.model.trim();
            }

            const choiceDelta = parsed.choices?.[0]?.delta;
            const reasoningChunk = choiceDelta?.reasoning || choiceDelta?.reasoning_content;
            if (typeof reasoningChunk === 'string' && reasoningChunk.length > 0) {
              callbacks.onThinking?.(reasoningChunk);
            }
            const textChunk = choiceDelta?.content;
            if (typeof textChunk === 'string' && textChunk.length > 0) {
              callbacks.onDelta(textChunk);
            }
          } catch (parseErr) {
            // Re-throw explicit OpenRouter stream errors; ignore partial SSE JSON fragments
            if (
              parseErr instanceof Error &&
              parseErr.message.startsWith('OpenRouter')
            ) {
              throw parseErr;
            }
          }
        }
      }

      callbacks.onDone({
        model: resolvedModelId,
        provider: 'openrouter',
        sources: [],
        durationMs: Date.now() - startedAt,
        credentialMode,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      callbacks.onError(new Error(sanitizeOpenRouterErrorMessage(msg, apiKey)));
    } finally {
      clearTimeout(timeoutId);
      params.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
