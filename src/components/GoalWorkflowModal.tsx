import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { streamChatCompletion } from '../lib/aiClient';
import {
  getActivePersonalKey,
  streamPersonalKeyChat,
} from '../lib/byokGeminiClient';

export interface SavedGoalStep {
  id: string;
  title: string;
  actionPrompt: string;
  completed: boolean;
}

export interface SavedGoalPlan {
  id: string;
  projectId: string;
  goal: string;
  createdAt: number;
  steps: SavedGoalStep[];
}

type MultiOutputKind = 'research' | 'presentation' | 'study' | 'article' | 'image_prompt';

const MULTI_OUTPUT_OPTIONS: Array<{
  id: MultiOutputKind;
  label: string;
  description: string;
}> = [
  { id: 'research', label: 'Research Summary', description: 'Key findings, facts, and trade-offs' },
  { id: 'presentation', label: 'Presentation Outline', description: 'Slide-by-slide talking points' },
  { id: 'study', label: 'Study Guide', description: 'Core concepts + self-check questions' },
  { id: 'article', label: 'Written Article', description: 'Polished structured draft ready to edit' },
  { id: 'image_prompt', label: 'Image Prompt', description: 'Detailed visual brief for AI Image Studio' },
];

const GOAL_PLANS_STORAGE_KEY = 'apexnova_goal_plans_v1';

function loadSavedGoalPlans(): SavedGoalPlan[] {
  try {
    const raw = localStorage.getItem(GOAL_PLANS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistGoalPlans(plans: SavedGoalPlan[]): void {
  try {
    localStorage.setItem(GOAL_PLANS_STORAGE_KEY, JSON.stringify(plans.slice(0, 20)));
  } catch {
    // ignore storage quota overflow
  }
}

function parseStepsFromAiText(raw: string, fallbackGoal: string): SavedGoalStep[] {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(\d+[\.)]|[-*•])\s+/.test(l))
    .map((l) => l.replace(/^(\d+[\.)]|[-*•])\s+/, '').replace(/\*\*/g, '').trim())
    .filter((l) => l.length >= 6);

  const unique = Array.from(new Set(lines)).slice(0, 8);
  if (unique.length >= 2) {
    return unique.map((title, idx) => ({
      id: `step_${Date.now()}_${idx}`,
      title,
      actionPrompt: `Help me complete step ${idx + 1} of my goal ("${fallbackGoal}"): ${title}. Provide concrete, immediately usable output.`,
      completed: false,
    }));
  }

  return [
    {
      id: `step_${Date.now()}_0`,
      title: `Clarify scope and deliverables for: ${fallbackGoal}`,
      actionPrompt: `Help me define the exact scope, success criteria, and timeline for: ${fallbackGoal}`,
      completed: false,
    },
    {
      id: `step_${Date.now()}_1`,
      title: `Draft the core work and key milestones`,
      actionPrompt: `Create the main draft and actionable checklist for: ${fallbackGoal}`,
      completed: false,
    },
    {
      id: `step_${Date.now()}_2`,
      title: `Review, refine, and prepare final deliverable`,
      actionPrompt: `Review and polish my plan for "${fallbackGoal}" and highlight potential gaps or improvements.`,
      completed: false,
    },
  ];
}

interface GoalWorkflowModalProps {
  open: boolean;
  initialTab?: 'goal' | 'multi';
  initialPrompt?: string;
  activeProjectId: string;
  activeModel: string;
  onClose: () => void;
  onRunPromptInChat: (prompt: string) => void;
  onOpenImageStudioWithPrompt: (prompt: string) => void;
  onNotify?: (msg: string) => void;
}

