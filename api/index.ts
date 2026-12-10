import type { IncomingMessage, ServerResponse } from 'node:http';
import { GeminiProvider } from '../server/providers/geminiProvider.ts';
import { OpenAIProvider } from '../server/providers/externalProviders.ts';
import {
  APEXNOVA_OMNI_OPENROUTER_MODELS,
  brandApexNovaOpenRouterName,
  classifyOpenRouterModelMinTier,
  fetchLiveOpenRouterCatalog,
  isGuestOpenRouterConfigured,
  isOpenRouterModelId,
  isPlausibleOpenRouterKey,
  OpenRouterProvider,
  sanitizeOpenRouterErrorMessage,
  validateOpenRouterKeyLive,
} from '../server/providers/openRouterProvider.ts';
import {
  DAILY_GUEST_LIMIT,
  getNextUtcMidnightIso,
  getUtcDateKey,
  isGuestGeminiConfigured,
  isGuestOpenAIConfigured,
} from '../server/guestQuotaStore.ts';

type VercelReq = IncomingMessage & {
  url?: string;
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
};

type VercelRes = ServerResponse & {
  status?: (code: number) => VercelRes;
  json?: (body: unknown) => void;
};

const openrouter = new OpenRouterProvider();
const gemini = new GeminiProvider();
const openai = new OpenAIProvider();

