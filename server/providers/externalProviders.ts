import type { ModelDefinition, ProviderStatus } from '../../src/types/apex.ts';
import type { AIProviderAdapter, StreamCallbacks, StreamChatParams } from './types.ts';
import { analyzeQueryIntelligence } from './queryIntelligence.ts';

export function sanitizeOpenAIErrorMessage(raw: string): string {
  const redacted = raw
    .replace(/sk-[A-Za-z0-9_\-]{12,}/g, '[REDACTED_OPENAI_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{12,}/gi, 'Bearer [REDACTED]');

  const lower = redacted.toLowerCase();
  if (lower.includes('incorrect api key') || lower.includes('invalid_api_key') || lower.includes('(401)')) {
    return 'OpenAI rejected the API key. Check that the key is active and valid.';
  }
  if (lower.includes('insufficient_quota') || lower.includes('billing') || lower.includes('quota')) {
    return 'This OpenAI API key has reached its billing or usage quota. Check your OpenAI billing settings or switch to another model.';
  }
  if (lower.includes('rate_limit') || lower.includes('(429)')) {
    return 'OpenAI rate limit reached right now. Please wait a moment and try again.';
  }
  if (lower.includes('model_not_found') || lower.includes('does not exist')) {
    return 'The requested OpenAI model is not enabled on this API key.';
  }
  if (lower.includes('abort') || lower.includes('timeout')) {
    return 'The OpenAI request timed out or was cancelled. Please try again.';
  }
  return redacted.slice(0, 280);
}

function buildBaseSystemPrompt(params: StreamChatParams): string {
  const qi = analyzeQueryIntelligence({
    message: params.message,
    mode: params.mode,
    performanceMode: params.performanceMode || 'balanced',
    hasAttachments: params.attachments.length > 0,
    webSearchEnabled: params.webSearchEnabled,
  });
  const parts: string[] = [
    'You are ApexNova AI ("Intelligence Beyond Limits"), an accurate, honest, helpful AI assistant.',
    `Active mode: ${params.mode}. Response length preference: ${params.responseLength}. Style: ${params.personality}.`,
  ];
  if (qi.exactVerificationHint) {
    parts.push(`EXACT DETERMINISTIC PRE-VERIFICATION (100% verified — use this exact result):\n${qi.exactVerificationHint}`);
  }
  if (params.projectInstructions?.trim()) {
    parts.push(`Project workspace instructions:\n${params.projectInstructions.trim()}`);
  }
  if (params.customInstructions?.trim()) {
    parts.push(`User custom instructions:\n${params.customInstructions.trim()}`);
  }
  if (params.memories.length > 0) {
    parts.push(`Remembered user context:\n${params.memories.map((m) => `- ${m}`).join('\n')}`);
  }
  return parts.join('\n\n');
}

export function getFounderOpenAIApiKey(): string {
  return process.env.OPENAI_API_KEY?.trim() || '';
}

export function getGuestOpenAIApiKeyInternal(): string {
  return process.env.GUEST_OPENAI_API_KEY?.trim() || '';
}

export class OpenAIProvider implements AIProviderAdapter {
  id = 'openai' as const;

  getStatus(): ProviderStatus {
    const founderConfigured = getFounderOpenAIApiKey().length > 0;
    const guestConfigured = getGuestOpenAIApiKeyInternal().length > 0;
    const configured = founderConfigured || guestConfigured;
    return {
      id: 'openai',
      name: 'OpenAI',
      configured,
      primary: false,
      envVar: 'GUEST_OPENAI_API_KEY',
      guestConfigured,
      byokSupported: true,
      ownerModeAvailable: founderConfigured,
      description: configured
        ? guestConfigured
          ? 'Independent OpenAI engine — Guest Mode (no key required) & personal BYOK supported.'
          : 'OpenAI Founder server key active. Non-founder users can connect their own OpenAI API key (BYOK).'
        : 'Enter your own OpenAI API key (BYOK) or configure GUEST_OPENAI_API_KEY on the server.',
    };
  }

  getModels(): ModelDefinition[] {
    const founderConfigured = getFounderOpenAIApiKey().length > 0;
    const guestConfigured = getGuestOpenAIApiKeyInternal().length > 0;
    const requiresNote = guestConfigured
      ? 'Use your own OpenAI API key or Guest Mode (5/day shared)'
      : founderConfigured
        ? 'Requires your own OpenAI API key (Founder unlocked automatically)'
        : 'Enter your own OpenAI API key to use OpenAI models';

    return [
      {
        id: 'gpt-4.1',
        provider: 'openai',
        label: 'OpenAI GPT-4.1',
        shortLabel: 'GPT-4.1',
        description: 'OpenAI flagship coding & reasoning model (BYOK or Guest 5/day mode).',
        capabilities: ['Reasoning', 'Coding', 'Streaming'],
        tier: 'external',
        category: 'external',
        minTier: 'free',
        speedLabel: 'API',
        available: true,
        requiresNote,
      },
      {
        id: 'gpt-4.1-mini',
        provider: 'openai',
        label: 'OpenAI GPT-4.1 Mini',
        shortLabel: 'GPT-4.1 Mini',
        description: 'Fast, lightweight OpenAI model for daily tasks (BYOK or Guest 5/day mode).',
        capabilities: ['Fast', 'Writing', 'Streaming'],
        tier: 'external',
        category: 'external',
        minTier: 'free',
        speedLabel: 'API',
        available: true,
        requiresNote,
      },
      {
        id: 'o3-mini',
        provider: 'openai',
        label: 'OpenAI o3-mini Reasoning',
        shortLabel: 'o3-mini',
        description: 'OpenAI STEM & algorithmic reasoning model (BYOK or Guest 5/day mode).',
        capabilities: ['STEM', 'Algorithms', 'Reasoning'],
        tier: 'external',
        category: 'external',
        minTier: 'free',
        speedLabel: 'API',
        available: true,
        requiresNote,
      },
    ];
  }

  async streamChat(params: StreamChatParams, callbacks: StreamCallbacks): Promise<void> {
    // Strict key separation:
    // - Founder requests use OPENAI_API_KEY (server founder key)
    // - Non-founder Guest requests ONLY use GUEST_OPENAI_API_KEY (never silently fall back to Founder's OPENAI_API_KEY!)
    const apiKey = params.isFounder ? getFounderOpenAIApiKey() : getGuestOpenAIApiKeyInternal();
    if (!apiKey) {
      callbacks.onError(
        new Error(
          params.isFounder
            ? 'Founder OpenAI key is not set on the server. Add OPENAI_API_KEY in server environment secrets or switch to an APEXNOVA Core model.'
            : 'OpenAI Guest Mode is not configured on the server. Please enter your own OpenAI API key to use OpenAI models.'
        )
      );
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90_000);
    const onExternalAbort = () => controller.abort();
    params.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const messages = [
        { role: 'system', content: buildBaseSystemPrompt(params) },
        ...params.history.slice(-16).map((h) => ({ role: h.role, content: h.content })),
        {
          role: 'user',
          content: [
            params.message,
            ...params.attachments
              .filter((a) => a.extractedText)
              .map((a) => `\n\n[Attached File: ${a.name}]\n${a.extractedText}`),
          ].join(''),
        },
      ];

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: params.model,
          messages,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        throw new Error(sanitizeOpenAIErrorMessage(`OpenAI API error (${res.status}): ${errText.slice(0, 300)}`));
      }

      const reader = res.body.getReader();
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
              callbacks.onDelta(delta);
            }
          } catch {
            // ignore partial SSE JSON
          }
        }
      }

      callbacks.onDone({ model: params.model, provider: 'openai', sources: [] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      callbacks.onError(new Error(sanitizeOpenAIErrorMessage(msg)));
    } finally {
      clearTimeout(timeoutId);
      params.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
