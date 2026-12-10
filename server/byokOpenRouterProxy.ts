import type { Request, Response } from 'express';
import {
  isOpenRouterModelId,
  isPlausibleOpenRouterKey,
  OpenRouterProvider,
  sanitizeOpenRouterErrorMessage,
  validateOpenRouterKeyLive,
} from './providers/openRouterProvider.ts';
import type { AIModeId, AIPersonality, AttachmentPayload, PerformanceMode, ResponseLength } from '../src/types/apex.ts';

const openRouterByokAdapter = new OpenRouterProvider();

function extractEphemeralOpenRouterKey(req: Request): string {
  const headerVal = req.headers['x-user-openrouter-key'];
  if (typeof headerVal === 'string') return headerVal.trim();
  if (Array.isArray(headerVal) && typeof headerVal[0] === 'string') return headerVal[0].trim();
  return '';
}

/**
 * Validates a user's personal OpenRouter API key strictly ephemerally per-request.
 * NEVER persists, logs, or falls back to Owner or Guest OpenRouter keys.
 */
export async function validatePersonalOpenRouterKeyOnServer(
  req: Request,
  res: Response
): Promise<void> {
  const userKey = extractEphemeralOpenRouterKey(req);
  if (!isPlausibleOpenRouterKey(userKey)) {
    res.status(400).json({
      ok: false,
      valid: false,
      error: 'Enter a valid OpenRouter API key starting with "sk-or-".',
      code: 'INVALID_KEY_FORMAT',
    });
    return;
  }

  const result = await validateOpenRouterKeyLive(userKey);
  if (!result.valid) {
    const status =
      result.code === 'INVALID_API_KEY'
        ? 401
        : result.code === 'RATE_LIMITED'
        ? 429
        : 502;
    res.status(status).json({
      ok: false,
      valid: false,
      error: result.error || 'OpenRouter rejected this API key.',
      code: result.code || 'INVALID_API_KEY',
    });
    return;
  }

  res.json({
    ok: true,
    valid: true,
    validatedAt: Date.now(),
    label: result.label,
    isFreeTier: result.isFreeTier,
    limitRemaining: result.limitRemaining,
  });
}

/**
 * Streams a chat completion using ONLY the user's personal OpenRouter BYOK key.
 * NEVER falls back to MY_OPENROUTER_API_KEY, OPENROUTER_API_KEY, or GUEST_OPENROUTER_API_KEY.
 */
export async function streamPersonalOpenRouterChatOnServer(
  req: Request,
  res: Response
): Promise<void> {
  const userKey = extractEphemeralOpenRouterKey(req);
  if (!isPlausibleOpenRouterKey(userKey)) {
    res.status(400).json({
      error: 'A valid personal OpenRouter API key (starts with "sk-or-") is required for BYOK mode.',
      code: 'MISSING_PERSONAL_OPENROUTER_KEY',
    });
    return;
  }

  const body = (req.body || {}) as {
    model?: string;
    mode?: AIModeId;
    performanceMode?: PerformanceMode;
    message?: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    attachments?: AttachmentPayload[];
    webSearchEnabled?: boolean;
    personality?: AIPersonality;
    responseLength?: ResponseLength;
    preferredLanguage?: string;
    customInstructions?: string;
    projectInstructions?: string;
    memories?: string[];
  };

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 6) : [];
  if (!message && attachments.length === 0) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const model =
    typeof body.model === 'string' && isOpenRouterModelId(body.model)
      ? body.model.trim()
      : 'openrouter/auto';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  try {
    await openRouterByokAdapter.streamChat(
      {
        model,
        mode: body.mode || 'instant',
        performanceMode: body.performanceMode || 'balanced',
        message,
        history: Array.isArray(body.history)
          ? body.history
              .slice(-16)
              .filter(
                (h) =>
                  (h.role === 'user' || h.role === 'assistant') &&
                  typeof h.content === 'string'
              )
              .map((h) => ({ role: h.role, content: h.content.slice(0, 12_000) }))
          : [],
        attachments,
        webSearchEnabled: Boolean(body.webSearchEnabled),
        personality: body.personality || 'balanced',
        responseLength: body.responseLength || 'balanced',
        preferredLanguage:
          typeof body.preferredLanguage === 'string' ? body.preferredLanguage.slice(0, 40) : 'auto',
        customInstructions:
          typeof body.customInstructions === 'string' ? body.customInstructions.slice(0, 4000) : '',
        projectInstructions:
          typeof body.projectInstructions === 'string'
            ? body.projectInstructions.slice(0, 6000)
            : '',
        memories: Array.isArray(body.memories)
          ? body.memories.filter((m): m is string => typeof m === 'string').slice(0, 16)
          : [],
        isFounder: false,
        apiKeyOverride: userKey,
        credentialMode: 'byok',
        signal: abortController.signal,
      },
      {
        onStatus: (step) => sendEvent('status', step),
        onThinking: (note) => sendEvent('thinking', { note }),
        onDelta: (text) => sendEvent('delta', { text }),
        onSources: (sources) => sendEvent('sources', { sources }),
        onDone: (meta) => {
          sendEvent('done', { ...meta, credentialMode: 'byok' });
          if (!res.writableEnded) res.end();
        },
        onError: (err) => {
          sendEvent('error', {
            error: sanitizeOpenRouterErrorMessage(err.message, userKey),
            message: sanitizeOpenRouterErrorMessage(err.message, userKey),
          });
          if (!res.writableEnded) res.end();
        },
      }
    );
  } catch (err) {
    sendEvent('error', {
      error: sanitizeOpenRouterErrorMessage(
        err instanceof Error ? err.message : 'OpenRouter BYOK streaming failed.',
        userKey
      ),
    });
    if (!res.writableEnded) res.end();
  }
}