export const GoalWorkflowModal: React.FC<GoalWorkflowModalProps> = ({
  open,
  initialTab = 'goal',
  initialPrompt = '',
  activeProjectId,
  activeModel,
  onClose,
  onRunPromptInChat,
  onOpenImageStudioWithPrompt,
  onNotify,
}) => {
  const [tab, setTab] = useState<'goal' | 'multi'>(initialTab);

  // Goal-to-Result state
  const [goalInput, setGoalInput] = useState(initialPrompt);
  const [goalLoading, setGoalLoading] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [plans, setPlans] = useState<SavedGoalPlan[]>(() => loadSavedGoalPlans());
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(() => loadSavedGoalPlans()[0]?.id ?? null);

  // One Request, Multiple Outputs state
  const [topicInput, setTopicInput] = useState(initialPrompt);
  const [selectedOutputs, setSelectedOutputs] = useState<MultiOutputKind[]>([
    'research',
    'presentation',
    'study',
    'image_prompt',
  ]);
  const [multiLoading, setMultiLoading] = useState(false);
  const [multiError, setMultiError] = useState<string | null>(null);
  const [multiResults, setMultiResults] = useState<Partial<Record<MultiOutputKind, string>>>({});
  const [activeMultiOutputTab, setActiveMultiOutputTab] = useState<MultiOutputKind>('research');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    if (initialPrompt.trim()) {
      if (initialTab === 'multi') setTopicInput(initialPrompt.trim());
      else setGoalInput(initialPrompt.trim());
    }
  }, [open, initialTab, initialPrompt]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId]
  );

  const runLiveAiPrompt = (promptText: string, mode: 'research' | 'creative' | 'instant' = 'instant'): Promise<string> => {
    return new Promise((resolve, reject) => {
      let accumulated = '';
      const personalGeminiKey = getActivePersonalKey();
      if (personalGeminiKey) {
        void streamPersonalKeyChat({
          apiKey: personalGeminiKey,
          model: activeModel,
          preferredModel: activeModel,
          mode,
          performanceMode: 'quick',
          message: promptText,
          history: [],
          attachments: [],
          webSearchEnabled: mode === 'research',
          personality: 'balanced',
          responseLength: 'balanced',
          responseStyle: 'step-by-step',
          customInstructions: 'Return clear, practical, directly usable content with no filler.',
          memories: [],
          onDelta: (delta) => {
            accumulated += delta;
          },
          onSources: () => {},
          onDone: () => {
            resolve(accumulated.trim());
          },
          onError: (msg) => {
            reject(new Error(msg || 'AI request failed.'));
          },
        });
        return;
      }

      void streamChatCompletion({
        model: activeModel,
        mode,
        performanceMode: 'quick',
        message: promptText,
        history: [],
        attachments: [],
        webSearchEnabled: mode === 'research',
        personality: 'balanced',
        responseLength: 'balanced',
        responseStyle: 'step-by-step',
        customInstructions: 'Return clear, practical, directly usable content with no filler.',
        memories: [],
        onDelta: (delta) => {
          accumulated += delta;
        },
        onSources: () => {},
        onGuestLimitReached: (_q, msg) => {
          reject(new Error(msg || 'Daily free limit reached. Sign in or upgrade in the Shop to continue.'));
        },
        onDone: () => {
          resolve(accumulated.trim());
        },
        onError: (msg) => {
          reject(new Error(msg || 'AI request failed.'));
        },
      });
    });
  };

  const handleBuildGoalPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const goal = goalInput.trim();
    if (goal.length < 4) {
      setGoalError('Describe your goal in at least a few words.');
      return;
    }
    setGoalLoading(true);
    setGoalError(null);
    try {
      const responseText = await runLiveAiPrompt(
        `Break down this user goal into 5 to 6 concrete, sequential, practical action steps. Output ONLY a numbered list (1. ... 2. ...), one clear actionable step per line, no intro or outro:\n\nGoal: ${goal}`
      );
      const steps = parseStepsFromAiText(responseText, goal);
      const newPlan: SavedGoalPlan = {
        id: `plan_${Date.now()}`,
        projectId: activeProjectId || 'default',
        goal,
        createdAt: Date.now(),
        steps,
      };
      setPlans((prev) => {
        const next = [newPlan, ...prev].slice(0, 20);
        persistGoalPlans(next);
        return next;
      });
      setSelectedPlanId(newPlan.id);
      setGoalInput('');
      onNotify?.('Goal workflow created and saved.');
    } catch (err) {
      setGoalError(err instanceof Error ? err.message : 'Could not build goal workflow right now.');
    } finally {
      setGoalLoading(false);
    }
  };

  const toggleStepDone = (planId: string, stepId: string) => {
    setPlans((prev) => {
      const next = prev.map((plan) =>
        plan.id !== planId
          ? plan
          : {
              ...plan,
              steps: plan.steps.map((s) =>
                s.id === stepId ? { ...s, completed: !s.completed } : s
              ),
            }
      );
      persistGoalPlans(next);
      return next;
    });
  };

  const deletePlan = (planId: string) => {
    setPlans((prev) => {
      const next = prev.filter((p) => p.id !== planId);
      persistGoalPlans(next);
      if (selectedPlanId === planId) {
        setSelectedPlanId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const toggleOutputChoice = (id: MultiOutputKind) => {
    setSelectedOutputs((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerateMultiOutputs = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = topicInput.trim();
    if (topic.length < 3) {
      setMultiError('Enter a topic or idea first.');
      return;
    }
    if (selectedOutputs.length === 0) {
      setMultiError('Select at least one output format.');
      return;
    }

    setMultiLoading(true);
    setMultiError(null);
    setMultiResults({});

    const sectionSpecs: Record<MultiOutputKind, string> = {
      research:
        '===RESEARCH===\nWrite a concise, factual Research Summary with key insights, pros/cons, and practical takeaways.',
      presentation:
        '===PRESENTATION===\nWrite a 6-slide Presentation Outline with slide titles and 3 crisp bullet points per slide.',
      study:
        '===STUDY===\nWrite a Study Guide with key definitions, mental models, and 4 self-test questions with brief answers.',
      article:
        '===ARTICLE===\nWrite a well-structured, publish-ready Article (~350 words) with headline, subheadings, and conclusion.',
      image_prompt:
        '===IMAGE_PROMPT===\nWrite ONE detailed, photorealistic AI image generation prompt (2-3 sentences describing subject, composition, lighting, and atmosphere) with no preamble.',
    };

    const markerMap: Record<MultiOutputKind, string> = {
      research: '===RESEARCH===',
      presentation: '===PRESENTATION===',
      study: '===STUDY===',
      article: '===ARTICLE===',
      image_prompt: '===IMAGE_PROMPT===',
    };

    const prompt = [
      `Topic: "${topic}"`,
      'Generate EACH requested deliverable below using the EXACT delimiter headers so they can be parsed cleanly:',
      ...selectedOutputs.map((k) => sectionSpecs[k]),
    ].join('\n\n');

    try {
      const raw = await runLiveAiPrompt(prompt, selectedOutputs.includes('research') ? 'research' : 'instant');
      const parsed: Partial<Record<MultiOutputKind, string>> = {};

      selectedOutputs.forEach((key, index) => {
        const startMarker = markerMap[key];
        const startIdx = raw.indexOf(startMarker);
        if (startIdx === -1) return;
        const contentStart = startIdx + startMarker.length;
        let endIdx = raw.length;
        for (let j = index + 1; j < selectedOutputs.length; j++) {
          const nextMarker = markerMap[selectedOutputs[j]];
          const found = raw.indexOf(nextMarker, contentStart);
          if (found !== -1 && found < endIdx) {
            endIdx = found;
          }
        }
        parsed[key] = raw.slice(contentStart, endIdx).trim();
      });

      // Fallback if model omitted exact delimiters
      if (Object.keys(parsed).length === 0 && raw) {
        parsed[selectedOutputs[0]] = raw;
      }

      setMultiResults(parsed);
      const firstPopulated = selectedOutputs.find((k) => Boolean(parsed[k])) ?? selectedOutputs[0];
      setActiveMultiOutputTab(firstPopulated);
      onNotify?.(`Generated ${Object.keys(parsed).length} outputs from one request.`);
    } catch (err) {
      setMultiError(err instanceof Error ? err.message : 'Could not generate outputs right now.');
    } finally {
      setMultiLoading(false);
    }
  };

  const exportMultiOutputsMarkdown = () => {
    const sections = MULTI_OUTPUT_OPTIONS.filter((opt) => multiResults[opt.id])
      .map((opt) => `## ${opt.label}\n\n${multiResults[opt.id]}`)
      .join('\n\n---\n\n');
    if (!sections) return;
    const blob = new Blob([`# ${topicInput.trim() || 'ApexNova Multi-Output Pack'}\n\n${sections}\n`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apexnova-outputs-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-workflow-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[94dvh] sm:max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#0B1224] border border-slate-200 dark:border-[#1E2C4D] shadow-2xl overflow-hidden text-slate-900 dark:text-[#ECF2FC]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-[#1B2744] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              {tab === 'goal' ? <Target className="w-5 h-5" /> : <Layers className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 id="goal-workflow-title" className="text-sm sm:text-base font-bold truncate">
                {tab === 'goal' ? 'Goal-to-Result Workflow' : 'One Request, Multiple Outputs'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                Turn ideas and goals into structured deliverables
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#15203A]"
            aria-label="Close Goal Workflows"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-200/80 dark:border-[#1B2744] shrink-0">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#111B33]">
            <button
              type="button"
              onClick={() => setTab('goal')}
              className={`min-h-[42px] px-2.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'goal'
                  ? 'bg-white dark:bg-[#1D2D52] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#96A7C6]'
              }`}
            >
              <Target className="w-4 h-4 shrink-0" />
              <span className="truncate">Goal-to-Result</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('multi')}
              className={`min-h-[42px] px-2.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'multi'
                  ? 'bg-white dark:bg-[#1D2D52] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#96A7C6]'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span className="truncate">Multi-Output Pack</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto apex-scroll p-4 space-y-4">
          {tab === 'goal' ? (
            <>
              <form onSubmit={handleBuildGoalPlan} className="space-y-3">
                <label
                  htmlFor="goal-workflow-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
                >
                  What goal do you want to accomplish?
                </label>
                <textarea
                  id="goal-workflow-input"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  rows={2}
                  placeholder="Example: Launch a study plan for my calculus exam in 14 days, or build a product launch checklist..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={goalLoading || goalInput.trim().length < 4}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {goalLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Building Step-by-Step Plan...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate Trackable Workflow</span>
                    </>
                  )}
                </button>
              </form>

              {goalError && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                  {goalError}
                </div>
              )}

              {plans.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {plans.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlanId(p.id)}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                          activePlan?.id === p.id
                            ? 'bg-[#2E7BFF] text-white border-[#2E7BFF]'
                            : 'border-slate-200 dark:border-[#24345A] text-slate-600 dark:text-[#A4B5D1]'
                        }`}
                      >
                        {p.goal.slice(0, 32)}
                        {p.goal.length > 32 ? '…' : ''}
                      </button>
                    ))}
                  </div>

                  {activePlan && (
                    <div className="rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0E172D] p-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold break-words">{activePlan.goal}</h3>
                          <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5">
                            {activePlan.steps.filter((s) => s.completed).length} of{' '}
                            {activePlan.steps.length} steps completed
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deletePlan(activePlan.id)}
                          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 shrink-0"
                          aria-label="Delete workflow plan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-2">
                        {activePlan.steps.map((step, idx) => (
                          <div
                            key={step.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-[#1D2B4C] bg-white dark:bg-[#0B1224] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => toggleStepDone(activePlan.id, step.id)}
                              className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                            >
                              {step.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <span
                                className={`text-xs sm:text-sm leading-snug break-words ${
                                  step.completed
                                    ? 'line-through text-slate-400 dark:text-[#66789A]'
                                    : ''
                                }`}
                              >
                                <strong className="mr-1">{idx + 1}.</strong>
                                {step.title}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onRunPromptInChat(step.actionPrompt);
                                onClose();
                              }}
                              className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF]/12 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#8BB8FF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>Run in Chat</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <form onSubmit={handleGenerateMultiOutputs} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="multi-output-topic"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]"
                  >
                    Enter one topic, brief, or idea
                  </label>
                  <textarea
                    id="multi-output-topic"
                    value={topicInput}
                    onChange={(e) => setTopicInput(e.target.value)}
                    rows={2}
                    placeholder="Example: Renewable battery storage in 2026, or Launching a mobile coffee cart..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[#24345A] bg-white dark:bg-[#0D1529] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]">
                    Select outputs to generate together
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MULTI_OUTPUT_OPTIONS.map((opt) => {
                      const active = selectedOutputs.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleOutputChoice(opt.id)}
                          className={`min-h-[46px] p-2.5 rounded-xl border text-left transition-colors ${
                            active
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 text-slate-950 dark:text-white'
                              : 'border-slate-200 dark:border-[#223257] text-slate-600 dark:text-[#96A7C6]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="text-[11px] opacity-80">{opt.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={multiLoading || topicInput.trim().length < 3 || selectedOutputs.length === 0}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {multiLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating {selectedOutputs.length} Deliverables...</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-4 h-4" />
                      <span>Generate {selectedOutputs.length} Outputs</span>
                    </>
                  )}
                </button>
              </form>

              {multiError && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                  {multiError}
                </div>
              )}

              {Object.keys(multiResults).length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2C4D] bg-slate-50 dark:bg-[#0E172D] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {MULTI_OUTPUT_OPTIONS.filter((opt) => Boolean(multiResults[opt.id])).map(
                        (opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setActiveMultiOutputTab(opt.id)}
                            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                              activeMultiOutputTab === opt.id
                                ? 'bg-[#2E7BFF] text-white'
                                : 'bg-white dark:bg-[#13203E] text-slate-600 dark:text-[#A4B5D1]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={exportMultiOutputsMarkdown}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .md</span>
                    </button>
                  </div>

                  {multiResults[activeMultiOutputTab] && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-white dark:bg-[#0B1224] border border-slate-200 dark:border-[#1E2C4D] p-3.5 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed max-h-[42vh] overflow-y-auto apex-scroll">
                        {multiResults[activeMultiOutputTab]}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(
                              multiResults[activeMultiOutputTab] || ''
                            );
                            onNotify?.('Copied output to clipboard.');
                          }}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-[#2B3E6A] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </button>
                        {activeMultiOutputTab === 'image_prompt' ? (
                          <button
                            type="button"
                            onClick={() => {
                              const promptText = multiResults.image_prompt || topicInput;
                              onClose();
                              onOpenImageStudioWithPrompt(promptText);
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Open in AI Image Studio</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const text = multiResults[activeMultiOutputTab] || '';
                              onRunPromptInChat(
                                `Continue developing and refining this ${activeMultiOutputTab} draft:\n\n${text.slice(0, 1500)}`
                              );
                              onClose();
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Continue in Chat</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
