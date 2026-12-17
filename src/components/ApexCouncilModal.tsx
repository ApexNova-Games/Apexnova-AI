import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Loader2,
  Scale,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  streamApexCouncil,
  type ApexCouncilAdvisorResult,
  type ApexCouncilSynthesis,
} from '../lib/aiClient';

interface ApexCouncilModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrompt?: string;
  preferredLanguage?: string;
  onContinueInChat: (markdownReport: string, topic: string) => void;
  onNotify?: (msg: string) => void;
}

interface CouncilPreset {
  id: string;
  label: string;
  advisors: Array<{ id: 'architect' | 'skeptic' | 'visionary'; name: string; role: string }>;
  sample: string;
}

const COUNCIL_PRESETS: CouncilPreset[] = [
  {
    id: 'decision',
    label: 'Decision Room',
    advisors: [
      { id: 'architect', name: 'The Architect', role: 'Strategy & Execution' },
      { id: 'skeptic', name: 'The Skeptic', role: 'Risk & Blind-Spot Hunter' },
      { id: 'visionary', name: 'The Visionary', role: '10x Breakthrough Thinker' },
    ],
    sample: 'Should I launch a solo AI app first or build an audience on YouTube before launching?',
  },
  {
    id: 'startup',
    label: 'Startup Board',
    advisors: [
      { id: 'architect', name: 'Product CEO', role: 'Growth & PMF' },
      { id: 'skeptic', name: 'Lead Investor', role: 'Unit Economics & Moat' },
      { id: 'visionary', name: 'Viral Marketer', role: 'Distribution & Hype' },
    ],
    sample: 'How can a new AI app stand out and reach 10,000 daily active users with a $0 ad budget?',
  },
  {
    id: 'code',
    label: 'Tech Architecture',
    advisors: [
      { id: 'architect', name: 'Staff Engineer', role: 'Scalability & Clean Code' },
      { id: 'skeptic', name: 'Security Auditor', role: 'Threat & Failure Analysis' },
      { id: 'visionary', name: 'Speed Hacker', role: 'Ship Fast & UX Delight' },
    ],
    sample: 'What is the cleanest architecture to make a web app feel instant on mid-range Android phones?',
  },
  {
    id: 'career',
    label: 'Career & Study',
    advisors: [
      { id: 'architect', name: 'Master Coach', role: '90-Day Roadmap' },
      { id: 'skeptic', name: 'Hiring Manager', role: 'Real-World Bar & Gaps' },
      { id: 'visionary', name: 'Polymath Mentor', role: 'Unfair Advantage Skills' },
    ],
    sample: 'What skills should a student master right now to stay unstoppable in the AI era?',
  },
];

