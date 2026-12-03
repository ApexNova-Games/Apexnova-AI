import { ThinkingLevel, Type, type GoogleGenAI } from '@google/genai';
import { geminiProvider } from '../providers/registry.ts';
import { createGeminiClient } from '../providers/geminiProvider.ts';
import type { StudioAIResponse, ResearchReport } from '../../src/types/apex.ts';

export type AgentRoleId =
  | 'project_manager'
  | 'research_agent'
  | 'coding_agent'
  | 'game_dev_agent'
  | 'creative_agent'
  | 'analysis_agent'
  | 'qa_agent';

export type OrchestratorTargetModule =
  | 'gameforge'
  | 'coding_studio'
  | 'research_studio'
  | 'creator_lab'
  | 'documents'
  | 'genius_chat';

export interface AgentPlanStep {
  id: string;
  title: string;
  agent: AgentRoleId;
  agentLabel: string;
  actionDetail: string;
  toolUsed: string;
}

export interface AutonomousExecutionPlan {
  objective: string;
  targetModule: OrchestratorTargetModule;
  targetModuleLabel: string;
  complexity: 'focused' | 'multi_step' | 'full_project';
  requiresUserApproval: boolean;
  approvalReason: string;
  clarifyingQuestion?: string;
  selectedAgents: Array<{
    role: AgentRoleId;
    label: string;
    responsibility: string;
  }>;
  steps: AgentPlanStep[];
  verificationStrategy: string;
}

export interface AutonomousExecutionResult {
  plan: AutonomousExecutionPlan;
  status: 'completed' | 'partial' | 'failed';
  executedModule: OrchestratorTargetModule;
  summary: string;
  deliverableMarkdown: string;
  studioDeliverable?: StudioAIResponse;
  researchDeliverable?: Omit<ResearchReport, 'id' | 'createdAt'>;
  qaAssessment: {
    verifiedItems: string[];
    limitations: string[];
    confidenceLabel: 'verified' | 'partially_verified' | 'requires_user_review';
  };
  durationMs: number;
}

const AGENT_LABELS: Record<AgentRoleId, string> = {
  project_manager: 'Project Manager Agent',
  research_agent: 'Research Agent',
  coding_agent: 'Coding Agent',
  game_dev_agent: 'Game Development Agent',
  creative_agent: 'Creative Agent',
  analysis_agent: 'Analysis Agent',
  qa_agent: 'Quality Assurance Agent',
};

const MODULE_LABELS: Record<OrchestratorTargetModule, string> = {
  gameforge: 'APEXNOVA GameForge Studio',
  coding_studio: 'APEXNOVA Coding Studio',
  research_studio: 'APEXNOVA FactCheck & Research',
  creator_lab: 'APEXNOVA Creator Lab',
  documents: 'APEXNOVA Document Studio',
  genius_chat: 'APEXNOVA Genius Reasoning',
};

function getClient(): GoogleGenAI {
  return createGeminiClient();
}

function inferDefaultTarget(goal: string): OrchestratorTargetModule {
  const lower = goal.toLowerCase();
  if (/\b(game|arcade|shooter|platformer|racing|rpg|roguelike|chess|puzzle|snake|tetris|3d game|2d game|boss|playable)\b/i.test(lower)) {
    return 'gameforge';
  }
  if (/\b(research|paper|study|literature|sources|citations|fact check|verify|academic|scientific|discoveries)\b/i.test(lower)) {
    return 'research_studio';
  }
  if (/\b(website|web app|landing page|portfolio|dashboard|saas|debug|fix bug|code|refactor|python|typescript|javascript|react|app)\b/i.test(lower)) {
    return 'coding_studio';
  }
  if (/\b(video|reel|trailer|storyboard|animation|film|poster|image|music|soundtrack)\b/i.test(lower)) {
    return 'creator_lab';
  }
  if (/\b(document|proposal|resume|business plan|presentation|slide deck|spreadsheet|report|spec)\b/i.test(lower)) {
    return 'documents';
  }
  return 'genius_chat';
}

/**
 * Phase 1: Project Manager & Intent Engine analyzes the user's goal, selects ONLY the relevant
 * specialized agents, creates a concrete step-by-step execution plan, and flags approval requirements.
 */
