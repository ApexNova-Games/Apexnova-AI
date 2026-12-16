import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  CloudOff,
  Cpu,
  Database,
  FileText,
  FolderOpen,
  HardDrive,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  deleteOfflineNote,
  getOfflineSyncQueue,
  getOfflineSyncStatusSnapshot,
  inspectLocalDeviceAiCapability,
  listOfflineDrafts,
  listOfflineNotes,
  listOfflineWorkspaceSnapshots,
  saveOfflineNote,
  searchOfflineCachedMessages,
  subscribeOfflineVault,
  type LocalDeviceAiCapability,
  type OfflineDraftRecord,
  type OfflineNote,
  type OfflineSyncQueueItem,
  type OfflineSyncStatusSnapshot,
  type OfflineWorkspaceSnapshot,
} from '../lib/offlineVault';
import { generateOfflineAiResponse } from '../lib/offlineEngine';
import { playUiSound } from '../lib/soundEffects';

interface OfflineHubModalProps {
  open: boolean;
  onClose: () => void;
  scopeKey: string;
  isOffline: boolean;
  onSyncNow: () => Promise<{ processed: number; failed: number; remaining: number }>;
  onSelectConversation: (convId: string) => void;
  onUseDraftInComposer: (text: string) => void;
  onNotify?: (msg: string) => void;
}

type OfflineTab = 'vault' | 'notes' | 'search' | 'edge_ai';

const OFFLINE_TEMPLATES = [
  {
    title: 'Daily Engineering Standup',
    category: 'note' as const,
    content: '1. Completed today:\n- \n\n2. Next focus block:\n- \n\n3. Blockers / Risks:\n- ',
  },
  {
    title: 'Bug Investigation Checklist',
    category: 'checklist' as const,
    content: 'Reproduce → Inspect Network/Logs → Isolate Root Cause → Add Regression Test',
  },
  {
    title: 'Prompt Draft: Deep Code Review',
    category: 'prompt' as const,
    content: 'Audit the attached files for security bugs, edge cases, race conditions, and unnecessary complexity. List exact line fixes.',
  },
];