export const ApexCouncilModal: React.FC<ApexCouncilModalProps> = ({
  isOpen,
  onClose,
  initialPrompt = '',
  preferredLanguage = 'auto',
  onContinueInChat,
  onNotify,
}) => {
  const [presetId, setPresetId] = useState<string>('decision');
  const [prompt, setPrompt] = useState<string>(initialPrompt);
  const [advisors, setAdvisors] = useState(COUNCIL_PRESETS[0].advisors);
  const [running, setRunning] = useState<boolean>(false);
  const [activeIds, setActiveIds] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<Record<string, ApexCouncilAdvisorResult>>({});
  const [synthesizing, setSynthesizing] = useState<boolean>(false);
  const [synthesis, setSynthesis] = useState<ApexCouncilSynthesis | null>(null);
  const [totalMs, setTotalMs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen && initialPrompt.trim()) {
      setPrompt(initialPrompt.trim());
    }
    if (!isOpen) {
      abortRef.current?.abort();
      setRunning(false);
    }
  }, [isOpen, initialPrompt]);

  if (!isOpen) return null;

  const selectPreset = (preset: CouncilPreset) => {
    setPresetId(preset.id);
    setAdvisors(preset.advisors);
    if (!prompt.trim()) setPrompt(preset.sample);
  };

  const runCouncil = async (overridePrompt?: string) => {
    const query = (overridePrompt ?? prompt).trim();
    if (query.length < 3) {
      setErrorMsg('Enter a question, dilemma, or idea for the 3 minds to debate.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setErrorMsg(null);
    setResults({});
    setSynthesis(null);
    setSynthesizing(false);
    setTotalMs(null);
    setActiveIds({ architect: true, skeptic: true, visionary: true });

    const presetLabel = COUNCIL_PRESETS.find((p) => p.id === presetId)?.label || 'Decision Room';

    await streamApexCouncil({
      prompt: query,
      preset: presetLabel,
      advisors,
      preferredLanguage,
      signal: controller.signal,
      onAdvisorStart: ({ advisorId }) => {
        setActiveIds((prev) => ({ ...prev, [advisorId]: true }));
      },
      onAdvisorDone: (output) => {
        setResults((prev) => ({ ...prev, [output.id]: output }));
        setActiveIds((prev) => ({ ...prev, [output.id]: false }));
      },
      onSynthesisStart: () => setSynthesizing(true),
      onSynthesisDone: (synth) => {
        setSynthesizing(false);
        setSynthesis(synth);
      },
      onDone: (ms) => {
        setTotalMs(ms);
        setRunning(false);
      },
      onError: (msg) => {
        setErrorMsg(msg);
        setRunning(false);
        setSynthesizing(false);
      },
    });
  };

  const buildMarkdownReport = (): string => {
    const lines: string[] = [
      `## APEX COUNCIL Verdict — ${prompt.trim()}`,
      '',
    ];
    for (const spec of advisors) {
      const r = results[spec.id];
      if (!r) continue;
      lines.push(`### ${r.name} (${r.role}) · ${r.confidence}% confidence`);
      lines.push(`**${r.headline}**`);
      lines.push(r.verdict);
      for (const pt of r.keyPoints) lines.push(`- ${pt}`);
      lines.push('');
    }
    if (synthesis) {
      lines.push(`### The Chair's Master Verdict (${synthesis.consensusScore}% Consensus)`);
      lines.push(synthesis.masterVerdict);
      if (synthesis.agreements.length) {
        lines.push('', '**Where the Council Agrees:**');
        synthesis.agreements.forEach((a) => lines.push(`- ${a}`));
      }
      if (synthesis.clashes.length) {
        lines.push('', '**Key Clashes:**');
        synthesis.clashes.forEach((c) => lines.push(`- ${c}`));
      }
      if (synthesis.actionPlan.length) {
        lines.push('', '**Action Plan:**');
        synthesis.actionPlan.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
      }
    }
    return lines.join('\n');
  };

  const handleCopyVerdict = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownReport());
      setCopied(true);
      onNotify?.('Apex Council verdict copied to clipboard');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('Could not access clipboard.');
    }
  };

  const handleChallengeMind = (advisor: ApexCouncilAdvisorResult) => {
    const followUp = `Challenge ${advisor.name}'s claim ("${advisor.headline}") on: ${prompt.trim()}. Push harder on whether they missed a better option.`;
    setPrompt(followUp);
    void runCouncil(followUp);
  };

  const cardAccent: Record<'architect' | 'skeptic' | 'visionary', { border: string; badge: string; icon: React.ReactNode }> = {
    architect: {
      border: 'border-apex-blue/35',
      badge: 'bg-apex-blue/15 text-apex-blue',
      icon: <Scale className="h-4 w-4 text-apex-blue" />,
    },
    skeptic: {
      border: 'border-amber-400/35',
      badge: 'bg-amber-500/15 text-amber-300',
      icon: <ShieldAlert className="h-4 w-4 text-amber-400" />,
    },
    visionary: {
      border: 'border-violet-400/35',
      badge: 'bg-violet-500/15 text-violet-300',
      icon: <Flame className="h-4 w-4 text-violet-400" />,
    },
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="APEX COUNCIL Live Multi-Mind Debate"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] sm:max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-bg-secondary shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-apex-blue via-indigo-500 to-violet-500 text-white shadow-lg">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-text-primary">APEX COUNCIL</h2>
                <span className="rounded-md bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  Signature Exclusive
                </span>
              </div>
              <p className="text-xs text-text-muted">
                3 rival AI minds debate your question live in parallel, then forge one battle-tested verdict.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Apex Council"
            className="rounded-xl p-2 text-text-muted transition hover:bg-bg-elevated hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Preset selector */}
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {COUNCIL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  presetId === preset.id
                    ? 'bg-apex-blue text-white shadow-sm'
                    : 'border border-border-subtle bg-bg-primary/60 text-text-secondary hover:bg-bg-elevated'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Prompt Bar */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void runCouncil();
                }
              }}
              placeholder="Ask a hard decision, business idea, code trade-off, or strategy question…"
              className="flex-1 resize-none rounded-xl border border-border-subtle bg-bg-primary px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-blue/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={running}
              onClick={() => void runCouncil()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-apex-blue to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60 sm:w-44"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Debating…</span>
                </>
              ) : (
                <>
                  <Swords className="h-4 w-4" />
                  <span>Summon Council</span>
                </>
              )}
            </button>
          </div>

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* 3 Live Advisor Cards */}
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {advisors.map((spec) => {
              const res = results[spec.id];
              const loading = Boolean(activeIds[spec.id]);
              const style = cardAccent[spec.id];
              return (
                <div
                  key={spec.id}
                  className={`flex flex-col justify-between rounded-2xl border ${style.border} bg-bg-primary/70 p-4 transition`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-bg-elevated">
                          {style.icon}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-text-primary">{spec.name}</p>
                          <p className="text-[11px] text-text-muted">{spec.role}</p>
                        </div>
                      </div>
                      {res && (
                        <span className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${style.badge}`}>
                          {res.confidence}%
                        </span>
                      )}
                    </div>

                    {loading && !res && (
                      <div className="mt-4 flex items-center gap-2 text-xs text-text-muted">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-apex-blue" />
                        <span>Forming independent verdict…</span>
                      </div>
                    )}

                    {res && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs font-bold text-text-primary">{res.headline}</p>
                        <p className="text-xs leading-relaxed text-text-secondary">{res.verdict}</p>
                        {res.keyPoints.length > 0 && (
                          <ul className="space-y-1 pt-1">
                            {res.keyPoints.map((pt, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 text-[11px] text-text-secondary">
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-apex-blue/80" />
                                <span>{pt}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  {res && (
                    <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5 text-[11px] text-text-muted">
                      <span>{(res.durationMs / 1000).toFixed(2)}s</span>
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => handleChallengeMind(res)}
                        className="font-semibold text-apex-blue hover:underline disabled:opacity-40"
                      >
                        Challenge {res.name.split(' ')[1] || res.name} →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Synthesis / Master Verdict Panel */}
          {(synthesizing || synthesis) && (
            <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/8 via-bg-primary/90 to-apex-blue/8 p-4 sm:p-5">
              {synthesizing && !synthesis ? (
                <div className="flex items-center gap-2.5 text-sm font-medium text-text-primary">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  <span>The Chair is weighing all 3 perspectives & computing Consensus Score…</span>
                </div>
              ) : synthesis ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-400" />
                      <h3 className="text-sm font-bold text-text-primary">
                        The Chair’s Master Verdict
                      </h3>
                      {totalMs !== null && (
                        <span className="rounded-md bg-bg-elevated px-2 py-0.5 text-[11px] text-text-muted">
                          Total {(totalMs / 1000).toFixed(2)}s
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-text-muted">Consensus</span>
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-bg-elevated">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-apex-blue"
                          style={{ width: `${synthesis.consensusScore}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-emerald-400">
                        {synthesis.consensusScore}%
                      </span>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-text-primary">
                    {synthesis.masterVerdict}
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-400/20 bg-bg-secondary/70 p-3">
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                        Shared Agreements
                      </p>
                      <ul className="space-y-1 text-xs text-text-secondary">
                        {synthesis.agreements.map((a, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{a}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-400/20 bg-bg-secondary/70 p-3">
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        Key Clashes & Trade-offs
                      </p>
                      <ul className="space-y-1 text-xs text-text-secondary">
                        {synthesis.clashes.map((c, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Swords className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {synthesis.actionPlan.length > 0 && (
                    <div className="rounded-xl border border-border-subtle bg-bg-secondary/80 p-3.5">
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-apex-blue">
                        Recommended Action Plan
                      </p>
                      <ol className="space-y-1.5 text-xs text-text-primary">
                        {synthesis.actionPlan.map((step, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-apex-blue/20 text-[10px] font-bold text-apex-blue">
                              {i + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopyVerdict()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-bg-primary"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copied Verdict' : 'Copy Full Verdict'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onContinueInChat(buildMarkdownReport(), prompt.trim());
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-apex-blue px-4 py-2 text-xs font-semibold text-white hover:bg-apex-blue/90"
                    >
                      <span>Continue in Chat</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
