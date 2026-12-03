import type { Request, Response } from 'express';
import { sanitizeOpenAIErrorMessage } from './providers/externalProviders.ts';

const OPENAI_API_BASE = 'https://api.openai.com/v1';
const ALLOWED_OPENAI_MODELS = new Set(['gpt-4.1', 'gpt-4.1-mini', 'o3-mini']);

function extractEphemeralOpenAIKey(req: Request): string {
  const headerVal = req.headers['x-user-openai-key'];
  if (typeof headerVal === 'string') return headerVal.trim();
  if (Array.isArray(headerVal) && typeof headerVal[0] === 'string') return headerVal[0].trim();
  return '';
}

function isPlausibleOpenAIKey(key: string): boolean {
  return key.length >= 20 && key.length <= 256 && /^sk-[A-Za-z0-9_\-]+$/.test(key);
}

/**
 * Validates a user's personal OpenAI API key strictly on a per-request basis.
 * NEVER persists, logs, or falls back to server OPENAI_API_KEY or GUEST_OPENAI_API_KEY.
 */
export async function validatePersonalOpenAIKeyOnServer(req: Request, res: Response): Promise<void> {
  const userKey = extractEphemeralOpenAIKey(req);
  if (!isPlausibleOpenAIKey(userKey)) {
    res.status(400).json({
      ok: false,
      error: 'Enter a valid OpenAI API key (starts with "sk-").',
      code: 'INVALID_KEY_FORMAT',
    });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const upstream = await fetch(`${OPENAI_API_BASE}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${userKey}`,
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      const status = upstream.status === 401 || upstream.status === 403 ? 401 : upstream.status === 429 ? 429 : 502;
      res.status(status).json({
        ok: false,
        error: sanitizeOpenAIErrorMessage(`OpenAI API error (${upstream.status}): ${errText.slice(0, 240)}`),
        code: upstream.status === 401 ? 'INVALID_API_KEY' : upstream.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      });
      return;
    }

    res.json({
      ok: true,
      validatedAt: Date.now(),
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: sanitizeOpenAIErrorMessage(err instanceof Error ? err.message : 'Unable to reach OpenAI API.'),
      code: 'NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Streams a chat completion using ONLY the user's ephemeral personal OpenAI API key.
 * NEVER stores, logs, or falls back to server keys.
 */
export async function streamPersonalOpenAIChatOnServer(req: Request, res: Response): Promise<void> {
  const userKey = extractEphemeralOpenAIKey(req);
  if (!isPlausibleOpenAIKey(userKey)) {
    res.status(400).json({
      error: 'A valid personal OpenAI API key is required for BYOK mode.',
      code: 'MISSING_PERSONAL_OPENAI_KEY',
    });
    return;
  }

  const body = (req.body || {}) as {
    model?: string;
    performanceMode?: 'quick' | 'balanced' | 'plan' | 'deep';
    message?: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    mode?: string;
    personality?: string;
    responseLength?: string;
    customInstructions?: string;
    projectInstructions?: string;
    memories?: string[];
    attachments?: Array<{ name?: string; extractedText?: string }>;
  };

  const perfMode = body.performanceMode || 'balanced';
  const model = typeof body.model === 'string' && ALLOWED_OPENAI_MODELS.has(body.model)
    ? body.model
    : perfMode === 'quick'
    ? 'gpt-4.1-mini'
    : 'gpt-4.1';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 8) : [];

  if (!message && attachments.length === 0) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const perfInstruction =
    perfMode === 'quick'
      ? 'HYPER SPEED & ACCURACY MODE: Give the exact, verified answer immediately with zero filler openers. Silently double-check math, code, and facts.'
      : perfMode === 'plan'
      ? 'PLAN MODE (ARCHITECT BLUEPRINT): First lay out a crisp, structured architectural plan (Goal & Constraints, Component/File Structure, Data & Edge Cases, Verification Steps), then ask or provide a clean starter blueprint ready to build.'
      : perfMode === 'deep'
      ? 'MAX ACCURACY & STUDIO BUILDER MODE: Deliver flagship-grade analytical precision, independent double-checking of calculations/facts/code, and zero-stub complete runnable code. When asked to build a web app, website, dashboard, tool, or game, output ONE complete runnable ```html file (<!DOCTYPE html> with modern <style> and interactive <script>) so APEXNOVA renders an instant Live Preview.'
      : 'DEFAULT SMART MODE: Combine fast clarity with verified accuracy. When asked to build a website, interactive app, or game, deliver a complete zero-stub runnable ```html artifact ready for instant Live Preview.';

  const systemParts: string[] = [
    'You are APEXNOVA AI ("Intelligence Beyond Limits"), combining crisp accuracy, honest verification, and full-stack interactive app building.',
    perfInstruction,
    `Active mode: ${body.mode || 'instant'}. Response length preference: ${body.responseLength || 'balanced'}. Style: ${body.personality || 'balanced'}.`,
  ];
  if (body.projectInstructions?.trim()) {
    systemParts.push(`Project workspace instructions:\n${body.projectInstructions.trim()}`);
  }
  if (body.customInstructions?.trim()) {
    systemParts.push(`User custom instructions:\n${body.customInstructions.trim()}`);
  }
  if (Array.isArray(body.memories) && body.memories.length > 0) {
    systemParts.push(`Remembered user context:\n${body.memories.slice(0, 12).map((m) => `- ${m}`).join('\n')}`);
  }

  const history = Array.isArray(body.history)
    ? body.history
        .slice(perfMode === 'quick' ? -6 : -16)
        .filter((h) => (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
        .map((h) => ({ role: h.role, content: h.content.slice(0, 12_000) }))
    : [];

  const userContent = [
    message,
    ...attachments
      .filter((a) => typeof a?.extractedText === 'string' && a.extractedText.trim())
      .map((a) => `\n\n[Attached File: ${String(a.name || 'file').slice(0, 120)}]\n${String(a.extractedText).slice(0, 20_000)}`),
  ].join('');

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  const startedAt = Date.now();
  try {
    sendEvent('status', {
      label:
        perfMode === 'quick'
          ? 'Hyper Speed OpenAI Lane'
          : perfMode === 'plan'
          ? 'Planning Architecture with OpenAI'
          : perfMode === 'deep'
          ? 'Max Accuracy OpenAI Engine'
          : 'Connecting to OpenAI with your personal API key…',
    });

    const upstream = await fetch(`${OPENAI_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemParts.join('\n\n') },
          ...history,
          { role: 'user', content: userContent },
        ],
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => '');
      sendEvent('error', {
        error: sanitizeOpenAIErrorMessage(`OpenAI API error (${upstream.status}): ${errText.slice(0, 260)}`),
        code: upstream.status === 401 ? 'INVALID_API_KEY' : upstream.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      });
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            sendEvent('delta', { text: delta });
          }
        } catch {
          // ignore partial chunks
        }
      }
    }

    sendEvent('done', {
      model,
      provider: 'openai',
      sources: [],
      durationMs: Date.now() - startedAt,
    });
    res.end();
  } catch (err) {
    if (!controller.signal.aborted) {
      sendEvent('error', {
        error: sanitizeOpenAIErrorMessage(err instanceof Error ? err.message : String(err)),
      });
    }
    res.end();
  } finally {
    clearTimeout(timeout);
  }
}
