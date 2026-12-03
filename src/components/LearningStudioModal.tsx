import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { requestCheckLearningAnswer, requestInteractiveLesson } from '../lib/aiClient';
import type {
  LearningCheckResult,
  LearningLesson,
  LearningLevel,
} from '../types/apex';

interface LearningStudioModalProps {
  open: boolean;
  initialTopic?: string;
  preferredLanguage?: string;
  onClose: () => void;
  onContinueInChat: (prompt: string) => void;
}

const STARTER_TOPICS = [
  'How neural networks learn',
  'Quantum superposition & entanglement',
  'Big-O time complexity in programming',
  'Compound interest & inflation',
  'How HTTPS encryption protects data',
  'Photosynthesis & cellular energy',
];

const LEVELS: Array<{ id: LearningLevel; label: string; desc: string }> = [
  { id: 'beginner', label: 'Beginner', desc: 'Zero jargon, plain analogies' },
  { id: 'intermediate', label: 'Intermediate', desc: 'Core mechanisms & application' },
  { id: 'advanced', label: 'Advanced', desc: 'Formal rigor & edge cases' },
];

export const LearningStudioModal: React.FC<LearningStudioModalProps> = ({
  open,
  initialTopic = '',
  preferredLanguage,
  onClose,
  onContinueInChat,
}) => {
  const [topic, setTopic] = useState(initialTopic);
  const [level, setLevel] = useState<LearningLevel>('beginner');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lesson, setLesson] = useState<LearningLesson | null>(null);

  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, LearningCheckResult>>({});
  const [showWorkedSteps, setShowWorkedSteps] = useState(true);

  const generateLesson = async (targetTopic: string, targetLevel: LearningLevel) => {
    const clean = targetTopic.trim();
    if (!clean) {
      setError('Enter any topic you want to learn.');
      return;
    }
    setLoading(true);
    setError(null);
    setRevealedHints({});
    setAnswers({});
    setResults({});
    try {
      const data = await requestInteractiveLesson({
        topic: clean,
        level: targetLevel,
        preferredLanguage,
      });
      setLesson(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate lesson right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialTopic.trim()) {
      setTopic(initialTopic.trim());
      void generateLesson(initialTopic.trim(), level);
    }
  }, [open, initialTopic]);

  if (!open) return null;

  const handleCheckAnswer = async (questionId: string) => {
    if (!lesson) return;
    const q = lesson.practiceQuestions.find((item) => item.id === questionId);
    if (!q) return;
    const userAnswer = (answers[questionId] || '').trim();
    if (!userAnswer) return;

    setCheckingId(questionId);
    setError(null);
    try {
      const feedback = await requestCheckLearningAnswer({
        topic: lesson.topic,
        level: lesson.level,
        question: q.question,
        userAnswer,
        rubric: q.rubric,
        sampleAnswer: q.sampleAnswer,
      });
      setResults((prev) => ({ ...prev, [questionId]: feedback }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check your answer.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleAdjustLevel = (nextLevel: LearningLevel) => {
    setLevel(nextLevel);
    if (lesson || topic.trim()) {
      void generateLesson(lesson?.topic || topic, nextLevel);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Learning Studio"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1020] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[#16203B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
                Interactive Learning Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Clear analogies, step-by-step examples, hints & live answer checking
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A] shrink-0"
            aria-label="Close Learning Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Topic & Level Controls */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D152B] p-4 space-y-3.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void generateLesson(topic, level);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="What do you want to learn? (e.g., Photosynthesis, Recursion, Black Holes...)"
                className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#6E80A3] focus:outline-none focus:border-[#2E7BFF]"
              />
              <button
                type="submit"
                disabled={loading || !topic.trim()}
                className="min-h-[44px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Building Lesson…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{lesson ? 'New Lesson' : 'Start Learning'}</span>
                  </>
                )}
              </button>
            </form>

            {/* Level Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE] mr-1">
                Explanation Level:
              </span>
              {LEVELS.map((lv) => {
                const active = level === lv.id;
                return (
                  <button
                    key={lv.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleAdjustLevel(lv.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#2E7BFF] text-white'
                        : 'border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#0A1122] text-slate-700 dark:text-[#C5D2EA] hover:border-[#2E7BFF]'
                    }`}
                    title={lv.desc}
                  >
                    {lv.label}
                  </button>
                );
              })}
            </div>

            {!lesson && (
              <div className="pt-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0] mb-2">
                  Popular Topics to Try
                </div>
                <div className="flex flex-wrap gap-2">
                  {STARTER_TOPICS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setTopic(item);
                        void generateLesson(item, level);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4B] bg-white dark:bg-[#0A1122] text-xs font-medium text-slate-700 dark:text-[#C5D2EA] hover:border-[#2E7BFF] hover:text-[#1D64E8] dark:hover:text-[#68A2FF] transition-colors text-left"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && (
            <div className="rounded-2xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0C1326] p-8 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-7 h-7 text-[#2E7BFF] animate-spin" />
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Preparing your {level} lesson on “{topic}”
              </div>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-sm">
                Crafting clear concepts, analogies, a worked example, and interactive practice checks…
              </p>
            </div>
          )}

          {/* Active Lesson Content */}
          {!loading && lesson && (
            <div className="space-y-6">
              {/* Lesson Overview */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0D152B] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#1D64E8] dark:text-[#68A2FF]">
                    {lesson.level} Guide · Interactive Lesson
                  </div>
                  <div className="flex items-center gap-2">
                    {lesson.level !== 'beginner' && (
                      <button
                        type="button"
                        onClick={() => handleAdjustLevel('beginner')}
                        className="text-xs font-semibold text-slate-600 dark:text-[#A5B4CF] hover:text-[#1D64E8] dark:hover:text-[#68A2FF] inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Explain simpler</span>
                      </button>
                    )}
                    {lesson.level !== 'advanced' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAdjustLevel(
                            lesson.level === 'beginner' ? 'intermediate' : 'advanced'
                          )
                        }
                        className="text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Go deeper</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <h3 className="mt-2 font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                  {lesson.title}
                </h3>
                <p className="mt-2 text-sm text-slate-700 dark:text-[#C5D2EA] leading-relaxed">
                  {lesson.summary}
                </p>
              </div>

              {/* Key Concepts & Analogies */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#8E9FBE]">
                  <BookOpen className="w-4 h-4 text-[#2E7BFF]" />
                  <span>Key Concepts & Everyday Analogies</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {lesson.keyConcepts.map((c, idx) => (
                    <div
                      key={`${c.heading}-${idx}`}
                      className="rounded-2xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0C1326] p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
                          Concept {idx + 1}
                        </div>
                        <h4 className="mt-1 font-display text-sm font-bold text-slate-950 dark:text-white">
                          {c.heading}
                        </h4>
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-[#B4C3DF] leading-relaxed">
                          {c.explanation}
                        </p>
                      </div>
                      {c.analogy && (
                        <div className="rounded-xl bg-slate-50 dark:bg-[#111B36] p-3 text-xs text-slate-700 dark:text-[#CBD6EC]">
                          <span className="font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
                            Think of it like:{' '}
                          </span>
                          {c.analogy}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Worked Example */}
              {lesson.workedExample && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0C1326] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowWorkedSteps((v) => !v)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#111A33] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-amber-500" />
                      <span className="font-display text-sm font-bold text-slate-950 dark:text-white">
                        Worked Step-by-Step Example
                      </span>
                    </div>
                    {showWorkedSteps ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </button>
                  {showWorkedSteps && (
                    <div className="px-5 pb-5 pt-1 space-y-3 border-t border-slate-100 dark:border-[#15203C]">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {lesson.workedExample.problem}
                      </p>
                      <ol className="space-y-2">
                        {lesson.workedExample.steps.map((step, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-[#C5D2EA]"
                          >
                            <span className="w-6 h-6 rounded-lg bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {i + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200">
                        <span className="font-semibold">Result: </span>
                        {lesson.workedExample.solution}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Practice Questions */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#8E9FBE]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Interactive Practice & Answer Checker</span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    Try answering in your own words
                  </span>
                </div>

                {lesson.practiceQuestions.map((q, idx) => {
                  const hintOpen = Boolean(revealedHints[q.id]);
                  const checkResult = results[q.id];
                  const isChecking = checkingId === q.id;

                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0C1326] p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
                            Practice Question {idx + 1}
                          </div>
                          <p className="text-sm sm:text-base font-medium text-slate-950 dark:text-white leading-snug">
                            {q.question}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-[#223152] text-xs font-semibold text-slate-600 dark:text-[#A5B4CF] hover:border-[#2E7BFF] hover:text-[#1D64E8] dark:hover:text-[#68A2FF] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>{hintOpen ? 'Hide Hint' : 'Show Hint'}</span>
                        </button>
                      </div>

                      {hintOpen && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                          <span className="font-semibold">Hint: </span>
                          {q.hint}
                        </div>
                      )}

                      <textarea
                        rows={2}
                        value={answers[q.id] ?? ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Type your answer here to check understanding…"
                        className="w-full rounded-xl border border-slate-300 dark:border-[#243459] bg-slate-50/70 dark:bg-[#080E1C] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#6E80A3] focus:outline-none focus:border-[#2E7BFF] resize-y"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={isChecking || !(answers[q.id] || '').trim()}
                          onClick={() => void handleCheckAnswer(q.id)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                        >
                          {isChecking ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Checking…</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Check My Answer</span>
                            </>
                          )}
                        </button>
                      </div>

                      {checkResult && (
                        <div
                          className={`rounded-xl p-4 space-y-2 border text-sm ${
                            checkResult.verdict === 'correct'
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                              : checkResult.verdict === 'partial'
                              ? 'border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100'
                              : 'border-blue-500/35 bg-blue-500/10 text-slate-900 dark:text-blue-100'
                          }`}
                        >
                          <div className="font-semibold flex items-center justify-between gap-2">
                            <span>{checkResult.scoreLabel}</span>
                          </div>
                          <p className="leading-relaxed">{checkResult.feedback}</p>
                          {checkResult.mistakeExplanation && (
                            <p className="text-xs sm:text-sm opacity-90">
                              <span className="font-semibold">What to watch: </span>
                              {checkResult.mistakeExplanation}
                            </p>
                          )}
                          {checkResult.nextStepTip && (
                            <p className="text-xs sm:text-sm opacity-90">
                              <span className="font-semibold">Next step: </span>
                              {checkResult.nextStepTip}
                            </p>
                          )}
                          {checkResult.improvedAnswer && (
                            <div className="pt-2 border-t border-current/15 text-xs sm:text-sm">
                              <span className="font-semibold">Model answer: </span>
                              {checkResult.improvedAnswer}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-slate-200 dark:border-[#16203B] bg-slate-50/80 dark:bg-[#080D1B] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
            Real AI tutoring · Adjust level anytime
          </span>
          <div className="flex items-center gap-2">
            {lesson && (
              <button
                type="button"
                onClick={() => {
                  onContinueInChat(
                    `I just finished the ${lesson.level} interactive lesson on "${lesson.topic}". Ask me a follow-up challenge question or help me apply it to a real-world scenario.`
                  );
                  onClose();
                }}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-xs sm:text-sm font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4 text-[#2E7BFF]" />
                <span>Continue in Chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl bg-slate-200 dark:bg-[#16213D] text-xs sm:text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-300 dark:hover:bg-[#1E2C50]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
