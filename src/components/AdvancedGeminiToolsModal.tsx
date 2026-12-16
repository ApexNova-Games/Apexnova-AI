import React, { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { wsUrl as resolveWsUrl } from '../lib/apiBase';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Database,
  Download,
  Gamepad2,
  Globe,
  Loader2,
  Scale,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  createGenieWorldToken,
  embedTexts,
  generateNanoBanana3Visual,
  getDeepResearchStatus,
  runDecisionScoring,
  startDeepResearch,
} from '../lib/aiClient';
import type { SavedAnswer } from '../types/apex';

interface AdvancedGeminiToolsModalProps {
  open: boolean;
  initialTab?: 'nano_banana' | 'genie4' | 'deep_research' | 'decisions' | 'embeddings';
  onClose: () => void;
  savedAnswers: SavedAnswer[];
  onSendReportToChat: (text: string) => void;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export const AdvancedGeminiToolsModal: React.FC<AdvancedGeminiToolsModalProps> = ({
  open,
  initialTab = 'nano_banana',
  onClose,
  savedAnswers,
  onSendReportToChat,
}) => {
  const [tab, setTab] = useState<'nano_banana' | 'genie4' | 'deep_research' | 'decisions' | 'embeddings'>(initialTab);

  // Nano Banana 3 state
  const [nbPrompt, setNbPrompt] = useState('');
  const [nbMode, setNbMode] = useState<'svg_layering' | 'transparent_png' | 'upscale'>('svg_layering');
  const [nbLoading, setNbLoading] = useState(false);
  const [nbError, setNbError] = useState<string | null>(null);
  const [nbSvg, setNbSvg] = useState<string | null>(null);
  const [nbImageUrl, setNbImageUrl] = useState<string | null>(null);

  // Decisions API state
  const [decInput, setDecInput] = useState('');
  const [decQuestion, setDecQuestion] = useState('Is this ready for production release?');
  const [decLoading, setDecLoading] = useState(false);
  const [decError, setDecError] = useState<string | null>(null);
  const [decResult, setDecResult] = useState<Record<string, unknown> | null>(null);

  // Embeddings state
  const [embQuery, setEmbQuery] = useState('');
  const [embLoading, setEmbLoading] = useState(false);
  const [embError, setEmbError] = useState<string | null>(null);
  const [embMatches, setEmbMatches] = useState<Array<{ title: string; content: string; score: number }>>([]);

  // Deep Research state
  const [drQuery, setDrQuery] = useState('');
  const [drLoading, setDrLoading] = useState(false);
  const [drStatus, setDrStatus] = useState<string>('');
  const [drReport, setDrReport] = useState<string>('');
  const [drSteps, setDrSteps] = useState<Array<{ type: string; detail: string }>>([]);
  const [drError, setDrError] = useState<string | null>(null);
  const drPollRef = useRef<number | null>(null);

  // Genie 4 Live World state
  const [geniePrompt, setGeniePrompt] = useState('A glowing bioluminescent crystal canyon at night, first-person exploration');
  const [genieStatus, setGenieStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [genieError, setGenieError] = useState<string | null>(null);
  const genieVideoRef = useRef<HTMLVideoElement | null>(null);
  const genieSessionRef = useRef<{ close?: () => void; complete?: () => Promise<void>; send?: (payload: unknown) => Promise<void> } | null>(null);

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    return () => {
      if (drPollRef.current) window.clearInterval(drPollRef.current);
      if (genieSessionRef.current) {
        try {
          void genieSessionRef.current.complete?.();
          genieSessionRef.current.close?.();
        } catch {
          // ignore
        }
        genieSessionRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const stopGenieWorld = async () => {
    const sess = genieSessionRef.current;
    genieSessionRef.current = null;
    if (sess) {
      try {
        await sess.complete?.();
      } catch {
        // ignore
      }
      try {
        sess.close?.();
      } catch {
        // ignore
      }
    }
    if (genieVideoRef.current) {
      genieVideoRef.current.srcObject = null;
    }
    setGenieStatus('idle');
  };

  const handleLaunchGenie = async () => {
    if (!geniePrompt.trim()) return;
    await stopGenieWorld();
    setGenieStatus('connecting');
    setGenieError(null);
    try {
      const tokenData = await createGenieWorldToken();
      const ws = new WebSocket(resolveWsUrl('/ws/genie4'));
      genieSessionRef.current = {
        send: async (payload: unknown) => {
          if (ws.readyState === WebSocket.OPEN) {
            const actionText =
              (payload as { realtimeInput?: { text?: string } })?.realtimeInput?.text || '';
            if (actionText) {
              ws.send(JSON.stringify({ type: 'control', action: actionText }));
            }
          }
        },
        complete: async () => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'stop' }));
          }
        },
        close: () => ws.close(),
      };
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            prompt: geniePrompt.trim(),
            interactionId: tokenData.interactionId,
          })
        );
      };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data)) as { type?: string; message?: string };
          if (data.type === 'live') {
            setGenieStatus('live');
          } else if (data.type === 'error') {
            setGenieError(data.message || 'Genie 4 WebRTC stream interrupted.');
            setGenieStatus('error');
          }
        } catch {
          // ignore non-json message
        }
      };
      ws.onerror = () => {
        setGenieError('Unable to reach Genie 4 server session.');
        setGenieStatus('error');
      };
    } catch (err) {
      setGenieError(err instanceof Error ? err.message : 'Unable to connect to Genie 4.');
      setGenieStatus('error');
    }
  };

  const sendGenieControl = async (action: string) => {
    const sess = genieSessionRef.current;
    if (!sess?.send) return;
    try {
      await sess.send({
        realtimeInput: { text: action },
      });
    } catch {
      // ignore control error
    }
  };

  const handleRunNanoBanana = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nbPrompt.trim()) return;
    setNbLoading(true);
    setNbError(null);
    setNbSvg(null);
    setNbImageUrl(null);
    try {
      const res = await generateNanoBanana3Visual({
        prompt: nbPrompt.trim(),
        mode: nbMode,
        aspectRatio: '16:9',
      });
      if (res.svgMarkup) {
        const cleanSvg = DOMPurify.sanitize(res.svgMarkup, {
          USE_PROFILES: { svg: true, svgFilters: true },
        });
        setNbSvg(cleanSvg);
      }
      if (res.imageDataUrl) {
        setNbImageUrl(res.imageDataUrl);
      }
    } catch (err) {
      setNbError(err instanceof Error ? err.message : 'Nano Banana 3 failed.');
    } finally {
      setNbLoading(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!nbSvg) return;
    const blob = new Blob([nbSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apexnova-nano-banana-3.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunDecisions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decInput.trim() || !decQuestion.trim()) return;
    setDecLoading(true);
    setDecError(null);
    setDecResult(null);
    try {
      const res = await runDecisionScoring({
        input: decInput.trim(),
        questions: {
          primary_decision: {
            question: decQuestion.trim(),
            answerType: 'yes_no',
          },
          quality_score: {
            question: 'Rate overall clarity and completeness from 1 to 5.',
            answerType: 'rubric',
            choices: ['1', '2', '3', '4', '5'],
          },
        },
      });
      setDecResult(res.answers || {});
    } catch (err) {
      setDecError(err instanceof Error ? err.message : 'Decisions evaluation failed.');
    } finally {
      setDecLoading(false);
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!embQuery.trim()) return;
    const pool = savedAnswers.slice(0, 18);
    if (pool.length === 0) {
      setEmbError('Save at least one AI answer in chat first to run semantic embedding search.');
      return;
    }
    setEmbLoading(true);
    setEmbError(null);
    try {
      const texts = [embQuery.trim(), ...pool.map((a) => `${a.title}\n${a.content.slice(0, 800)}`)];
      const res = await embedTexts(texts);
      const qVec = res.embeddings[0] || [];
      const ranked = pool
        .map((a, idx) => ({
          title: a.title || 'Saved Answer',
          content: a.content,
          score: cosineSimilarity(qVec, res.embeddings[idx + 1] || []),
        }))
        .sort((a, b) => b.score - a.score);
      setEmbMatches(ranked);
    } catch (err) {
      setEmbError(err instanceof Error ? err.message : 'Semantic embedding failed.');
    } finally {
      setEmbLoading(false);
    }
  };

  const handleStartDeepResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drQuery.trim()) return;
    if (drPollRef.current) window.clearInterval(drPollRef.current);
    setDrLoading(true);
    setDrError(null);
    setDrReport('');
    setDrSteps([]);
    setDrStatus('starting');
    try {
      const init = await startDeepResearch(drQuery.trim());
      setDrStatus(init.status || 'in_progress');
      const id = init.interactionId;
      drPollRef.current = window.setInterval(async () => {
        try {
          const poll = await getDeepResearchStatus(id);
          setDrStatus(poll.status);
          if (poll.stepsSummary?.length) setDrSteps(poll.stepsSummary);
          if (poll.outputText) setDrReport(poll.outputText);
          if (poll.status === 'completed' || poll.status === 'failed' || poll.status === 'cancelled') {
            if (drPollRef.current) window.clearInterval(drPollRef.current);
            setDrLoading(false);
            if (poll.error) setDrError(poll.error);
          }
        } catch (err) {
          if (drPollRef.current) window.clearInterval(drPollRef.current);
          setDrLoading(false);
          setDrError(err instanceof Error ? err.message : 'Polling failed.');
        }
      }, 4000);
    } catch (err) {
      setDrLoading(false);
      setDrError(err instanceof Error ? err.message : 'Unable to start Deep Research.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Advanced Gemini 3 and 4 AI Tools"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F20] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#16213B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-violet-600 flex items-center justify-center text-white">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                ApexNova Next-Gen AI Lab
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                Nano Banana 3 Vectors • Genie 4 Live Worlds • Deep Research Agent • Decisions &amp; Embeddings 2
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopGenieWorld();
              onClose();
            }}
            aria-label="Close AI Lab"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-[#16213B] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-slate-50/70 dark:bg-[#0B1225]">
          {[
            { id: 'nano_banana', label: 'Nano Banana 3 SVG', icon: Wand2 },
            { id: 'genie4', label: 'Genie 4 3D World', icon: Gamepad2 },
            { id: 'deep_research', label: 'Deep Research Agent', icon: Compass },
            { id: 'decisions', label: 'Decisions Ranker', icon: Scale },
            { id: 'embeddings', label: 'Semantic Search', icon: Database },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  tab === t.id
                    ? 'bg-[#2E7BFF] text-white'
                    : 'bg-white dark:bg-[#101A34] border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9BB0D4] hover:border-[#2E7BFF]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto apex-scroll p-5 space-y-4">
          {tab === 'nano_banana' && (
            <div className="space-y-4">
              <form onSubmit={handleRunNanoBanana} className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'svg_layering', label: 'Layered Vector SVG' },
                    { id: 'transparent_png', label: 'Transparent Cutout PNG' },
                    { id: 'upscale', label: 'Crisp High-Res Render' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setNbMode(m.id as typeof nbMode)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        nbMode === m.id
                          ? 'bg-[#2E7BFF]/15 border-[#2E7BFF] text-[#1D64E8] dark:text-[#8BB8FF]'
                          : 'border-slate-200 dark:border-[#213154] text-slate-600 dark:text-[#9BB0D4]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nbPrompt}
                    onChange={(e) => setNbPrompt(e.target.value)}
                    placeholder="Describe your logo, layered vector artwork, or product cutout..."
                    className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={nbLoading || !nbPrompt.trim()}
                    className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {nbLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                    <span>Generate</span>
                  </button>
                </div>
              </form>
              {nbError && <p className="text-xs text-rose-500 font-medium">{nbError}</p>}
              {nbSvg && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D162C] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-500">Sanitized Layered SVG Output</span>
                    <button
                      type="button"
                      onClick={handleDownloadSvg}
                      className="px-3 py-1.5 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download SVG</span>
                    </button>
                  </div>
                  <div
                    className="w-full max-h-[360px] overflow-auto rounded-xl bg-white dark:bg-[#060913] p-4 flex items-center justify-center [&>svg]:max-h-[300px] [&>svg]:w-auto"
                    dangerouslySetInnerHTML={{ __html: nbSvg }}
                  />
                </div>
              )}
              {nbImageUrl && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] p-4 bg-slate-50 dark:bg-[#0D162C] space-y-2">
                  <img src={nbImageUrl} alt="Nano Banana 3 artwork" className="max-h-[360px] rounded-xl mx-auto" />
                </div>
              )}
            </div>
          )}

          {tab === 'genie4' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={geniePrompt}
                  onChange={(e) => setGeniePrompt(e.target.value)}
                  placeholder="Describe an interactive 3D world to explore in real time..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                />
                {genieStatus === 'live' ? (
                  <button
                    type="button"
                    onClick={() => void stopGenieWorld()}
                    className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    End World Session
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleLaunchGenie()}
                    disabled={genieStatus === 'connecting'}
                    className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {genieStatus === 'connecting' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Gamepad2 className="w-3.5 h-3.5" />}
                    <span>Launch Genie 4 World</span>
                  </button>
                )}
              </div>
              {genieError && <p className="text-xs text-rose-500 font-medium">{genieError}</p>}
              {/* No backdrop-blur on live video stream container */}
              <div className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-[#050812] flex items-center justify-center">
                <video
                  ref={genieVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {genieStatus !== 'live' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#050812]">
                    <Gamepad2 className="w-10 h-10 text-[#2E7BFF] mb-2" />
                    <p className="text-xs font-semibold text-white">
                      {genieStatus === 'connecting'
                        ? 'Provisioning ephemeral Genie 4 WebRTC world stream...'
                        : 'Enter a world prompt above to explore an interactive Genie 4 stream.'}
                    </p>
                  </div>
                )}
              </div>
              {genieStatus === 'live' && (
                <div className="flex items-center justify-center gap-2">
                  <button type="button" onClick={() => void sendGenieControl('move left')} className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#14203B] text-slate-700 dark:text-white"><ArrowLeft className="w-4 h-4" /></button>
                  <button type="button" onClick={() => void sendGenieControl('move forward')} className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#14203B] text-slate-700 dark:text-white"><ArrowUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => void sendGenieControl('move backward')} className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#14203B] text-slate-700 dark:text-white"><ArrowDown className="w-4 h-4" /></button>
                  <button type="button" onClick={() => void sendGenieControl('move right')} className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#14203B] text-slate-700 dark:text-white"><ArrowRight className="w-4 h-4" /></button>
                </div>
              )}
            </div>
          )}

          {tab === 'deep_research' && (
            <div className="space-y-4">
              <form onSubmit={handleStartDeepResearch} className="flex gap-2">
                <input
                  type="text"
                  value={drQuery}
                  onChange={(e) => setDrQuery(e.target.value)}
                  placeholder="Ask Deep Research Agent to investigate any complex topic with live sources..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={drLoading || !drQuery.trim()}
                  className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {drLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                  <span>Run Agent</span>
                </button>
              </form>
              {drStatus && (
                <div className="text-xs font-semibold text-[#2E7BFF]">
                  Agent Status: {drStatus}
                </div>
              )}
              {drError && <p className="text-xs text-rose-500 font-medium">{drError}</p>}
              {drSteps.length > 0 && (
                <div className="space-y-1.5">
                  {drSteps.slice(-6).map((s, idx) => (
                    <div key={idx} className="text-[11px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#101A34] text-slate-700 dark:text-[#CBD5E1]">
                      <span className="font-bold uppercase text-[#2E7BFF] mr-2">{s.type}</span>
                      <span>{s.detail}</span>
                    </div>
                  ))}
                </div>
              )}
              {drReport && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D162C] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-500 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Research Synthesis
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSendReportToChat(drReport);
                        onClose();
                      }}
                      className="px-3 py-1 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                    >
                      Insert into Chat
                    </button>
                  </div>
                  <div className="text-xs text-slate-800 dark:text-[#E2EAF7] whitespace-pre-wrap leading-relaxed max-h-[340px] overflow-y-auto apex-scroll">
                    {drReport}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'decisions' && (
            <form onSubmit={handleRunDecisions} className="space-y-3">
              <textarea
                rows={4}
                value={decInput}
                onChange={(e) => setDecInput(e.target.value)}
                placeholder="Paste a draft spec, product decision, customer email, or text to evaluate with calibrated gemini-decision-1 scoring..."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={decQuestion}
                  onChange={(e) => setDecQuestion(e.target.value)}
                  placeholder="Yes/No evaluation question..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={decLoading || !decInput.trim()}
                  className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {decLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scale className="w-3.5 h-3.5" />}
                  <span>Evaluate</span>
                </button>
              </div>
              {decError && <p className="text-xs text-rose-500 font-medium">{decError}</p>}
              {decResult && (
                <pre className="p-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D162C] text-xs text-slate-800 dark:text-[#E2EAF7] overflow-auto">
                  {JSON.stringify(decResult, null, 2)}
                </pre>
              )}
            </form>
          )}

          {tab === 'embeddings' && (
            <div className="space-y-4">
              <form onSubmit={handleSemanticSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={embQuery}
                    onChange={(e) => setEmbQuery(e.target.value)}
                    placeholder="Semantically search your saved answers by meaning (gemini-embedding-2)..."
                    className="w-full h-10 pl-8.5 pr-3.5 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={embLoading || !embQuery.trim()}
                  className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {embLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                  <span>Rank</span>
                </button>
              </form>
              {embError && <p className="text-xs text-rose-500 font-medium">{embError}</p>}
              <div className="space-y-2">
                {embMatches.map((m, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D162C] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{m.title}</span>
                      <span className="text-[11px] font-semibold text-emerald-500">
                        {(m.score * 100).toFixed(1)}% match
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-[#9BB0D4] line-clamp-3">
                      {m.content}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
