export type CommandCenterTaskStatus =
  | 'queued'
  | 'running'
  | 'waiting_input'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type CommandCenterRouteTarget =
  | 'gameforge'
  | 'coding_studio'
  | 'research_studio'
  | 'creator_lab'
  | 'documents'
  | 'genius_chat';

export interface CommandCenterTask {
  id: string;
  title: string;
  goal: string;
  routeTarget: CommandCenterRouteTarget;
  status: CommandCenterTaskStatus;
  statusDetail: string;
  agents: string[];
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  resultSummary?: string;
  errorMessage?: string;
}

export interface ProjectLongTermContext {
  projectId: string;
  objectives: string;
  techStack: string;
  decisions: string;
  designPreferences: string;
  outstandingTasks: string;
  knownBugs: string;
  lastTestSummary: string;
  updatedAt: number;
}

export interface CommandCenterPrefs {
  experienceMode: 'simple' | 'advanced';
  pinnedIds: string[];
  recentSearches: string[];
  showQuickActions: boolean;
  showActiveTasks: boolean;
  showModulesGrid: boolean;
}

const TASKS_PREFIX = 'apexnova_cc_tasks_v1_';
const PROJECT_CTX_PREFIX = 'apexnova_cc_project_ctx_v1_';
const PREFS_PREFIX = 'apexnova_cc_prefs_v1_';

const DEFAULT_PREFS: CommandCenterPrefs = {
  experienceMode: 'simple',
  pinnedIds: [],
  recentSearches: [],
  showQuickActions: true,
  showActiveTasks: true,
  showModulesGrid: true,
};

export function loadCommandCenterTasks(scopeKey = 'guest'): CommandCenterTask[] {
  try {
    const raw = window.localStorage.getItem(`${TASKS_PREFIX}${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is CommandCenterTask => Boolean(t && typeof t.id === 'string' && typeof t.title === 'string'))
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function saveCommandCenterTasks(scopeKey: string, tasks: CommandCenterTask[]): void {
  try {
    window.localStorage.setItem(`${TASKS_PREFIX}${scopeKey}`, JSON.stringify(tasks.slice(0, 30)));
  } catch {
    // ignore storage quota
  }
}

export function loadCommandCenterPrefs(scopeKey = 'guest'): CommandCenterPrefs {
  try {
    const raw = window.localStorage.getItem(`${PREFS_PREFIX}${scopeKey}`);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<CommandCenterPrefs>;
    return {
      experienceMode: parsed.experienceMode === 'advanced' ? 'advanced' : 'simple',
      pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds.map(String).slice(0, 40) : [],
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches.map(String).slice(0, 10) : [],
      showQuickActions: parsed.showQuickActions !== false,
      showActiveTasks: parsed.showActiveTasks !== false,
      showModulesGrid: parsed.showModulesGrid !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveCommandCenterPrefs(scopeKey: string, prefs: CommandCenterPrefs): void {
  try {
    window.localStorage.setItem(`${PREFS_PREFIX}${scopeKey}`, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadProjectContextMap(scopeKey = 'guest'): Record<string, ProjectLongTermContext> {
  try {
    const raw = window.localStorage.getItem(`${PROJECT_CTX_PREFIX}${scopeKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProjectContextRecord(
  scopeKey: string,
  record: ProjectLongTermContext
): Record<string, ProjectLongTermContext> {
  const current = loadProjectContextMap(scopeKey);
  const next = {
    ...current,
    [record.projectId]: { ...record, updatedAt: Date.now() },
  };
  try {
    window.localStorage.setItem(`${PROJECT_CTX_PREFIX}${scopeKey}`, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteProjectContextRecord(
  scopeKey: string,
  projectId: string
): Record<string, ProjectLongTermContext> {
  const current = loadProjectContextMap(scopeKey);
  delete current[projectId];
  try {
    window.localStorage.setItem(`${PROJECT_CTX_PREFIX}${scopeKey}`, JSON.stringify(current));
  } catch {
    // ignore
  }
  return current;
}

export interface IntentRouteSuggestion {
  target: CommandCenterRouteTarget;
  moduleLabel: string;
  reason: string;
  suggestedActionLabel: string;
}

/**
 * Deterministic instant client-side intent classifier for the Universal Command Bar.
 * Routes immediately without latency while Autonomous Agent Planning handles multi-step orchestration.
 */
export function classifyCommandIntent(input: string): IntentRouteSuggestion {
  const lower = input.toLowerCase();
  if (
    /\b(game|arcade|shooter|platformer|racing|rpg|roguelike|chess|puzzle|snake|tetris|3d game|2d game|boss fight|playable|level)\b/i.test(
      lower
    )
  ) {
    return {
      target: 'gameforge',
      moduleLabel: 'APEXNOVA GameForge',
      reason: 'Detected playable game design & interactive mechanics request',
      suggestedActionLabel: 'Launch in GameForge Studio',
    };
  }
  if (
    /\b(video|reel|trailer|storyboard|animation|film|cinematic|poster|image|artwork|logo|music|soundtrack|3d scene)\b/i.test(
      lower
    )
  ) {
    return {
      target: 'creator_lab',
      moduleLabel: 'APEXNOVA Creator Lab',
      reason: 'Detected visual, video storyboard, or creative production brief',
      suggestedActionLabel: 'Open in Creator Lab',
    };
  }
  if (
    /\b(research|paper|study|literature|sources|citations|fact check|verify|compare studies|academic|evidence|scientific|latest discoveries)\b/i.test(
      lower
    )
  ) {
    return {
      target: 'research_studio',
      moduleLabel: 'APEXNOVA FactCheck & Research',
      reason: 'Detected multi-source investigation or factual verification request',
      suggestedActionLabel: 'Investigate in Research Studio',
    };
  }
  if (
    /\b(website|web app|landing page|portfolio|dashboard|saas|debug|fix bug|code|refactor|python|typescript|javascript|react|api|calculator|app)\b/i.test(
      lower
    )
  ) {
    return {
      target: 'coding_studio',
      moduleLabel: 'APEXNOVA Coding Studio',
      reason: 'Detected software, website, or application engineering task',
      suggestedActionLabel: 'Build in Coding Studio',
    };
  }
  if (
    /\b(document|proposal|resume|business plan|presentation|slide deck|spreadsheet|excel|report|essay|spec)\b/i.test(
      lower
    )
  ) {
    return {
      target: 'documents',
      moduleLabel: 'APEXNOVA Document & Deck Studio',
      reason: 'Detected structured document, presentation, or spreadsheet creation request',
      suggestedActionLabel: 'Create in Document Studio',
    };
  }
  return {
    target: 'genius_chat',
    moduleLabel: 'APEXNOVA Genius',
    reason: 'Detected complex reasoning, strategy, or direct problem-solving prompt',
    suggestedActionLabel: 'Solve with APEXNOVA Genius',
  };
}