async function readJsonBody(req: VercelReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function sendJson(res: VercelRes, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, X-Apex-Auth-Token, X-Apex-Founder-Token, X-Apex-2FA-Token, x-user-openrouter-key, x-user-gemini-key, x-user-openai-key'
  );

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/api/health', 'https://apexnova.local');
  const pathname = parsedUrl.pathname;

  if (pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      runtime: 'vercel-serverless',
      primaryProvider: 'openrouter',
      openrouterGuestConfigured: isGuestOpenRouterConfigured(),
      guestConfigured: isGuestGeminiConfigured(),
      openaiGuestConfigured: isGuestOpenAIConfigured(),
      timestamp: Date.now(),
    });
  }

  if (pathname === '/api/providers') {
    const statuses = [openrouter.getStatus(), gemini.getStatus(), openai.getStatus()].map((s) => ({
      ...s,
      ownerModeAvailable: false,
    }));
    return sendJson(res, 200, {
      providers: statuses,
      models: [...openrouter.getModels(), ...gemini.getModels().filter((m) => !m.ownerOnly), ...openai.getModels()],
    });
  }

  if (pathname === '/api/openrouter/models') {
    const catalog = await fetchLiveOpenRouterCatalog();
    const publicOmni = APEXNOVA_OMNI_OPENROUTER_MODELS.filter((m) => m.id !== 'apexnova/max-2');
    const mapped = [...publicOmni, ...catalog.models].map((m) => {
      const branded = brandApexNovaOpenRouterName(m.id, m.name);
      const minTier = classifyOpenRouterModelMinTier(m);
      const isOmni = m.id === 'apexnova/max';
      return {
        id: m.id,
        provider: 'openrouter' as const,
        label: branded.label,
        shortLabel: branded.shortLabel,
        tagline: isOmni
          ? 'Sovereign Max · All 474 Models Auto-Switch'
          : `${m.providerSlug} · ${m.isFree ? 'Free tier' : `${minTier.toUpperCase()} tier`}`,
        description: m.description,
        available: true,
        supportsStreaming: true,
        supportsSearch: false,
        supportsVision: m.supportsVision,
        supportsTools: m.supportsTools,
        supportsReasoning: m.supportsReasoning,
        supportsImageGen: m.supportsImageGen,
        contextLength: m.contextLength,
        isFreeTier: m.isFree,
        minTier,
        earlyAccess: isOmni ? true : undefined,
        category: isOmni
          ? ('pinnacle' as const)
          : m.supportsReasoning
          ? ('reasoning' as const)
          : ('flagship' as const),
        speedLabel: isOmni ? 'OMNI' : m.isFree ? 'FREE' : m.supportsReasoning ? 'REASON' : 'PRO',
      };
    });
    return sendJson(res, 200, {
      ok: true,
      source: catalog.source === 'live_openrouter_api' ? 'live' : 'fallback',
      fetchedAt: catalog.fetchedAt,
      totalAvailable: catalog.models.length,
      models: mapped.slice(0, 120),
    });
  }

  if (pathname === '/api/guest/status') {
    return sendJson(res, 200, {
      ok: true,
      primaryProvider: 'openrouter',
      limit: DAILY_GUEST_LIMIT,
      used: 0,
      remaining: DAILY_GUEST_LIMIT,
      dateKey: getUtcDateKey(),
      resetsAt: getNextUtcMidnightIso(),
      openrouterGuestConfigured: isGuestOpenRouterConfigured(),
      guestConfigured: isGuestGeminiConfigured(),
      openaiGuestConfigured: isGuestOpenAIConfigured(),
      founderCodeConfigured: Boolean(process.env.FOUNDER_CODE?.trim() || process.env.FOUNDER_ACCESS_CODE?.trim()),
      founderCodeCanClaim: false,
      founderCodeUnlocked: false,
      identityType: 'guest',
      isFounder: false,
    });
  }

  if (pathname === '/api/ai/warmup') {
    return sendJson(res, 200, { ok: true, warm: true });
  }

  if (pathname === '/api/ai/byok/openrouter/validate' && req.method === 'POST') {
    const key =
      typeof req.headers['x-user-openrouter-key'] === 'string'
        ? req.headers['x-user-openrouter-key'].trim()
        : '';
    if (!isPlausibleOpenRouterKey(key)) {
      return sendJson(res, 400, {
        ok: false,
        code: 'INVALID_KEY_FORMAT',
        error: 'Enter a valid OpenRouter API key starting with "sk-or-".',
      });
    }
    const result = await validateOpenRouterKeyLive(key);
    return sendJson(res, result.valid ? 200 : 401, {
      ok: result.valid,
      label: result.label,
      isFreeTier: result.isFreeTier,
      limitRemaining: result.limitRemaining,
      code: result.code,
      error: result.error,
    });
  }

  if (
    pathname === '/api/ai/byok/openrouter/chat/stream' ||
    pathname === '/api/guest/chat/stream' ||
    pathname === '/api/ai/chat/stream' ||
    pathname === '/api/ai/byok/chat/stream'
  ) {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    const body = await readJsonBody(req);
    const personalOpenRouterKey =
      typeof req.headers['x-user-openrouter-key'] === 'string'
        ? req.headers['x-user-openrouter-key'].trim()
        : '';
    const personalGeminiKey =
      typeof req.headers['x-user-gemini-key'] === 'string'
        ? req.headers['x-user-gemini-key'].trim()
        : '';

    const requestedModel = typeof body.model === 'string' ? body.model.trim() : 'openrouter/auto';
    const requestedProvider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';

    const useOpenRouter =
      pathname === '/api/ai/byok/openrouter/chat/stream' ||
      requestedProvider === 'openrouter' ||
      isOpenRouterModelId(requestedModel);
    const useOpenAI =
      !useOpenRouter &&
      (requestedProvider === 'openai' ||
        requestedModel.startsWith('gpt-') ||
        requestedModel === 'o3-mini');

    if (pathname === '/api/ai/byok/openrouter/chat/stream' && !isPlausibleOpenRouterKey(personalOpenRouterKey)) {
      return sendJson(res, 400, {
        error: 'A valid personal OpenRouter API key (starts with "sk-or-") is required for BYOK mode.',
        code: 'MISSING_PERSONAL_OPENROUTER_KEY',
      });
    }

    if (useOpenRouter && !personalOpenRouterKey && !isGuestOpenRouterConfigured()) {
      return sendJson(res, 503, {
        error:
          'OpenRouter Guest Mode is not configured on this Vercel deployment yet. Set GUEST_OPENROUTER_API_KEY in Vercel Environment Variables, connect your personal OpenRouter key (BYOK), or switch to Gemini/OpenAI.',
        code: 'OPENROUTER_GUEST_UNAVAILABLE',
      });
    }

    if (!useOpenRouter && !useOpenAI && !personalGeminiKey && !isGuestGeminiConfigured()) {
      return sendJson(res, 503, {
        error:
          'Gemini Guest Mode is not configured on this Vercel deployment yet. Connect your personal Gemini API key or switch to OpenRouter.',
        code: 'GUEST_SERVICE_UNAVAILABLE',
      });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const writeEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    const sharedParams = {
      model: requestedModel,
      mode: (typeof body.mode === 'string' ? body.mode : 'instant') as never,
      performanceMode: (typeof body.performanceMode === 'string'
        ? body.performanceMode
        : 'balanced') as never,
      message: typeof body.message === 'string' ? body.message : '',
      history: Array.isArray(body.history)
        ? (body.history as Array<{ role: 'user' | 'assistant'; content: string }>)
        : [],
      attachments: Array.isArray(body.attachments) ? (body.attachments as never[]) : [],
      webSearchEnabled: Boolean(body.webSearchEnabled),
      personality: (typeof body.personality === 'string' ? body.personality : 'balanced') as never,
      responseLength: (typeof body.responseLength === 'string'
        ? body.responseLength
        : 'balanced') as never,
      customInstructions:
        typeof body.customInstructions === 'string' ? body.customInstructions : '',
      memories: Array.isArray(body.memories) ? (body.memories as string[]) : [],
      isFounder: false,
    };

    const callbacks = {
      onStatus: (step: { label: string; detail?: string }) => writeEvent('status', step),
      onThinking: (note: string) => writeEvent('thinking', { note }),
      onDelta: (text: string) => writeEvent('delta', { text }),
      onSources: (sources: unknown[]) => writeEvent('sources', { sources }),
      onDone: (meta: unknown) => {
        writeEvent('done', meta);
        if (!res.writableEnded) res.end();
      },
      onError: (err: Error) => {
        writeEvent('error', { message: sanitizeOpenRouterErrorMessage(err.message) });
        if (!res.writableEnded) res.end();
      },
    };

    try {
      if (useOpenRouter) {
        await openrouter.streamChat(
          {
            ...sharedParams,
            apiKeyOverride: personalOpenRouterKey || undefined,
          },
          callbacks
        );
      } else if (useOpenAI) {
        await openai.streamChat(sharedParams, callbacks);
      } else {
        await gemini.streamChat(
          {
            ...sharedParams,
            apiKeyOverride: personalGeminiKey || undefined,
          },
          callbacks
        );
      }
    } catch (err) {
      writeEvent('error', {
        message: err instanceof Error ? err.message : 'Streaming failed on Vercel.',
      });
      if (!res.writableEnded) res.end();
    }
    return;
  }

  if (pathname === '/api/ai/music/song' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const personalKey =
        typeof req.headers['x-user-gemini-key'] === 'string'
          ? req.headers['x-user-gemini-key'].trim()
          : undefined;
      const song = await gemini.generateLyriaSong({
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
        title: typeof body.title === 'string' ? body.title : undefined,
        customLyrics:
          typeof body.customLyrics === 'string'
            ? body.customLyrics
            : typeof body.lyrics === 'string'
            ? body.lyrics
            : undefined,
        genre: typeof body.genre === 'string' ? body.genre : 'Pop',
        mood: typeof body.mood === 'string' ? body.mood : 'Euphoric',
        bpm: typeof body.bpm === 'number' ? body.bpm : 118,
        instrumental: Boolean(body.instrumental),
        mode:
          body.mode === 'clip' || body.model === 'lyria-3-clip-preview' ? 'clip' : 'pro',
        imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
        imageMimeType: typeof body.imageMimeType === 'string' ? body.imageMimeType : undefined,
        apiKeyOverride: personalKey,
        commercialAllowed: false,
      });
      return sendJson(res, 200, song);
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'AI song generation failed.',
      });
    }
  }

  if (pathname === '/api/ai/music/compose' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const score = await gemini.composeMusicTrack({
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
        genre: typeof body.genre === 'string' ? body.genre : 'Cinematic Synthwave',
        durationSec: typeof body.durationSec === 'number' ? body.durationSec : 18,
      });
      return sendJson(res, 200, score);
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Music composition failed.',
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'API endpoint not found.' });
}
