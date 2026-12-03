import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_EXPERIENCE_PREFS,
  DEFAULT_USER_SETTINGS,
  type AIModeId,
  type BrainstormCard,
  type ChatMessage,
  type ChecklistItem,
  type Conversation,
  type EnergyLevel,
  type ExperiencePreferences,
  type MemoryItem,
  type PlannerTask,
  type PlannerTaskKind,
  type Project,
  type ProjectCategory,
  type ResearchReport,
  type SavedAnswer,
  type SavedPrompt,
  type StudioFile,
  type UploadedDocRecord,
  type UserSettings,
} from '../types/apex';

const LOCAL_KEYS = {
  settings: 'apexnova_settings_v1',
  projects: 'apexnova_projects_v1',
  conversations: 'apexnova_conversations_v1',
  messagesPrefix: 'apexnova_messages_v1_',
  memories: 'apexnova_memories_v1',
  prompts: 'apexnova_prompts_v1',
  plannerTasks: 'apexnova_planner_tasks_v1',
  termsAccepted: 'apexnova_terms_accepted_v1',
  activityStats: 'apexnova_activity_stats_v1',
};

export interface LocalActivityStats {
  activeDays: string[];
  totalMessages: number;
  totalBuilds: number;
}

export function loadLocalActivityStats(): LocalActivityStats {
  return readLocal<LocalActivityStats>(LOCAL_KEYS.activityStats, {
    activeDays: [],
    totalMessages: 0,
    totalBuilds: 0,
  });
}

export function recordLocalActivity(opts: { didBuild?: boolean } = {}): LocalActivityStats {
  const today = new Date().toISOString().slice(0, 10);
  const current = loadLocalActivityStats();
  const daySet = new Set(current.activeDays);
  daySet.add(today);
  const next: LocalActivityStats = {
    activeDays: Array.from(daySet).sort().slice(-365),
    totalMessages: current.totalMessages + 1,
    totalBuilds: current.totalBuilds + (opts.didBuild ? 1 : 0),
  };
  writeLocal(LOCAL_KEYS.activityStats, next);
  return next;
}

