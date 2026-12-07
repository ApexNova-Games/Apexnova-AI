import { ThinkingLevel, Type, type GoogleGenAI } from '@google/genai';
import type { SourceCitation } from '../../src/types/apex.ts';
import { createGeminiClient } from './geminiProvider.ts';
import { buildExactVerificationHint } from './queryIntelligence.ts';

export interface TruthShieldClaim {
  claim: string;
  status: 'verified' | 'caution' | 'corrected';
  evidence: string;
}

export interface TruthShieldReport {
  truthScore: number; // 0..100
  verdict: 'verified' | 'mostly_accurate' | 'needs_correction';
  summary: string;
  claims: TruthShieldClaim[];
  correctedAnswer: string | null;
  sources: SourceCitation[];
  durationMs: number;
  verifiedAt: number;
}

function getGeminiClient(): GoogleGenAI {
  return createGeminiClient();
}

function extractDomain(uri: string): string {
  try {
    return new URL(uri).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function safeParseJson<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt extracting outermost JSON object if extra prose surrounded it
    const first = raw.indexOf('{');
    const last = raw.lastIndexOf('}');
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(raw.slice(first, last + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * APEX TRUTH SHIELD — Live Claim-by-Claim Verification & 1-Click Auto-Correction Engine.
 * Independently audits an AI answer using live Google Search grounding and returns a calibrated
 * Truth Score, per-claim evidence statuses, verified web links, and an optional drop-in corrected answer.
 */
export async function runTruthShieldAudit(params: {
  question?: string;
  answer: string;
  preferredLanguage?: string;
}): Promise<TruthShieldReport> {
  const startedAt = Date.now();
  const ai = getGeminiClient();
  const today = new Date().toISOString().split('T')[0];

  const langRule =
    params.preferredLanguage && params.preferredLanguage !== 'auto'
      ? `Write all output strings in ${params.preferredLanguage}.`
      : 'Match the language of the original answer.';

  const systemInstruction = [
    `You are APEX TRUTH SHIELD, an independent real-time fact-checking and accuracy verification auditor (Today's date: ${today}).`,
    'Your job is to verify the accuracy of the AI Answer against live Google Search evidence and rigorous mathematical/logical verification.',
    'Rules:',
    '- Extract 2 to 5 of the most concrete factual, numeric, technical, or historical claims in the answer.',
    '- Verify each claim using live search results and exact reasoning. Mark each claim strictly as:',
    '  * "verified": confirmed accurate by evidence or exact calculation',
    '  * "caution": partially true, nuanced, outdated, or missing critical context',
    '  * "corrected": factually wrong, miscalculated, or contradicted by live evidence',
    '- Set truthScore (integer 0 to 100) honestly based on verified claims vs. errors.',
    '- Set verdict to "verified" (score >= 88 and 0 corrected claims), "mostly_accurate" (score 65-87), or "needs_correction" (score < 65 or any major corrected claim).',
    '- If ANY claim is "corrected" OR truthScore < 85, provide a clean, complete drop-in Markdown "correctedAnswer" fixing every error directly. Otherwise set "correctedAnswer" to an empty string "".',
    '- Never fabricate URLs or sources.',
    langRule,
    'Return ONLY a single valid JSON object (no markdown fences, no extra prose) with this exact shape:',
    '{"truthScore": 0-100, "verdict": "verified"|"mostly_accurate"|"needs_correction", "summary": "string", "claims": [{"claim": "string", "status": "verified"|"caution"|"corrected", "evidence": "string"}], "correctedAnswer": "string"}',
  ].join('\n');

  const exactHint = params.question?.trim() ? buildExactVerificationHint(params.question) : null;
  const userPrompt = [
    params.question?.trim() ? `Original Question:\n${params.question.trim().slice(0, 1200)}\n` : '',
    exactHint ? `Programmatic Ground Truth Check:\n${exactHint}\n` : '',
    `AI Answer to Audit:\n${params.answer.trim().slice(0, 6000)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    required: ['truthScore', 'verdict', 'summary', 'claims', 'correctedAnswer'],
    properties: {
      truthScore: { type: Type.INTEGER },
      verdict: { type: Type.STRING },
      summary: { type: Type.STRING },
      claims: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          required: ['claim', 'status', 'evidence'],
          properties: {
            claim: { type: Type.STRING },
            status: { type: Type.STRING },
            evidence: { type: Type.STRING },
          },
        },
      },
      correctedAnswer: { type: Type.STRING },
    },
  };

  // Attempt 1: gemini-4-hydrogen (ThinkingLevel.LOW) + live Google Search grounding + strict JSON schema
  // Attempt 2: gemini-3.1-flash-lite + live Google Search grounding + strict JSON schema
  // Attempt 3: gemini-3.1-flash-lite structured JSON fallback if search tool throttled
  const attempts: Array<{
    model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
    withSearch: boolean;
    useSchema: boolean;
  }> = [
    { model: 'gemini-4-hydrogen', withSearch: true, useSchema: true },
    { model: 'gemini-3.1-flash-lite', withSearch: true, useSchema: true },
    { model: 'gemini-3.1-flash-lite', withSearch: false, useSchema: true },
  ];

  let lastErr: Error | null = null;

  for (const att of attempts) {
    try {
      const config: Record<string, unknown> = {
        systemInstruction,
        thinkingConfig: {
          thinkingLevel:
            att.model === 'gemini-4-hydrogen' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
      };
      if (att.useSchema) {
        config.responseMimeType = 'application/json';
        config.responseSchema = responseSchema;
      }
      if (att.withSearch) {
        config.tools = [{ googleSearch: {} }];
      }

      const res = await ai.models.generateContent({
        model: att.model,
        contents: userPrompt,
        config,
      });

      const parsed = safeParseJson<{
        truthScore?: number;
        verdict?: string;
        summary?: string;
        claims?: Array<{ claim?: string; status?: string; evidence?: string }>;
        correctedAnswer?: string;
      }>(res.text || '');

      if (!parsed || !Array.isArray(parsed.claims) || parsed.claims.length === 0) {
        throw new Error('Audit returned empty claims; retrying fallback.');
      }

      // Extract grounded web citations
      const sources: SourceCitation[] = [];
      const seen = new Set<string>();
      const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const c of chunks) {
          const web = (c as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri && !seen.has(web.uri)) {
            seen.add(web.uri);
            sources.push({
              title: web.title?.trim() || extractDomain(web.uri) || 'Verified Source',
              uri: web.uri,
              domain: extractDomain(web.uri),
            });
          }
        }
      }

      const normalizedClaims: TruthShieldClaim[] = Array.isArray(parsed?.claims)
        ? parsed.claims
            .map((c) => {
              const rawStatus = String(c?.status || '').toLowerCase();
              const status: TruthShieldClaim['status'] =
                rawStatus === 'corrected'
                  ? 'corrected'
                  : rawStatus === 'caution'
                  ? 'caution'
                  : 'verified';
              return {
                claim: String(c?.claim || '').trim().slice(0, 240),
                status,
                evidence: String(c?.evidence || '').trim().slice(0, 320),
              };
            })
            .filter((c) => c.claim.length > 0)
            .slice(0, 5)
        : [];

      const rawScore =
        typeof parsed?.truthScore === 'number' && Number.isFinite(parsed.truthScore)
          ? Math.max(0, Math.min(100, Math.round(parsed.truthScore)))
          : normalizedClaims.length > 0
          ? Math.round(
              (normalizedClaims.reduce(
                (acc, c) => acc + (c.status === 'verified' ? 100 : c.status === 'caution' ? 68 : 25),
                0
              ) /
                normalizedClaims.length)
            )
          : 90;

      const hasCorrected = normalizedClaims.some((c) => c.status === 'corrected');
      const verdict: TruthShieldReport['verdict'] =
        hasCorrected || rawScore < 65
          ? 'needs_correction'
          : rawScore >= 88
          ? 'verified'
          : 'mostly_accurate';

      const correctedStr =
        typeof parsed?.correctedAnswer === 'string' && parsed.correctedAnswer.trim().length > 20
          ? parsed.correctedAnswer.trim()
          : null;

      return {
        truthScore: rawScore,
        verdict,
        summary:
          typeof parsed?.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim().slice(0, 360)
            : verdict === 'verified'
            ? 'Core claims checked and confirmed consistent with verified evidence.'
            : verdict === 'mostly_accurate'
            ? 'Most claims hold up, with minor nuances noted below.'
            : 'One or more claims needed correction — you can apply the verified fix in 1 click.',
        claims: normalizedClaims,
        correctedAnswer: correctedStr,
        sources: sources.slice(0, 6),
        durationMs: Date.now() - startedAt,
        verifiedAt: Date.now(),
      };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastErr ?? new Error('APEX Truth Shield could not complete verification right now.');
}
