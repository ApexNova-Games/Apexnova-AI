import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai';
import {
  LENGTH_PROMPTS,
  MODE_MAP,
  PERSONALITY_PROMPTS,
  RESPONSE_STYLE_OPTIONS,
  type AIModeId,
  type AIPersonality,
  type AttachmentPayload,
  type PerformanceMode,
  type ResponseLength,
  type ResponseStyleId,
  type SourceCitation,
} from '../src/types/apex.ts';
import {
  analyzeQueryIntelligence,
  compactConversationHistory,
} from './providers/queryIntelligence.ts';

export const PERSONAL_QUOTA_ERROR_MESSAGE =
  'Google has reported that this key has reached its current usage limit. Check your Gemini quota or try again later.';

export type ByokErrorCode =
  | 'EMPTY_KEY'
  | 'INVALID_KEY'
  | 'REVOKED_OR_DENIED'
  | 'QUOTA_EXCEEDED'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR';

export interface ByokValidationResult {
  valid: boolean;
  verifiedModel?: string;
  code?: ByokErrorCode;
  message?: string;
}

export interface ByokStreamChatPayload {
  preferredModel?: string;
  model?: string;
  mode?: AIModeId;
  performanceMode?: PerformanceMode;
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments?: AttachmentPayload[];
  webSearchEnabled?: boolean;
  personality?: AIPersonality;
  responseLength?: ResponseLength;
  responseStyle?: ResponseStyleId;
  preferredLanguage?: string;
  companionName?: string;
  userPreferredName?: string;
  personaBackstory?: string;
  customInstructions?: string;
  projectInstructions?: string;
  memories?: string[];
  avoidanceLessons?: string[];
}

export interface ByokStreamCallbacks {
  onStatus: (step: { label: string; detail?: string }) => void;
  onDelta: (delta: string) => void;
  onSources: (sources: SourceCitation[]) => void;
  onDone: (meta: { model: string; provider: string; sources: SourceCitation[]; durationMs: number }) => void;
  onError: (message: string, code: ByokErrorCode) => void;
}

// Active non-deprecated Gemini models supported on both FREE and PAID Google AI Studio keys
const CANDIDATE_BYOK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

/**
 * Strips any API key pattern or exact personal key from error text so a user's
 * personal Gemini key can never leak into HTTP responses, SSE frames, or logs.
 */
export function sanitizePersonalGeminiError(raw: string, secretKey?: string | null): string {
  let out = String(raw || '');
  if (secretKey && secretKey.trim().length >= 6) {
    const escaped = secretKey.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'g'), '[REDACTED_KEY]');
  }
  out = out.replace(/AIza[0-9A-Za-z\-_]{8,}/g, '[REDACTED_KEY]');
  out = out.replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED_KEY]');
  return out.trim();
}

function extractHttpStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number') return rec.status;
    if (typeof rec.code === 'number') return rec.code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : 0;
}

