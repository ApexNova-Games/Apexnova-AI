import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bookmark,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  Cpu,
  FileText,
  FolderKanban,
  Gamepad2,
  Globe,
  History,
  Layers,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Mic,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  Conversation,
  Project,
  ResearchReport,
  SavedAnswer,
  SavedPrompt,
  StudioBuildProgressUpdate,
  StudioCheckpoint,
  UploadedDocRecord,
} from '../types/apex';
import type { VoiceSessionArchiveItem } from '../lib/voiceArchive';
import {
  classifyCommandIntent,
  loadCommandCenterPrefs,
  loadCommandCenterTasks,
  loadProjectContextMap,
  saveCommandCenterPrefs,
  saveCommandCenterTasks,
  saveProjectContextRecord,
  type CommandCenterPrefs,
  type CommandCenterRouteTarget,
  type CommandCenterTask,
  type ProjectLongTermContext,
} from '../lib/commandCenterStore';
import {
  loadResearchReports,
  loadStudioCheckpoints,
  saveResearchReports,
  createSafeId,
} from '../lib/storage';
import {
  requestAutonomousExecute,
  requestAutonomousPlan,
  type AutonomousAgentRole,
  type AutonomousExecutionPlan,
  type AutonomousExecutionResult,
} from '../lib/aiClient';

type CommandCenterSection =
  | 'overview'
  | 'projects'
  | 'tasks'
  | 'search'
  | 'files'
  | 'modules';

const AGENT_LABELS: Record<AutonomousAgentRole, string> = {
  project_manager: 'Project Manager',
  research_agent: 'Research Agent',
  coding_agent: 'Coding Agent',
  game_dev_agent: 'Game Dev Agent',
  creative_agent: 'Creative Agent',
  analysis_agent: 'Analysis Agent',
  qa_agent: 'QA Verification Agent',
};

const ROUTE_TARGET_LABELS: Record<CommandCenterRouteTarget, string> = {
  gameforge: 'GameForge Studio',
  coding_studio: 'Coding Studio',
  research_studio: 'Research Studio',
  creator_lab: 'Creator Lab',
  documents: 'Document Studio',
  genius_chat: 'APEXNOVA Genius',
};

export interface CommandCenterModalProps {
  open: boolean;
  onClose: () => void;
  scopeKey: string;
  userName?: string | null;
  preferredLanguage: string;
  conversations: Conversation[];
  projects: Project[];
  savedAnswers: SavedAnswer[];
  savedPrompts: SavedPrompt[];
  uploadedDocs: UploadedDocRecord[];
  voiceSessions: VoiceSessionArchiveItem[];
  studioBuildStatus: StudioBuildProgressUpdate;
  onSelectConversation: (conversationId: string) => void;
  onStartNewChatWithPrompt: (prompt: string, mode?: 'thinking' | 'research' | 'coding' | 'creative') => void;
  onOpenStudio: (initialPrompt?: string) => void;
  onOpenStudioWithDeliverable: (params: {
    files: Array<{ path: string; content: string }>;
    projectType: 'game' | 'app';
    prompt?: string;
  }) => void;
  onOpenResearch: () => void;
  onOpenCreatorLab: () => void;
  onOpenDocumentStudio: () => void;
  onOpenVoiceMode: (session?: VoiceSessionArchiveItem) => void;
  onOpenSettings: () => void;
  onOpenWorkspaceHub: (tab?: 'saved' | 'files' | 'voice') => void;
  onDeleteUploadedDoc: (id: string) => void;
}