export const OfflineHubModal: React.FC<OfflineHubModalProps> = ({
  open,
  onClose,
  scopeKey,
  isOffline,
  onSyncNow,
  onSelectConversation,
  onUseDraftInComposer,
  onNotify,
}) => {
  const [tab, setTab] = useState<OfflineTab>('vault');
  const [status, setStatus] = useState<OfflineSyncStatusSnapshot | null>(null);
  const [notes, setNotes] = useState<OfflineNote[]>([]);
  const [drafts, setDrafts] = useState<OfflineDraftRecord[]>([]);
  const [queue, setQueue] = useState<OfflineSyncQueueItem[]>([]);
  const [workspaceSnaps, setWorkspaceSnaps] = useState<OfflineWorkspaceSnapshot[]>([]);
  const [deviceCap, setDeviceCap] = useState<LocalDeviceAiCapability | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  // Notes & Checklist editor
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteCat, setNoteCat] = useState<OfflineNote['category']>('note');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Offline search & Edge AI scratchpad
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ conversationId: string; title: string; snippet: string; role: string; createdAt: number }>
  >([]);
  const [edgePrompt, setEdgePrompt] = useState('');
  const [edgeReply, setEdgeReply] = useState<{ capability: string; reply: string } | null>(null);

  const refreshVault = useCallback(async () => {
    const [st, n, d, q, w] = await Promise.all([
      getOfflineSyncStatusSnapshot(scopeKey),
      listOfflineNotes(scopeKey),
      listOfflineDrafts(scopeKey),
      getOfflineSyncQueue(scopeKey),
      listOfflineWorkspaceSnapshots(scopeKey),
    ]);
    setStatus(st);
    setNotes(n);
    setDrafts(d);
    setQueue(q);
    setWorkspaceSnaps(w);
  }, [scopeKey]);

  useEffect(() => {
    if (!open) return;
    void refreshVault();
    void inspectLocalDeviceAiCapability().then(setDeviceCap);
    return subscribeOfflineVault(() => {
      void refreshVault();
    });
  }, [open, refreshVault]);

  useEffect(() => {
    if (!open || tab !== 'search') return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void searchOfflineCachedMessages(scopeKey, q).then(setSearchResults);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, tab, searchQuery, scopeKey]);

  if (!open) return null;

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    const now = Date.now();
    const existing = editingNoteId ? notes.find((n) => n.id === editingNoteId) : undefined;
    const lines =
      noteCat === 'checklist'
        ? noteBody
            .split('\n')
            .map((l) => l.replace(/^[-*•\s[\]x]+/i, '').trim())
            .filter(Boolean)
            .map((text, idx) => ({
              id: existing?.checklist?.[idx]?.id || `chk-${now}-${idx}`,
              text,
              done: existing?.checklist?.[idx]?.done ?? false,
            }))
        : existing?.checklist || [];

    await saveOfflineNote({
      id: editingNoteId || `note-${now}-${Math.random().toString(36).slice(2, 7)}`,
      scopeKey,
      title: noteTitle.trim() || 'Offline Note',
      content: noteBody.trim(),
      category: noteCat,
      checklist: lines,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      syncStatus: 'local_only',
    });
    playUiSound('success');
    setNoteTitle('');
    setNoteBody('');
    setEditingNoteId(null);
    await refreshVault();
    onNotify?.('Saved to offline IndexedDB vault.');
  };

  const handleToggleChecklistItem = async (note: OfflineNote, itemId: string) => {
    const nextList = note.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c));
    await saveOfflineNote({ ...note, checklist: nextList });
    await refreshVault();
  };

  const handleRunEdgeAi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!edgePrompt.trim()) return;
    const res = generateOfflineAiResponse(edgePrompt.trim());
    setEdgeReply({ capability: res.capabilityUsed, reply: res.reply });
  };

  const handleTriggerSync = async () => {
    if (isOffline) {
      onNotify?.('Currently offline. Queued items will automatically sync as soon as connectivity returns.');
      return;
    }
    setSyncBusy(true);
    try {
      const res = await onSyncNow();
      await refreshVault();
      onNotify?.(
        res.processed > 0
          ? `Synchronized ${res.processed} queued item${res.processed === 1 ? '' : 's'} to cloud.`
          : res.failed > 0
          ? `${res.failed} item(s) could not sync yet and remain safely queued locally.`
          : 'All offline items are already up to date.'
      );
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Offline-First Vault and Sync Hub"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F20] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#16223D] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isOffline
                  ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                  : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
              }`}
            >
              {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate font-display">
                Offline-First Vault &amp; Sync Hub
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {isOffline
                  ? 'Offline Mode · Local IndexedDB storage, notes & Edge AI remain active'
                  : 'Connected · Cloud AI active & local offline vault ready'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncBusy || isOffline}
              onClick={() => void handleTriggerSync()}
              className="px-3 py-1.5 min-h-[36px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E68EB] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {syncBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Sync Now ({queue.length})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Offline Hub"
              className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-[#16223D] bg-slate-50/70 dark:bg-[#070C1A] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'vault', label: 'Sync & Cached Data', icon: Database },
              { id: 'notes', label: `Offline Notes (${notes.length})`, icon: ListChecks },
              { id: 'search', label: 'Search Cached Chats', icon: Search },
              { id: 'edge_ai', label: 'Local Device AI', icon: Cpu },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-200/70 dark:hover:bg-[#14203B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto apex-scroll p-5 space-y-5">
          {tab === 'vault' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/60 dark:bg-[#0D1529]">
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Connection</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {isOffline ? 'Offline' : 'Online'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/60 dark:bg-[#0D1529]">
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Cached Chats</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {status?.cachedConversationCount ?? 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/60 dark:bg-[#0D1529]">
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Awaiting Sync</div>
                  <div className="text-sm font-bold text-amber-600 dark:text-amber-300 mt-0.5 tabular-nums">
                    {queue.length}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/60 dark:bg-[#0D1529]">
                  <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Unsent Drafts</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {drafts.length}
                  </div>
                </div>
              </div>

              {/* Queued Sync Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Synchronization Queue
                  </h3>
                  {status?.lastSyncedAt && (
                    <span className="text-[11px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                      Last synced {new Date(status.lastSyncedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>

                {queue.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1A2644] text-xs text-slate-500 dark:text-[#8E9FBE] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>No pending changes waiting for upload. All local edits are reconciled.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {queue.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {item.kind.replace('_', ' ')} · {item.entityId}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                            {item.status === 'failed'
                              ? `Retry pending (${item.lastError || 'Temporary error'})`
                              : 'Awaiting internet connection'}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Awaiting Sync
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Unsent Drafts */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Saved Message Drafts
                </h3>
                {drafts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    Drafts typed while offline or switching chats appear here automatically.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {drafts.map((d) => (
                      <div
                        key={d.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/60 dark:bg-[#0D1529] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-white truncate">
                            {d.text}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                            Saved locally · {new Date(d.updatedAt).toLocaleString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onUseDraftInComposer(d.text);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2E7BFF] text-white font-semibold shrink-0"
                        >
                          Resume Draft
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Offline Studio Snapshots */}
              {workspaceSnaps.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Cached Studio Code Snapshots
                  </h3>
                  <div className="space-y-2">
                    {workspaceSnaps.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-[#1A2644] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FolderOpen className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {snap.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                              {snap.files.length} file(s) · {snap.unsynced ? 'Saved Locally' : 'Synced'}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Clear Distinction: Offline vs Online-Only */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-[#16223D]">
                <div className="p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 space-y-1">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">Works 100% Offline</div>
                  <p className="text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                    Browse &amp; search cached chats, edit drafts &amp; notes, manage checklists, run local math/units/JSON validation, edit Studio files in browser sandbox, and play Arcade games.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/50 dark:bg-[#0C1426] space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                    <span>Requires Internet Connection</span>
                  </div>
                  <p className="text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                    Cloud LLMs (OpenRouter / Gemini / OpenAI), Live Web Search, Google Workspace sync, Voice Transcription/Lyria music, GamePilot cloud coaching, and Social DMs/Calls.
                  </p>
                </div>
              </div>
            </>
          )}

          {tab === 'notes' && (
            <div className="space-y-4">
              {/* Quick Templates */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#7E90B0]">
                  Quick Templates:
                </span>
                {OFFLINE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => {
                      setNoteTitle(tpl.title);
                      setNoteBody(tpl.content);
                      setNoteCat(tpl.category);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium text-slate-700 dark:text-[#CBD6EC] hover:border-[#2E7BFF]"
                  >
                    + {tpl.title}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => void handleSaveNote(e)}
                className="p-4 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/60 dark:bg-[#0D1529] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Note or checklist title..."
                    className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#080E1D] text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={noteCat}
                    onChange={(e) => setNoteCat(e.target.value as OfflineNote['category'])}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#080E1D] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="note">Note</option>
                    <option value="checklist">Checklist (1 item/line)</option>
                    <option value="prompt">Saved Prompt</option>
                    <option value="code">Code Snippet</option>
                  </select>
                </div>
                <textarea
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  rows={4}
                  placeholder={
                    noteCat === 'checklist'
                      ? 'Enter one checklist task per line...'
                      : 'Write offline notes, study summaries, prompts, or snippets...'
                  }
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#223152] bg-white dark:bg-[#080E1D] text-xs text-slate-900 dark:text-white resize-y"
                />
                <div className="flex items-center justify-end gap-2">
                  {editingNoteId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(null);
                        setNoteTitle('');
                        setNoteBody('');
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E68EB] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingNoteId ? 'Update Local Note' : 'Save Offline Note'}</span>
                  </button>
                </div>
              </form>

              {notes.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-[#1E2B4A] text-xs text-slate-500 dark:text-[#7E90B0]">
                  No offline notes yet. Create one above — it persists in IndexedDB with zero internet needed.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0B1224] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {n.title}
                          </h4>
                          <span className="text-[11px] text-slate-400 dark:text-[#66789A]">
                            {n.category} · Saved Locally
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {n.category === 'prompt' && (
                            <button
                              type="button"
                              onClick={() => {
                                onUseDraftInComposer(n.content);
                                onClose();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF] text-[11px] font-semibold"
                            >
                              Use Prompt
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(n.id);
                              setNoteTitle(n.title);
                              setNoteBody(n.content);
                              setNoteCat(n.category);
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteOfflineNote(scopeKey, n.id)}
                            aria-label={`Delete ${n.title}`}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {n.checklist.length > 0 ? (
                        <div className="space-y-1.5 pt-1">
                          {n.checklist.map((item) => (
                            <label
                              key={item.id}
                              className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#CBD6EC] cursor-pointer"
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggleChecklistItem(n, item.id)}
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  item.done
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : 'border-slate-300 dark:border-[#2C3E66]'
                                }`}
                              >
                                {item.done && <Check className="w-3 h-3" />}
                              </button>
                              <span className={item.done ? 'line-through opacity-60' : ''}>{item.text}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 dark:text-[#A5B4CF] whitespace-pre-wrap leading-relaxed">
                          {n.content}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'search' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search locally cached conversations & messages offline..."
                  className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] text-xs text-slate-900 dark:text-white"
                />
              </div>

              {searchQuery.trim().length < 2 ? (
                <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                  Type at least 2 characters to search across your IndexedDB cached messages without internet.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                  No locally cached messages matched &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                <div className="space-y-2">
                  {searchResults.map((hit, i) => (
                    <button
                      key={`${hit.conversationId}-${i}`}
                      type="button"
                      onClick={() => {
                        onSelectConversation(hit.conversationId);
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-[#1A2644] hover:border-[#2E7BFF] bg-white dark:bg-[#0B1224] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {hit.title}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-[#66789A] shrink-0">
                          {hit.role === 'user' ? 'You' : 'ApexNova AI'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#A5B4CF] line-clamp-2">
                        {hit.snippet}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'edge_ai' && (
            <div className="space-y-4">
              {deviceCap && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-slate-50/70 dark:bg-[#0D1529] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <HardDrive className="w-4 h-4 text-[#2E7BFF]" />
                      <span>Device Runtime &amp; Storage Readiness</span>
                    </div>
                    <span className="text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                      {deviceCap.tierLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#9BB0D4] leading-relaxed">
                    {deviceCap.summary}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] tabular-nums text-slate-600 dark:text-[#9BB0D4]">
                    <div>WebGPU: {deviceCap.webGpuSupported ? 'Supported' : 'Not available'}</div>
                    <div>WebAssembly: {deviceCap.wasmSupported ? 'Ready' : 'No'}</div>
                    <div>CPU Threads: {deviceCap.hardwareConcurrency}</div>
                    <div>
                      Quota Used:{' '}
                      {deviceCap.storageUsageMb !== null ? `${deviceCap.storageUsageMb} MB` : 'Available'}
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleRunEdgeAi} className="space-y-2">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  ApexNova Edge Local Engine (100% On-Device · Zero Cloud Required)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={edgePrompt}
                    onChange={(e) => setEdgePrompt(e.target.value)}
                    placeholder="Try: (125 * 48) + sqrt(625), 100 km to miles, or format json: {&quot;ok&quot;:true}"
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#080E1D] text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 h-10 rounded-xl bg-[#2E7BFF] hover:bg-[#1E68EB] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Run Local</span>
                  </button>
                </div>
              </form>

              {edgeReply && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1A2644] bg-white dark:bg-[#0B1224] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                    {edgeReply.capability} · Executed locally on device
                  </div>
                  <pre className="text-xs text-slate-800 dark:text-[#DCE6F8] whitespace-pre-wrap font-sans leading-relaxed">
                    {edgeReply.reply}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
