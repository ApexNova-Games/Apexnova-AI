import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  FileText,
  Kanban,
  Loader2,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { BrainstormCard, ChecklistItem } from '../types/apex';
import { requestProductivityAssist } from '../lib/aiClient';
import {
  createSafeId,
  loadBrainstormCards,
  loadChecklistItems,
  saveBrainstormCards,
  saveChecklistItems,
} from '../lib/storage';

interface ProductivityHubModalProps {
  open: boolean;
  onClose: () => void;
  scopeKey: string;
  onOpenCalmPlanner: () => void;
  plannerTodayCount: number;
}

type ProductivityTab = 'board' | 'checklists' | 'summarize';

const BOARD_COLUMNS: Array<{
  id: BrainstormCard['column'];
  label: string;
  next?: BrainstormCard['column'];
}> = [
  { id: 'ideas', label: 'Ideas', next: 'exploring' },
  { id: 'exploring', label: 'Exploring', next: 'ready' },
  { id: 'ready', label: 'Ready to Build' },
];

export const ProductivityHubModal: React.FC<ProductivityHubModalProps> = ({
  open,
  onClose,
  scopeKey,
  onOpenCalmPlanner,
  plannerTodayCount,
}) => {
  const [tab, setTab] = useState<ProductivityTab>('board');
  const [cards, setCards] = useState<BrainstormCard[]>(() => loadBrainstormCards(scopeKey));
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() => loadChecklistItems(scopeKey));

  // Manual inputs
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardNotes, setNewCardNotes] = useState('');
  const [boardAiTopic, setBoardAiTopic] = useState('');

  const [newCheckText, setNewCheckText] = useState('');
  const [newCheckCat, setNewCheckCat] = useState('General');
  const [checkAiGoal, setCheckAiGoal] = useState('');

  const [summaryInput, setSummaryInput] = useState('');
  const [summaryOutput, setSummaryOutput] = useState('');

  const [loadingAi, setLoadingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    saveBrainstormCards(scopeKey, cards);
  }, [scopeKey, cards]);

  useEffect(() => {
    saveChecklistItems(scopeKey, checklist);
  }, [scopeKey, checklist]);

  if (!open) return null;

  const doneCount = checklist.filter((i) => i.done).length;
  const pct = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : 0;

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardTitle.trim()) return;
    setCards((prev) => [
      {
        id: createSafeId('bs'),
        column: 'ideas',
        title: newCardTitle.trim(),
        notes: newCardNotes.trim(),
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    setNewCardTitle('');
    setNewCardNotes('');
  };

  const handleAiBrainstorm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boardAiTopic.trim() || loadingAi) return;
    setError(null);
    setLoadingAi(true);
    try {
      const res = await requestProductivityAssist({
        kind: 'brainstorm',
        prompt: boardAiTopic.trim(),
      });
      if (res.cards && res.cards.length > 0) {
        const added: BrainstormCard[] = res.cards.map((c) => ({
          id: createSafeId('bs'),
          column: c.column,
          title: c.title,
          notes: c.notes,
          createdAt: Date.now(),
        }));
        setCards((prev) => [...added, ...prev]);
        setBoardAiTopic('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate board ideas.');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAddCheckItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckText.trim()) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: createSafeId('chk'),
        text: newCheckText.trim(),
        done: false,
        category: newCheckCat.trim() || 'General',
        createdAt: Date.now(),
      },
    ]);
    setNewCheckText('');
  };

  const handleAiChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkAiGoal.trim() || loadingAi) return;
    setError(null);
    setLoadingAi(true);
    try {
      const res = await requestProductivityAssist({
        kind: 'checklist',
        prompt: checkAiGoal.trim(),
      });
      if (res.checklist && res.checklist.length > 0) {
        const added: ChecklistItem[] = res.checklist.map((item) => ({
          id: createSafeId('chk'),
          text: item.text,
          done: false,
          category: item.category,
          createdAt: Date.now(),
        }));
        setChecklist((prev) => [...prev, ...added]);
        setCheckAiGoal('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate checklist.');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAiSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summaryInput.trim() || loadingAi) return;
    setError(null);
    setLoadingAi(true);
    try {
      const res = await requestProductivityAssist({
        kind: 'summary',
        prompt: summaryInput.trim(),
      });
      setSummaryOutput(res.summary || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not summarize notes.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Productivity"
    >
      <div className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[#16213D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Kanban className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">
                ApexNova Productivity &amp; Planning
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Brainstorming boards · Action checklists · Notes summarizer · Integrated Calm Planner
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCalmPlanner();
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-emerald-500 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-500" />
              <span>Calm Planner{plannerTodayCount > 0 ? ` (${plannerTodayCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A]"
              aria-label="Close ApexNova Productivity"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="shrink-0 px-5 py-2.5 border-b border-slate-200 dark:border-[#16213D] bg-slate-50/70 dark:bg-[#070C18] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'board' as const, label: `Brainstorming Board (${cards.length})`, icon: Kanban },
            {
              id: 'checklists' as const,
              label: `Checklists (${doneCount}/${checklist.length})`,
              icon: CheckSquare,
            },
            { id: 'summarize' as const, label: 'Instant Notes Summarizer', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#9AA9C6] hover:bg-slate-200/70 dark:hover:bg-[#141F3A]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {/* BRAINSTORMING BOARD */}
          {tab === 'board' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <form
                  onSubmit={(e) => void handleAiBrainstorm(e)}
                  className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/6 p-3.5 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={boardAiTopic}
                    onChange={(e) => setBoardAiTopic(e.target.value)}
                    placeholder="AI Brainstorm: e.g., Launch plan for my indie game..."
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={loadingAi || !boardAiTopic.trim()}
                    className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {loadingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Generate Cards</span>
                  </button>
                </form>

                <form
                  onSubmit={handleAddCard}
                  className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-3.5 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={newCardTitle}
                    onChange={(e) => setNewCardTitle(e.target.value)}
                    placeholder="Add idea card manually..."
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <button
                    type="submit"
                    disabled={!newCardTitle.trim()}
                    className="h-10 px-4 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Card</span>
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {BOARD_COLUMNS.map((col) => {
                  const colCards = cards.filter((c) => c.column === col.id);
                  return (
                    <div
                      key={col.id}
                      className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/60 dark:bg-[#0B1224] p-3.5 space-y-2.5 min-h-[240px]"
                    >
                      <div className="flex items-center justify-between px-1">
                        <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#9EB0D0]">
                          {col.label}
                        </span>
                        <span className="text-xs font-mono text-slate-400 dark:text-[#6B7D9E]">
                          {colCards.length}
                        </span>
                      </div>

                      {colCards.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#223152] p-5 text-center text-xs text-slate-400 dark:text-[#66789A]">
                          No cards in {col.label.toLowerCase()} yet.
                        </div>
                      ) : (
                        colCards.map((card) => (
                          <div
                            key={card.id}
                            className="rounded-xl border border-slate-200 dark:border-[#1D2B4B] bg-white dark:bg-[#101933] p-3 space-y-2"
                          >
                            <div className="text-sm font-semibold">{card.title}</div>
                            {card.notes && (
                              <p className="text-xs text-slate-500 dark:text-[#94A3C2] leading-relaxed">
                                {card.notes}
                              </p>
                            )}
                            <div className="flex items-center justify-between pt-1">
                              {col.next ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCards((prev) =>
                                      prev.map((c) =>
                                        c.id === card.id ? { ...c, column: col.next! } : c
                                      )
                                    )
                                  }
                                  className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline inline-flex items-center gap-1"
                                >
                                  <span>Move to {col.next === 'exploring' ? 'Exploring' : 'Ready'}</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              ) : (
                                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  Ready to execute
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setCards((prev) => prev.filter((c) => c.id !== card.id))}
                                className="p-1 text-slate-400 hover:text-red-500"
                                aria-label="Delete card"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* CHECKLISTS */}
          {tab === 'checklists' && (
            <div className="space-y-5 max-w-3xl mx-auto">
              <div className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Checklist Progress</span>
                  <span className="tabular-nums text-[#2E7BFF]">
                    {doneCount} / {checklist.length} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-[#192544] overflow-hidden">
                  <div
                    className="h-full bg-[#2E7BFF] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <form
                onSubmit={(e) => void handleAiChecklist(e)}
                className="rounded-xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/6 p-3.5 flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={checkAiGoal}
                  onChange={(e) => setCheckAiGoal(e.target.value)}
                  placeholder="AI Checklist Generator: e.g., Prepare for my Computer Science final exam..."
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-xs sm:text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={loadingAi || !checkAiGoal.trim()}
                  className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {loadingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Generate Steps</span>
                </button>
              </form>

              <form onSubmit={handleAddCheckItem} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCheckText}
                  onChange={(e) => setNewCheckText(e.target.value)}
                  placeholder="Add a checklist item..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <input
                  type="text"
                  value={newCheckCat}
                  onChange={(e) => setNewCheckCat(e.target.value)}
                  placeholder="Tag"
                  className="sm:w-32 h-10 px-3 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={!newCheckText.trim()}
                  className="h-10 px-4 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </form>

              <div className="space-y-2">
                {checklist.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 dark:text-[#7E90B0] py-8">
                    No checklist items yet. Type a goal above to generate an actionable checklist automatically.
                  </p>
                ) : (
                  checklist.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setChecklist((prev) =>
                            prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                          )
                        }
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        {item.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span
                          className={`text-sm ${
                            item.done
                              ? 'line-through text-slate-400 dark:text-[#66789A]'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {item.text}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-[#6E80A3] shrink-0">
                          · {item.category}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setChecklist((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-500"
                        aria-label="Delete item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* INSTANT NOTES SUMMARIZER */}
          {tab === 'summarize' && (
            <div className="max-w-3xl mx-auto space-y-4">
              <form onSubmit={(e) => void handleAiSummary(e)} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-[#9AA9C6]">
                  Paste meeting notes, lecture text, or project drafts for an instant TL;DR + action items
                </label>
                <textarea
                  rows={6}
                  value={summaryInput}
                  onChange={(e) => setSummaryInput(e.target.value)}
                  placeholder="Paste rough notes, transcripts, or long messages here..."
                  className="w-full rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] p-3.5 text-sm focus:outline-none focus:border-[#2E7BFF]"
                />
                <button
                  type="submit"
                  disabled={loadingAi || summaryInput.trim().length < 8}
                  className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                >
                  {loadingAi ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>Generate Structured Summary</span>
                </button>
              </form>

              {summaryOutput && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50 dark:bg-[#0D152B] p-4 sm:p-5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-[#E2EAF7]">
                  {summaryOutput}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