export function classifyPersonalGeminiError(
  err: unknown,
  secretKey: string
): { code: ByokErrorCode; message: string; httpStatus: number; retryNextModel?: boolean } {
  const status = extractHttpStatus(err);
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const sanitized = sanitizePersonalGeminiError(rawMessage, secretKey);
  const lower = sanitized.toLowerCase();

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      code: 'QUOTA_EXCEEDED',
      httpStatus: 429,
      message: PERSONAL_QUOTA_ERROR_MESSAGE,
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_revoked') ||
    lower.includes('unauthenticated') ||
    lower.includes('consumer_suspended')
  ) {
    return {
      code: 'REVOKED_OR_DENIED',
      httpStatus: 403,
      message:
        'Google rejected this Gemini API key (permission denied or key revoked). Check your key permissions or create a new key in Google AI Studio.',
    };
  }

  if (
    status === 400 &&
    (lower.includes('api_key_invalid') ||
      lower.includes('api key not valid') ||
      lower.includes('invalid api key') ||
      lower.includes('key not valid'))
  ) {
    return {
      code: 'INVALID_KEY',
      httpStatus: 400,
      message:
        'This Gemini API key is not valid. Double-check that you copied the complete key from Google AI Studio without extra spaces.',
    };
  }

  if (status === 404 || lower.includes('not_found') || lower.includes('is not found for api version')) {
    return {
      code: 'UPSTREAM_ERROR',
      httpStatus: 404,
      message: 'The selected Gemini model was not found for this key.',
      retryNextModel: true,
    };
  }

  if (status >= 500 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      code: 'UPSTREAM_ERROR',
      httpStatus: 502,
      message:
        'Google’s Gemini API is temporarily unavailable right now. Please wait a moment and try again.',
      retryNextModel: true,
    };
  }

  if (lower.includes('fetch failed') || lower.includes('econnrefused') || lower.includes('enotfound')) {
    return {
      code: 'NETWORK_ERROR',
      httpStatus: 502,
      message:
        'Could not reach Google’s Gemini API right now. Please check your connection and try again.',
    };
  }

  return {
    code: 'INVALID_KEY',
    httpStatus: 400,
    message:
      'Google rejected this Gemini API request. Verify your Gemini API key and Google AI Studio account status.',
  };
}

/**
 * Creates a strictly ephemeral, per-request @google/genai client for a user-supplied key.
 * Never caches the client, never logs the key, and NEVER falls back to server GEMINI_API_KEY.
 */
function createEphemeralPersonalClient(userKey: string): GoogleGenAI {
  const cleaned = userKey.trim();
  if (!cleaned) {
    throw new Error('EMPTY_KEY');
  }
  return new GoogleGenAI({
    apiKey: cleaned,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Validates a user-supplied Gemini API key on the server using @google/genai.
 * Never stores, caches, or logs the key and never falls back to the server's shared key.
 */
export async function validatePersonalKeyOnServer(rawKey: string): Promise<ByokValidationResult> {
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

  const ai = createEphemeralPersonalClient(apiKey);
  let sawTransientUpstreamError = false;

  for (const model of CANDIDATE_BYOK_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: 'Reply with OK',
        config: {
          maxOutputTokens: 8,
        },
      });
      if (response && (typeof response.text === 'string' || Array.isArray(response.candidates))) {
        return {
          valid: true,
          verifiedModel: model,
        };
      }
      return {
        valid: true,
        verifiedModel: model,
      };
    } catch (err) {
      const classified = classifyPersonalGeminiError(err, apiKey);
      if (classified.retryNextModel) {
        if (classified.httpStatus >= 500) {
          sawTransientUpstreamError = true;
        }
        continue;
      }
      return {
        valid: false,
        code: classified.code,
        message: classified.message,
      };
    }
  }

  // If generateContent models were only temporarily overloaded (503/500) or returned 404,
  // verify key authentication directly against Google's lightweight models.list endpoint.
  // Invalid (400), revoked (401/403), and quota-exceeded (429) keys are still strictly rejected.
  try {
    const pager = await ai.models.list({ config: { pageSize: 1 } });
    if (pager) {
      return {
        valid: true,
        verifiedModel: 'gemini-3.1-flash-lite',
      };
    }
  } catch (listErr) {
    const classified = classifyPersonalGeminiError(listErr, apiKey);
    if (!classified.retryNextModel) {
      return {
        valid: false,
        code: classified.code,
        message: classified.message,
      };
    }
  }

  return {
    valid: false,
    code: 'UPSTREAM_ERROR',
    message: sawTransientUpstreamError
      ? 'Google’s Gemini API is experiencing high demand right now. Please try again in a moment, or continue with Guest Mode.'
      : 'Could not find a supported Gemini model for this API key. Check your Google AI Studio project access and try again.',
  };
}