export function computeStreakDays(activeDays: string[]): number {
  if (!activeDays || activeDays.length === 0) return 0;
  const set = new Set(activeDays);
  const d = new Date();
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const key = d.toISOString().slice(0, 10);
    if (set.has(key)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else if (i === 0) {
      // Allow yesterday's streak to remain active until end of today
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function createSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors cleanly
  }
}

// ---------- Local Storage Helpers (Guest Mode) ----------

export function loadLocalSettings(): UserSettings {
  return { ...DEFAULT_USER_SETTINGS, ...readLocal<Partial<UserSettings>>(LOCAL_KEYS.settings, {}) };
}

export function saveLocalSettings(settings: UserSettings): void {
  writeLocal(LOCAL_KEYS.settings, settings);
}

export function loadLocalProjects(): Project[] {
  return readLocal<Project[]>(LOCAL_KEYS.projects, []);
}

export function saveLocalProjects(projects: Project[]): void {
  writeLocal(LOCAL_KEYS.projects, projects);
}

export function loadLocalConversations(): Conversation[] {
  return readLocal<Conversation[]>(LOCAL_KEYS.conversations, []);
}

export function saveLocalConversations(conversations: Conversation[]): void {
  writeLocal(LOCAL_KEYS.conversations, conversations);
}

export function loadLocalMessages(conversationId: string): ChatMessage[] {
  return readLocal<ChatMessage[]>(`${LOCAL_KEYS.messagesPrefix}${conversationId}`, []);
}

export function saveLocalMessages(conversationId: string, messages: ChatMessage[]): void {
  writeLocal(`${LOCAL_KEYS.messagesPrefix}${conversationId}`, messages);
}

export function deleteLocalMessages(conversationId: string): void {
  try {
    localStorage.removeItem(`${LOCAL_KEYS.messagesPrefix}${conversationId}`);
  } catch {
    // ignore
  }
}

export function loadLocalMemories(): MemoryItem[] {
  return readLocal<MemoryItem[]>(LOCAL_KEYS.memories, []);
}

export function saveLocalMemories(memories: MemoryItem[]): void {
  writeLocal(LOCAL_KEYS.memories, memories);
}

export function loadLocalPrompts(): SavedPrompt[] {
  return readLocal<SavedPrompt[]>(LOCAL_KEYS.prompts, []);
}

export function saveLocalPrompts(prompts: SavedPrompt[]): void {
  writeLocal(LOCAL_KEYS.prompts, prompts);
}

export function loadLocalPlannerTasks(): PlannerTask[] {
  return readLocal<PlannerTask[]>(LOCAL_KEYS.plannerTasks, []);
}

export function saveLocalPlannerTasks(tasks: PlannerTask[]): void {
  writeLocal(LOCAL_KEYS.plannerTasks, tasks);
}

export function loadLocalTermsAccepted(): { version: string; acceptedAt: number } | null {
  return readLocal<{ version: string; acceptedAt: number } | null>(LOCAL_KEYS.termsAccepted, null);
}

export function saveLocalTermsAccepted(version: string, acceptedAt: number): void {
  writeLocal(LOCAL_KEYS.termsAccepted, { version, acceptedAt });
}

export function clearAllLocalData(): void {
  const convs = loadLocalConversations();
  for (const c of convs) {
    deleteLocalMessages(c.id);
  }
  Object.values(LOCAL_KEYS).forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
}

// ---------- Firestore Cloud Persistence (Authenticated Mode) ----------

function clampStr(str: string, max: number): string {
  return (str ?? '').slice(0, max);
}

export async function upsertUserSettingsCloud(uid: string, settings: UserSettings): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    const payload: Record<string, unknown> = {
      theme: settings.theme,
      defaultModel: clampStr(settings.defaultModel || 'apexnova-turbo', 64),
      defaultMode: settings.defaultMode,
      personality: settings.personality,
      responseLength: settings.responseLength,
      customInstructions: clampStr(settings.customInstructions, 4000),
      memoryEnabled: Boolean(settings.memoryEnabled),
      voiceName: settings.voiceName,
      autoSpeak: Boolean(settings.autoSpeak),
      updatedAt: serverTimestamp(),
    };
    if (typeof settings.termsAcceptedVersion === 'string' && settings.termsAcceptedVersion.trim()) {
      payload.termsAcceptedVersion = clampStr(settings.termsAcceptedVersion.trim(), 32);
    }
    if (typeof settings.termsAcceptedAt === 'number' && settings.termsAcceptedAt > 0) {
      payload.termsAcceptedAt = Math.min(9999999999999, Math.round(settings.termsAcceptedAt));
    }
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeUserSettingsCloud(
  uid: string,
  onChange: (settings: UserSettings) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onChange({
        theme: d.theme === 'light' ? 'light' : 'dark',
        defaultModel: typeof d.defaultModel === 'string' ? d.defaultModel : DEFAULT_USER_SETTINGS.defaultModel,
        defaultMode: (d.defaultMode as AIModeId) || DEFAULT_USER_SETTINGS.defaultMode,
        personality: d.personality || DEFAULT_USER_SETTINGS.personality,
        responseLength: d.responseLength || DEFAULT_USER_SETTINGS.responseLength,
        customInstructions: typeof d.customInstructions === 'string' ? d.customInstructions : '',
        memoryEnabled: typeof d.memoryEnabled === 'boolean' ? d.memoryEnabled : true,
        voiceName: d.voiceName || 'Kore',
        autoSpeak: Boolean(d.autoSpeak),
        termsAcceptedVersion:
          typeof d.termsAcceptedVersion === 'string' ? d.termsAcceptedVersion : undefined,
        termsAcceptedAt: typeof d.termsAcceptedAt === 'number' ? d.termsAcceptedAt : undefined,
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeProjectsCloud(
  uid: string,
  onChange: (projects: Project[]) => void
): Unsubscribe {
  const path = `users/${uid}/projects`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: Project[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            description: String(data.description ?? ''),
            instructions: String(data.instructions ?? ''),
            color: String(data.color ?? '#2E7BFF'),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createProjectCloud(uid: string, project: Project): Promise<void> {
  const path = `users/${uid}/projects/${project.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', project.id), {
      id: project.id,
      ownerId: uid,
      name: clampStr(project.name.trim() || 'Untitled Project', 100),
      description: clampStr(project.description, 500),
      instructions: clampStr(project.instructions, 4000),
      color: clampStr(project.color || '#2E7BFF', 24),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProjectCloud(uid: string, project: Project): Promise<void> {
  const path = `users/${uid}/projects/${project.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', project.id), {
      name: clampStr(project.name.trim() || 'Untitled Project', 100),
      description: clampStr(project.description, 500),
      instructions: clampStr(project.instructions, 4000),
      color: clampStr(project.color || '#2E7BFF', 24),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProjectCloud(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeConversationsCloud(
  uid: string,
  onChange: (conversations: Conversation[]) => void
): Unsubscribe {
  const path = `users/${uid}/conversations`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: Conversation[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            projectId: String(data.projectId ?? ''),
            title: String(data.title ?? 'New Conversation'),
            mode: (data.mode as AIModeId) || 'instant',
            model: String(data.model ?? 'apexnova-max-2'),
            pinned: Boolean(data.pinned),
            messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
            lastMessagePreview: String(data.lastMessagePreview ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        });
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createConversationCloud(uid: string, conv: Conversation): Promise<void> {
  const path = `users/${uid}/conversations/${conv.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conv.id), {
      id: conv.id,
      ownerId: uid,
      projectId: clampStr(conv.projectId || '', 128),
      title: clampStr(conv.title.trim() || 'New Conversation', 200),
      mode: conv.mode,
      model: clampStr(conv.model || 'apexnova-max-2', 64),
      pinned: Boolean(conv.pinned),
      messageCount: Math.max(0, Math.min(10000, Math.floor(conv.messageCount))),
      lastMessagePreview: clampStr(conv.lastMessagePreview, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateConversationActivityCloud(
  uid: string,
  convId: string,
  patch: {
    title: string;
    mode: AIModeId;
    model: string;
    messageCount: number;
    lastMessagePreview: string;
  }
): Promise<void> {
  const path = `users/${uid}/conversations/${convId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), {
      title: clampStr(patch.title.trim() || 'New Conversation', 200),
      mode: patch.mode,
      model: clampStr(patch.model || 'apexnova-max-2', 64),
      messageCount: Math.max(0, Math.min(10000, Math.floor(patch.messageCount))),
      lastMessagePreview: clampStr(patch.lastMessagePreview, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateConversationMetaCloud(
  uid: string,
  convId: string,
  patch: { title: string; pinned: boolean; projectId: string }
): Promise<void> {
  const path = `users/${uid}/conversations/${convId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), {
      title: clampStr(patch.title.trim() || 'New Conversation', 200),
      pinned: Boolean(patch.pinned),
      projectId: clampStr(patch.projectId || '', 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteConversationCloud(uid: string, convId: string): Promise<void> {
  const msgPath = `users/${uid}/conversations/${convId}/messages`;
  const convPath = `users/${uid}/conversations/${convId}`;
  try {
    const q = query(
      collection(db, msgPath),
      where('ownerId', '==', uid),
      where('conversationId', '==', convId)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'conversations', convId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}

export function subscribeMessagesCloud(
  uid: string,
  conversationId: string,
  onChange: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    where('conversationId', '==', conversationId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            conversationId,
            role: data.role === 'assistant' ? ('assistant' as const) : ('user' as const),
            content: String(data.content ?? ''),
            mode: (data.mode as AIModeId) || 'instant',
            model: String(data.model ?? ''),
            sources: Array.isArray(data.sources) ? data.sources : [],
            attachments: Array.isArray(data.attachments) ? data.attachments : [],
            chartSpec: String(data.chartSpec ?? ''),
            thinkingNotes: String(data.thinkingNotes ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => a.createdAt - b.createdAt);
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveMessageCloud(uid: string, msg: ChatMessage): Promise<void> {
  const path = `users/${uid}/conversations/${msg.conversationId}/messages/${msg.id}`;
  const cleanSources = (msg.sources ?? []).slice(0, 20).map((s) => ({
    title: clampStr(s.title, 200),
    uri: clampStr(s.uri, 1000),
    domain: clampStr(s.domain ?? '', 120),
  }));
  const cleanAttachments = (msg.attachments ?? []).slice(0, 5).map((a) => ({
    id: clampStr(a.id, 64),
    name: clampStr(a.name, 200),
    mimeType: clampStr(a.mimeType, 120),
    size: Number(a.size) || 0,
    kind: a.kind,
    summary: clampStr(a.summary ?? '', 300),
  }));
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', msg.conversationId, 'messages', msg.id), {
      id: msg.id,
      ownerId: uid,
      conversationId: msg.conversationId,
      role: msg.role,
      content: clampStr(msg.content, 120000),
      mode: msg.mode,
      model: clampStr(msg.model, 64),
      sources: cleanSources,
      attachments: cleanAttachments,
      chartSpec: clampStr(msg.chartSpec ?? '', 50000),
      thinkingNotes: clampStr(msg.thinkingNotes ?? '', 12000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMessageCloud(
  uid: string,
  conversationId: string,
  messageId: string
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeMemoriesCloud(
  uid: string,
  onChange: (memories: MemoryItem[]) => void
): Unsubscribe {
  const path = `users/${uid}/memories`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: MemoryItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            content: String(data.content ?? ''),
            category: (data.category as MemoryItem['category']) || 'preference',
            sourceConversationId: String(data.sourceConversationId ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createMemoryCloud(uid: string, mem: MemoryItem): Promise<void> {
  const path = `users/${uid}/memories/${mem.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'memories', mem.id), {
      id: mem.id,
      ownerId: uid,
      content: clampStr(mem.content.trim(), 1000),
      category: mem.category,
      sourceConversationId: clampStr(mem.sourceConversationId || '', 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMemoryCloud(
  uid: string,
  memoryId: string,
  patch: { content: string; category: MemoryItem['category'] }
): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'memories', memoryId), {
      content: clampStr(patch.content.trim(), 1000),
      category: patch.category,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemoryCloud(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribePromptsCloud(
  uid: string,
  onChange: (prompts: SavedPrompt[]) => void
): Unsubscribe {
  const path = `users/${uid}/prompts`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: SavedPrompt[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            content: String(data.content ?? ''),
            mode: (data.mode as AIModeId) || 'instant',
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createPromptCloud(uid: string, prompt: SavedPrompt): Promise<void> {
  const path = `users/${uid}/prompts/${prompt.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'prompts', prompt.id), {
      id: prompt.id,
      ownerId: uid,
      title: clampStr(prompt.title.trim(), 120),
      content: clampStr(prompt.content.trim(), 4000),
      mode: prompt.mode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deletePromptCloud(uid: string, promptId: string): Promise<void> {
  const path = `users/${uid}/prompts/${promptId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'prompts', promptId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Direct User Feedback & Owner Inbox (Firestore) ----------

export async function submitFeedbackCloud(params: {
  senderUid: string;
  senderName: string;
  senderEmail: string;
  category: 'feature' | 'bug' | 'improvement' | 'praise' | 'other';
  rating: number;
  subject: string;
  message: string;
  pageContext: string;
}): Promise<string> {
  const id = createSafeId('fb');
  const path = `feedback/${id}`;
  try {
    await setDoc(doc(db, 'feedback', id), {
      id,
      senderUid: clampStr(params.senderUid, 128),
      senderName: clampStr(params.senderName.trim() || 'APEXNOVA User', 100),
      senderEmail: clampStr(params.senderEmail.trim(), 200),
      category: params.category,
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      subject: clampStr(params.subject.trim(), 140),
      message: clampStr(params.message.trim(), 3000),
      pageContext: clampStr(params.pageContext.trim(), 120),
      status: 'new',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeFeedbackCloud(
  uid: string,
  isOwnerAdmin: boolean,
  onChange: (items: import('../types/apex').FeedbackItem[]) => void
): Unsubscribe {
  const path = 'feedback';
  const q = isOwnerAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('senderUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderUid: String(data.senderUid ?? ''),
            senderName: String(data.senderName ?? 'User'),
            senderEmail: String(data.senderEmail ?? ''),
            category: (data.category as import('../types/apex').FeedbackCategory) || 'other',
            rating: typeof data.rating === 'number' ? data.rating : 5,
            subject: String(data.subject ?? ''),
            message: String(data.message ?? ''),
            pageContext: String(data.pageContext ?? ''),
            status: (data.status as import('../types/apex').FeedbackStatus) || 'new',
            adminNote: String(data.adminNote ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function updateFeedbackStatusCloud(
  feedbackId: string,
  patch: { status: 'new' | 'reviewed' | 'resolved'; adminNote: string }
): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'feedback', feedbackId), {
      status: patch.status,
      adminNote: clampStr(patch.adminNote.trim(), 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFeedbackCloud(feedbackId: string): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- APEXNOVA Shop: Direct Payouts, Catalog, Orders & Entitlements ----------

const TIER_RANK: Record<import('../types/apex').EntitlementTier, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  pro: 3,
  ultra: 4,
  sovereign: 5,
  founder: 6,
};

/**
 * Automatically ensures the verified app owner (khamesravansh@gmail.com)
 * holds Tier 5 Sovereign Max status with maximum credits & Day-0 earliest model access.
 */
export async function ensureOwnerMaxEntitlementCloud(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<void> {
  const path = `user_entitlements/${params.uid}`;
  const ref = doc(db, 'user_entitlements', params.uid);
  try {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : null;
    const alreadyMax =
      existing &&
      existing.tier === 'sovereign' &&
      typeof existing.visualCredits === 'number' &&
      existing.visualCredits >= 999999 &&
      typeof existing.researchCredits === 'number' &&
      existing.researchCredits >= 999999;

    if (alreadyMax) return;

    const lifetimeExpiry = 4102444800000; // 2099-12-31
    const payload = {
      userEmail: clampStr(params.email, 200),
      userName: clampStr(params.displayName || 'APEXNOVA Founder', 100),
      tier: 'sovereign',
      activePassName: 'ApexNova Sovereign (Tier 5 Max · Owner)',
      passExpiresAt: lifetimeExpiry,
      visualCredits: 999999,
      researchCredits: 999999,
      lastOrderId: 'owner_sovereign_max',
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        userId: params.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeShopConfigCloud(
  onChange: (config: import('../types/apex').ShopConfig | null) => void
): Unsubscribe {
  const path = 'shop_config/default';
  return onSnapshot(
    doc(db, 'shop_config', 'default'),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const d = snap.data();
      onChange({
        id: 'default',
        brandTitle: String(d.brandTitle ?? 'APEXNOVA Shop'),
        currency: (d.currency as import('../types/apex').ShopCurrency) || 'USD',
        payoutOwnerName: String(d.payoutOwnerName ?? 'APEXNOVA Creator'),
        payoutEmail: String(d.payoutEmail ?? ''),
        upiId: String(d.upiId ?? ''),
        paypalMeUrl: String(d.paypalMeUrl ?? ''),
        stripePaymentLink: String(d.stripePaymentLink ?? ''),
        bankTransferNote: String(d.bankTransferNote ?? ''),
        checkoutNotice: String(d.checkoutNotice ?? ''),
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export async function upsertShopConfigCloud(
  config: import('../types/apex').ShopConfig
): Promise<void> {
  const path = 'shop_config/default';
  const ref = doc(db, 'shop_config', 'default');
  try {
    const snap = await getDoc(ref);
    const payload = {
      brandTitle: clampStr(config.brandTitle.trim() || 'APEXNOVA Shop', 100),
      currency: config.currency,
      payoutOwnerName: clampStr(config.payoutOwnerName.trim() || 'APEXNOVA Creator', 100),
      payoutEmail: clampStr(config.payoutEmail.trim(), 200),
      upiId: clampStr(config.upiId.trim(), 120),
      paypalMeUrl: clampStr(config.paypalMeUrl.trim(), 300),
      stripePaymentLink: clampStr(config.stripePaymentLink.trim(), 300),
      bankTransferNote: clampStr(config.bankTransferNote.trim(), 1000),
      checkoutNotice: clampStr(config.checkoutNotice.trim(), 500),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        id: 'default',
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeShopItemsCloud(
  isOwnerAdmin: boolean,
  onChange: (items: import('../types/apex').ShopItem[]) => void
): Unsubscribe {
  const path = 'shop_items';
  const q = isOwnerAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('active', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            tagline: String(data.tagline ?? ''),
            category: (data.category as import('../types/apex').ShopCategory) || 'pass',
            billingCycle: (data.billingCycle as import('../types/apex').ShopBillingCycle) || 'one_time',
            priceCents: typeof data.priceCents === 'number' ? data.priceCents : 0,
            annualPriceCents: typeof data.annualPriceCents === 'number' ? data.annualPriceCents : 0,
            description: String(data.description ?? ''),
            features: Array.isArray(data.features) ? data.features.map(String).slice(0, 10) : [],
            paymentUrl: String(data.paymentUrl ?? ''),
            grantTier: (data.grantTier as import('../types/apex').ShopGrantTier) || 'none',
            grantPassDays: typeof data.grantPassDays === 'number' ? data.grantPassDays : 0,
            grantVisualCredits: typeof data.grantVisualCredits === 'number' ? data.grantVisualCredits : 0,
            grantResearchCredits:
              typeof data.grantResearchCredits === 'number' ? data.grantResearchCredits : 0,
            featured: Boolean(data.featured),
            active: Boolean(data.active),
            sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder || (a.createdAt ?? 0) - (b.createdAt ?? 0));
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function upsertShopItemCloud(
  item: import('../types/apex').ShopItem
): Promise<void> {
  const id = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || createSafeId('item');
  const path = `shop_items/${id}`;
  const ref = doc(db, 'shop_items', id);
  const cleanFeatures = (item.features ?? [])
    .map((f) => f.trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 10);

  const payload = {
    name: clampStr(item.name.trim() || 'Shop Item', 100),
    tagline: clampStr(item.tagline.trim(), 180),
    category: item.category,
    billingCycle: item.billingCycle,
    priceCents: Math.max(0, Math.min(100000000, Math.round(item.priceCents))),
    annualPriceCents: Math.max(0, Math.min(100000000, Math.round(item.annualPriceCents))),
    description: clampStr(item.description.trim() || 'Direct creator offering.', 1000),
    features: cleanFeatures,
    paymentUrl: clampStr(item.paymentUrl.trim(), 500),
    grantTier: item.grantTier,
    grantPassDays: Math.max(0, Math.min(3650, Math.round(item.grantPassDays))),
    grantVisualCredits: Math.max(0, Math.min(100000, Math.round(item.grantVisualCredits))),
    grantResearchCredits: Math.max(0, Math.min(100000, Math.round(item.grantResearchCredits))),
    featured: Boolean(item.featured),
    active: Boolean(item.active),
    sortOrder: Math.max(0, Math.min(10000, Math.round(item.sortOrder))),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteShopItemCloud(itemId: string): Promise<void> {
  const path = `shop_items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'shop_items', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedDefaultShopCatalogCloud(
  items: import('../types/apex').ShopItem[]
): Promise<void> {
  for (const item of items) {
    await upsertShopItemCloud(item);
  }
}

export async function submitShopOrderCloud(params: {
  buyerUid: string;
  buyerName: string;
  buyerEmail: string;
  item: import('../types/apex').ShopItem;
  billingOption: import('../types/apex').ShopBillingCycle;
  quantity: number;
  amountCents: number;
  currency: import('../types/apex').ShopCurrency;
  paymentMethod: import('../types/apex').ShopPaymentMethod;
  paymentReference: string;
  buyerNote: string;
}): Promise<string> {
  const id = createSafeId('ord');
  const path = `shop_orders/${id}`;
  const qty = Math.max(1, Math.min(20, Math.round(params.quantity)));
  const grantDays =
    params.billingOption === 'yearly' && params.item.grantPassDays > 0
      ? Math.min(3650, Math.max(365, params.item.grantPassDays * 12))
      : Math.min(3650, params.item.grantPassDays * qty);

  try {
    await setDoc(doc(db, 'shop_orders', id), {
      id,
      buyerUid: clampStr(params.buyerUid, 128),
      buyerName: clampStr(params.buyerName.trim() || 'APEXNOVA Customer', 100),
      buyerEmail: clampStr(params.buyerEmail.trim(), 200),
      itemId: clampStr(params.item.id.replace(/[^a-zA-Z0-9_-]/g, ''), 128),
      itemName: clampStr(params.item.name.trim(), 140),
      itemCategory: params.item.category,
      billingOption: params.billingOption,
      quantity: qty,
      amountCents: Math.max(0, Math.min(100000000, Math.round(params.amountCents))),
      currency: params.currency,
      paymentMethod: params.paymentMethod,
      paymentReference: clampStr(params.paymentReference.trim(), 200),
      buyerNote: clampStr(params.buyerNote.trim(), 600),
      grantTier: params.item.grantTier,
      grantPassDays: grantDays,
      grantVisualCredits: Math.min(100000, params.item.grantVisualCredits * qty),
      grantResearchCredits: Math.min(100000, params.item.grantResearchCredits * qty),
      status: 'pending',
      ownerNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeShopOrdersCloud(
  uid: string,
  isOwnerAdmin: boolean,
  onChange: (orders: import('../types/apex').ShopOrder[]) => void
): Unsubscribe {
  const path = 'shop_orders';
  const q = isOwnerAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('buyerUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerUid: String(data.buyerUid ?? ''),
            buyerName: String(data.buyerName ?? 'Customer'),
            buyerEmail: String(data.buyerEmail ?? ''),
            itemId: String(data.itemId ?? ''),
            itemName: String(data.itemName ?? ''),
            itemCategory: (data.itemCategory as import('../types/apex').ShopCategory) || 'pass',
            billingOption: (data.billingOption as import('../types/apex').ShopBillingCycle) || 'one_time',
            quantity: typeof data.quantity === 'number' ? data.quantity : 1,
            amountCents: typeof data.amountCents === 'number' ? data.amountCents : 0,
            currency: (data.currency as import('../types/apex').ShopCurrency) || 'USD',
            paymentMethod: (data.paymentMethod as import('../types/apex').ShopPaymentMethod) || 'other',
            paymentReference: String(data.paymentReference ?? ''),
            buyerNote: String(data.buyerNote ?? ''),
            grantTier: (data.grantTier as import('../types/apex').ShopGrantTier) || 'none',
            grantPassDays: typeof data.grantPassDays === 'number' ? data.grantPassDays : 0,
            grantVisualCredits: typeof data.grantVisualCredits === 'number' ? data.grantVisualCredits : 0,
            grantResearchCredits:
              typeof data.grantResearchCredits === 'number' ? data.grantResearchCredits : 0,
            status: (data.status as import('../types/apex').ShopOrderStatus) || 'pending',
            ownerNote: String(data.ownerNote ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function grantEntitlementForOrderCloud(
  order: import('../types/apex').ShopOrder
): Promise<void> {
  const path = `user_entitlements/${order.buyerUid}`;
  const ref = doc(db, 'user_entitlements', order.buyerUid);
  try {
    const snap = await getDoc(ref);
    const now = Date.now();
    const existing = snap.exists() ? snap.data() : null;

    const currentTier: import('../types/apex').EntitlementTier =
      (existing?.tier as import('../types/apex').EntitlementTier) || 'free';
    const nextTier: import('../types/apex').EntitlementTier =
      order.grantTier !== 'none' && TIER_RANK[order.grantTier] >= TIER_RANK[currentTier]
        ? order.grantTier
        : currentTier;

    const currentExpires = typeof existing?.passExpiresAt === 'number' ? existing.passExpiresAt : 0;
    let nextExpires = currentExpires;
    if (
      order.grantTier === 'founder' ||
      order.grantTier === 'sovereign' ||
      order.billingOption === 'lifetime'
    ) {
      nextExpires =
        order.billingOption === 'lifetime' || order.grantTier === 'founder'
          ? now + 3650 * 24 * 60 * 60 * 1000
          : (currentExpires > now ? currentExpires : now) +
            Math.max(30, order.grantPassDays) * 24 * 60 * 60 * 1000;
    } else if (order.grantPassDays > 0) {
      const baseTime = currentExpires > now ? currentExpires : now;
      nextExpires = baseTime + order.grantPassDays * 24 * 60 * 60 * 1000;
    }

    const currentVisual = typeof existing?.visualCredits === 'number' ? existing.visualCredits : 0;
    const currentResearch =
      typeof existing?.researchCredits === 'number' ? existing.researchCredits : 0;

    const payload = {
      userEmail: clampStr(order.buyerEmail, 200),
      userName: clampStr(order.buyerName || 'APEXNOVA Member', 100),
      tier: nextTier,
      activePassName: clampStr(
        order.grantTier !== 'none' || order.grantPassDays > 0
          ? order.itemName
          : String(existing?.activePassName ?? ''),
        120
      ),
      passExpiresAt: Math.min(9999999999999, Math.max(0, Math.round(nextExpires))),
      visualCredits: Math.min(1000000, currentVisual + Math.max(0, order.grantVisualCredits)),
      researchCredits: Math.min(1000000, currentResearch + Math.max(0, order.grantResearchCredits)),
      lastOrderId: clampStr(order.id, 128),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        userId: order.buyerUid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateShopOrderStatusCloud(
  order: import('../types/apex').ShopOrder,
  patch: { status: import('../types/apex').ShopOrderStatus; ownerNote: string }
): Promise<void> {
  const path = `shop_orders/${order.id}`;
  try {
    const wasAlreadyActive = order.status === 'active';
    await updateDoc(doc(db, 'shop_orders', order.id), {
      status: patch.status,
      ownerNote: clampStr(patch.ownerNote.trim(), 600),
      updatedAt: serverTimestamp(),
    });
    if (patch.status === 'active' && !wasAlreadyActive) {
      await grantEntitlementForOrderCloud(order);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelPendingShopOrderCloud(orderId: string): Promise<void> {
  const path = `shop_orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'shop_orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteShopOrderCloud(orderId: string): Promise<void> {
  const path = `shop_orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'shop_orders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeUserEntitlementCloud(
  uid: string,
  onChange: (entitlement: import('../types/apex').UserEntitlement | null) => void
): Unsubscribe {
  const path = `user_entitlements/${uid}`;
  return onSnapshot(
    doc(db, 'user_entitlements', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const d = snap.data();
      onChange({
        userId: d.userId || uid,
        userEmail: String(d.userEmail ?? ''),
        userName: String(d.userName ?? ''),
        tier: (d.tier as import('../types/apex').EntitlementTier) || 'free',
        activePassName: String(d.activePassName ?? ''),
        passExpiresAt: typeof d.passExpiresAt === 'number' ? d.passExpiresAt : 0,
        visualCredits: typeof d.visualCredits === 'number' ? d.visualCredits : 0,
        researchCredits: typeof d.researchCredits === 'number' ? d.researchCredits : 0,
        lastOrderId: String(d.lastOrderId ?? ''),
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeAllEntitlementsCloud(
  onChange: (entitlements: import('../types/apex').UserEntitlement[]) => void
): Unsubscribe {
  const path = 'user_entitlements';
  return onSnapshot(
    query(collection(db, path)),
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            userId: d.id,
            userEmail: String(data.userEmail ?? ''),
            userName: String(data.userName ?? ''),
            tier: (data.tier as import('../types/apex').EntitlementTier) || 'free',
            activePassName: String(data.activePassName ?? ''),
            passExpiresAt: typeof data.passExpiresAt === 'number' ? data.passExpiresAt : 0,
            visualCredits: typeof data.visualCredits === 'number' ? data.visualCredits : 0,
            researchCredits: typeof data.researchCredits === 'number' ? data.researchCredits : 0,
            lastOrderId: String(data.lastOrderId ?? ''),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

// ---------- Calm Planner Tasks (Firestore Cloud Sync) ----------

export function subscribePlannerTasksCloud(
  uid: string,
  onChange: (tasks: PlannerTask[]) => void
): Unsubscribe {
  const path = `users/${uid}/planner_tasks`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: PlannerTask[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            notes: String(data.notes ?? ''),
            date: String(data.date ?? new Date().toISOString().slice(0, 10)),
            startTime: String(data.startTime ?? '09:00'),
            durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 30,
            bufferMinutes: typeof data.bufferMinutes === 'number' ? data.bufferMinutes : 10,
            energy: (data.energy as EnergyLevel) || 'medium',
            kind: (data.kind as PlannerTaskKind) || 'focus',
            completed: Boolean(data.completed),
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function upsertPlannerTaskCloud(uid: string, task: PlannerTask): Promise<void> {
  const id = task.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || createSafeId('tsk');
  const path = `users/${uid}/planner_tasks/${id}`;
  const ref = doc(db, 'users', uid, 'planner_tasks', id);
  const payload = {
    title: clampStr(task.title.trim() || 'Untitled Block', 160),
    notes: clampStr(task.notes ?? '', 1000),
    date: /^\d{4}-\d{2}-\d{2}$/.test(task.date) ? task.date : new Date().toISOString().slice(0, 10),
    startTime: /^\d{2}:\d{2}$/.test(task.startTime) ? task.startTime : '09:00',
    durationMinutes: Math.max(5, Math.min(480, Math.round(task.durationMinutes || 30))),
    bufferMinutes: Math.max(0, Math.min(120, Math.round(task.bufferMinutes || 0))),
    energy: task.energy,
    kind: task.kind,
    completed: Boolean(task.completed),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePlannerTaskCloud(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/planner_tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'planner_tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Experience Engine Scoped Persistence (Guest & Signed-In Safe) ----------

function scopeSuffix(scopeKey?: string | null): string {
  const clean = (scopeKey || 'guest').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean || 'guest';
}

export function loadExperiencePrefs(scopeKey?: string | null): ExperiencePreferences {
  const key = `apexnova_exp_prefs_v1_${scopeSuffix(scopeKey)}`;
  const stored = readLocal<Partial<ExperiencePreferences>>(key, {});
  return {
    ...DEFAULT_EXPERIENCE_PREFS,
    ...stored,
    discoverCategories:
      Array.isArray(stored.discoverCategories) && stored.discoverCategories.length > 0
        ? stored.discoverCategories
        : DEFAULT_EXPERIENCE_PREFS.discoverCategories,
  };
}

export function saveExperiencePrefs(
  scopeKey: string | null | undefined,
  prefs: ExperiencePreferences
): void {
  const key = `apexnova_exp_prefs_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, prefs);
}

export function loadSavedAnswers(scopeKey?: string | null): SavedAnswer[] {
  const key = `apexnova_saved_answers_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<SavedAnswer[]>(key, []);
}

export function saveSavedAnswers(
  scopeKey: string | null | undefined,
  items: SavedAnswer[]
): void {
  const key = `apexnova_saved_answers_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, items.slice(0, 120));
}

export function loadUploadedDocs(scopeKey?: string | null): UploadedDocRecord[] {
  const key = `apexnova_uploaded_docs_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<UploadedDocRecord[]>(key, []);
}

export function saveUploadedDocs(
  scopeKey: string | null | undefined,
  items: UploadedDocRecord[]
): void {
  const key = `apexnova_uploaded_docs_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, items.slice(0, 60));
}

export function loadStudioFiles(scopeKey?: string | null): StudioFile[] | null {
  const key = `apexnova_studio_files_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<StudioFile[] | null>(key, null);
}

export function saveStudioFiles(
  scopeKey: string | null | undefined,
  files: StudioFile[]
): void {
  const key = `apexnova_studio_files_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, files.slice(0, 25));
}

export function loadResearchReports(scopeKey?: string | null): ResearchReport[] {
  const key = `apexnova_research_reports_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<ResearchReport[]>(key, []);
}

export function saveResearchReports(
  scopeKey: string | null | undefined,
  reports: ResearchReport[]
): void {
  const key = `apexnova_research_reports_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, reports.slice(0, 30));
}

export function loadBrainstormCards(scopeKey?: string | null): BrainstormCard[] {
  const key = `apexnova_brainstorm_cards_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<BrainstormCard[]>(key, []);
}

export function saveBrainstormCards(
  scopeKey: string | null | undefined,
  cards: BrainstormCard[]
): void {
  const key = `apexnova_brainstorm_cards_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, cards.slice(0, 100));
}

export function loadChecklistItems(scopeKey?: string | null): ChecklistItem[] {
  const key = `apexnova_checklist_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<ChecklistItem[]>(key, []);
}

export function saveChecklistItems(
  scopeKey: string | null | undefined,
  items: ChecklistItem[]
): void {
  const key = `apexnova_checklist_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, items.slice(0, 120));
}

export interface ProjectExtraMeta {
  category: ProjectCategory;
  docIds: string[];
}

export function loadProjectMetaMap(
  scopeKey?: string | null
): Record<string, ProjectExtraMeta> {
  const key = `apexnova_project_meta_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<Record<string, ProjectExtraMeta>>(key, {});
}

export function saveProjectMetaMap(
  scopeKey: string | null | undefined,
  map: Record<string, ProjectExtraMeta>
): void {
  const key = `apexnova_project_meta_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, map);
}

export function loadGitHubSyncConfig(
  scopeKey?: string | null
): import('../types/apex').GitHubSyncConfig | null {
  const key = `apexnova_github_cfg_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<import('../types/apex').GitHubSyncConfig | null>(key, null);
}

export function saveGitHubSyncConfig(
  scopeKey: string | null | undefined,
  cfg: import('../types/apex').GitHubSyncConfig | null
): void {
  const key = `apexnova_github_cfg_v1_${scopeSuffix(scopeKey)}`;
  if (!cfg) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  writeLocal(key, cfg);
}

export function loadGitHubPushHistory(
  scopeKey?: string | null
): import('../types/apex').GitHubPushRecord[] {
  const key = `apexnova_github_pushes_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<import('../types/apex').GitHubPushRecord[]>(key, []);
}

export function saveGitHubPushHistory(
  scopeKey: string | null | undefined,
  records: import('../types/apex').GitHubPushRecord[]
): void {
  const key = `apexnova_github_pushes_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, records.slice(0, 30));
}

export interface CreatorProgression {
  xp: number;
  level: number;
  title: string;
  nextTitle: string;
  progressPct: number;
}

const CREATOR_TIERS = [
  { minXp: 0, title: 'Explorer' },
  { minXp: 60, title: 'Maker' },
  { minXp: 160, title: 'Builder' },
  { minXp: 320, title: 'Architect' },
  { minXp: 550, title: 'Innovator' },
  { minXp: 900, title: 'Luminary' },
  { minXp: 1400, title: 'Apex Master' },
];

export function computeCreatorProgression(params: {
  totalMessages: number;
  totalBuilds: number;
  streakDays: number;
  githubPushes: number;
  savedAnswers: number;
}): CreatorProgression {
  const xp =
    params.totalMessages * 10 +
    params.totalBuilds * 35 +
    params.streakDays * 25 +
    params.githubPushes * 50 +
    params.savedAnswers * 15;

  let tierIdx = 0;
  for (let i = 0; i < CREATOR_TIERS.length; i++) {
    if (xp >= CREATOR_TIERS[i].minXp) tierIdx = i;
  }
  const current = CREATOR_TIERS[tierIdx];
  const next = CREATOR_TIERS[tierIdx + 1];
  const progressPct = next
    ? Math.min(
        100,
        Math.round(((xp - current.minXp) / Math.max(1, next.minXp - current.minXp)) * 100)
      )
    : 100;

  return {
    xp,
    level: tierIdx + 1,
    title: current.title,
    nextTitle: next?.title || 'Max Rank',
    progressPct,
  };
}

export function loadUserProfile(
  scopeKey?: string | null
): import('../types/apex').UserProfile | null {
  const key = `apexnova_user_profile_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<import('../types/apex').UserProfile | null>(key, null);
}

export function saveUserProfile(
  scopeKey: string | null | undefined,
  profile: import('../types/apex').UserProfile
): void {
  const key = `apexnova_user_profile_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, profile);
}

export function loadUserTrial(
  scopeKey?: string | null
): import('../types/apex').UserTrialRecord | null {
  const key = `apexnova_user_trial_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<import('../types/apex').UserTrialRecord | null>(key, null);
}

export function saveUserTrial(
  scopeKey: string | null | undefined,
  trial: import('../types/apex').UserTrialRecord | null
): void {
  const key = `apexnova_user_trial_v1_${scopeSuffix(scopeKey)}`;
  if (!trial) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  writeLocal(key, trial);
}

export function loadStudioCheckpoints(
  scopeKey?: string | null
): import('../types/apex').StudioCheckpoint[] {
  const key = `apexnova_studio_checkpoints_v1_${scopeSuffix(scopeKey)}`;
  return readLocal<import('../types/apex').StudioCheckpoint[]>(key, []);
}

export function saveStudioCheckpoints(
  scopeKey: string | null | undefined,
  checkpoints: import('../types/apex').StudioCheckpoint[]
): void {
  const key = `apexnova_studio_checkpoints_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, checkpoints.slice(0, 20));
}

export function loadSafetyStats(
  scopeKey?: string | null
): import('../types/apex').SafetyObservabilityStats {
  const key = `apexnova_safety_stats_v1_${scopeSuffix(scopeKey)}`;
  const stored = readLocal<Partial<import('../types/apex').SafetyObservabilityStats>>(key, {});
  return {
    piiTokensShielded: Number(stored.piiTokensShielded || 0),
    ragChunksCited: Number(stored.ragChunksCited || 0),
    thumbsUp: Number(stored.thumbsUp || 0),
    thumbsDown: Number(stored.thumbsDown || 0),
    autoRoutedTurns: Number(stored.autoRoutedTurns || 0),
  };
}

export function saveSafetyStats(
  scopeKey: string | null | undefined,
  stats: import('../types/apex').SafetyObservabilityStats
): void {
  const key = `apexnova_safety_stats_v1_${scopeSuffix(scopeKey)}`;
  writeLocal(key, stats);
}

export function clearScopedExperienceData(scopeKey?: string | null): void {
  const suf = scopeSuffix(scopeKey);
  const prefixes = [
    'apexnova_exp_prefs_v1_',
    'apexnova_saved_answers_v1_',
    'apexnova_uploaded_docs_v1_',
    'apexnova_studio_files_v1_',
    'apexnova_studio_checkpoints_v1_',
    'apexnova_research_reports_v1_',
    'apexnova_brainstorm_cards_v1_',
    'apexnova_checklist_v1_',
    'apexnova_project_meta_v1_',
    'apexnova_github_cfg_v1_',
    'apexnova_github_pushes_v1_',
    'apexnova_user_profile_v1_',
    'apexnova_user_trial_v1_',
    'apexnova_safety_stats_v1_',
  ];
  for (const p of prefixes) {
    try {
      localStorage.removeItem(`${p}${suf}`);
    } catch {
      // ignore
    }
  }
}
