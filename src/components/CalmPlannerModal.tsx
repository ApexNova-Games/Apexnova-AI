import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Kanban,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  Wind,
  X,
} from 'lucide-react';
import type {
  AIModeId,
  EnergyLevel,
  PlannerProposal,
  PlannerTask,
  PlannerTaskKind,
} from '../types/apex';
import { requestCalmDayBuild, requestCalmPlannerAdvice } from '../lib/aiClient';
import { createSafeId } from '../lib/storage';

interface CalmPlannerModalProps {
  open: boolean;
  onClose: () => void;
  tasks: PlannerTask[];
  onSaveTask: (task: PlannerTask) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onWorkWithAI: (promptText: string, suggestedMode: AIModeId) => void;
  isSignedIn: boolean;
  onOpenProductivityHub?: () => void;
}

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOffsetDateStr(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T12:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

function formatEndTime(startTime: string, durationMinutes: number): string {
  const total = (parseMinutes(startTime) + durationMinutes) % (24 * 60);
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function inferModeForTask(task: PlannerTask): AIModeId {
  const lower = `${task.title} ${task.notes}`.toLowerCase();
  if (/(code|bug|api|react|python|sql|deploy|pr|script|refactor|debug)/.test(lower)) return 'coding';
  if (/(study|exam|homework|math|physics|lecture|essay|quiz|learn)/.test(lower)) return 'study';
  if (/(research|market|report|compare|sources|brief)/.test(lower)) return 'research';
  if (/(data|csv|excel|spreadsheet|chart|metrics|analytics)/.test(lower)) return 'data';
  if (/(write|story|script|brand|design|brainstorm|pitch|post)/.test(lower)) return 'creative';
  if (task.energy === 'high') return 'thinking';
  return 'instant';
}

const ENERGY_META: Record<
  EnergyLevel,
  { label: string; short: string; capacityScore: number; hint: string; colorClass: string }
> = {
  high: {
    label: 'High Energy',
    short: 'High',
    capacityScore: 360,
    hint: 'Ready for deep focus, architecture, or hard problems.',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
  },
  medium: {
    label: 'Steady Energy',
    short: 'Medium',
    capacityScore: 260,
    hint: 'Balanced pace — mix steady progress with short buffers.',
    colorClass: 'text-[#1D64E8] dark:text-[#68A2FF]',
  },
  low: {
    label: 'Low / Recovery',
    short: 'Low',
    capacityScore: 150,
    hint: 'Protect your mind — stick to light tasks & extra breathing space.',
    colorClass: 'text-amber-600 dark:text-amber-400',
  },
};

const KIND_LABELS: Record<PlannerTaskKind, string> = {
  focus: 'Deep Focus',
  meeting: 'Meeting',
  admin: 'Light Admin',
  breathing: 'Breathing Space',
};

export const CalmPlannerModal: React.FC<CalmPlannerModalProps> = ({
  open,
  onClose,
  tasks,
  onSaveTask,
  onDeleteTask,
  onWorkWithAI,
  isSignedIn,
  onOpenProductivityHub,
}) => {
  const todayStr = useMemo(() => getTodayStr(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [currentEnergy, setCurrentEnergy] = useState<EnergyLevel>('medium');
  const [activeTab, setActiveTab] = useState<'schedule' | 'builder' | 'breathe'>('schedule');

  // Add Task Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newStartTime, setNewStartTime] = useState('09:30');
  const [newDuration, setNewDuration] = useState(45);
  const [newBuffer, setNewBuffer] = useState(15);
  const [newEnergy, setNewEnergy] = useState<EnergyLevel>('medium');
  const [newKind, setNewKind] = useState<PlannerTaskKind>('focus');
  const [savingTask, setSavingTask] = useState(false);

  // Consent-Driven AI Advisor State ("Asks, Never Forces")
  const [advising, setAdvising] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);
  const [adviceSummary, setAdviceSummary] = useState<string | null>(null);
  const [proposals, setProposals] = useState<PlannerProposal[]>([]);
  const [appliedProposalNote, setAppliedProposalNote] = useState<string | null>(null);

  // AI Natural-Language Day Builder State
  const [brainDump, setBrainDump] = useState('');
  const [buildingDay, setBuildingDay] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [draftPlan, setDraftPlan] = useState<{
    rationale: string;
    tasks: Array<{
      title: string;
      notes: string;
      startTime: string;
      durationMinutes: number;
      bufferMinutes: number;
      energy: EnergyLevel;
      kind: PlannerTaskKind;
    }>;
  } | null>(null);

  // Focus & 60s Breathing Reset Timer State
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerMode, setTimerMode] = useState<'breathing' | 'focus'>('breathing');

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const dayTasks = useMemo(() => {
    return tasks
      .filter((t) => t.date === selectedDate)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [tasks, selectedDate]);

  // Real-time Mental Load, Energy Alignment & Back-to-Back Crowding Analysis
  const dayMetrics = useMemo(() => {
    const openWorkTasks = dayTasks.filter((t) => !t.completed && t.kind !== 'breathing');
    const breathingTasks = dayTasks.filter((t) => t.kind === 'breathing');
    const totalFocusMinutes = openWorkTasks.reduce((sum, t) => sum + t.durationMinutes, 0);
    const totalBufferMinutes =
      openWorkTasks.reduce((sum, t) => sum + t.bufferMinutes, 0) +
      breathingTasks.reduce((sum, t) => sum + t.durationMinutes, 0);

    // Weighted cognitive load (High energy work costs 1.5x, Medium 1x, Low 0.65x)
    const weightedLoad = openWorkTasks.reduce((sum, t) => {
      const mult = t.energy === 'high' ? 1.5 : t.energy === 'medium' ? 1 : 0.65;
      return sum + t.durationMinutes * mult;
    }, 0);

    const capacity = ENERGY_META[currentEnergy].capacityScore;
    const loadPct = Math.min(140, Math.round((weightedLoad / capacity) * 100));

    // Detect energy mismatches (High-energy tasks scheduled during Low energy day)
    const energyMismatches = openWorkTasks.filter(
      (t) =>
        (currentEnergy === 'low' && t.energy === 'high') ||
        (currentEnergy === 'medium' && t.energy === 'high' && t.durationMinutes > 75)
    );

    // Detect back-to-back crowding (< 10 min gap between tasks and bufferMinutes < 10)
    let crowdedCount = 0;
    const crowdedTaskIds = new Set<string>();
    for (let i = 0; i < dayTasks.length - 1; i++) {
      const cur = dayTasks[i];
      const next = dayTasks[i + 1];
      if (cur.kind === 'breathing' || next.kind === 'breathing') continue;
      const curEnd = parseMinutes(cur.startTime) + cur.durationMinutes;
      const nextStart = parseMinutes(next.startTime);
      const gap = nextStart - curEnd;
      if (gap < 10 && cur.bufferMinutes < 10) {
        crowdedCount++;
        crowdedTaskIds.add(cur.id);
      }
    }

    const status: 'calm' | 'balanced' | 'near_capacity' | 'overloaded' =
      loadPct >= 100 || energyMismatches.length >= 2
        ? 'overloaded'
        : loadPct >= 78 || crowdedCount >= 2 || energyMismatches.length === 1
        ? 'near_capacity'
        : loadPct >= 40
        ? 'balanced'
        : 'calm';

    return {
      openCount: openWorkTasks.length,
      completedCount: dayTasks.filter((t) => t.completed).length,
      totalFocusMinutes,
      totalBufferMinutes,
      loadPct,
      energyMismatches,
      crowdedCount,
      crowdedTaskIds,
      status,
    };
  }, [dayTasks, currentEnergy]);

  if (!open) return null;

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || savingTask) return;
    setSavingTask(true);
    try {
      const now = Date.now();
      await onSaveTask({
        id: createSafeId('tsk'),
        title: newTitle.trim(),
        notes: newNotes.trim(),
        date: selectedDate,
        startTime: newStartTime,
        durationMinutes: newDuration,
        bufferMinutes: newKind === 'breathing' ? 0 : newBuffer,
        energy: newKind === 'breathing' ? 'low' : newEnergy,
        kind: newKind,
        completed: false,
        createdAt: now,
        updatedAt: now,
      });
      setNewTitle('');
      setNewNotes('');
      setShowAddForm(false);
    } finally {
      setSavingTask(false);
    }
  };

  const handleQuickBreathingBlock = async () => {
    const lastTask = dayTasks[dayTasks.length - 1];
    const startTime = lastTask
      ? formatEndTime(lastTask.startTime, lastTask.durationMinutes)
      : '11:30';
    const now = Date.now();
    await onSaveTask({
      id: createSafeId('tsk'),
      title: 'Breathing Space & Mental Reset',
      notes: 'Step away from screens, hydrate, and reset your focus.',
      date: selectedDate,
      startTime,
      durationMinutes: 15,
      bufferMinutes: 0,
      energy: 'low',
      kind: 'breathing',
      completed: false,
      createdAt: now,
      updatedAt: now,
    });
  };

  const handleRunCalmAdvisor = async () => {
    setAdvising(true);
    setAdviceError(null);
    setAppliedProposalNote(null);
    try {
      const res = await requestCalmPlannerAdvice({
        energy: currentEnergy,
        date: selectedDate,
        tasks: dayTasks,
      });
      setAdviceSummary(res.summary);
      setProposals(res.proposals);
    } catch (err) {
      setAdviceError(err instanceof Error ? err.message : 'Unable to analyze schedule.');
    } finally {
      setAdvising(false);
    }
  };

  const handleAcceptProposal = async (proposal: PlannerProposal) => {
    const now = Date.now();
    if (proposal.action === 'add_breathing') {
      await onSaveTask({
        id: createSafeId('tsk'),
        title: proposal.title || 'Breathing Space Reset',
        notes: proposal.reason,
        date: selectedDate,
        startTime: proposal.suggestedStartTime || '13:00',
        durationMinutes: proposal.suggestedDurationMinutes || 15,
        bufferMinutes: 0,
        energy: 'low',
        kind: 'breathing',
        completed: false,
        createdAt: now,
        updatedAt: now,
      });
    } else if (proposal.targetTaskId) {
      const target = tasks.find((t) => t.id === proposal.targetTaskId);
      if (target) {
        const updated: PlannerTask = {
          ...target,
          updatedAt: now,
        };
        if (proposal.action === 'add_buffer') {
          updated.bufferMinutes = proposal.suggestedBufferMinutes || 15;
        } else if (proposal.action === 'move' && proposal.suggestedStartTime) {
          updated.startTime = proposal.suggestedStartTime;
        } else if (proposal.action === 'defer') {
          updated.date = proposal.suggestedDate || getOffsetDateStr(selectedDate, 1);
        } else if (proposal.action === 'split' && proposal.suggestedDurationMinutes) {
          updated.durationMinutes = proposal.suggestedDurationMinutes;
          updated.bufferMinutes = Math.max(updated.bufferMinutes, 15);
        }
        await onSaveTask(updated);
      }
    }
    setProposals((prev) => prev.filter((p) => p.id !== proposal.id));
    setAppliedProposalNote(`Applied with your consent: ${proposal.title}`);
  };

  const handleDismissProposal = (proposalId: string) => {
    setProposals((prev) => prev.filter((p) => p.id !== proposalId));
  };

  const handleBuildDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (brainDump.trim().length < 4 || buildingDay) return;
    setBuildingDay(true);
    setBuildError(null);
    setDraftPlan(null);
    try {
      const result = await requestCalmDayBuild({
        text: brainDump.trim(),
        date: selectedDate,
        energy: currentEnergy,
      });
      setDraftPlan(result);
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : 'Unable to build schedule.');
    } finally {
      setBuildingDay(false);
    }
  };

  const handleAcceptBuiltPlan = async () => {
    if (!draftPlan) return;
    const now = Date.now();
    for (const item of draftPlan.tasks) {
      await onSaveTask({
        id: createSafeId('tsk'),
        title: item.title,
        notes: item.notes,
        date: selectedDate,
        startTime: item.startTime,
        durationMinutes: item.durationMinutes,
        bufferMinutes: item.bufferMinutes,
        energy: item.energy,
        kind: item.kind,
        completed: false,
        createdAt: now,
        updatedAt: now,
      });
    }
    setDraftPlan(null);
    setBrainDump('');
    setActiveTab('schedule');
  };

  const startTaskFocusTimer = (task: PlannerTask) => {
    setFocusTaskId(task.id);
    setTimerMode('focus');
    setTimerSecondsLeft(Math.min(60, task.durationMinutes) * 60);
    setTimerRunning(true);
    setActiveTab('breathe');
  };

  const startBreathingReset = () => {
    setFocusTaskId(null);
    setTimerMode('breathing');
    setTimerSecondsLeft(60);
    setTimerRunning(true);
    setActiveTab('breathe');
  };

  // Breathing phase calculation (4s Inhale -> 4s Hold -> 4s Exhale)
  const breathCycleSec = (60 - timerSecondsLeft) % 12;
  const breathPhase =
    !timerRunning
      ? 'Ready when you are'
      : breathCycleSec < 4
      ? 'Inhale slowly (4s)'
      : breathCycleSec < 8
      ? 'Hold gently (4s)'
      : 'Exhale & release (4s)';

  const focusTask = tasks.find((t) => t.id === focusTaskId) ?? null;

  const statusTone =
    dayMetrics.status === 'overloaded'
      ? {
          label: 'Overload detected',
          textClass: 'text-red-600 dark:text-red-400',
          barClass: 'bg-red-500',
        }
      : dayMetrics.status === 'near_capacity'
      ? {
          label: 'Near capacity',
          textClass: 'text-amber-600 dark:text-amber-400',
          barClass: 'bg-amber-500',
        }
      : dayMetrics.status === 'balanced'
      ? {
          label: 'Balanced pace',
          textClass: 'text-[#1D64E8] dark:text-[#68A2FF]',
          barClass: 'bg-[#2E7BFF]',
        }
      : {
          label: 'Calm & open',
          textClass: 'text-emerald-600 dark:text-emerald-400',
          barClass: 'bg-emerald-500',
        };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#18223C] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#2E7BFF] shrink-0" />
              <h2 className="text-base sm:text-lg font-bold font-display text-slate-950 dark:text-white truncate">
                APEXNOVA Calm Planner
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5">
              Energy-aware scheduling · Overload protection · Consent-driven AI that asks, never forces
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenProductivityHub && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProductivityHub();
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Kanban className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Boards &amp; Checklists</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
              aria-label="Close Calm Planner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Energy Check-In & Navigation Strip */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200/80 dark:border-[#18223C] bg-slate-50/70 dark:bg-[#0D1426] flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          {/* Mental Energy Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
              Mental Energy:
            </span>
            {(['high', 'medium', 'low'] as EnergyLevel[]).map((lvl) => {
              const active = currentEnergy === lvl;
              const Icon =
                lvl === 'high' ? BatteryFull : lvl === 'medium' ? BatteryMedium : BatteryLow;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setCurrentEnergy(lvl)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#2E7BFF] text-white shadow-xs'
                      : 'border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{ENERGY_META[lvl].short}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-view Switcher */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { id: 'schedule', label: 'Daily Schedule', icon: Calendar },
              { id: 'builder', label: 'AI Day Builder', icon: Wand2 },
              { id: 'breathe', label: 'Focus & Reset', icon: Wind },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as 'schedule' | 'builder' | 'breathe')}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 dark:bg-[#1B2A4A] text-white'
                      : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-200/60 dark:hover:bg-[#141F3A]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {activeTab === 'schedule' && (
            <>
              {/* Overload & Breathing Space Telemetry Row */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0D1528] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className={`font-semibold ${statusTone.textClass}`}>
                      {statusTone.label}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-700 dark:text-[#D3DEF0] tabular-nums">
                      {Math.round((dayMetrics.totalFocusMinutes / 60) * 10) / 10}h work
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-700 dark:text-[#D3DEF0] tabular-nums">
                      {dayMetrics.totalBufferMinutes}m breathing space
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                      {dayMetrics.loadPct}% of {ENERGY_META[currentEnergy].short.toLowerCase()} capacity
                    </span>
                  </div>

                  {/* Date picker quick nav */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayStr)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                        selectedDate === todayStr
                          ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]'
                          : 'text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-200/60 dark:hover:bg-[#172340]'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(getOffsetDateStr(todayStr, 1))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                        selectedDate === getOffsetDateStr(todayStr, 1)
                          ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]'
                          : 'text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-200/60 dark:hover:bg-[#172340]'
                      }`}
                    >
                      Tomorrow
                    </button>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                      className="h-7 px-2 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-800 dark:text-[#E8EEF9] tabular-nums"
                      aria-label="Choose schedule date"
                    />
                  </div>
                </div>

                {/* Cognitive Load Progress Bar */}
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#18233E] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${statusTone.barClass}`}
                    style={{ width: `${Math.min(100, dayMetrics.loadPct)}%` }}
                  />
                </div>

                {/* Live Humane Advisories */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <p className="text-slate-600 dark:text-[#9CB0CF] leading-relaxed">
                    {dayMetrics.energyMismatches.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {dayMetrics.energyMismatches.length} high-energy block
                          {dayMetrics.energyMismatches.length === 1 ? '' : 's'} scheduled during{' '}
                          {ENERGY_META[currentEnergy].label.toLowerCase()}. Consider asking AI for gentle alternatives.
                        </span>
                      </span>
                    ) : dayMetrics.crowdedCount > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                        <Wind className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {dayMetrics.crowdedCount} back-to-back transition
                          {dayMetrics.crowdedCount === 1 ? '' : 's'} with minimal recovery space.
                        </span>
                      </span>
                    ) : (
                      <span>{ENERGY_META[currentEnergy].hint}</span>
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={handleRunCalmAdvisor}
                    disabled={advising}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{advising ? 'Checking pacing...' : 'Analyze My Day'}</span>
                  </button>
                </div>
              </div>

              {/* Consent-Driven AI Proposals Panel ("Asks, Never Forces") */}
              {(adviceSummary || proposals.length > 0 || adviceError || appliedProposalNote) && (
                <div className="rounded-2xl border border-[#2E7BFF]/30 bg-[#2E7BFF]/[0.05] dark:bg-[#0E1833] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Consent-Driven AI Suggestions — Nothing Changes Unless You Accept</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAdviceSummary(null);
                        setProposals([]);
                        setAdviceError(null);
                        setAppliedProposalNote(null);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Clear
                    </button>
                  </div>

                  {adviceError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{adviceError}</p>
                  )}

                  {adviceSummary && (
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-[#E2EAF7] leading-relaxed">
                      {adviceSummary}
                    </p>
                  )}

                  {appliedProposalNote && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{appliedProposalNote}</span>
                    </p>
                  )}

                  {proposals.length > 0 && (
                    <div className="space-y-2">
                      {proposals.map((prop) => (
                        <div
                          key={prop.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                              {prop.title}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-[#8E9FBE]">
                              {prop.reason}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDismissProposal(prop.id)}
                              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]"
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAcceptProposal(prop)}
                              className="min-h-[36px] px-3.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Accept</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Action Row: Add Block / Add Breathing Space */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8]">
                  Schedule for {selectedDate} · {dayTasks.length} block{dayTasks.length === 1 ? '' : 's'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleQuickBreathingBlock}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] hover:border-emerald-500/60 text-xs font-medium text-slate-700 dark:text-[#D3DEF0] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Wind className="w-3.5 h-3.5 text-emerald-500" />
                    <span>+15m Breathing Space</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-[#1A2746] hover:bg-slate-800 dark:hover:bg-[#22325A] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddForm ? 'Close Form' : 'Add Block'}</span>
                  </button>
                </div>
              </div>

              {/* Add Block Form */}
              {showAddForm && (
                <form
                  onSubmit={handleAddTask}
                  className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0D1426] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                        Task or Block Title
                      </label>
                      <input
                        type="text"
                        required
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="e.g., Draft architecture spec or study calculus"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                          Start
                        </label>
                        <input
                          type="time"
                          value={newStartTime}
                          onChange={(e) => setNewStartTime(e.target.value)}
                          className="w-full h-10 px-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                          Mins
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={240}
                          step={5}
                          value={newDuration}
                          onChange={(e) => setNewDuration(Number(e.target.value) || 30)}
                          className="w-full h-10 px-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                          Buffer
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          step={5}
                          value={newBuffer}
                          onChange={(e) => setNewBuffer(Number(e.target.value) || 0)}
                          className="w-full h-10 px-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                        Mental Energy Required
                      </label>
                      <div className="flex gap-1.5">
                        {(['high', 'medium', 'low'] as EnergyLevel[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setNewEnergy(lvl)}
                            className={`flex-1 h-9 rounded-xl text-xs font-medium transition-colors ${
                              newEnergy === lvl
                                ? 'bg-[#2E7BFF] text-white'
                                : 'border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-slate-600 dark:text-[#94A3C2]'
                            }`}
                          >
                            {ENERGY_META[lvl].short}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3C2] mb-1">
                        Block Type
                      </label>
                      <div className="flex gap-1.5">
                        {(['focus', 'meeting', 'admin', 'breathing'] as PlannerTaskKind[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setNewKind(k)}
                            className={`flex-1 h-9 rounded-xl text-[11px] font-medium transition-colors ${
                              newKind === k
                                ? 'bg-slate-900 dark:bg-[#1F3159] text-white'
                                : 'border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-slate-600 dark:text-[#94A3C2]'
                            }`}
                          >
                            {k === 'breathing' ? 'Breathe' : k.charAt(0).toUpperCase() + k.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Optional context or goal for this block..."
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="min-h-[38px] px-3.5 rounded-xl text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:bg-slate-200/60 dark:hover:bg-[#16213C]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingTask}
                      className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium"
                    >
                      {savingTask ? 'Saving...' : 'Save Block'}
                    </button>
                  </div>
                </form>
              )}

              {/* Timeline List */}
              {dayTasks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#202E4F] p-8 text-center space-y-3">
                  <BatteryCharging className="w-8 h-8 mx-auto text-[#2E7BFF]/80" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Your day has open breathing room
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                      Add a task block manually or use the AI Day Builder to turn a quick brain dump into a calm, energy-matched schedule.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('builder')}
                      className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Build Day with AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(true)}
                      className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] hover:bg-slate-100 dark:hover:bg-[#141E36]"
                    >
                      Add First Block
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {dayTasks.map((task) => {
                    const isBreathing = task.kind === 'breathing';
                    const isCrowded = dayMetrics.crowdedTaskIds.has(task.id);
                    const isMismatch =
                      !task.completed &&
                      !isBreathing &&
                      currentEnergy === 'low' &&
                      task.energy === 'high';
                    const endTime = formatEndTime(task.startTime, task.durationMinutes);

                    return (
                      <div
                        key={task.id}
                        className={`rounded-2xl border p-3.5 sm:p-4 transition-colors ${
                          isBreathing
                            ? 'border-emerald-500/30 bg-emerald-500/[0.05] dark:bg-emerald-500/[0.06]'
                            : task.completed
                            ? 'border-slate-200/70 dark:border-[#18223C] bg-slate-50/50 dark:bg-[#0B1120]/60 opacity-70'
                            : 'border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D1528]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              onSaveTask({
                                ...task,
                                completed: !task.completed,
                                updatedAt: Date.now(),
                              })
                            }
                            className="mt-0.5 text-slate-400 hover:text-[#2E7BFF] transition-colors shrink-0"
                            aria-label={task.completed ? 'Mark incomplete' : 'Mark completed'}
                          >
                            {task.completed ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                            ) : (
                              <Circle className="w-5 h-5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div
                                className={`text-sm font-semibold ${
                                  task.completed
                                    ? 'line-through text-slate-400 dark:text-[#6B7D9E]'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {task.title}
                              </div>
                              <div className="text-xs font-mono text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                                {task.startTime}–{endTime} · {task.durationMinutes}m
                              </div>
                            </div>

                            {/* Unboxed metadata row (zero pills) */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#8E9FBE]">
                              <span>{KIND_LABELS[task.kind]}</span>
                              <span aria-hidden="true">·</span>
                              <span className={ENERGY_META[task.energy].colorClass}>
                                {ENERGY_META[task.energy].short} energy
                              </span>
                              {task.bufferMinutes > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    +{task.bufferMinutes}m breathing buffer
                                  </span>
                                </>
                              )}
                              {isMismatch && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                                    Demanding for low energy
                                  </span>
                                </>
                              )}
                              {isCrowded && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                                    Back-to-back
                                  </span>
                                </>
                              )}
                            </div>

                            {task.notes && (
                              <p className="text-xs text-slate-600 dark:text-[#9CB0CF] pt-0.5">
                                {task.notes}
                              </p>
                            )}

                            {/* Task Actions */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                              {!isBreathing && !task.completed && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const suggestedMode = inferModeForTask(task);
                                      const prompt = `Help me complete my scheduled focus block: "${task.title}" (${task.durationMinutes} min, ${task.energy} energy).${
                                        task.notes ? `\nContext: ${task.notes}` : ''
                                      }\nGive me a clear, actionable plan or start directly on the work.`;
                                      onClose();
                                      onWorkWithAI(prompt, suggestedMode);
                                    }}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>Work with AI</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => startTaskFocusTimer(task)}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-100 dark:hover:bg-[#16213C] inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>Focus Timer</span>
                                  </button>
                                </>
                              )}

                              {isBreathing && (
                                <button
                                  type="button"
                                  onClick={startBreathingReset}
                                  className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                                >
                                  <Wind className="w-3.5 h-3.5" />
                                  <span>Start 60s Reset</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onDeleteTask(task.id)}
                                className="ml-auto p-1.5 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-[#16213C] transition-colors"
                                aria-label="Delete block"
                                title="Delete block"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'builder' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Natural-Language Calm Day Builder
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                  Dump everything on your mind. ApexNova AI will arrange it around your{' '}
                  <span className="font-medium text-slate-800 dark:text-white">
                    {ENERGY_META[currentEnergy].label}
                  </span>{' '}
                  with automatic breathing buffers — and ask for your approval before adding anything.
                </p>
              </div>

              <form onSubmit={handleBuildDay} className="space-y-3">
                <textarea
                  value={brainDump}
                  onChange={(e) => setBrainDump(e.target.value)}
                  rows={4}
                  placeholder="Example: Finish calculus problem set, 1:00 PM project call, debug the React checkout component, reply to emails, and take a walk..."
                  className="w-full rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1426] p-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#66789A] focus:outline-none focus:border-[#2E7BFF]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    Target date: {selectedDate} · Energy: {ENERGY_META[currentEnergy].short}
                  </span>
                  <button
                    type="submit"
                    disabled={buildingDay || brainDump.trim().length < 4}
                    className="min-h-[42px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{buildingDay ? 'Designing calm schedule...' : 'Draft Energy-Matched Plan'}</span>
                  </button>
                </div>
              </form>

              {buildError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
                  {buildError}
                </div>
              )}

              {draftPlan && (
                <div className="rounded-2xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/[0.05] dark:bg-[#0D162E] p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                        Proposed Schedule Preview — Review Before Adding
                      </div>
                      <p className="text-xs text-slate-700 dark:text-[#C5D2E8]">
                        {draftPlan.rationale}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {draftPlan.tasks.map((t, idx) => (
                      <div
                        key={`${t.title}-${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white truncate">
                            {t.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                            {KIND_LABELS[t.kind]} · {ENERGY_META[t.energy].short} energy
                            {t.bufferMinutes > 0 ? ` · +${t.bufferMinutes}m buffer` : ''}
                          </div>
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-[#8E9FBE] shrink-0 tabular-nums">
                          {t.startTime} · {t.durationMinutes}m
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDraftPlan(null)}
                      className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={handleAcceptBuiltPlan}
                      className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Accept & Add to {selectedDate}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'breathe' && (
            <div className="py-4 flex flex-col items-center text-center space-y-5 max-w-md mx-auto">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTimerMode('breathing');
                    setFocusTaskId(null);
                    setTimerSecondsLeft(60);
                    setTimerRunning(false);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium transition-colors ${
                    timerMode === 'breathing'
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                  }`}
                >
                  60s Breathing Reset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerMode('focus');
                    setTimerSecondsLeft(25 * 60);
                    setTimerRunning(false);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium transition-colors ${
                    timerMode === 'focus'
                      ? 'bg-[#2E7BFF] text-white'
                      : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2]'
                  }`}
                >
                  25m Deep Focus
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                  {timerMode === 'breathing'
                    ? 'Guided Nervous-System Reset'
                    : focusTask
                    ? `Focusing on: ${focusTask.title}`
                    : 'Distraction-Free Focus Session'}
                </div>
                <div className="text-5xl sm:text-6xl font-bold font-display tracking-tight text-slate-950 dark:text-white tabular-nums py-2">
                  {formatTimer(timerSecondsLeft)}
                </div>
                {timerMode === 'breathing' && (
                  <div className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                    {breathPhase}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setTimerRunning((v) => !v)}
                  className="min-h-[44px] px-6 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{timerRunning ? 'Pause' : 'Start'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerSecondsLeft(timerMode === 'breathing' ? 60 : 25 * 60);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-100 dark:hover:bg-[#141E36] text-sm font-medium inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-[#18223C] bg-slate-50/70 dark:bg-[#090F1E] flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#7E90B0] shrink-0">
          <span>
            {isSignedIn
              ? 'Synced privately to your APEXNOVA cloud account.'
              : 'Saved locally on this device · Sign in to sync across devices.'}
          </span>
          <span className="hidden sm:inline tabular-nums">
            {dayMetrics.completedCount}/{dayTasks.length} completed today
          </span>
        </div>
      </div>
    </div>
  );
};