function buildPersonalSystemInstruction(payload: ByokStreamChatPayload): string {
  const modeId: AIModeId = payload.mode && MODE_MAP[payload.mode] ? payload.mode : 'instant';
  const modeDef = MODE_MAP[modeId];
  const perfMode: PerformanceMode = payload.performanceMode || 'balanced';
  const personality: AIPersonality =
    payload.personality && PERSONALITY_PROMPTS[payload.personality] ? payload.personality : 'balanced';
  const responseLength: ResponseLength =
    payload.responseLength && LENGTH_PROMPTS[payload.responseLength] ? payload.responseLength : 'balanced';

  const nowStr = new Date().toISOString().split('T')[0];
  const personaLabel = payload.companionName?.trim() || 'ApexNova AI';
  const perfBoost =
    perfMode === 'quick'
      ? 'HYPER SPEED & ACCURACY MODE: Deliver the exact, verified answer immediately with zero filler openers. Silently double-check calculations, syntax, and facts.'
      : perfMode === 'plan'
      ? 'PLAN MODE (GOOGLE AI STUDIO ARCHITECT): First produce a crisp, structured architectural plan (1. Goal & Scope, 2. Architecture & File/Component Blueprint, 3. Edge Cases & Security Checks, 4. Step-by-Step Build Roadmap) before implementation so the user can approve or build immediately.'
      : perfMode === 'deep'
      ? 'MAX ACCURACY & STUDIO BUILDER MODE: Deliver flagship multi-step reasoning, independent verification of math/facts/code, zero hallucinations, and complete zero-stub code. When asked to build any web app, website, dashboard, tool, or game, output ONE complete runnable ```html file (<!DOCTYPE html> with modern <style> and interactive <script>) for instant Live Preview.'
      : 'DEFAULT SMART MODE: Combine crisp speed with verified accuracy. When asked to build a website, interactive app, or game, deliver a complete zero-stub runnable ```html artifact ready for instant Live Preview.';

  const sections: string[] = [
    `You are ${personaLabel} inside ApexNova AI (Date: ${nowStr}). Give accurate, clear, directly useful answers with zero robotic filler. Format cleanly with Markdown, runnable code blocks, and LaTeX when helpful. Match the user's language.`,
    perfBoost,
    modeDef.systemPrompt,
    `Tone: ${PERSONALITY_PROMPTS[personality]} | Length: ${LENGTH_PROMPTS[responseLength]}`,
  ];

  if (payload.userPreferredName?.trim()) {
    sections.push(`User's preferred name: "${payload.userPreferredName.trim()}".`);
  }
  if (payload.responseStyle) {
    const opt = RESPONSE_STYLE_OPTIONS.find((s) => s.id === payload.responseStyle);
    if (opt) sections.push(`Response style: ${opt.label} (${opt.shortDesc}).`);
  }
  if (payload.preferredLanguage && payload.preferredLanguage !== 'auto') {
    sections.push(`Respond in ${payload.preferredLanguage} unless asked to translate.`);
  }
  if (payload.personaBackstory?.trim()) {
    sections.push(`Companion persona: ${payload.personaBackstory.trim()}`);
  }
  if (payload.projectInstructions?.trim()) {
    sections.push(`PROJECT CONTEXT:\n${payload.projectInstructions.trim()}`);
  }
  if (payload.customInstructions?.trim()) {
    sections.push(`CUSTOM INSTRUCTIONS:\n${payload.customInstructions.trim()}`);
  }
  if (Array.isArray(payload.memories) && payload.memories.length > 0) {
    sections.push(
      `USER MEMORIES:\n${payload.memories
        .slice(0, perfMode === 'quick' ? 6 : 15)
        .map((m) => `- ${String(m).slice(0, 300)}`)
        .join('\n')}`
    );
  }
  if (Array.isArray(payload.avoidanceLessons) && payload.avoidanceLessons.length > 0) {
    sections.push(
      `AVOID REPEATING PREVIOUS ISSUES:\n${payload.avoidanceLessons
        .slice(0, 6)
        .map((r) => `- ${String(r).slice(0, 300)}`)
        .join('\n')}`
    );
  }
  return sections.join('\n\n');
}