function formatRelativeTime(ts: number): string {
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const CommandCenterModal: React.FC<CommandCenterModalProps> = ({
  open,
  onClose,
  scopeKey,
  userName,
  preferredLanguage,
  conversations,
  projects,
  savedAnswers,
  savedPrompts,
  uploadedDocs,
  voiceSessions,
  studioBuildStatus,
  onSelectConversation,
  onStartNewChatWithPrompt,
  onOpenStudio,
  onOpenStudioWithDeliverable,
  onOpenResearch,
  onOpenCreatorLab,
  onOpenDocumentStudio,
  onOpenVoiceMode,
  onOpenSettings,
  onOpenWorkspaceHub,
  onDeleteUploadedDoc,
}) => {
  const [section, setSection] = useState<CommandCenterSection>('overview');
  const [prefs, setPrefs] = useState<CommandCenterPrefs>(() => loadCommandCenterPrefs(scopeKey));
  const [tasks, setTasks] = useState<CommandCenterTask[]>(() => loadCommandCenterTasks(scopeKey));
  const [projectContexts, setProjectContexts] = useState<Record<string, ProjectLongTermContext>>(() =>
    loadProjectContextMap(scopeKey)
  );
  const [checkpoints, setCheckpoints] = useState<StudioCheckpoint[]>([]);
  const [researchReports, setResearchReports] = useState<ResearchReport[]>([]);

  // Universal Command Bar + Autonomous Multi-Agent State
  const [commandInput, setCommandInput] = useState('');
  const [planningBusy, setPlanningBusy] = useState(false);
  const [executingBusy, setExecutingBusy] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState<AutonomousExecutionPlan | null>(null);
  const [activePlanGoal, setActivePlanGoal] = useState<string>('');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [executionResult, setExecutionResult] = useState<AutonomousExecutionResult | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Projects & Context Drawer state
  const [projectFilter, setProjectFilter] = useState<
    'all' | 'pinned' | 'projects' | 'chats' | 'studio' | 'research' | 'voice'
  >('all');
  const [projectQuery, setProjectQuery] = useState('');
  const [editingContextProjectId, setEditingContextProjectId] = useState<string | null>(null);
  const [contextDraft, setContextDraft] = useState<ProjectLongTermContext | null>(null);
  const [contextSavedBanner, setContextSavedBanner] = useState<string | null>(null);

  // Universal Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<
    'all' | 'chats' | 'projects' | 'studio' | 'research' | 'files' | 'prompts' | 'saved' | 'voice'
  >('all');

  // Asset filter state
  const [fileFilter, setFileFilter] = useState<'all' | 'document' | 'spreadsheet' | 'image' | 'pdf' | 'text'>('all');

  // Refresh local workspace stores whenever Command Center opens
  useEffect(() => {
    if (!open) return;
    setPrefs(loadCommandCenterPrefs(scopeKey));
    setTasks(loadCommandCenterTasks(scopeKey));
    setProjectContexts(loadProjectContextMap(scopeKey));
    setCheckpoints(loadStudioCheckpoints(scopeKey));
    setResearchReports(loadResearchReports(scopeKey));
  }, [open, scopeKey]);

  // Persist prefs & tasks cleanly
  useEffect(() => {
    if (!open) return;
    saveCommandCenterPrefs(scopeKey, prefs);
  }, [open, scopeKey, prefs]);

  useEffect(() => {
    if (!open) return;
    saveCommandCenterTasks(scopeKey, tasks);
  }, [open, scopeKey, tasks]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const liveIntent = useMemo(() => {
    const trimmed = commandInput.trim();
    if (trimmed.length < 3) return null;
    return classifyCommandIntent(trimmed);
  }, [commandInput]);

  const togglePin = (itemId: string) => {
    setPrefs((prev) => {
      const exists = prev.pinnedIds.includes(itemId);
      return {
        ...prev,
        pinnedIds: exists
          ? prev.pinnedIds.filter((id) => id !== itemId)
          : [itemId, ...prev.pinnedIds].slice(0, 40),
      };
    });
  };

  const recordSearch = (term: string) => {
    const cleaned = term.trim();
    if (cleaned.length < 2) return;
    setPrefs((prev) => ({
      ...prev,
      recentSearches: [
        cleaned,
        ...prev.recentSearches.filter((q) => q.toLowerCase() !== cleaned.toLowerCase()),
      ].slice(0, 8),
    }));
  };

  const handleSmartLaunch = (customPrompt?: string) => {
    const text = (customPrompt ?? commandInput).trim();
    if (!text) return;
    const suggestion = classifyCommandIntent(text);
    if (suggestion.target === 'gameforge' || suggestion.target === 'coding_studio') {
      onClose();
      onOpenStudio(text);
      return;
    }
    if (suggestion.target === 'research_studio') {
      onClose();
      onOpenResearch();
      return;
    }
    if (suggestion.target === 'creator_lab') {
      onClose();
      onOpenCreatorLab();
      return;
    }
    if (suggestion.target === 'documents') {
      onClose();
      onOpenDocumentStudio();
      return;
    }
    onClose();
    onStartNewChatWithPrompt(text, 'thinking');
  };

  const handleCreateAutonomousPlan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const goal = commandInput.trim();
    if (goal.length < 3 || planningBusy || executingBusy) return;
    setAgentError(null);
    setExecutionResult(null);
    setPlanningBusy(true);

    // Build compact real project context if the user has documented any projects
    const contextSnippets = Object.values(projectContexts)
      .slice(0, 2)
      .map((ctx) => {
        const proj = projects.find((p) => p.id === ctx.projectId);
        return `Project "${proj?.name || ctx.projectId}": Objectives=${ctx.objectives}; Tech=${ctx.techStack}; Decisions=${ctx.decisions}`;
      })
      .join('\n');

    try {
      const plan = await requestAutonomousPlan({
        goal,
        projectContext: contextSnippets || undefined,
        preferredLanguage,
      });
      const taskId = createSafeId('agent_task');
      setActivePlan(plan);
      setActivePlanGoal(goal);
      setActiveTaskId(taskId);

      const newTask: CommandCenterTask = {
        id: taskId,
        title: goal.slice(0, 72),
        goal,
        routeTarget: plan.targetModule,
        status: plan.requiresUserApproval ? 'waiting_input' : 'queued',
        statusDetail: plan.requiresUserApproval
          ? 'Plan ready — awaiting your approval to execute'
          : 'Plan ready to run',
        agents: plan.selectedAgents.map((a) => a.label || AGENT_LABELS[a.role] || a.role),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setTasks((prev) => [newTask, ...prev.filter((t) => t.id !== newTask.id)].slice(0, 30));
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Failed to build execution plan.');
    } finally {
      setPlanningBusy(false);
    }
  };

  const handleExecuteApprovedPlan = async (planToRun?: AutonomousExecutionPlan) => {
    const plan = planToRun || activePlan;
    const goalText = activePlanGoal || plan?.objective || commandInput.trim();
    const taskId = activeTaskId;
    if (!plan || !goalText || executingBusy) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setAgentError(null);
    setExecutingBusy(true);
    if (taskId) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: 'running',
                statusDetail: `Running ${plan.steps.length} orchestrated steps with QA verification...`,
                updatedAt: Date.now(),
              }
            : t
        )
      );
    }

    try {
      const result = await requestAutonomousExecute({
        goal: goalText,
        plan,
        preferredLanguage,
        approved: true,
        signal: controller.signal,
      });
      setExecutionResult(result);

      // Persist research dossier automatically when the agent generated one
      if (result.researchDeliverable) {
        const stored: ResearchReport = {
          ...result.researchDeliverable,
          id: createSafeId('res'),
          createdAt: Date.now(),
        };
        const nextReports = [stored, ...loadResearchReports(scopeKey)].slice(0, 20);
        saveResearchReports(scopeKey, nextReports);
        setResearchReports(nextReports);
      }

      if (taskId) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: result.status === 'failed' ? 'failed' : 'completed',
                  statusDetail:
                    result.qaAssessment.confidenceLabel === 'verified'
                      ? `Verified complete in ${(result.durationMs / 1000).toFixed(1)}s`
                      : result.summary.slice(0, 140),
                  resultSummary: result.summary,
                  completedAt: Date.now(),
                  updatedAt: Date.now(),
                }
              : t
          )
        );
      }
    } catch (err) {
      const aborted = controller.signal.aborted;
      const msg = aborted
        ? 'Execution cancelled by user.'
        : err instanceof Error
        ? err.message
        : 'Autonomous execution failed.';
      setAgentError(msg);
      if (taskId) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: aborted ? 'cancelled' : 'failed',
                  statusDetail: msg,
                  errorMessage: msg,
                  updatedAt: Date.now(),
                }
              : t
          )
        );
      }
    } finally {
      setExecutingBusy(false);
    }
  };

  const handleCancelActiveRun = () => {
    abortControllerRef.current?.abort();
  };

  const openContextEditor = (project: Project) => {
    const existing = projectContexts[project.id];
    setEditingContextProjectId(project.id);
    setContextSavedBanner(null);
    setContextDraft(
      existing || {
        projectId: project.id,
        objectives: project.description || '',
        techStack: '',
        decisions: project.instructions || '',
        designPreferences: '',
        outstandingTasks: '',
        knownBugs: '',
        lastTestSummary: '',
        updatedAt: Date.now(),
      }
    );
  };

  const handleSaveProjectContext = () => {
    if (!contextDraft) return;
    const updatedMap = saveProjectContextRecord(scopeKey, contextDraft);
    setProjectContexts(updatedMap);
    setContextSavedBanner('Long-term project context saved.');
    window.setTimeout(() => setContextSavedBanner(null), 2600);
  };

  // Unified items for Projects & Context view
  const unifiedItems = useMemo(() => {
    type UnifiedEntry = {
      id: string;
      kind: 'projects' | 'chats' | 'studio' | 'research' | 'voice';
      kindLabel: string;
      title: string;
      subtitle: string;
      updatedAt: number;
      rawProject?: Project;
      rawConversation?: Conversation;
      rawCheckpoint?: StudioCheckpoint;
      rawReport?: ResearchReport;
      rawVoice?: VoiceSessionArchiveItem;
    };
    const items: UnifiedEntry[] = [];

    for (const p of projects) {
      const ctx = projectContexts[p.id];
      items.push({
        id: `project:${p.id}`,
        kind: 'projects',
        kindLabel: 'Project',
        title: p.name,
        subtitle: ctx?.objectives || p.description || 'Workspace project container',
        updatedAt: ctx?.updatedAt || p.updatedAt,
        rawProject: p,
      });
    }
    for (const c of conversations.slice(0, 40)) {
      items.push({
        id: `chat:${c.id}`,
        kind: 'chats',
        kindLabel: 'Conversation',
        title: c.title || 'Untitled conversation',
        subtitle: c.lastMessagePreview || `${c.messageCount} messages`,
        updatedAt: c.updatedAt,
        rawConversation: c,
      });
    }
    for (const cp of checkpoints.slice(0, 20)) {
      items.push({
        id: `studio:${cp.id}`,
        kind: 'studio',
        kindLabel: 'Studio Checkpoint',
        title: cp.label || 'Studio Snapshot',
        subtitle: `${cp.files.length} files · ${cp.prompt?.slice(0, 90) || 'Interactive workspace build'}`,
        updatedAt: cp.createdAt,
        rawCheckpoint: cp,
      });
    }
    for (const r of researchReports.slice(0, 20)) {
      items.push({
        id: `research:${r.id}`,
        kind: 'research',
        kindLabel: 'Research Dossier',
        title: r.topic,
        subtitle: `${r.sources.length} sources · ${(r.researchMode || r.depth).toUpperCase()}`,
        updatedAt: r.createdAt,
        rawReport: r,
      });
    }
    for (const v of voiceSessions.slice(0, 20)) {
      items.push({
        id: `voice:${v.id}`,
        kind: 'voice',
        kindLabel: 'Voice Session',
        title: v.title,
        subtitle: `${v.turns.length} spoken turns · ${v.voiceName}`,
        updatedAt: v.updatedAt,
        rawVoice: v,
      });
    }

    const q = projectQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        if (projectFilter === 'pinned' && !prefs.pinnedIds.includes(item.id)) return false;
        if (projectFilter !== 'all' && projectFilter !== 'pinned' && item.kind !== projectFilter) {
          return false;
        }
        if (q) {
          return (
            item.title.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q) ||
            item.kindLabel.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aPin = prefs.pinnedIds.includes(a.id) ? 1 : 0;
        const bPin = prefs.pinnedIds.includes(b.id) ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        return b.updatedAt - a.updatedAt;
      });
  }, [
    projects,
    projectContexts,
    conversations,
    checkpoints,
    researchReports,
    voiceSessions,
    projectFilter,
    projectQuery,
    prefs.pinnedIds,
  ]);

  // Universal Search results across all real workspace stores
  const universalResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    type SearchHit = {
      id: string;
      category: 'chats' | 'projects' | 'studio' | 'research' | 'files' | 'prompts' | 'saved' | 'voice';
      categoryLabel: string;
      title: string;
      snippet: string;
      timestamp: number;
      onOpen: () => void;
    };
    const hits: SearchHit[] = [];
    const matches = (haystack: string) => !q || haystack.toLowerCase().includes(q);

    if (searchCategory === 'all' || searchCategory === 'chats') {
      for (const c of conversations) {
        if (matches(`${c.title} ${c.lastMessagePreview}`)) {
          hits.push({
            id: `s-chat-${c.id}`,
            category: 'chats',
            categoryLabel: 'Conversation',
            title: c.title || 'Untitled conversation',
            snippet: c.lastMessagePreview || `${c.messageCount} messages`,
            timestamp: c.updatedAt,
            onOpen: () => {
              onSelectConversation(c.id);
              onClose();
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'projects') {
      for (const p of projects) {
        const ctx = projectContexts[p.id];
        if (matches(`${p.name} ${p.description} ${ctx?.objectives || ''} ${ctx?.techStack || ''}`)) {
          hits.push({
            id: `s-proj-${p.id}`,
            category: 'projects',
            categoryLabel: 'Project',
            title: p.name,
            snippet: ctx?.objectives || p.description || 'Project workspace',
            timestamp: p.updatedAt,
            onOpen: () => {
              setSection('projects');
              openContextEditor(p);
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'studio') {
      for (const cp of checkpoints) {
        if (matches(`${cp.label} ${cp.prompt || ''} ${cp.files.map((f) => f.path).join(' ')}`)) {
          hits.push({
            id: `s-studio-${cp.id}`,
            category: 'studio',
            categoryLabel: 'Studio Checkpoint',
            title: cp.label,
            snippet: `${cp.files.length} files · ${cp.prompt || 'Saved Studio snapshot'}`,
            timestamp: cp.createdAt,
            onOpen: () => {
              onClose();
              onOpenStudioWithDeliverable({
                files: cp.files.map((f) => ({ path: f.path, content: f.content })),
                projectType: 'app',
                prompt: cp.prompt,
              });
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'research') {
      for (const r of researchReports) {
        if (matches(`${r.topic} ${r.executiveSummary} ${r.keyFindings.map((k) => k.heading).join(' ')}`)) {
          hits.push({
            id: `s-res-${r.id}`,
            category: 'research',
            categoryLabel: 'Research Dossier',
            title: r.topic,
            snippet: r.executiveSummary.slice(0, 140),
            timestamp: r.createdAt,
            onOpen: () => {
              onClose();
              onOpenResearch();
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'files') {
      for (const d of uploadedDocs) {
        if (matches(`${d.name} ${d.summary || ''} ${d.kind}`)) {
          hits.push({
            id: `s-doc-${d.id}`,
            category: 'files',
            categoryLabel: 'Uploaded File',
            title: d.name,
            snippet: d.summary || `${d.kind.toUpperCase()} · ${(d.size / 1024).toFixed(1)} KB`,
            timestamp: d.createdAt,
            onOpen: () => {
              onClose();
              onOpenWorkspaceHub('files');
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'prompts') {
      for (const sp of savedPrompts) {
        if (matches(`${sp.title} ${sp.content}`)) {
          hits.push({
            id: `s-prompt-${sp.id}`,
            category: 'prompts',
            categoryLabel: 'Saved Prompt',
            title: sp.title,
            snippet: sp.content.slice(0, 140),
            timestamp: sp.updatedAt,
            onOpen: () => {
              onClose();
              onStartNewChatWithPrompt(sp.content);
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'saved') {
      for (const sa of savedAnswers) {
        if (matches(`${sa.title} ${sa.content} ${sa.mode}`)) {
          hits.push({
            id: `s-ans-${sa.id}`,
            category: 'saved',
            categoryLabel: 'Saved Answer',
            title: sa.title,
            snippet: sa.content.slice(0, 140),
            timestamp: sa.createdAt,
            onOpen: () => {
              onClose();
              onOpenWorkspaceHub('saved');
            },
          });
        }
      }
    }

    if (searchCategory === 'all' || searchCategory === 'voice') {
      for (const v of voiceSessions) {
        if (
          matches(
            `${v.title} ${v.turns.map((t) => t.content).join(' ')}`
          )
        ) {
          hits.push({
            id: `s-voice-${v.id}`,
            category: 'voice',
            categoryLabel: 'Voice Archive',
            title: v.title,
            snippet: `${v.turns.length} turns · ${v.turns[v.turns.length - 1]?.content.slice(0, 110) || ''}`,
            timestamp: v.updatedAt,
            onOpen: () => {
              onClose();
              onOpenVoiceMode(v);
            },
          });
        }
      }
    }

    return hits.sort((a, b) => b.timestamp - a.timestamp).slice(0, 50);
  }, [
    searchQuery,
    searchCategory,
    conversations,
    projects,
    projectContexts,
    checkpoints,
    researchReports,
    uploadedDocs,
    savedPrompts,
    savedAnswers,
    voiceSessions,
    onSelectConversation,
    onClose,
    onOpenStudioWithDeliverable,
    onOpenResearch,
    onOpenWorkspaceHub,
    onStartNewChatWithPrompt,
    onOpenVoiceMode,
  ]);

  const filteredDocs = useMemo(() => {
    if (fileFilter === 'all') return uploadedDocs;
    return uploadedDocs.filter((d) => d.kind === fileFilter);
  }, [uploadedDocs, fileFilter]);

  const activeTaskCount =
    tasks.filter((t) => t.status === 'running' || t.status === 'waiting_input').length +
    (studioBuildStatus.busy ? 1 : 0);

  if (!open) return null;

  const firstName = userName?.trim().split(/\s+/)[0] || 'Creator';

  const navItems: Array<{
    id: CommandCenterSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'overview', label: 'Command Home', icon: LayoutDashboard },
    {
      id: 'projects',
      label: 'Projects & Context',
      icon: FolderKanban,
      count: projects.length + conversations.length,
    },
    { id: 'tasks', label: 'Active Tasks', icon: Activity, count: activeTaskCount },
    { id: 'search', label: 'Universal Search', icon: Search },
    { id: 'files', label: 'Files & Assets', icon: Upload, count: uploadedDocs.length },
    { id: 'modules', label: 'APEXNOVA Modules', icon: Layers },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="command-center-title"
    >
      <div className="w-full max-w-6xl h-[96dvh] sm:h-[88dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] shadow-2xl overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-[#1E2B4A] bg-slate-50/80 dark:bg-[#0E1528] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-600/10 text-blue-600 dark:text-blue-400">
              <Cpu className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="command-center-title"
                  className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate"
                >
                  APEXNOVA Command Center
                </h2>
                <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
                  · Intelligence Core 2.0
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Autonomous multi-agent planning, unified workspace, and verified tool execution
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Simple / Advanced Experience Mode Switch */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#131C31] p-0.5 text-xs"
              role="group"
              aria-label="Interface complexity mode"
            >
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, experienceMode: 'simple' }))}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  prefs.experienceMode === 'simple'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Simple
              </button>
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, experienceMode: 'advanced' }))}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  prefs.experienceMode === 'advanced'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Advanced
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-[#1A2742] transition-colors"
              aria-label="Close Command Center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile navigation tabs */}
        <nav className="flex md:hidden items-center gap-1 overflow-x-auto px-3 py-2 border-b border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0D1426] shrink-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162038]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Main Workspace Split */}
        <div className="flex flex-1 min-h-0">
          {/* Desktop Left Rail */}
          <aside className="hidden md:flex w-56 flex-col justify-between border-r border-slate-200 dark:border-[#1E2B4A] bg-slate-50/60 dark:bg-[#0D1322] p-3 shrink-0">
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#162038]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Real workspace counts summary */}
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-3 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Workspace Inventory
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Chats</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {conversations.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Dossiers</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {researchReports.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Studio Builds</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {checkpoints.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">Voice Logs</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {voiceSessions.length}
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Main Content Area */}
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {/* SECTION 1: OVERVIEW + UNIVERSAL COMMAND BAR + AUTONOMOUS MULTI-AGENT */}
            {section === 'overview' && (
              <>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                      Good to see you, {firstName}.
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Describe a goal below to route directly to the right APEXNOVA module or launch an autonomous multi-agent workflow.
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {conversations.length} chats · {projects.length} projects · {voiceSessions.length} voice logs
                  </div>
                </div>

                {/* Universal AI Command Bar */}
                <form
                  onSubmit={handleCreateAutonomousPlan}
                  className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#10182B] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="apex-universal-command"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                    >
                      <Bot className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      Universal AI Command & Autonomous Agent Bar
                    </label>
                    {liveIntent && (
                      <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                        Auto-detected: {liveIntent.moduleLabel}
                      </span>
                    )}
                  </div>

                  <textarea
                    id="apex-universal-command"
                    rows={3}
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder="Ask anything, plan a full playable game, investigate an academic topic, engineer a web app, or draft a strategic report..."
                    className="w-full resize-none rounded-xl border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#0B1120] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() =>
                          setCommandInput(
                            'Build a playable neon asteroid defense arcade game with waves, power-ups, combo multiplier, and Web Audio sound effects'
                          )
                        }
                        className="underline decoration-dotted hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        Try game goal
                      </button>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCommandInput(
                            'Conduct academic research comparing solid-state battery electrolytes and manufacturing readiness in 2026'
                          )
                        }
                        className="underline decoration-dotted hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        Try research goal
                      </button>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCommandInput(
                            'Design an interactive budget & cash-flow dashboard web app with CSV export and live charts'
                          )
                        }
                        className="underline decoration-dotted hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        Try web app goal
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {liveIntent && (
                        <button
                          type="button"
                          onClick={() => handleSmartLaunch()}
                          disabled={planningBusy || executingBusy}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#141E36] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B2846] transition-colors whitespace-nowrap shrink-0"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                          {liveIntent.suggestedActionLabel}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={commandInput.trim().length < 3 || planningBusy || executingBusy}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        {planningBusy ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Planning Workflow...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Plan Autonomous Execution
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>

                {agentError && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                    {agentError}
                  </div>
                )}

                {/* Autonomous Multi-Agent Plan & User Approval Gate */}
                {activePlan && (
                  <section className="rounded-2xl border border-blue-500/30 bg-white dark:bg-[#10182B] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                          <ShieldCheck className="h-4 w-4" />
                          Autonomous Execution Plan · {activePlan.targetModuleLabel}
                        </div>
                        <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {activePlan.objective}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Activated Specialists:{' '}
                          {activePlan.selectedAgents
                            .map((a) => a.label || AGENT_LABELS[a.role] || a.role)
                            .join(' · ')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {executingBusy ? (
                          <button
                            type="button"
                            onClick={handleCancelActiveRun}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors whitespace-nowrap"
                          >
                            <Square className="h-3.5 w-3.5" />
                            Cancel Run
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setActivePlan(null);
                                setExecutionResult(null);
                              }}
                              className="rounded-xl border border-slate-200 dark:border-[#24355B] px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162038] transition-colors whitespace-nowrap"
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExecuteApprovedPlan(activePlan)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                            >
                              <Play className="h-3.5 w-3.5" />
                              {activePlan.requiresUserApproval
                                ? 'Approve & Execute Plan'
                                : 'Run Plan'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {activePlan.requiresUserApproval && !executionResult && (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                        <strong>Approval Gate:</strong>{' '}
                        {activePlan.approvalReason ||
                          'Review the ordered agent steps below before executing real generation and QA tools.'}
                      </div>
                    )}

                    {/* Ordered Agent Steps */}
                    <div className="divide-y divide-slate-200/80 dark:divide-[#1E2B4A] rounded-xl border border-slate-200 dark:border-[#1E2B4A]">
                      {activePlan.steps.map((step, idx) => (
                        <div key={step.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="mt-0.5 text-xs font-mono font-semibold text-slate-400 tabular-nums shrink-0">
                              {idx + 1}.
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {step.title}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  · {step.agentLabel || AGENT_LABELS[step.agent] || step.agent}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                {step.actionDetail}
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-medium shrink-0 whitespace-nowrap">
                            {executionResult ? (
                              <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Done
                              </span>
                            ) : executingBusy ? (
                              <span className="text-blue-600 dark:text-blue-400 inline-flex items-center gap-1">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Working
                              </span>
                            ) : (
                              <span className="text-slate-400">Queued</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Completed Deliverable & QA Assessment */}
                    {executionResult && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                            QA Verification:{' '}
                            {executionResult.qaAssessment.confidenceLabel === 'verified'
                              ? 'Verified'
                              : executionResult.qaAssessment.confidenceLabel === 'partially_verified'
                              ? 'Partially Verified'
                              : 'Review Recommended'}{' '}
                            ·{' '}
                            <span className="tabular-nums">
                              {(executionResult.durationMs / 1000).toFixed(1)}s
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {executionResult.studioDeliverable &&
                              executionResult.studioDeliverable.files.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenStudioWithDeliverable({
                                      files: executionResult.studioDeliverable!.files.map((f) => ({
                                        path: f.path,
                                        content: f.content,
                                      })),
                                      projectType:
                                        executionResult.executedModule === 'gameforge' ? 'game' : 'app',
                                      prompt: activePlanGoal || activePlan.objective,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                                >
                                  <Play className="h-3.5 w-3.5" />
                                  Launch Deliverable in Studio ({executionResult.studioDeliverable.files.length} files)
                                </button>
                              )}
                            {executionResult.researchDeliverable && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenResearch();
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                              >
                                <Globe className="h-3.5 w-3.5" />
                                Open Saved Dossier in Research Studio
                              </button>
                            )}
                            {executionResult.deliverableMarkdown && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onStartNewChatWithPrompt(
                                    `Continue working on this completed APEXNOVA Autonomous Agent output:\n\n${executionResult.deliverableMarkdown.slice(0, 3500)}`,
                                    'thinking'
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#24355B] bg-white dark:bg-[#131C31] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Continue in Chat
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {executionResult.summary}
                        </p>

                        {executionResult.qaAssessment.verifiedItems.length > 0 && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              Verified Checks:
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5">
                              {executionResult.qaAssessment.verifiedItems.map((c, i) => (
                                <li key={i}>{c}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {executionResult.qaAssessment.limitations.length > 0 && (
                          <div className="text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
                            <div className="font-semibold">Notes & Limitations:</div>
                            <ul className="list-disc pl-4 space-y-0.5">
                              {executionResult.qaAssessment.limitations.map((lim, i) => (
                                <li key={i}>{lim}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {executionResult.deliverableMarkdown && (
                          <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] p-3 text-xs text-slate-800 dark:text-slate-200 font-sans leading-relaxed">
                            {executionResult.deliverableMarkdown}
                          </pre>
                        )}
                      </div>
                    )}
                  </section>
                )}

                {/* Quick Actions Grid */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Quick Launch Actions
                    </h4>
                    <span className="text-xs text-slate-400">Direct entry into live tools</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      {
                        label: 'Build Playable Game',
                        sub: 'GameForge + V8 QA',
                        icon: Gamepad2,
                        onClick: () => {
                          onClose();
                          onOpenStudio('Build a complete, high-craft playable arcade game with menus, sound effects, particles, and progressive difficulty');
                        },
                      },
                      {
                        label: 'Deep Research',
                        sub: '4-mode live citations',
                        icon: Globe,
                        onClick: () => {
                          onClose();
                          onOpenResearch();
                        },
                      },
                      {
                        label: 'Coding Studio',
                        sub: 'Multi-file app & sandbox',
                        icon: Code2,
                        onClick: () => {
                          onClose();
                          onOpenStudio();
                        },
                      },
                      {
                        label: 'Creator Lab',
                        sub: 'Video storyboard & art',
                        icon: Video,
                        onClick: () => {
                          onClose();
                          onOpenCreatorLab();
                        },
                      },
                      {
                        label: 'Document & Decks',
                        sub: 'Reports, slides & sheets',
                        icon: FileText,
                        onClick: () => {
                          onClose();
                          onOpenDocumentStudio();
                        },
                      },
                      {
                        label: 'Voice Session',
                        sub: 'Hands-free + archive',
                        icon: Mic,
                        onClick: () => {
                          onClose();
                          onOpenVoiceMode();
                        },
                      },
                      {
                        label: 'Workspace Hub',
                        sub: 'Saved answers & voice logs',
                        icon: Bookmark,
                        onClick: () => {
                          onClose();
                          onOpenWorkspaceHub('saved');
                        },
                      },
                      {
                        label: 'Adaptive Settings',
                        sub: 'Models, speed & memory',
                        icon: Settings,
                        onClick: () => {
                          onClose();
                          onOpenSettings();
                        },
                      },
                    ].map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.label}
                          type="button"
                          onClick={action.onClick}
                          className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-3 text-left hover:border-blue-500/50 hover:bg-slate-50 dark:hover:bg-[#141F36] transition-colors"
                        >
                          <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1">
                            {action.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {action.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Continue Where You Left Off + Live Task Strip */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <section className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5" />
                        Continue Where You Left Off
                      </h4>
                      <button
                        type="button"
                        onClick={() => setSection('projects')}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="divide-y divide-slate-200/70 dark:divide-[#1E2B4A]">
                      {conversations.slice(0, 4).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onSelectConversation(c.id);
                            onClose();
                          }}
                          className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {c.title || 'Untitled conversation'}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {c.lastMessagePreview || `${c.messageCount} messages`}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {formatRelativeTime(c.updatedAt)}
                          </span>
                        </button>
                      ))}
                      {conversations.length === 0 && (
                        <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                          No conversations yet. Enter a goal above to begin.
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Activity className="h-3.5 w-3.5" />
                        Live Builds & Agent Tasks
                      </h4>
                      <button
                        type="button"
                        onClick={() => setSection('tasks')}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Task manager
                      </button>
                    </div>
                    <div className="space-y-2">
                      {studioBuildStatus.busy && (
                        <div className="rounded-xl border border-blue-500/35 bg-blue-50/70 dark:bg-blue-950/30 p-3">
                          <div className="flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-200">
                            <span className="flex items-center gap-1.5 truncate">
                              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                              {studioBuildStatus.label || 'Studio build running'}
                            </span>
                            <span className="tabular-nums">{Math.round(studioBuildStatus.progress)}%</span>
                          </div>
                        </div>
                      )}
                      {tasks.slice(0, 3).map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {t.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {t.statusDetail}
                            </div>
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0 capitalize">
                            {t.status.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                      {!studioBuildStatus.busy && tasks.length === 0 && (
                        <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                          No active background tasks. Plan an autonomous workflow or start a Studio build to track it here.
                        </p>
                      )}
                    </div>
                  </section>
                </div>

                {/* Advanced Mode Extra Inspection Panel */}
                {prefs.experienceMode === 'advanced' && (
                  <section className="rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0E1629] p-4 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Advanced Workspace Architecture
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-3">
                        <div className="text-slate-500 dark:text-slate-400">Pinned Items</div>
                        <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {prefs.pinnedIds.length}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-3">
                        <div className="text-slate-500 dark:text-slate-400">Long-Term Contexts</div>
                        <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {Object.keys(projectContexts).length}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-3">
                        <div className="text-slate-500 dark:text-slate-400">Saved Prompts</div>
                        <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {savedPrompts.length}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-3">
                        <div className="text-slate-500 dark:text-slate-400">Saved Answers</div>
                        <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {savedAnswers.length}
                        </div>
                      </div>
                    </div>
                  </section>
                )}
              </>
            )}

            {/* SECTION 2: UNIFIED PROJECTS & LONG-TERM PROJECT CONTEXT */}
            {section === 'projects' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Unified Projects & Long-Term Context
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Manage projects, conversations, Studio checkpoints, research dossiers, and voice logs in one place.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={projectQuery}
                      onChange={(e) => setProjectQuery(e.target.value)}
                      placeholder="Filter workspace items..."
                      className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                </div>

                {/* Filter bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      ['all', 'All'],
                      ['pinned', 'Pinned'],
                      ['projects', 'Projects'],
                      ['chats', 'Conversations'],
                      ['studio', 'Studio Checkpoints'],
                      ['research', 'Research Dossiers'],
                      ['voice', 'Voice Archives'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setProjectFilter(id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        projectFilter === id
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162038]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Long-Term Project Context Editor Drawer */}
                {editingContextProjectId && contextDraft && (
                  <div className="rounded-2xl border border-blue-500/35 bg-blue-50/40 dark:bg-[#101A33] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Long-Term Project Context:{' '}
                          {projects.find((p) => p.id === editingContextProjectId)?.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Injected into APEXNOVA autonomous planning so goals, stack, decisions, and bugs stay consistent.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingContextProjectId(null);
                          setContextDraft(null);
                        }}
                        className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                      >
                        Close
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Objectives</span>
                        <textarea
                          rows={2}
                          value={contextDraft.objectives}
                          onChange={(e) =>
                            setContextDraft((d) => (d ? { ...d, objectives: e.target.value } : d))
                          }
                          placeholder="Primary goals and success criteria..."
                          className="w-full rounded-lg border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#0B1120] p-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Tech Stack & Tools
                        </span>
                        <textarea
                          rows={2}
                          value={contextDraft.techStack}
                          onChange={(e) =>
                            setContextDraft((d) => (d ? { ...d, techStack: e.target.value } : d))
                          }
                          placeholder="React, TypeScript, Canvas 2D, Express..."
                          className="w-full rounded-lg border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#0B1120] p-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Key Decisions & Design Preferences
                        </span>
                        <textarea
                          rows={2}
                          value={contextDraft.decisions}
                          onChange={(e) =>
                            setContextDraft((d) => (d ? { ...d, decisions: e.target.value } : d))
                          }
                          placeholder="Architectural decisions, visual constraints..."
                          className="w-full rounded-lg border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#0B1120] p-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Known Bugs & Latest Test Summary
                        </span>
                        <textarea
                          rows={2}
                          value={contextDraft.knownBugs}
                          onChange={(e) =>
                            setContextDraft((d) => (d ? { ...d, knownBugs: e.target.value } : d))
                          }
                          placeholder="Open defects, QA checks, next verification steps..."
                          className="w-full rounded-lg border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#0B1120] p-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-emerald-600 dark:text-emerald-400">
                        {contextSavedBanner || ''}
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveProjectContext}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save Project Context
                      </button>
                    </div>
                  </div>
                )}

                {/* Unified list */}
                <div className="divide-y divide-slate-200/80 dark:divide-[#1E2B4A] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B]">
                  {unifiedItems.map((item) => {
                    const isPinned = prefs.pinnedIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-blue-600 dark:text-blue-400">
                              {item.kindLabel}
                            </span>
                            <span>·</span>
                            <span className="tabular-nums">{formatRelativeTime(item.updatedAt)}</span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.subtitle}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePin(item.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-[#24355B] text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-colors"
                            title={isPinned ? 'Unpin' : 'Pin to top'}
                          >
                            {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                          </button>

                          {item.rawProject && (
                            <button
                              type="button"
                              onClick={() => openContextEditor(item.rawProject!)}
                              className="rounded-lg border border-slate-200 dark:border-[#24355B] bg-slate-50 dark:bg-[#141E36] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B2846] whitespace-nowrap"
                            >
                              Edit Context
                            </button>
                          )}
                          {item.rawConversation && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectConversation(item.rawConversation!.id);
                                onClose();
                              }}
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                            >
                              Open Chat
                            </button>
                          )}
                          {item.rawCheckpoint && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenStudioWithDeliverable({
                                  files: item.rawCheckpoint!.files.map((f) => ({
                                    path: f.path,
                                    content: f.content,
                                  })),
                                  projectType: 'app',
                                  prompt: item.rawCheckpoint!.prompt,
                                });
                              }}
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                            >
                              Load in Studio
                            </button>
                          )}
                          {item.rawReport && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenResearch();
                              }}
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                            >
                              Open Research
                            </button>
                          )}
                          {item.rawVoice && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenVoiceMode(item.rawVoice);
                              }}
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                            >
                              Continue Voice
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {unifiedItems.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No matching workspace items found.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 3: ACTIVE TASK MANAGER */}
            {section === 'tasks' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Active Task Manager
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Honest execution status for live Studio builds and Autonomous Agent runs.
                    </p>
                  </div>
                  {tasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTasks((prev) => prev.filter((t) => t.status === 'running'))}
                      className="rounded-lg border border-slate-200 dark:border-[#24355B] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162038]"
                    >
                      Clear Finished Tasks
                    </button>
                  )}
                </div>

                {studioBuildStatus.busy && (
                  <div className="rounded-2xl border border-blue-500/35 bg-blue-50/70 dark:bg-[#101C36] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-200">
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Live Studio Build · {studioBuildStatus.label || 'Processing project files'}
                      </span>
                      <span className="tabular-nums">{Math.round(studioBuildStatus.progress)}%</span>
                    </div>
                    <div className="text-xs text-blue-700/80 dark:text-blue-300/80">
                      {studioBuildStatus.logs[studioBuildStatus.logs.length - 1]?.message ||
                        'Executing verification pipeline...'}
                    </div>
                  </div>
                )}

                <div className="divide-y divide-slate-200/80 dark:divide-[#1E2B4A] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B]">
                  {tasks.map((task) => (
                    <div key={task.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {ROUTE_TARGET_LABELS[task.routeTarget]}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="capitalize font-medium text-slate-600 dark:text-slate-300">
                            {task.status.replace('_', ' ')}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-400 tabular-nums">
                            {formatRelativeTime(task.updatedAt)}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {task.title}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {task.statusDetail}
                        </div>
                        {task.agents.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Agents: {task.agents.join(' · ')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setCommandInput(task.goal);
                            setSection('overview');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#24355B] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#162038]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Load Goal
                        </button>
                        <button
                          type="button"
                          onClick={() => setTasks((prev) => prev.filter((t) => t.id !== task.id))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                          aria-label="Delete task record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {tasks.length === 0 && !studioBuildStatus.busy && (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No tasks recorded yet. Plan an autonomous workflow on Command Home to see tracked execution here.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 4: UNIVERSAL SEARCH */}
            {section === 'search' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Universal Workspace Search
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Search across conversations, projects, Studio checkpoints, research dossiers, files, saved prompts, saved answers, and voice transcripts.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    recordSearch(searchQuery);
                  }}
                  className="relative"
                >
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search everything in APEXNOVA..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[#24355B] bg-white dark:bg-[#10182B] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </form>

                {prefs.recentSearches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Recent:</span>
                    {prefs.recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSearchQuery(term)}
                        className="underline decoration-dotted hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      ['all', 'All'],
                      ['chats', 'Chats'],
                      ['projects', 'Projects'],
                      ['studio', 'Studio'],
                      ['research', 'Research'],
                      ['files', 'Files'],
                      ['prompts', 'Prompts'],
                      ['saved', 'Saved Answers'],
                      ['voice', 'Voice'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSearchCategory(id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        searchCategory === id
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-[#1E2B4A] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B]">
                  {universalResults.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        if (searchQuery.trim()) recordSearch(searchQuery);
                        hit.onOpen();
                      }}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-[#152038] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                          {hit.categoryLabel}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {hit.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {hit.snippet}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatRelativeTime(hit.timestamp)}
                      </span>
                    </button>
                  ))}
                  {universalResults.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No results matched your filter.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 5: ASSET & FILE LIBRARY */}
            {section === 'files' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Files & Asset Library
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Inspect uploaded documents, spreadsheets, PDFs, and images, or send them straight to APEXNOVA for analysis.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWorkspaceHub('files');
                    }}
                    className="rounded-lg border border-slate-200 dark:border-[#24355B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#162038]"
                  >
                    Open Full File Hub
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(['all', 'document', 'pdf', 'spreadsheet', 'image', 'text'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setFileFilter(kind)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap shrink-0 ${
                        fileFilter === kind
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {kind}
                    </button>
                  ))}
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-[#1E2B4A] rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B]">
                  {filteredDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {doc.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {doc.kind.toUpperCase()} ·{' '}
                          <span className="tabular-nums">{(doc.size / 1024).toFixed(1)} KB</span> ·{' '}
                          {formatRelativeTime(doc.createdAt)}
                        </div>
                        {doc.summary && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                            {doc.summary}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onStartNewChatWithPrompt(
                              `Perform a thorough analysis of my uploaded file "${doc.name}".\nContext summary: ${doc.summary || 'Uploaded workspace file'}`,
                              'thinking'
                            );
                          }}
                          className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                        >
                          Analyze
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onStartNewChatWithPrompt(
                              `Summarize key insights and action items from "${doc.name}".\nContext summary: ${doc.summary || ''}`,
                              'research'
                            );
                          }}
                          className="rounded-lg border border-slate-200 dark:border-[#24355B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                        >
                          Summarize
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteUploadedDoc(doc.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                          aria-label={`Delete ${doc.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {filteredDocs.length === 0 && (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No uploaded files in this category yet. Attach files in Chat or Workspace Hub to manage them here.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 6: APEXNOVA MODULES DIRECTORY */}
            {section === 'modules' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    APEXNOVA Intelligence Modules
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Specialized engines unified under one operating environment.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {[
                    {
                      name: 'APEXNOVA Genius',
                      desc: 'Deep multi-step reasoning, mathematical verification, and complex strategy synthesis.',
                      icon: Compass,
                      cta: 'Launch Genius Chat',
                      action: () => {
                        onClose();
                        onStartNewChatWithPrompt('', 'thinking');
                      },
                    },
                    {
                      name: 'APEXNOVA GameForge',
                      desc: 'Complete playable HTML5/Canvas/3D games with real V8 syntax verification and auto-repair.',
                      icon: Gamepad2,
                      cta: 'Open GameForge',
                      action: () => {
                        onClose();
                        onOpenStudio('Create a complete, polished playable game with title screen, audio, score, and game-over restart');
                      },
                    },
                    {
                      name: 'APEXNOVA Coding Studio',
                      desc: 'Multi-file software engineering, interactive live previews, fullscreen testing, and ZIP export.',
                      icon: Code2,
                      cta: 'Open Coding Studio',
                      action: () => {
                        onClose();
                        onOpenStudio();
                      },
                    },
                    {
                      name: 'APEXNOVA FactCheck & Research',
                      desc: '4-mode live web research (Quick, Detailed, Academic, Technical) with honest source verification.',
                      icon: Globe,
                      cta: 'Open Research Studio',
                      action: () => {
                        onClose();
                        onOpenResearch();
                      },
                    },
                    {
                      name: 'APEXNOVA Creator Lab',
                      desc: 'Coherent visual-bible video storyboards, concept art, image generation, and creative campaigns.',
                      icon: Video,
                      cta: 'Open Creator Lab',
                      action: () => {
                        onClose();
                        onOpenCreatorLab();
                      },
                    },
                    {
                      name: 'APEXNOVA Document Studio',
                      desc: 'Structured executive reports, presentations, business plans, and formatted exports.',
                      icon: FileText,
                      cta: 'Open Document Studio',
                      action: () => {
                        onClose();
                        onOpenDocumentStudio();
                      },
                    },
                  ].map((mod) => {
                    const Icon = mod.icon;
                    return (
                      <div
                        key={mod.name}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#10182B] p-4 space-y-4"
                      >
                        <div className="space-y-2">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-[#24355B] bg-slate-50 dark:bg-[#141F36] text-blue-600 dark:text-blue-400">
                            <Icon className="h-4.5 w-4.5" />
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {mod.name}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            {mod.desc}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={mod.action}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#24355B] bg-slate-50 dark:bg-[#141E36] hover:bg-blue-600 hover:border-blue-600 hover:text-white px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                        >
                          {mod.cta}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
