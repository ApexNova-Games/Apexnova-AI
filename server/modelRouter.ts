/**
 * ApexNova AI — Intelligent Multi-Model & Multi-Provider Task Router
 *
 * Principles:
 * 1. Never blindly route every task to the cheapest or weakest model.
 * 2. Select the strongest suitable configured model for each task category
 *    (complex reasoning, deep coding, mathematics, web research, document analysis,
 *    image generation, video generation, and fast general chat).
 * 3. Respect user-selected providers and personal BYOK keys (Gemini / OpenAI).
 * 4. Total transparency: always return exact provider, model, task classification,
 *    active tools, key source, and an explicit `downgraded` + `downgradeReason`
 *    whenever a stronger model is unavailable or falls back.
 */
import type { AIModeId, PerformanceMode } from '../src/types/apex.ts';
import { analyzeQueryIntelligence } from './providers/queryIntelligence.ts';

export type RoutingTaskType =
  | 'complex_reasoning'
  | 'deep_coding'
  | 'mathematics'
  | 'web_research'
  | 'document_analysis'
  | 'image_generation'
  | 'video_generation'
  | 'general_chat';

export type RoutedProviderId = 'openrouter' | 'gemini' | 'openai';

export interface RoutingRequestContext {
  message: string;
  mode?: AIModeId;
  performanceMode?: PerformanceMode;
  requestedModel?: string;
  preferredProvider?: RoutedProviderId | 'auto';
  webSearchEnabled?: boolean;
  hasAttachments?: boolean;
  hasPersonalOpenRouterKey?: boolean;
  hasPersonalGeminiKey?: boolean;
  hasPersonalOpenAIKey?: boolean;
  serverOpenRouterConfigured?: boolean;
  serverGeminiConfigured?: boolean;
  serverOpenAIConfigured?: boolean;
  isOwner?: boolean;
  mediaIntent?: 'none' | 'image' | 'video';
}

export interface ModelRoutingDecision {
  taskType: RoutingTaskType;
  taskLabel: string;
  provider: RoutedProviderId;
  model: string;
  modelLabel: string;
  thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  toolsActive: string[];
  keySource: 'personal_byok' | 'server_configured' | 'unconfigured';
  rationale: string;
  downgraded: boolean;
  downgradeReason?: string;
  requiresPaidKey?: boolean;
}

const TASK_LABELS: Record<RoutingTaskType, string> = {
  complex_reasoning: 'Complex Reasoning & Architecture',
  deep_coding: 'Deep Coding & Engineering',
  mathematics: 'Mathematics & Precision Analysis',
  web_research: 'Live Web Research & Grounding',
  document_analysis: 'Document & Multimodal Analysis',
  image_generation: 'Professional Image Generation',
  video_generation: 'AI Video Production',
  general_chat: 'General Conversation',
};

export function classifyTaskType(ctx: {
  message: string;
  mode?: AIModeId;
  webSearchEnabled?: boolean;
  hasAttachments?: boolean;
  mediaIntent?: 'none' | 'image' | 'video';
}): RoutingTaskType {
  if (ctx.mediaIntent === 'video') return 'video_generation';
  if (ctx.mediaIntent === 'image') return 'image_generation';

  const msg = (ctx.message || '').trim();
  const lower = msg.toLowerCase();

  if (
    /\b(generate|create|render|make)\s+(a\s+|an\s+)?(video|clip|animation|cinema|trailer|footage)\b/i.test(
      lower
    )
  ) {
    return 'video_generation';
  }
  if (
    /\b(generate|create|draw|design|render)\s+(a\s+|an\s+)?(image|picture|photo|photorealistic|logo|poster|illustration|diagram|artwork|portrait)\b/i.test(
      lower
    )
  ) {
    return 'image_generation';
  }

  if (ctx.hasAttachments) {
    return 'document_analysis';
  }

  if (ctx.mode === 'coding') return 'deep_coding';
  if (ctx.mode === 'research') return 'web_research';
  if (ctx.mode === 'thinking') return 'complex_reasoning';
  if (ctx.mode === 'data') return 'mathematics';

  const qi = analyzeQueryIntelligence({
    message: msg,
    mode: ctx.mode || 'instant',
    performanceMode: 'balanced',
    hasAttachments: Boolean(ctx.hasAttachments),
    webSearchEnabled: Boolean(ctx.webSearchEnabled),
  });

  if (qi.needsCodeVerify || qi.isGameRequest || qi.isWebBuildRequest) {
    return 'deep_coding';
  }
  if (qi.needsMathOrLogicVerify || qi.exactVerificationHint) {
    return 'mathematics';
  }
  if (qi.needsLiveWeb || ctx.webSearchEnabled) {
    return 'web_research';
  }
  if (qi.tier === 'frontier' || qi.tier === 'complex') {
    return 'complex_reasoning';
  }
  return 'general_chat';
}