function buildPersonalContents(payload: ByokStreamChatPayload): Content[] {
  const limit = payload.performanceMode === 'quick' ? 6 : 14;
  const maxChars = payload.performanceMode === 'quick' ? 1400 : 4000;
  const contents: Content[] = compactConversationHistory(
    Array.isArray(payload.history) ? payload.history : [],
    limit,
    maxChars
  ).map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  const userParts: Part[] = [];
  const attachments = Array.isArray(payload.attachments) ? payload.attachments.slice(0, 5) : [];
  for (const att of attachments) {
    if ((att.kind === 'image' || att.kind === 'pdf') && att.base64Data) {
      userParts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.base64Data,
        },
      });
    } else if (att.extractedText) {
      userParts.push({
        text: `[Attached ${att.kind.toUpperCase()} File: "${att.name}"]\n${att.extractedText}`,
      });
    }
  }
  userParts.push({
    text: (payload.message || '').trim() || 'Please analyze the attached file(s).',
  });
  contents.push({ role: 'user', parts: userParts });
  return contents;
}

function extractGroundingSources(chunk: unknown): SourceCitation[] {
  const candidates = (chunk as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })?.candidates;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const out: SourceCitation[] = [];
  for (const item of chunks) {
    const web = item?.web;
    if (web && typeof web.uri === 'string' && web.uri.startsWith('http')) {
      let domain = '';
      try {
        domain = new URL(web.uri).hostname.replace(/^www\./, '');
      } catch {
        domain = '';
      }
      out.push({
        title: typeof web.title === 'string' && web.title.trim() ? web.title.trim() : domain || 'Source',
        uri: web.uri,
        domain,
      });
    }
  }
  return out;
}

/**
 * Streams a chat completion on the server using an ephemeral @google/genai client initialized
 * strictly with the caller's personal Gemini API key. Never touches server GEMINI_API_KEY or guest quota.
 */
