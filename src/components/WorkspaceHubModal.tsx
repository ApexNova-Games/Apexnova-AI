import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Bookmark,
  Calendar,
  Check,
  Code2,
  Copy,
  FileText,
  FolderKanban,
  Globe,
  GraduationCap,
  Image,
  Kanban,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AIModeId,
  Conversation,
  Project,
  SavedAnswer,
  SavedPrompt,
  UploadedDocRecord,
} from '../types/apex';
import {
  formatVoiceTranscriptText,
  type VoiceSessionArchiveItem,
} from '../lib/voiceArchive';

export type WorkspaceTab =
  | 'answers'
  | 'chats'
  | 'projects'
  | 'prompts'
  | 'documents'
  | 'voice'
  | 'tools';

interface WorkspaceHubModalProps {
  open: boolean;
  initialTab?: WorkspaceTab;
  onClose: () => void;
  savedAnswers: SavedAnswer[];
  onRenameSavedAnswer: (id: string, title: string) => void;
  onDeleteSavedAnswer: (id: string) => void;
  onOpenConversation: (conversationId: string) => void;
  conversations: Conversation[];
  onTogglePinConversation: (conv: Conversation) => void;
  onRenameConversation: (conv: Conversation, title: string) => void;
  onDeleteConversation: (convId: string) => void;
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onDeleteProject: (projectId: string) => void;
  savedPrompts: SavedPrompt[];
  onUsePrompt: (content: string, mode?: AIModeId) => void;
  onCreatePrompt: (title: string, content: string, mode: AIModeId) => void;
  onDeletePrompt: (id: string) => void;
  uploadedDocs: UploadedDocRecord[];
  onAnalyzeUploadedDoc: (
    doc: UploadedDocRecord,
    action?: 'ask' | 'summarize' | 'extract' | 'analyze'
  ) => void;
  onUploadFilesToHub?: (files: File[]) => Promise<void>;
  onDeleteUploadedDoc: (id: string) => void;
  voiceSessions?: VoiceSessionArchiveItem[];
  onContinueVoiceSession?: (session: VoiceSessionArchiveItem) => void;
  onContinueVoiceInChat?: (session: VoiceSessionArchiveItem) => void;
  onRenameVoiceSession?: (id: string, title: string) => void;
  onDeleteVoiceSession?: (id: string) => void;
  onLaunchTool: (
    tool:
      | 'studio'
      | 'voice'
      | 'research'
      | 'builder'
      | 'learn'
      | 'visual'
      | 'planner'
      | 'productivity'
      | 'trust'
      | 'settings'
  ) => void;
}