export function routeTaskToOptimalModel(ctx: RoutingRequestContext): ModelRoutingDecision {
  const serverOpenRouter =
    typeof ctx.serverOpenRouterConfigured === 'boolean'
      ? ctx.serverOpenRouterConfigured
      : Boolean(
          (ctx.isOwner && (process.env.MY_OPENROUTER_API_KEY?.trim() || process.env.OPENROUTER_API_KEY?.trim())) ||
          process.env.GUEST_OPENROUTER_API_KEY?.trim()
        );
  const serverGemini =
    typeof ctx.serverGeminiConfigured === 'boolean'
      ? ctx.serverGeminiConfigured
      : Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length >= 10);
  const serverOpenAI =
    typeof ctx.serverOpenAIConfigured === 'boolean'
      ? ctx.serverOpenAIConfigured
      : Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length >= 10);

  const hasOpenRouter = Boolean(ctx.hasPersonalOpenRouterKey) || serverOpenRouter;
  const hasGemini = Boolean(ctx.hasPersonalGeminiKey) || serverGemini;
  const hasOpenAI = Boolean(ctx.hasPersonalOpenAIKey) || serverOpenAI;

  const taskType = classifyTaskType({
    message: ctx.message,
    mode: ctx.mode,
    webSearchEnabled: ctx.webSearchEnabled,
    hasAttachments: ctx.hasAttachments,
    mediaIntent: ctx.mediaIntent,
  });

  const qi = analyzeQueryIntelligence({
    message: ctx.message || '',
    mode: ctx.mode || 'instant',
    performanceMode: ctx.performanceMode || 'balanced',
    hasAttachments: Boolean(ctx.hasAttachments),
    webSearchEnabled: Boolean(ctx.webSearchEnabled),
  });

  const toolsActive: string[] = [];
  if (qi.exactVerificationHint) toolsActive.push('Exact Math/Logic Pre-Verifier');
  if (ctx.webSearchEnabled || taskType === 'web_research') toolsActive.push('Live Web Search Grounding');
  if (ctx.hasAttachments || taskType === 'document_analysis') toolsActive.push('Document & Vision Parser');
  if (taskType === 'deep_coding') toolsActive.push('Multi-File Coding + V8/VM Sandbox');
  if (taskType === 'image_generation') toolsActive.push('Real Image Generation API');
  if (taskType === 'video_generation') toolsActive.push('Video Production Planner + Omni API');

  const normalizedRequestedRaw = (ctx.requestedModel || '').trim();
  const rawRequested =
    normalizedRequestedRaw === 'apexnova-max'
      ? 'apexnova/max'
      : normalizedRequestedRaw === 'apexnova-max-2'
      ? 'apexnova/max-2'
      : normalizedRequestedRaw;
  const requested = rawRequested.toLowerCase();
  const wantsOpenRouter =
    ctx.preferredProvider === 'openrouter' ||
    requested.includes('/');
  const wantsOpenAI =
    ctx.preferredProvider === 'openai' ||
    (!wantsOpenRouter &&
      (requested.startsWith('gpt-') ||
        requested === 'o3' ||
        requested.startsWith('openai')));

  // 0. OpenRouter Primary Provider Routing (Never silently switches away from OpenRouter when selected)
  if (wantsOpenRouter && taskType !== 'image_generation' && taskType !== 'video_generation') {
    const keySource = ctx.hasPersonalOpenRouterKey
      ? 'personal_byok'
      : serverOpenRouter
      ? 'server_configured'
      : 'unconfigured';
    const chosenModel = rawRequested.includes('/') ? rawRequested : 'openrouter/auto';
    const modelLabel =
      chosenModel === 'apexnova/max'
        ? 'ApexNova Max · 474-Model Omni'
        : chosenModel === 'apexnova/max-2'
        ? 'ApexNova Max 2 · Founder OP'
        : chosenModel === 'openrouter/auto'
        ? 'OpenRouter Auto (Primary)'
        : chosenModel;
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'openrouter',
      model: chosenModel,
      modelLabel,
      toolsActive,
      keySource,
      rationale:
        keySource === 'personal_byok'
          ? `Routed ${TASK_LABELS[taskType]} via OpenRouter (${modelLabel}) using your personal OpenRouter BYOK key.`
          : ctx.isOwner
          ? `Routed ${TASK_LABELS[taskType]} via OpenRouter (${modelLabel}) using private Owner OpenRouter credentials.`
          : `Routed ${TASK_LABELS[taskType]} via OpenRouter (${modelLabel}) using isolated Guest OpenRouter credentials.`,
      downgraded: !hasOpenRouter,
      downgradeReason: !hasOpenRouter
        ? 'OpenRouter key is not configured — connect your own OpenRouter BYOK key or switch explicitly to Gemini or OpenAI.'
        : undefined,
    };
  }

  // 1. Video Generation Routing
  if (taskType === 'video_generation') {
    const keySource = ctx.hasPersonalGeminiKey
      ? 'personal_byok'
      : serverGemini
      ? 'server_configured'
      : 'unconfigured';
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'gemini',
      model: 'gemini-omni-1.2-flash',
      modelLabel: 'Gemini Omni 1.2 Flash (Video)',
      toolsActive,
      keySource,
      rationale:
        'Routed to Gemini Omni 1.2 Flash via Interactions API for real MP4 video generation (explicit billing confirmation required). Free in-browser Flow cinema remains available without a paid key.',
      downgraded: !hasGemini,
      downgradeReason: !hasGemini
        ? 'No Gemini API key configured — free in-browser ApexNova Flow Video is available, or connect a billing-enabled Gemini key for Pro MP4 clips.'
        : undefined,
      requiresPaidKey: true,
    };
  }

  // 2. Image Generation Routing
  if (taskType === 'image_generation') {
    if (wantsOpenAI && hasOpenAI) {
      return {
        taskType,
        taskLabel: TASK_LABELS[taskType],
        provider: 'openai',
        model: 'gpt-image-1',
        modelLabel: 'OpenAI GPT Image 1',
        toolsActive,
        keySource: ctx.hasPersonalOpenAIKey ? 'personal_byok' : 'server_configured',
        rationale: 'Routed to OpenAI gpt-image-1 for high-fidelity prompt-adherent image generation.',
        downgraded: false,
      };
    }
    if (hasGemini) {
      return {
        taskType,
        taskLabel: TASK_LABELS[taskType],
        provider: 'gemini',
        model: 'gemini-nano-banana-2.1',
        modelLabel: 'Gemini Nano Banana 2.1 (HD Image)',
        toolsActive,
        keySource: ctx.hasPersonalGeminiKey ? 'personal_byok' : 'server_configured',
        rationale:
          'Routed to Gemini Nano Banana 2.1 for high-detail 1K image generation and reference-image editing.',
        downgraded: false,
      };
    }
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: wantsOpenAI ? 'openai' : 'gemini',
      model: wantsOpenAI ? 'gpt-image-1' : 'gemini-nano-banana-2.1',
      modelLabel: wantsOpenAI ? 'OpenAI GPT Image 1' : 'Gemini Nano Banana 2.1',
      toolsActive,
      keySource: 'unconfigured',
      rationale: 'No live image provider key is configured yet.',
      downgraded: true,
      downgradeReason:
        'Connect a Gemini or OpenAI API key in Settings to generate photorealistic images; vector studio remains available locally.',
    };
  }

  // 3. OpenAI Text / Reasoning / Coding Routing (when selected or only provider configured)
  if ((wantsOpenAI && hasOpenAI) || (!hasGemini && hasOpenAI)) {
    const keySource = ctx.hasPersonalOpenAIKey ? 'personal_byok' : 'server_configured';
    if (taskType === 'complex_reasoning' || taskType === 'mathematics') {
      return {
        taskType,
        taskLabel: TASK_LABELS[taskType],
        provider: 'openai',
        model: 'o3',
        modelLabel: 'OpenAI o3 Reasoning',
        toolsActive,
        keySource,
        rationale: 'Selected OpenAI o3 for multi-step mathematical and architectural reasoning.',
        downgraded: false,
      };
    }
    if (
      taskType === 'deep_coding' ||
      taskType === 'web_research' ||
      taskType === 'document_analysis'
    ) {
      return {
        taskType,
        taskLabel: TASK_LABELS[taskType],
        provider: 'openai',
        model: 'gpt-5.4',
        modelLabel: 'OpenAI GPT-5.4',
        toolsActive,
        keySource,
        rationale: `Selected OpenAI GPT-5.4 for high-accuracy ${TASK_LABELS[taskType].toLowerCase()}.`,
        downgraded: false,
      };
    }
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'openai',
      model: ctx.performanceMode === 'quick' ? 'gpt-5.4-mini' : 'gpt-5.4',
      modelLabel: ctx.performanceMode === 'quick' ? 'OpenAI GPT-5.4 Mini' : 'OpenAI GPT-5.4',
      toolsActive,
      keySource,
      rationale:
        ctx.performanceMode === 'quick'
          ? 'Selected GPT-5.4 Mini for fast conversational responses.'
          : 'Selected GPT-5.4 for balanced general intelligence.',
      downgraded: false,
    };
  }

  // 4. Google Gemini Frontier Routing (Primary Default)
  const geminiKeySource = ctx.hasPersonalGeminiKey
    ? 'personal_byok'
    : serverGemini
    ? 'server_configured'
    : 'unconfigured';

  const downgradedFromOpenAI = wantsOpenAI && !hasOpenAI && hasGemini;

  if (!hasGemini) {
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      modelLabel: 'Gemini 4 Hydrogen (Not Configured)',
      thinkingLevel: 'HIGH',
      toolsActive,
      keySource: 'unconfigured',
      rationale: 'No cloud AI provider key is configured on server or in user settings.',
      downgraded: true,
      downgradeReason:
        'Connect a Gemini or OpenAI API key in Settings to run live cloud models (Offline Edge AI remains active locally).',
    };
  }

  // Deep reasoning / math / complex coding -> Strongest Frontier Gemini 4 model
  if (
    taskType === 'complex_reasoning' ||
    taskType === 'deep_coding' ||
    taskType === 'mathematics'
  ) {
    // gemini-4-neon is the highest frontier tier (best with personal paid key); gemini-4-hydrogen is strongest standard frontier
    const useNeon = Boolean(ctx.hasPersonalGeminiKey) && ctx.performanceMode === 'deep';
    const model = useNeon ? 'gemini-4-neon' : 'gemini-4-hydrogen';
    const thinkingLevel =
      taskType === 'complex_reasoning' || taskType === 'mathematics' ? 'XHIGH' : 'HIGH';

    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'gemini',
      model,
      modelLabel: useNeon ? 'Gemini 4 Neon (Frontier)' : 'Gemini 4 Hydrogen (Frontier)',
      thinkingLevel,
      toolsActive,
      keySource: geminiKeySource,
      rationale: `Routed ${TASK_LABELS[taskType]} to ${model} with ${thinkingLevel} reasoning depth instead of a lightweight model.`,
      downgraded: downgradedFromOpenAI,
      downgradeReason: downgradedFromOpenAI
        ? 'OpenAI key not configured — transparently routed to Google Gemini 4 frontier engine.'
        : undefined,
    };
  }

  // Web Research & Document/Multimodal Analysis -> Gemini 4 Hydrogen (strong synthesis + Google Search grounding)
  if (taskType === 'web_research' || taskType === 'document_analysis') {
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      modelLabel: 'Gemini 4 Hydrogen',
      thinkingLevel: 'MEDIUM',
      toolsActive,
      keySource: geminiKeySource,
      rationale: `Routed ${TASK_LABELS[taskType]} to Gemini 4 Hydrogen for high-context synthesis and grounded accuracy.`,
      downgraded: downgradedFromOpenAI,
      downgradeReason: downgradedFromOpenAI
        ? 'OpenAI key not configured — transparently routed to Google Gemini 4 Hydrogen.'
        : undefined,
    };
  }

  // General conversation: quick mode -> gemini-3.1-flash-lite, balanced/max -> gemini-4-hydrogen
  if (ctx.performanceMode === 'quick' || requested === 'apexnova-turbo') {
    return {
      taskType,
      taskLabel: TASK_LABELS[taskType],
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      modelLabel: 'Gemini 3.1 Flash-Lite (Fast)',
      thinkingLevel: 'MINIMAL',
      toolsActive,
      keySource: geminiKeySource,
      rationale: 'Routed quick everyday conversation to Gemini 3.1 Flash-Lite for sub-second streaming.',
      downgraded: downgradedFromOpenAI,
      downgradeReason: downgradedFromOpenAI
        ? 'OpenAI key not configured — transparently routed to Google Gemini 3.1 Flash-Lite.'
        : undefined,
    };
  }

  return {
    taskType,
    taskLabel: TASK_LABELS[taskType],
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    modelLabel: 'Gemini 4 Hydrogen',
    thinkingLevel: 'LOW',
    toolsActive,
    keySource: geminiKeySource,
    rationale: 'Routed general conversation to Gemini 4 Hydrogen for strong everyday reasoning and accuracy.',
    downgraded: downgradedFromOpenAI,
    downgradeReason: downgradedFromOpenAI
      ? 'OpenAI key not configured — transparently routed to Google Gemini 4 Hydrogen.'
      : undefined,
  };
}