export async function streamPersonalKeyChatOnServer(
  rawKey: string,
  payload: ByokStreamChatPayload,
  callbacks: ByokStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const startedAt = Date.now();
  const apiKey = rawKey.trim();

  if (!apiKey) {
    callbacks.onError(
      'Your personal Gemini API key is not set. Add your key in Settings to continue.',
      'EMPTY_KEY'
    );
    return;
  }
  if (/[\r\n\s]/.test(apiKey)) {
    callbacks.onError(
      'API keys cannot contain spaces or line breaks. Please re-enter your Gemini API key.',
      'INVALID_KEY'
    );
    return;
  }

  const ai = createEphemeralPersonalClient(apiKey);
  const perfMode: PerformanceMode = payload.performanceMode || 'balanced';
  const modeId: AIModeId = payload.mode && MODE_MAP[payload.mode] ? payload.mode : 'instant';
  const intelligence = analyzeQueryIntelligence({
    message: payload.message || '',
    mode: modeId,
    performanceMode: perfMode,
    hasAttachments: Array.isArray(payload.attachments) && payload.attachments.length > 0,
    webSearchEnabled: Boolean(payload.webSearchEnabled),
  });

  const primaryModel = intelligence.recommendedModel;
  const secondaryModel =
    primaryModel === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
  const orderedModels: string[] = [primaryModel, secondaryModel, primaryModel];
  if (
    perfMode !== 'quick' &&
    typeof payload.preferredModel === 'string' &&
    (CANDIDATE_BYOK_MODELS as readonly string[]).includes(payload.preferredModel)
  ) {
    const alt = payload.preferredModel === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
    orderedModels.splice(0, orderedModels.length, payload.preferredModel, alt, payload.preferredModel);
  }

  let systemInstruction = buildPersonalSystemInstruction(payload);
  if (intelligence.exactVerificationHint) {
    systemInstruction = `${systemInstruction}\n\nPRE-VERIFIED GROUND TRUTH (use this exact computed result and never contradict it):\n${intelligence.exactVerificationHint}`;
  }
  if (intelligence.needsMathOrLogicVerify && perfMode !== 'quick') {
    systemInstruction = `${systemInstruction}\n\nPRECISION CHECK: Silently verify every numeric step, unit, and logical edge case via an independent check before writing your final answer.`;
  }
  const contents = buildPersonalContents(payload);

  const tools: Array<Record<string, unknown>> = [];
  if (intelligence.needsLiveWeb) {
    tools.push({ googleSearch: {} });
  }
  if (intelligence.hasUrls) {
    tools.push({ urlContext: {} });
  }

  callbacks.onStatus({
    label:
      intelligence.needsLiveWeb
        ? 'Searching live web sources'
        : perfMode === 'quick'
        ? 'Hyper Speed ApexNova lane'
        : perfMode === 'plan'
        ? 'Designing architecture & plan'
        : perfMode === 'deep'
        ? intelligence.recommendedThinking === 'XHIGH'
          ? 'Max Frontier XHIGH reasoning'
          : 'Max Accuracy reasoning engine'
        : intelligence.reasonLabel,
    detail: 'ApexNova AI active',
  });

  for (let idx = 0; idx < orderedModels.length; idx++) {
    const model = orderedModels[idx];
    const collectedSources: SourceCitation[] = [];
    let receivedAnyText = false;

    const reqThinking = intelligence.recommendedThinking;
    const thinkingLevel: ThinkingLevel =
      model === 'gemini-3.1-flash-lite'
        ? reqThinking === 'MINIMAL'
          ? ThinkingLevel.MINIMAL
          : reqThinking === 'LOW'
          ? ThinkingLevel.LOW
          : reqThinking === 'MEDIUM'
          ? ThinkingLevel.MEDIUM
          : ThinkingLevel.HIGH
        : reqThinking === 'XHIGH'
        ? ThinkingLevel.XHIGH
        : reqThinking === 'HIGH'
        ? ThinkingLevel.HIGH
        : reqThinking === 'MEDIUM'
        ? ThinkingLevel.MEDIUM
        : ThinkingLevel.LOW;

    try {
      // Never pass deprecated sampling params (temperature, topP, topK, candidateCount) or thinkingBudget to Gemini 4
      const streamConfig: Record<string, unknown> = {
        systemInstruction,
        thinkingConfig: { thinkingLevel },
      };
      if (tools.length > 0 && idx < 2) {
        streamConfig.tools = tools;
      }

      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: streamConfig,
      });

      for await (const chunk of stream) {
        if (signal?.aborted) {
          callbacks.onDone({
            model,
            provider: 'personal_gemini',
            sources: collectedSources,
            durationMs: Date.now() - startedAt,
          });
          return;
        }
        const text = chunk.text;
        if (typeof text === 'string' && text.length > 0) {
          receivedAnyText = true;
          callbacks.onDelta(text);
        }
        const chunkSources = extractGroundingSources(chunk);
        if (chunkSources.length > 0) {
          for (const s of chunkSources) {
            if (!collectedSources.some((existing) => existing.uri === s.uri)) {
              collectedSources.push(s);
            }
          }
          callbacks.onSources([...collectedSources]);
        }
      }

      if (!receivedAnyText && !signal?.aborted) {
        callbacks.onError(
          'Google’s Gemini API returned an empty response. Please try your question again.',
          'UPSTREAM_ERROR'
        );
        return;
      }

      callbacks.onDone({
        model,
        provider: 'personal_gemini',
        sources: collectedSources,
        durationMs: Date.now() - startedAt,
      });
      return;
    } catch (err) {
      if (signal?.aborted) {
        callbacks.onDone({
          model,
          provider: 'personal_gemini',
          sources: collectedSources,
          durationMs: Date.now() - startedAt,
        });
        return;
      }
      const classified = classifyPersonalGeminiError(err, apiKey);
      if (classified.retryNextModel && idx < orderedModels.length - 1) {
        if (idx >= 1) {
          await new Promise((resolve) => setTimeout(resolve, 900));
        }
        continue;
      }
      callbacks.onError(classified.message, classified.code);
      return;
    }
  }
}