export const WorkspaceHubModal: React.FC<WorkspaceHubModalProps> = ({
  open,
  initialTab = 'answers',
  onClose,
  savedAnswers,
  onRenameSavedAnswer,
  onDeleteSavedAnswer,
  onOpenConversation,
  conversations,
  onTogglePinConversation,
  onRenameConversation,
  onDeleteConversation,
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  savedPrompts,
  onUsePrompt,
  onCreatePrompt,
  onDeletePrompt,
  uploadedDocs,
  onAnalyzeUploadedDoc,
  onUploadFilesToHub,
  onDeleteUploadedDoc,
  voiceSessions = [],
  onContinueVoiceSession,
  onContinueVoiceInChat,
  onRenameVoiceSession,
  onDeleteVoiceSession,
  onLaunchTool,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedVoiceId, setExpandedVoiceId] = useState<string | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showNewPrompt, setShowNewPrompt] = useState(false);
  const [newPromptTitle, setNewPromptTitle] = useState('');
  const [newPromptContent, setNewPromptContent] = useState('');

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  const q = searchQuery.trim().toLowerCase();

  const filteredAnswers = useMemo(
    () =>
      savedAnswers.filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q)
      ),
    [savedAnswers, q]
  );

  const filteredChats = useMemo(
    () =>
      [...conversations]
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        })
        .filter(
          (c) =>
            !q ||
            c.title.toLowerCase().includes(q) ||
            c.lastMessagePreview.toLowerCase().includes(q)
        ),
    [conversations, q]
  );

  const filteredProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      ),
    [projects, q]
  );

  const filteredPrompts = useMemo(
    () =>
      savedPrompts.filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q)
      ),
    [savedPrompts, q]
  );

  const filteredDocs = useMemo(
    () =>
      uploadedDocs.filter(
        (d) =>
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.summary.toLowerCase().includes(q)
      ),
    [uploadedDocs, q]
  );

  const filteredVoiceSessions = useMemo(
    () =>
      voiceSessions.filter(
        (v) =>
          !q ||
          v.title.toLowerCase().includes(q) ||
          v.mood.toLowerCase().includes(q) ||
          v.voiceName.toLowerCase().includes(q) ||
          v.turns.some((t) => t.content.toLowerCase().includes(q))
      ),
    [voiceSessions, q]
  );

  if (!open) return null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; count?: number }> = [
    { id: 'answers', label: 'Saved Answers', count: savedAnswers.length },
    { id: 'chats', label: 'Conversations', count: conversations.length },
    { id: 'projects', label: 'Projects', count: projects.length },
    { id: 'prompts', label: 'Prompts', count: savedPrompts.length },
    { id: 'documents', label: 'ApexNova Files', count: uploadedDocs.length },
    { id: 'voice', label: 'Voice Archive', count: voiceSessions.length },
    { id: 'tools', label: 'All Tools' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Personal AI Workspace"
    >
      <div className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0A1020] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[#16203B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF] flex items-center justify-center shrink-0">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
                Personal AI Workspace
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Your saved answers, pinned chats, projects, prompt library, documents & tools
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A] shrink-0"
            aria-label="Close Personal Workspace"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs + Search */}
        <div className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-[#16203B] bg-slate-50/70 dark:bg-[#080D1B] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-600 dark:text-[#9AA9C6] hover:bg-slate-200/70 dark:hover:bg-[#141F3A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`text-[11px] font-medium ${
                        active ? 'text-blue-100' : 'text-slate-400 dark:text-[#6E80A3]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeTab !== 'tools' && (
            <div className="relative w-full md:w-64 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search workspace…"
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* SAVED ANSWERS */}
          {activeTab === 'answers' && (
            <div className="space-y-3">
              {filteredAnswers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#223152] p-10 text-center">
                  <Bookmark className="w-8 h-8 mx-auto text-slate-400 dark:text-[#5B6D91]" />
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    No saved answers yet
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                    Click the bookmark “Save” button beneath any ApexNova AI response to build your personal knowledge collection.
                  </p>
                </div>
              ) : (
                filteredAnswers.map((ans) => (
                  <div
                    key={ans.id}
                    className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      {editingId === ans.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editingTitle.trim()) {
                              onRenameSavedAnswer(ans.id, editingTitle.trim());
                            }
                            setEditingId(null);
                          }}
                          className="flex-1 flex items-center gap-2"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="flex-1 h-9 px-3 rounded-lg border border-[#2E7BFF] bg-white dark:bg-[#080E1C] text-sm text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="h-9 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <div className="min-w-0">
                          <h4 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate">
                            {ans.title}
                          </h4>
                          <div className="text-xs text-slate-500 dark:text-[#7E90B0] mt-0.5">
                            {ans.mode} · {new Date(ans.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopy(ans.id, ans.content)}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16223F]"
                          title="Copy answer"
                        >
                          {copiedId === ans.id ? (
                            <Check className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(ans.id);
                            setEditingTitle(ans.title);
                          }}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16223F]"
                          title="Rename"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedAnswer(ans.id)}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 dark:text-[#8E9FBE] dark:hover:text-red-400 hover:bg-red-500/10"
                          title="Delete saved answer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-[#B4C3DF] line-clamp-4 whitespace-pre-wrap leading-relaxed">
                      {ans.content}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onUsePrompt(`Building on this saved note:\n\n${ans.content.slice(0, 1200)}\n\nPlease help me expand on `, ans.mode);
                          onClose();
                        }}
                        className="text-xs font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                      >
                        Follow up in Chat
                      </button>
                      {ans.conversationId && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenConversation(ans.conversationId);
                            onClose();
                          }}
                          className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white"
                        >
                          Open original conversation
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* IMPORTANT CONVERSATIONS */}
          {activeTab === 'chats' && (
            <div className="space-y-2.5">
              {filteredChats.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#223152] p-10 text-center">
                  <MessageSquare className="w-8 h-8 mx-auto text-slate-400" />
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    No matching conversations
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-[#8E9FBE]">
                    Start a conversation and pin important threads so they always stay at the top.
                  </p>
                </div>
              ) : (
                filteredChats.map((conv) => (
                  <div
                    key={conv.id}
                    className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      {editingId === conv.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editingTitle.trim()) {
                              onRenameConversation(conv, editingTitle.trim());
                            }
                            setEditingId(null);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="flex-1 h-9 px-3 rounded-lg border border-[#2E7BFF] bg-white dark:bg-[#080E1C] text-sm text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="h-9 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenConversation(conv.id);
                            onClose();
                          }}
                          className="text-left w-full group"
                        >
                          <div className="flex items-center gap-2">
                            {conv.pinned && <Pin className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />}
                            <span className="font-display text-sm font-bold text-slate-950 dark:text-white group-hover:text-[#1D64E8] dark:group-hover:text-[#68A2FF] truncate">
                              {conv.title}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                            {conv.lastMessagePreview || 'Open conversation'}
                          </p>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePinConversation(conv)}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                          conv.pinned
                            ? 'text-[#2E7BFF] bg-[#2E7BFF]/12'
                            : 'text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16223F]'
                        }`}
                        title={conv.pinned ? 'Unpin conversation' : 'Pin as important'}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(conv.id);
                          setEditingTitle(conv.title);
                        }}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#16223F]"
                        title="Rename conversation"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 dark:text-[#8E9FBE] dark:hover:text-red-400 hover:bg-red-500/10"
                        title="Delete conversation"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* PROJECTS */}
          {activeTab === 'projects' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs sm:text-sm text-slate-500 dark:text-[#8E9FBE]">
                  Group conversations with dedicated project instructions and context.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreateProject();
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Project</span>
                </button>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#223152] p-10 text-center">
                  <FolderKanban className="w-8 h-8 mx-auto text-slate-400" />
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    No projects created yet
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-[#8E9FBE]">
                    Create a Project to give ApexNova AI persistent context for a website, course, or client.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredProjects.map((proj) => {
                    const isActive = proj.id === activeProjectId;
                    return (
                      <div
                        key={proj.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                          isActive
                            ? 'border-[#2E7BFF] bg-[#2E7BFF]/8'
                            : 'border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: proj.color || '#2E7BFF' }}
                              />
                              <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white truncate">
                                {proj.name}
                              </h4>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteProject(proj.id)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                              title="Delete project"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {proj.description && (
                            <p className="mt-1.5 text-xs text-slate-600 dark:text-[#9AA9C6] line-clamp-2">
                              {proj.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(isActive ? '' : proj.id);
                            onClose();
                          }}
                          className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold text-slate-800 dark:text-white self-start"
                        >
                          {isActive ? 'Active Project (Switch to All)' : 'Open Project Workspace'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* USEFUL PROMPTS */}
          {activeTab === 'prompts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-slate-500 dark:text-[#8E9FBE]">
                  Save your best reusable prompts for 1-click launch anytime.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewPrompt((v) => !v)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Prompt</span>
                </button>
              </div>

              {showNewPrompt && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newPromptTitle.trim() || !newPromptContent.trim()) return;
                    onCreatePrompt(newPromptTitle.trim(), newPromptContent.trim(), 'instant');
                    setNewPromptTitle('');
                    setNewPromptContent('');
                    setShowNewPrompt(false);
                  }}
                  className="rounded-2xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/5 p-4 space-y-3"
                >
                  <input
                    type="text"
                    value={newPromptTitle}
                    onChange={(e) => setNewPromptTitle(e.target.value)}
                    placeholder="Prompt title (e.g., Executive Weekly Summary)"
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <textarea
                    rows={3}
                    value={newPromptContent}
                    onChange={(e) => setNewPromptContent(e.target.value)}
                    placeholder="Write the reusable prompt template…"
                    className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#090F1E] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                    >
                      Save Prompt
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewPrompt(false)}
                      className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-[#243459] text-xs font-semibold text-slate-600 dark:text-[#9AA9C6]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {filteredPrompts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#223152] p-10 text-center">
                  <Sparkles className="w-8 h-8 mx-auto text-slate-400" />
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    No saved prompts yet
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-[#8E9FBE]">
                    Add your go-to coding, writing, or study prompts here for instant reuse.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredPrompts.map((pr) => (
                    <div
                      key={pr.id}
                      className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                            {pr.title}
                          </h4>
                          <button
                            type="button"
                            onClick={() => onDeletePrompt(pr.id)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                            title="Delete prompt"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-[#9AA9C6] line-clamp-3 whitespace-pre-wrap">
                          {pr.content}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUsePrompt(pr.content, pr.mode);
                            onClose();
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
                        >
                          Use in Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(pr.id, pr.content)}
                          className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-[#223152] text-xs font-semibold text-slate-600 dark:text-[#A5B4CF]"
                        >
                          {copiedId === pr.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* APEXNOVA FILES */}
          {activeTab === 'documents' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] p-4">
                <div>
                  <div className="text-sm font-bold font-display">ApexNova Files</div>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                    Upload PDFs, images, Word documents, CSV/Excel spreadsheets, or code files to ask questions, summarize, extract info & analyze.
                  </p>
                </div>
                {onUploadFilesToHub && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,.json,.js,.ts,.tsx,.py,.html,.css,image/*"
                      onChange={async (e) => {
                        const list = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (list.length === 0) return;
                        setUploadingFiles(true);
                        try {
                          await onUploadFilesToHub(list);
                        } finally {
                          setUploadingFiles(false);
                        }
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingFiles}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {uploadingFiles ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{uploadingFiles ? 'Uploading…' : 'Upload Files'}</span>
                    </button>
                  </>
                )}
              </div>

              {filteredDocs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#223152] p-10 text-center">
                  <FileText className="w-8 h-8 mx-auto text-slate-400" />
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    No files uploaded yet
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                    Upload PDFs, images, Word documents, or spreadsheets above (or attach them in chat) to analyze, summarize, and extract key facts anytime.
                  </p>
                </div>
              ) : (
                filteredDocs.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white truncate">
                          {d.name}
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                          {d.kind.toUpperCase()} · {Math.max(1, Math.round(d.size / 1024))} KB ·{' '}
                          {new Date(d.createdAt).toLocaleDateString()}
                        </p>
                        {d.summary && (
                          <p className="mt-1 text-xs text-slate-600 dark:text-[#B4C3DF] line-clamp-2">
                            {d.summary}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteUploadedDoc(d.id)}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-500/10 shrink-0"
                        title="Remove from ApexNova Files"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'summarize', label: 'Summarize' },
                          { id: 'extract', label: 'Extract Key Info' },
                          { id: 'analyze', label: 'Deep Analysis' },
                          { id: 'ask', label: 'Ask Question' },
                        ] as const
                      ).map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => {
                            onAnalyzeUploadedDoc(d, act.id);
                            onClose();
                          }}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                            act.id === 'summarize'
                              ? 'bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white'
                              : 'border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-slate-700 dark:text-[#D9E3F5]'
                          }`}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* VOICE SESSION ARCHIVE */}
          {activeTab === 'voice' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0D152B] px-4 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    Voice Session Archive
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#8E9FBE] mt-0.5">
                    Spoken discussions from Conversational Voice mode are automatically archived here so you can review or continue anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchTool('voice');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <AudioLines className="w-3.5 h-3.5" />
                  New Voice Session
                </button>
              </div>

              {filteredVoiceSessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#1E2B4A] py-14 px-6 text-center space-y-2">
                  <AudioLines className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {q ? `No voice sessions match "${searchQuery}".` : 'No archived voice sessions yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                    Start a hands-free conversation in Conversational Voice mode and your spoken transcript will automatically appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredVoiceSessions.map((session) => {
                    const isExpanded = expandedVoiceId === session.id;
                    const isEditing = editingId === `voice-${session.id}`;
                    return (
                      <div
                        key={session.id}
                        className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingTitle}
                                  onChange={(e) => setEditingTitle(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && editingTitle.trim()) {
                                      onRenameVoiceSession?.(session.id, editingTitle.trim());
                                      setEditingId(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingId(null);
                                    }
                                  }}
                                  className="flex-1 rounded-lg border border-blue-500 bg-white dark:bg-[#090F1E] px-2.5 py-1 text-sm text-slate-900 dark:text-white focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingTitle.trim()) {
                                      onRenameVoiceSession?.(session.id, editingTitle.trim());
                                    }
                                    setEditingId(null);
                                  }}
                                  className="rounded-lg bg-[#2E7BFF] px-2.5 py-1 text-xs font-semibold text-white"
                                >
                                  Save
                                </button>
                              </div>
                            ) : (
                              <h4 className="text-sm font-bold text-slate-950 dark:text-white truncate">
                                {session.title}
                              </h4>
                            )}
                            <p className="text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5 tabular-nums">
                              Voice: {session.voiceName} · Mood: {session.mood} ·{' '}
                              {session.turns.length} turn{session.turns.length === 1 ? '' : 's'} ·{' '}
                              {new Date(session.updatedAt).toLocaleString()}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {onContinueVoiceSession && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onContinueVoiceSession(session);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                              >
                                <AudioLines className="w-3.5 h-3.5" />
                                Continue in Voice
                              </button>
                            )}
                            {onContinueVoiceInChat && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onContinueVoiceInChat(session);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#243459] bg-slate-50 dark:bg-[#121D36] hover:bg-slate-100 dark:hover:bg-[#192646] px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                Send to Chat
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(
                                  `voice-${session.id}`,
                                  formatVoiceTranscriptText(session)
                                )
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                              title="Copy full transcript"
                            >
                              {copiedId === `voice-${session.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {onRenameVoiceSession && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(`voice-${session.id}`);
                                  setEditingTitle(session.title);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                                title="Rename session"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeleteVoiceSession && (
                              <button
                                type="button"
                                onClick={() => onDeleteVoiceSession(session.id)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-slate-500 hover:text-red-500"
                                title="Delete archived voice session"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Transcript preview / full expandable view */}
                        <div className="rounded-xl border border-slate-200/80 dark:border-[#192544] bg-slate-50/70 dark:bg-[#090F1E] p-3 space-y-2">
                          {(isExpanded ? session.turns : session.turns.slice(0, 3)).map((turn, idx) => (
                            <div key={`${session.id}-turn-${idx}`} className="text-xs leading-relaxed">
                              <span
                                className={`font-semibold mr-1.5 ${
                                  turn.role === 'user'
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {turn.role === 'user' ? 'You:' : 'APEXNOVA:'}
                              </span>
                              <span className="text-slate-700 dark:text-slate-300">{turn.content}</span>
                            </div>
                          ))}
                          {session.turns.length > 3 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVoiceId(isExpanded ? null : session.id)
                              }
                              className="text-[11px] font-semibold text-[#2E7BFF] hover:underline pt-1"
                            >
                              {isExpanded
                                ? 'Show less'
                                : `View full transcript (${session.turns.length} turns)`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ALL APEXNOVA TOOLS */}
          {activeTab === 'tools' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  id: 'studio' as const,
                  title: 'ApexNova Studio (IDE)',
                  desc: 'Multi-file AI coding environment with live preview, runtime console & 1-click auto-fix.',
                  icon: Code2,
                },
                {
                  id: 'voice' as const,
                  title: 'ApexNova Live Voice',
                  desc: 'Natural spoken conversations with live waveform, interruption support & custom voices.',
                  icon: AudioLines,
                },
                {
                  id: 'research' as const,
                  title: 'ApexNova Research',
                  desc: 'Live Google Search dossiers with source comparisons & downloadable reports.',
                  icon: Globe,
                },
                {
                  id: 'visual' as const,
                  title: 'ApexNova Create',
                  desc: 'HD visual & diagram generation, creative brainstorming & inspiration gallery.',
                  icon: Image,
                },
                {
                  id: 'productivity' as const,
                  title: 'ApexNova Productivity',
                  desc: 'AI brainstorming boards, actionable checklists, notes summarizer & task planning.',
                  icon: Kanban,
                },
                {
                  id: 'learn' as const,
                  title: 'Interactive Learning Studio',
                  desc: 'Structured lessons, analogies, hints & real-time AI answer checking.',
                  icon: GraduationCap,
                },
                {
                  id: 'planner' as const,
                  title: 'Calm Energy Planner',
                  desc: 'Schedule your day realistically around your focus and energy levels.',
                  icon: Calendar,
                },
                {
                  id: 'trust' as const,
                  title: 'ApexNova Trust Centre',
                  desc: 'Privacy controls, memory pause, data export, deletion & AI transparency.',
                  icon: ShieldCheck,
                },
                {
                  id: 'settings' as const,
                  title: 'Personalization & Themes',
                  desc: 'Custom themes, AI persona, tone mirroring, font size & accessibility options.',
                  icon: Settings,
                },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onLaunchTool(tool.id);
                    }}
                    className="rounded-2xl border border-slate-200 dark:border-[#1B2745] bg-white dark:bg-[#0D152B] hover:border-[#2E7BFF] p-5 text-left transition-colors group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#68A2FF] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h4 className="mt-3.5 font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white group-hover:text-[#1D64E8] dark:group-hover:text-[#68A2FF]">
                      {tool.title}
                    </h4>
                    <p className="mt-1 text-xs text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                      {tool.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