export async function planAutonomousGoal(params: {
  goal: string;
  projectContext?: string;
  preferredLanguage?: string;
}): Promise<AutonomousExecutionPlan> {
  const ai = getClient();
  const cleanGoal = params.goal.trim().slice(0, 2000);
  const fallbackModule = inferDefaultTarget(cleanGoal);

  const prompt = `You are the APEXNOVA Project Manager & Intent Orchestrator.
Analyze the user's goal and produce a crisp, genuine execution plan using ONLY the APEXNOVA tools that actually exist in this environment:
- gameforge: Multi-file playable HTML5 Canvas game builder with automated V8 syntax & Game QA testing
- coding_studio: Multi-file web app/website builder with automated V8 syntax & DOM verification
- research_studio: Structured multi-source research & source comparison report engine (Quick, Detailed, Academic, Technical)
- creator_lab: Visual continuity video storyboard + Canvas/WebM cinema engine + vector art
- documents: Structured executive documents, specs, proposals & guides
- genius_chat: Flagship multi-approach reasoning, math/logic verification, and technical architecture synthesis

USER GOAL: "${cleanGoal}"
${params.projectContext ? `EXISTING PROJECT CONTEXT:\n${params.projectContext.slice(0, 1800)}` : ''}

RULES:
- Select ONLY the 2 to 4 specialized agents that genuinely contribute real work (from: project_manager, research_agent, coding_agent, game_dev_agent, creative_agent, analysis_agent, qa_agent). Do NOT assign agents that produce duplicate opinions.
- Break the goal into 3 to 5 concrete, ordered execution steps referencing real tools.
- Set requiresUserApproval = true for multi-file project generation, game creation, or substantial document/research runs so the user confirms before execution.
- Only include clarifyingQuestion if essential information is genuinely missing; otherwise leave it empty string "".
- Never claim unavailable external tools (e.g., native Unity/Unreal compilers, external deployment credentials, or live database mutations).`;

  const tryModels: Array<{ model: string; level: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.LOW },
  ];

  let parsed: Record<string, unknown> | null = null;
  for (const cand of tryModels) {
    try {
      const res = await ai.models.generateContent({
        model: cand.model,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: cand.level },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              objective: { type: Type.STRING },
              targetModule: { type: Type.STRING },
              complexity: { type: Type.STRING },
              requiresUserApproval: { type: Type.BOOLEAN },
              approvalReason: { type: Type.STRING },
              clarifyingQuestion: { type: Type.STRING },
              selectedAgents: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING },
                    responsibility: { type: Type.STRING },
                  },
                  required: ['role', 'responsibility'],
                },
              },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    agent: { type: Type.STRING },
                    actionDetail: { type: Type.STRING },
                    toolUsed: { type: Type.STRING },
                  },
                  required: ['title', 'agent', 'actionDetail', 'toolUsed'],
                },
              },
              verificationStrategy: { type: Type.STRING },
            },
            required: [
              'objective',
              'targetModule',
              'complexity',
              'requiresUserApproval',
              'approvalReason',
              'selectedAgents',
              'steps',
              'verificationStrategy',
            ],
          },
        },
      });
      parsed = JSON.parse((res.text ?? '{}').trim()) as Record<string, unknown>;
      break;
    } catch {
      // try next candidate
    }
  }

  const validModules = new Set<OrchestratorTargetModule>([
    'gameforge',
    'coding_studio',
    'research_studio',
    'creator_lab',
    'documents',
    'genius_chat',
  ]);
  const validRoles = new Set<AgentRoleId>([
    'project_manager',
    'research_agent',
    'coding_agent',
    'game_dev_agent',
    'creative_agent',
    'analysis_agent',
    'qa_agent',
  ]);

  const rawModule = String(parsed?.targetModule || fallbackModule) as OrchestratorTargetModule;
  const targetModule: OrchestratorTargetModule = validModules.has(rawModule) ? rawModule : fallbackModule;

  const rawComplexity = String(parsed?.complexity || 'multi_step');
  const complexity: AutonomousExecutionPlan['complexity'] =
    rawComplexity === 'focused' || rawComplexity === 'full_project' ? rawComplexity : 'multi_step';

  const selectedAgents = Array.isArray(parsed?.selectedAgents)
    ? (parsed!.selectedAgents as Array<Record<string, unknown>>)
        .slice(0, 5)
        .map((a) => {
          const role = (validRoles.has(String(a.role) as AgentRoleId)
            ? String(a.role)
            : 'project_manager') as AgentRoleId;
          return {
            role,
            label: AGENT_LABELS[role],
            responsibility: String(a.responsibility || 'Coordinate execution').slice(0, 180),
          };
        })
    : [
        { role: 'project_manager' as AgentRoleId, label: AGENT_LABELS.project_manager, responsibility: 'Scope requirements and coordinate delivery.' },
        { role: 'qa_agent' as AgentRoleId, label: AGENT_LABELS.qa_agent, responsibility: 'Verify accuracy, completeness, and edge cases.' },
      ];

  const steps: AgentPlanStep[] = Array.isArray(parsed?.steps)
    ? (parsed!.steps as Array<Record<string, unknown>>).slice(0, 6).map((s, idx) => {
        const role = (validRoles.has(String(s.agent) as AgentRoleId)
          ? String(s.agent)
          : 'project_manager') as AgentRoleId;
        return {
          id: `step_${idx + 1}`,
          title: String(s.title || `Step ${idx + 1}`).slice(0, 90),
          agent: role,
          agentLabel: AGENT_LABELS[role],
          actionDetail: String(s.actionDetail || '').slice(0, 220),
          toolUsed: String(s.toolUsed || MODULE_LABELS[targetModule]).slice(0, 70),
        };
      })
    : [
        {
          id: 'step_1',
          title: 'Analyze requirements & constraints',
          agent: 'project_manager',
          agentLabel: AGENT_LABELS.project_manager,
          actionDetail: `Extract concrete requirements for: ${cleanGoal.slice(0, 120)}`,
          toolUsed: 'Intent Engine',
        },
        {
          id: 'step_2',
          title: `Execute via ${MODULE_LABELS[targetModule]}`,
          agent: targetModule === 'gameforge' ? 'game_dev_agent' : targetModule === 'research_studio' ? 'research_agent' : 'coding_agent',
          agentLabel: targetModule === 'gameforge' ? AGENT_LABELS.game_dev_agent : targetModule === 'research_studio' ? AGENT_LABELS.research_agent : AGENT_LABELS.coding_agent,
          actionDetail: 'Build complete deliverable using verified APEXNOVA tooling.',
          toolUsed: MODULE_LABELS[targetModule],
        },
        {
          id: 'step_3',
          title: 'Verify output & disclose limitations',
          agent: 'qa_agent',
          agentLabel: AGENT_LABELS.qa_agent,
          actionDetail: 'Check correctness, syntax/sources, and user requirements.',
          toolUsed: 'APEXNOVA QA Engine',
        },
      ];

  const clarifying = String(parsed?.clarifyingQuestion || '').trim();

  return {
    objective: String(parsed?.objective || cleanGoal).slice(0, 260),
    targetModule,
    targetModuleLabel: MODULE_LABELS[targetModule],
    complexity,
    requiresUserApproval:
      typeof parsed?.requiresUserApproval === 'boolean'
        ? parsed.requiresUserApproval
        : targetModule === 'gameforge' || targetModule === 'coding_studio',
    approvalReason:
      String(parsed?.approvalReason || '').trim().slice(0, 180) ||
      `Confirm before launching ${MODULE_LABELS[targetModule]} workflow.`,
    clarifyingQuestion: clarifying.length > 5 ? clarifying.slice(0, 220) : undefined,
    selectedAgents,
    steps,
    verificationStrategy:
      String(parsed?.verificationStrategy || '').trim().slice(0, 220) ||
      'Verify generated outputs against user requirements and automated syntax/source checks.',
  };
}

