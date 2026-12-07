import { ThinkingLevel, type GoogleGenAI } from '@google/genai';
import { createGeminiClient } from './geminiProvider.ts';

export interface CouncilAdvisorSpec {
  id: 'architect' | 'skeptic' | 'visionary';
  name: string;
  role: string;
  accent: string;
  directive: string;
}

export interface CouncilRequestParams {
  prompt: string;
  preset: string;
  advisors?: Array<{ id: 'architect' | 'skeptic' | 'visionary'; name: string; role: string }>;
  preferredLanguage?: string;
}

export interface CouncilAdvisorOutput {
  id: 'architect' | 'skeptic' | 'visionary';
  name: string;
  role: string;
  headline: string;
  verdict: string;
  keyPoints: string[];
  confidence: number;
  durationMs: number;
}

export interface CouncilSynthesisOutput {
  consensusScore: number;
  agreements: string[];
  clashes: string[];
  masterVerdict: string;
  actionPlan: string[];
  durationMs: number;
}

export type CouncilEvent =
  | { type: 'advisor_start'; advisorId: string; name: string; role: string }
  | { type: 'advisor_done'; output: CouncilAdvisorOutput }
  | { type: 'synthesis_start' }
  | { type: 'synthesis_done'; synthesis: CouncilSynthesisOutput }
  | { type: 'done'; totalMs: number }
  | { type: 'error'; message: string };

const DEFAULT_ADVISORS: CouncilAdvisorSpec[] = [
  {
    id: 'architect',
    name: 'The Architect',
    role: 'Strategy & Execution',
    accent: '#2E7BFF',
    directive:
      'Focus on practical strategy, realistic step-by-step execution, clear trade-offs, and measurable results.',
  },
  {
    id: 'skeptic',
    name: 'The Skeptic',
    role: 'Risk & Blind-Spot Hunter',
    accent: '#F59E0B',
    directive:
      'Act as a sharp devil’s advocate. Expose hidden flaws, false assumptions, failure modes, and what could go wrong—constructively and candidly.',
  },
  {
    id: 'visionary',
    name: 'The Visionary',
    role: '10x Breakthrough Thinker',
    accent: '#8B5CF6',
    directive:
      'Think beyond conventional answers. Propose bold, unconventional, high-leverage creative angles or asymmetric moves others miss.',
  },
];

function getGeminiClient(): GoogleGenAI {
  return createGeminiClient();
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
    return null;
  }
}