export function getRoutingMatrixSummary(opts?: {
  hasPersonalGeminiKey?: boolean;
  hasPersonalOpenAIKey?: boolean;
}) {
  const samplePrompts: Array<{ task: RoutingTaskType; prompt: string; mode?: AIModeId; web?: boolean; att?: boolean }> = [
    { task: 'complex_reasoning', prompt: 'Design a multi-region distributed consensus protocol with fault tolerance', mode: 'thinking' },
    { task: 'deep_coding', prompt: 'Build a TypeScript sliding-window rate limiter with unit tests', mode: 'coding' },
    { task: 'mathematics', prompt: 'Solve compound interest and verify (14500 * 1.07^12) - 14500', mode: 'data' },
    { task: 'web_research', prompt: 'Compare latest battery breakthroughs with verified sources', mode: 'research', web: true },
    { task: 'document_analysis', prompt: 'Analyze this uploaded financial report PDF and extract key risks', att: true },
    { task: 'image_generation', prompt: 'Generate a photorealistic architectural render of a glass pavilion' },
    { task: 'video_generation', prompt: 'Generate a cinematic 8-second video of rain over Tokyo at dusk' },
    { task: 'general_chat', prompt: 'Summarize the difference between TCP and UDP clearly', mode: 'instant' },
  ];

  return samplePrompts.map((s) =>
    routeTaskToOptimalModel({
      message: s.prompt,
      mode: s.mode,
      webSearchEnabled: s.web,
      hasAttachments: s.att,
      hasPersonalGeminiKey: opts?.hasPersonalGeminiKey,
      hasPersonalOpenAIKey: opts?.hasPersonalOpenAIKey,
    })
  );
}