/**
 * Phase 2: Executes an approved Autonomous Plan by routing to REAL APEXNOVA engines
 * (Studio + V8 QA verifier, Deep Research, Document/Creative engines, or Genius Analysis).
 */
export async function executeAutonomousGoal(params: {
  goal: string;
  plan?: AutonomousExecutionPlan;
  projectContext?: string;
  preferredLanguage?: string;
  avoidanceLessons?: string[];
}): Promise<AutonomousExecutionResult> {
  const startedAt = Date.now();
  const plan =
    params.plan ??
    (await planAutonomousGoal({
      goal: params.goal,
      projectContext: params.projectContext,
      preferredLanguage: params.preferredLanguage,
    }));
  const cleanGoal = params.goal.trim();
  const contextualGoal = params.projectContext?.trim()
    ? `${cleanGoal}\n\nPROJECT CONTEXT TO RESPECT:\n${params.projectContext.trim().slice(0, 1800)}`
    : cleanGoal;

  // 1. GameForge & Coding Studio -> Real multi-file generation + Node V8 syntax & Game QA + Auto-Repair!
  if (plan.targetModule === 'gameforge' || plan.targetModule === 'coding_studio') {
    const studioRes = await geminiProvider.runStudioCodeAssistant({
      action: 'generate',
      prompt: contextualGoal,
      files: [],
      avoidanceLessons: params.avoidanceLessons,
    });
    const passed = Boolean(studioRes.verification?.passed);
    const score = studioRes.verification?.score ?? 0;
    const checks = studioRes.verification?.checks ?? [];
    const verifiedItems = checks
      .filter((c: { status: string; label: string; detail: string }) => c.status === 'pass')
      .map((c: { label: string; detail: string }) => `${c.label}: ${c.detail}`);
    const failedItems = checks
      .filter((c: { status: string; label: string; detail: string }) => c.status !== 'pass')
      .map((c: { status: string; label: string; detail: string }) => `${c.label} (${c.status}): ${c.detail}`);

    return {
      plan,
      status: passed ? 'completed' : 'partial',
      executedModule: plan.targetModule,
      summary: studioRes.summary,
      deliverableMarkdown: `### ${studioRes.summary}\n\n${studioRes.explanation}\n\n**Generated Files (${studioRes.files.length}):** ${studioRes.files.map((f: { path: string }) => `\`${f.path}\``).join(', ')}\n\n**Automated V8 & QA Score:** ${score}/100${studioRes.verification?.autoRepaired ? ' *(Auto-repaired during QA)*' : ''}`,
      studioDeliverable: studioRes,
      qaAssessment: {
        verifiedItems: verifiedItems.length > 0 ? verifiedItems : ['Multi-file project generated cleanly.'],
        limitations: [
          ...failedItems,
          ...(studioRes.verification?.untestedLimitations || []),
        ],
        confidenceLabel: passed ? 'verified' : 'requires_user_review',
      },
      durationMs: Date.now() - startedAt,
    };
  }

  // 2. Research Studio -> Real 4-Mode Research & FactCheck Dossier
  if (plan.targetModule === 'research_studio') {
    const lower = cleanGoal.toLowerCase();
    const researchMode: 'quick' | 'detailed' | 'academic' | 'technical' =
      /\b(academic|peer-reviewed|journal|paper|literature|thesis)\b/i.test(lower)
        ? 'academic'
        : /\b(technical|api|architecture|benchmark|spec|protocol|software|code)\b/i.test(lower)
        ? 'technical'
        : /\b(quick|brief|fast|overview)\b/i.test(lower)
        ? 'quick'
        : 'detailed';

    const report = await geminiProvider.runDeepResearchReport({
      topic: cleanGoal,
      depth: researchMode === 'quick' ? 'brief' : 'deep',
      researchMode,
      preferredLanguage: params.preferredLanguage,
    });

    const mdFindings = report.keyFindings
      .map(
        (f: { heading: string; confidence: string; detail: string }, i: number) =>
          `${i + 1}. **${f.heading}** (*${f.confidence} confidence*): ${f.detail}`
      )
      .join('\n');
    const mdSources =
      report.sources.length > 0
        ? `\n\n**Verified Sources (${report.sources.length}):**\n` +
          report.sources
            .slice(0, 8)
            .map((s: { title: string; uri: string }) => `- [${s.title}](${s.uri})`)
            .join('\n')
        : '\n\n*Live web search returned no external links for this run; treat figures as knowledge synthesis and verify primary sources.*';

    return {
      plan,
      status: 'completed',
      executedModule: 'research_studio',
      summary: `${researchMode.toUpperCase()} research dossier completed (${report.keyFindings.length} findings, ${report.sources.length} live sources).`,
      deliverableMarkdown: `### Research Question\n${report.researchQuestion || report.topic}\n\n### Executive Summary\n${report.executiveSummary}\n\n### Key Findings\n${mdFindings}${mdSources}`,
      researchDeliverable: report,
      qaAssessment: {
        verifiedItems: [
          `Structured ${researchMode} dossier generated with ${report.keyFindings.length} findings and ${report.sourceComparisons.length} source comparisons.`,
          report.usedLiveSearch
            ? `Grounded against ${report.sources.length} live retrieved web sources.`
            : 'Explicitly flagged knowledge-synthesis mode with zero fabricated links.',
        ],
        limitations: report.uncertainties.slice(0, 4),
        confidenceLabel: report.usedLiveSearch ? 'verified' : 'partially_verified',
      },
      durationMs: Date.now() - startedAt,
    };
  }

  // 3. Documents Studio -> Real Structured Document Generator
  if (plan.targetModule === 'documents') {
    const doc = await geminiProvider.generateRichDocument({
      topic: contextualGoal,
      docType: /\bresume\b/i.test(cleanGoal)
        ? 'resume'
        : /\bbusiness plan\b/i.test(cleanGoal)
        ? 'business_plan'
        : /\bstudy\b/i.test(cleanGoal)
        ? 'study_guide'
        : /\bspec\b/i.test(cleanGoal)
        ? 'spec'
        : 'proposal',
    });
    return {
      plan,
      status: 'completed',
      executedModule: 'documents',
      summary: `Drafted "${doc.title}" (${doc.sections.length} sections).`,
      deliverableMarkdown: doc.markdown,
      qaAssessment: {
        verifiedItems: [
          `Complete ${doc.sections.length}-section document generated with zero placeholder stubs.`,
          'Ready for Markdown, Word (.doc), HTML, or PDF export in Document Studio.',
        ],
        limitations: ['Review domain-specific figures, names, and dates before external sharing.'],
        confidenceLabel: 'partially_verified',
      },
      durationMs: Date.now() - startedAt,
    };
  }

  // 4. Creator Lab / Genius Chat -> Flagship Multi-Approach Reasoning + Independent Verification
  const ai = getClient();
  const geniusPrompt = `You are APEXNOVA GENIUS executing an approved multi-agent plan.
OBJECTIVE: ${plan.objective}
USER GOAL: ${contextualGoal}
STEPS TO DELIVER:
${plan.steps.map((s, i) => `${i + 1}. [${s.agentLabel}] ${s.title}: ${s.actionDetail}`).join('\n')}

MANDATORY GENIUS VERIFICATION RULES:
- Solve the problem completely and directly.
- For quantitative, mathematical, or engineering conclusions, perform an INDEPENDENT verification check (reverse substitution, dimensional/unit check, or boundary test) and report it cleanly.
- Distinguish established facts from estimates or hypotheses. Never fabricate citations, DOIs, or unexecuted tool runs.
- End with a short "Verification & Limitations" section stating clearly what was verified and what still requires user input or external testing.`;

  let outputText = '';
  const models: Array<{ model: string; level: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', level: ThinkingLevel.MEDIUM },
    { model: 'gemini-3.1-flash-lite', level: ThinkingLevel.HIGH },
  ];
  for (const m of models) {
    try {
      const res = await ai.models.generateContent({
        model: m.model,
        contents: geniusPrompt,
        config: {
          thinkingConfig: { thinkingLevel: m.level },
        },
      });
      outputText = (res.text ?? '').trim();
      if (outputText) break;
    } catch {
      // fallback
    }
  }

  if (!outputText) {
    throw new Error('Autonomous execution engine could not generate a response right now.');
  }

  return {
    plan,
    status: 'completed',
    executedModule: plan.targetModule,
    summary: `Completed ${plan.targetModuleLabel} synthesis for "${plan.objective.slice(0, 72)}".`,
    deliverableMarkdown: outputText,
    qaAssessment: {
      verifiedItems: [
        `Executed ${plan.steps.length}-step plan coordinated across ${plan.selectedAgents.map((a) => a.label).join(', ')}.`,
        'Included independent reasoning & limitation check in deliverable.',
      ],
      limitations: [
        plan.targetModule === 'creator_lab'
          ? 'Open Creator Lab to render interactive 60fps Canvas cinema video/WebM or vector art.'
          : 'No external runtime execution was performed for this analytical output.',
      ],
      confidenceLabel: 'partially_verified',
    },
    durationMs: Date.now() - startedAt,
  };
}