export async function runApexCouncilStream(
  params: CouncilRequestParams,
  emit: (ev: CouncilEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const startedAt = Date.now();
  const ai = getGeminiClient();
  const model = 'gemini-3.1-flash-lite';
  const langLine =
    params.preferredLanguage && params.preferredLanguage !== 'auto'
      ? `Respond strictly in ${params.preferredLanguage}.`
      : 'Respond in the same language as the user question.';

  const advisors: CouncilAdvisorSpec[] = DEFAULT_ADVISORS.map((base) => {
    const override = params.advisors?.find((a) => a.id === base.id);
    return {
      ...base,
      name: override?.name?.trim().slice(0, 40) || base.name,
      role: override?.role?.trim().slice(0, 60) || base.role,
    };
  });

  // Fire all 3 minds in parallel and emit each card the instant it finishes
  const results = await Promise.all(
    advisors.map(async (advisor): Promise<CouncilAdvisorOutput> => {
      const t0 = Date.now();
      emit({
        type: 'advisor_start',
        advisorId: advisor.id,
        name: advisor.name,
        role: advisor.role,
      });

      const systemPrompt = [
        `You are ${advisor.name} (${advisor.role}) on the APEXNOVA Live Council.`,
        `Preset context: ${params.preset || 'Decision Room'}.`,
        advisor.directive,
        'ACCURACY RULE: Verify facts, numbers, and causal logic before asserting them. Never invent statistics, quotes, or sources. Be concrete and specific.',
        langLine,
        'Return ONLY valid JSON with exact keys:',
        '{ "headline": "max 10 words punchy stance", "verdict": "2-3 crisp sentences", "keyPoints": ["3 concise bullet strings"], "confidence": 75 }',
        'confidence must be an integer 40..99.',
      ].join('\n');

      try {
        const advisorModel = advisor.id === 'architect' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';
        const res = await ai.models.generateContent({
          model: advisorModel,
          contents: params.prompt,
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: {
              thinkingLevel: advisorModel === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
            },
            responseMimeType: 'application/json',
          },
        });
        const parsed = safeParseJson<{
          headline?: string;
          verdict?: string;
          keyPoints?: unknown[];
          confidence?: number;
        }>(res.text || '');

        const output: CouncilAdvisorOutput = {
          id: advisor.id,
          name: advisor.name,
          role: advisor.role,
          headline:
            typeof parsed?.headline === 'string' && parsed.headline.trim()
              ? parsed.headline.trim().slice(0, 120)
              : `${advisor.name}'s Take`,
          verdict:
            typeof parsed?.verdict === 'string' && parsed.verdict.trim()
              ? parsed.verdict.trim().slice(0, 700)
              : (res.text || 'Analyzed the prompt from this advisor perspective.').slice(0, 500),
          keyPoints: Array.isArray(parsed?.keyPoints)
            ? parsed.keyPoints
                .map((x) => String(x || '').trim())
                .filter(Boolean)
                .slice(0, 4)
            : [],
          confidence:
            typeof parsed?.confidence === 'number' && Number.isFinite(parsed.confidence)
              ? Math.max(40, Math.min(99, Math.round(parsed.confidence)))
              : 82,
          durationMs: Date.now() - t0,
        };
        if (!signal?.aborted) {
          emit({ type: 'advisor_done', output });
        }
        return output;
      } catch (err) {
        const fallback: CouncilAdvisorOutput = {
          id: advisor.id,
          name: advisor.name,
          role: advisor.role,
          headline: `${advisor.name} (Retry Available)`,
          verdict:
            err instanceof Error
              ? `Could not complete analysis: ${err.message.slice(0, 140)}`
              : 'Temporary error generating this advisor view.',
          keyPoints: [],
          confidence: 50,
          durationMs: Date.now() - t0,
        };
        if (!signal?.aborted) {
          emit({ type: 'advisor_done', output: fallback });
        }
        return fallback;
      }
    })
  );

  if (signal?.aborted) return;

  // Now The Chair synthesizes agreements, clashes, consensus score, and a unified action plan
  emit({ type: 'synthesis_start' });
  const s0 = Date.now();
  const synthesisPrompt = [
    `User Question: ${params.prompt}`,
    '',
    'Council Statements:',
    ...results.map(
      (r) =>
        `[${r.name} — ${r.role} | Confidence ${r.confidence}%]\nHeadline: ${r.headline}\nVerdict: ${r.verdict}\nPoints: ${r.keyPoints.join(' | ')}`
    ),
  ].join('\n');

  try {
    const chairSystemInstruction = [
      'You are The Chair of the APEXNOVA Live Council. Synthesize the 3 advisor perspectives into ONE decisive, fact-checked, battle-tested verdict.',
      'Audit all 3 statements for contradictions, unsupported claims, or math/logic slips before writing the final verdict.',
      langLine,
      'Return ONLY valid JSON with exact keys:',
      '{ "consensusScore": 82, "agreements": ["2-3 concise shared truths"], "clashes": ["1-2 key tensions between advisors"], "masterVerdict": "3-4 crisp sentences combining the smartest path forward", "actionPlan": ["3-5 concrete next steps"] }',
    ].join('\n');

    let synthText = '';
    try {
      const primaryRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: synthesisPrompt,
        config: {
          systemInstruction: chairSystemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      });
      synthText = primaryRes.text || '';
    } catch {
      const fallbackRes = await ai.models.generateContent({
        model,
        contents: synthesisPrompt,
        config: {
          systemInstruction: chairSystemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          temperature: 0.35,
        },
      });
      synthText = fallbackRes.text || '';
    }

    const parsed = safeParseJson<{
      consensusScore?: number;
      agreements?: unknown[];
      clashes?: unknown[];
      masterVerdict?: string;
      actionPlan?: unknown[];
    }>(synthText);

    const avgConf = Math.round(
      results.reduce((acc, r) => acc + r.confidence, 0) / Math.max(1, results.length)
    );

    const synthesis: CouncilSynthesisOutput = {
      consensusScore:
        typeof parsed?.consensusScore === 'number' && Number.isFinite(parsed.consensusScore)
          ? Math.max(25, Math.min(99, Math.round(parsed.consensusScore)))
          : avgConf,
      agreements: Array.isArray(parsed?.agreements)
        ? parsed.agreements.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 4)
        : ['All advisors emphasize clarity before scaling execution.'],
      clashes: Array.isArray(parsed?.clashes)
        ? parsed.clashes.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 3)
        : ['Speed and bold bets vs. validating downside risks first.'],
      masterVerdict:
        typeof parsed?.masterVerdict === 'string' && parsed.masterVerdict.trim()
          ? parsed.masterVerdict.trim().slice(0, 1200)
          : results.map((r) => `${r.name}: ${r.verdict}`).join(' '),
      actionPlan: Array.isArray(parsed?.actionPlan)
        ? parsed.actionPlan.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
        : ['Validate the core assumption first', 'Execute a small milestone', 'Double down on what works'],
      durationMs: Date.now() - s0,
    };

    if (!signal?.aborted) {
      emit({ type: 'synthesis_done', synthesis });
      emit({ type: 'done', totalMs: Date.now() - startedAt });
    }
  } catch (err) {
    emit({
      type: 'error',
      message: err instanceof Error ? err.message : 'Council synthesis failed.',
    });
  }
}

export async function generateConversationSummaryMarkdown(params: {
  title?: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  preferredLanguage?: string;
}): Promise<string> {
  const ai = getGeminiClient();
  const safeMsgs = params.messages
    .slice(-24)
    .map((m) => `${m.role === 'user' ? 'User' : 'ApexNova AI'}: ${m.content.slice(0, 1400)}`)
    .join('\n\n');

  const langLine =
    params.preferredLanguage && params.preferredLanguage !== 'auto'
      ? `Write the summary in ${params.preferredLanguage}.`
      : 'Match the language of the conversation.';

  const res = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Conversation Title: ${params.title || 'ApexNova AI Chat'}\n\nTranscript:\n${safeMsgs}`,
    config: {
      systemInstruction: [
        'Generate a clean, concise Markdown summary of this conversation optimized for pasting directly into Notion, Slack, or Linear.',
        langLine,
        'Use this exact compact structure (omit empty sections):',
        '### <Clear Title>',
        '> **TL;DR:** <1-2 sentence summary>',
        '',
        '**Key Takeaways**',
        '- <bullet 1>',
        '- <bullet 2>',
        '',
        '**Action Items / Next Steps**',
        '- [ ] <step 1>',
        '',
        'Keep it crisp, scannable, accurate, and free of fluff.',
      ].join('\n'),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (res.text || '').trim();
}
