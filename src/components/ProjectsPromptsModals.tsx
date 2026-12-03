import React, { useMemo, useState } from 'react';
import { Bookmark, Check, FileText, FolderKanban, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  AI_MODES,
  PROJECT_CATEGORIES,
  type AIModeId,
  type Conversation,
  type Project,
  type ProjectCategory,
  type PromptCategory,
  type SavedPrompt,
  type UploadedDocRecord,
} from '../types/apex';
import type { ProjectExtraMeta } from '../lib/storage';

const PROJECT_COLORS = ['#2E7BFF', '#7C5CFF', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (data: {
    name: string;
    description: string;
    instructions: string;
    color: string;
    category?: ProjectCategory;
  }) => void;
  onDeleteProject: (id: string) => void;
  conversations?: Conversation[];
  uploadedDocs?: UploadedDocRecord[];
  projectMetaMap?: Record<string, ProjectExtraMeta>;
  onToggleProjectDoc?: (projectId: string, docId: string) => void;
  onSelectConversation?: (id: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  open,
  onClose,
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  conversations = [],
  uploadedDocs = [],
  projectMetaMap = {},
  onToggleProjectDoc,
  onSelectConversation,
  onRenameConversation,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('coding');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState(
    PROJECT_CATEGORIES[0].templateInstructions
  );
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const commitConvRename = () => {
    if (renamingConvId && renameDraft.trim() && onRenameConversation) {
      onRenameConversation(renamingConvId, renameDraft.trim());
    }
    setRenamingConvId(null);
    setRenameDraft('');
  };

  if (!open) return null;

  const handleSelectCategory = (catId: ProjectCategory) => {
    setCategory(catId);
    const meta = PROJECT_CATEGORIES.find((c) => c.id === catId);
    if (meta) {
      setColor(meta.color);
      setInstructions(meta.templateInstructions);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateProject({
      name: name.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      color,
      category,
    });
    setName('');
    setDescription('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-[#1C2742]">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="w-5 h-5 text-[#2E7BFF]" />
            <div>
              <h2 className="text-base font-bold font-display">ApexNova Projects</h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                Dedicated workspaces keeping conversations, files & AI instructions together
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close projects"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
              Workspace Category
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PROJECT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    category === cat.id
                      ? 'bg-[#2E7BFF] text-white'
                      : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2] hover:border-[#2E7BFF]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name (e.g., SaaS Launch, Organic Chemistry, Sci-Fi Novel)"
              maxLength={100}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              maxLength={500}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={2}
              maxLength={4000}
              placeholder="Project-specific AI instructions (applied to every conversation in this workspace)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      color === c
                        ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#0B1120] ring-[#2E7BFF] scale-110'
                        : ''
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!name.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Create Project</span>
              </button>
            </div>
          </form>

          <div className="space-y-2.5 border-t border-slate-200 dark:border-[#1C2742] pt-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
              Your Workspaces ({projects.length})
            </div>
            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] py-4">
                No projects yet. Create a Coding, Research, Schoolwork, Writing, Business, or Personal workspace above.
              </p>
            ) : (
              projects.map((p) => {
                const projectChats = conversations.filter((c) => c.projectId === p.id);
                const chatCount = projectChats.length;
                const meta = projectMetaMap[p.id];
                const linkedDocIds = meta?.docIds ?? [];
                const catLabel =
                  PROJECT_CATEGORIES.find((c) => c.id === meta?.category)?.label || 'Workspace';
                const expanded = expandedProjectId === p.id;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(p.id);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <FolderKanban className="w-4 h-4 shrink-0" style={{ color: p.color }} />
                          <span className="text-sm font-semibold truncate">{p.name}</span>
                          <span className="text-[11px] text-slate-400 dark:text-[#6E80A3]">
                            · {catLabel}
                          </span>
                          {activeProjectId === p.id && (
                            <span className="text-xs text-[#2E7BFF] font-semibold">· Active</span>
                          )}
                        </div>
                        {p.description && (
                          <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate mt-0.5">
                            {p.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 dark:text-[#7E90B0] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" />
                            {chatCount} chat{chatCount === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            {linkedDocIds.length} linked file{linkedDocIds.length === 1 ? '' : 's'}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedProjectId(expanded ? null : p.id)}
                          className="px-2.5 h-8 rounded-lg border border-slate-200 dark:border-[#243459] text-[11px] font-semibold text-slate-600 dark:text-[#A5B4CF] hover:border-[#2E7BFF]"
                        >
                          {expanded ? 'Hide Details' : `Chats (${chatCount})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(p.id)}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                          aria-label={`Delete project ${p.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="border-t border-slate-200 dark:border-[#1B2745] pt-2.5 space-y-3">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                            Chats in {p.name} ({chatCount})
                          </div>
                          {projectChats.length === 0 ? (
                            <p className="text-xs text-slate-400 dark:text-[#6E80A3]">
                              No conversations in this project yet. Select this project and start a chat.
                            </p>
                          ) : (
                            <div className="space-y-1">
                              {projectChats.map((conv) => (
                                <div
                                  key={conv.id}
                                  className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] px-2.5 py-1.5"
                                >
                                  {renamingConvId === conv.id ? (
                                    <>
                                      <input
                                        type="text"
                                        value={renameDraft}
                                        onChange={(e) => setRenameDraft(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') commitConvRename();
                                          if (e.key === 'Escape') setRenamingConvId(null);
                                        }}
                                        className="flex-1 min-w-0 h-7 px-2 rounded border border-[#2E7BFF] bg-transparent text-xs focus:outline-none"
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        onClick={commitConvRename}
                                        className="p-1 text-emerald-500 hover:bg-slate-100 dark:hover:bg-[#141F3A] rounded"
                                        aria-label="Save chat name"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSelectProject(p.id);
                                          onSelectConversation?.(conv.id);
                                          onClose();
                                        }}
                                        className="flex-1 min-w-0 text-left text-xs font-medium text-slate-800 dark:text-[#E5ECF8] truncate hover:text-[#2E7BFF]"
                                      >
                                        {conv.title || 'New Conversation'}
                                      </button>
                                      <span className="text-[10px] text-slate-400 dark:text-[#6E80A3] tabular-nums shrink-0">
                                        {conv.messageCount} msgs
                                      </span>
                                      {onRenameConversation && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setRenamingConvId(conv.id);
                                            setRenameDraft(conv.title);
                                          }}
                                          className="p-1 rounded text-slate-400 hover:text-[#2E7BFF]"
                                          title="Rename chat"
                                          aria-label={`Rename ${conv.title}`}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {uploadedDocs.length > 0 && onToggleProjectDoc && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                              Attach uploaded files to this project:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {uploadedDocs.map((doc) => {
                                const linked = linkedDocIds.includes(doc.id);
                                return (
                                  <button
                                    key={doc.id}
                                    type="button"
                                    onClick={() => onToggleProjectDoc(p.id, doc.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                                      linked
                                        ? 'border-[#2E7BFF] bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]'
                                        : 'border-slate-200 dark:border-[#243459] text-slate-600 dark:text-[#94A3C2]'
                                    }`}
                                  >
                                    {linked ? '✓ ' : '+ '}
                                    {doc.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* All Chats Quick Directory with Editable AI-Generated Names */}
          <div className="space-y-2 border-t border-slate-200 dark:border-[#1C2742] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE]">
                All Chats ({conversations.length})
              </span>
              <span className="text-[11px] text-slate-400 dark:text-[#6E80A3]">
                AI-generated titles · click pencil to rename
              </span>
            </div>
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] py-2">
                No conversations yet. Start a chat and ApexNova will automatically generate an editable title.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] px-3 py-2"
                  >
                    {renamingConvId === conv.id ? (
                      <>
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitConvRename();
                            if (e.key === 'Escape') setRenamingConvId(null);
                          }}
                          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[#2E7BFF] bg-white dark:bg-[#090F1E] text-xs focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={commitConvRename}
                          className="p-1.5 rounded-lg text-emerald-500 hover:bg-slate-200 dark:hover:bg-[#192544]"
                          aria-label="Save title"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectConversation?.(conv.id);
                            onClose();
                          }}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate hover:text-[#2E7BFF]">
                            {conv.title || 'New Conversation'}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-[#6E80A3] truncate tabular-nums">
                            {conv.messageCount} msg{conv.messageCount === 1 ? '' : 's'} ·{' '}
                            {new Date(conv.updatedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </div>
                        </button>
                        {onRenameConversation && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingConvId(conv.id);
                              setRenameDraft(conv.title);
                            }}
                            className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                            title="Rename chat"
                            aria-label={`Rename ${conv.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const PROMPT_CATEGORY_OPTIONS: Array<{ id: 'all' | PromptCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'coding', label: 'Coding' },
  { id: 'research', label: 'Research' },
  { id: 'creative', label: 'Creative Writing' },
  { id: 'general', label: 'General' },
];

function inferPromptCategory(prompt: SavedPrompt): PromptCategory {
  if (prompt.category) return prompt.category;
  if (prompt.mode === 'coding') return 'coding';
  if (prompt.mode === 'research' || prompt.mode === 'data') return 'research';
  if (prompt.mode === 'creative') return 'creative';
  const hay = `${prompt.title} ${prompt.content}`.toLowerCase();
  if (/\b(code|debug|react|typescript|python|sql|api|website|html|css|bug|refactor|algorithm|function)\b/.test(hay)) {
    return 'coding';
  }
  if (/\b(research|cite|sources?|analyze|compare|study|report|market|paper|fact|benchmark)\b/.test(hay)) {
    return 'research';
  }
  if (/\b(story|novel|poem|script|creative|write|blog|copy|headline|youtube|lyrics|fiction|essay)\b/.test(hay)) {
    return 'creative';
  }
  return 'general';
}

function defaultCategoryForMode(mode: AIModeId): PromptCategory {
  if (mode === 'coding') return 'coding';
  if (mode === 'research' || mode === 'data') return 'research';
  if (mode === 'creative') return 'creative';
  return 'general';
}

interface PromptsModalProps {
  open: boolean;
  onClose: () => void;
  prompts: SavedPrompt[];
  onCreatePrompt: (data: {
    title: string;
    content: string;
    mode: AIModeId;
    category?: PromptCategory;
  }) => void;
  onDeletePrompt: (id: string) => void;
  onUsePrompt: (prompt: SavedPrompt) => void;
}

export const PromptsModal: React.FC<PromptsModalProps> = ({
  open,
  onClose,
  prompts,
  onCreatePrompt,
  onDeletePrompt,
  onUsePrompt,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mode, setMode] = useState<AIModeId>('instant');
  const [category, setCategory] = useState<PromptCategory>('general');
  const [activeFilter, setActiveFilter] = useState<'all' | PromptCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | PromptCategory, number> = {
      all: prompts.length,
      coding: 0,
      research: 0,
      creative: 0,
      general: 0,
    };
    for (const p of prompts) {
      counts[inferPromptCategory(p)] += 1;
    }
    return counts;
  }, [prompts]);

  const filteredPrompts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return prompts.filter((p) => {
      const cat = inferPromptCategory(p);
      if (activeFilter !== 'all' && cat !== activeFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        cat.includes(q)
      );
    });
  }, [prompts, activeFilter, searchTerm]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onCreatePrompt({ title: title.trim(), content: content.trim(), mode, category });
    setTitle('');
    setContent('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-[#1C2742]">
          <div className="flex items-center gap-2.5">
            <Bookmark className="w-5 h-5 text-[#2E7BFF]" />
            <div>
              <h2 className="text-base font-semibold font-display">Saved Prompts</h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                Filter by Coding, Research, Creative Writing, or General
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close saved prompts"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">Save a reusable prompt</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Prompt title"
                maxLength={120}
                className="sm:col-span-2 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PromptCategory)}
                aria-label="Prompt category"
                className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs focus:outline-none focus:border-[#2E7BFF]"
              >
                <option value="coding">Coding</option>
                <option value="research">Research</option>
                <option value="creative">Creative Writing</option>
                <option value="general">General</option>
              </select>
              <select
                value={mode}
                onChange={(e) => {
                  const nextMode = e.target.value as AIModeId;
                  setMode(nextMode);
                  setCategory(defaultCategoryForMode(nextMode));
                }}
                aria-label="Prompt mode"
                className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs focus:outline-none focus:border-[#2E7BFF]"
              >
                {AI_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shortLabel}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="Write your prompt template..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!title.trim() || !content.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Save Prompt</span>
              </button>
            </div>
          </form>

          <div className="space-y-3 border-t border-slate-200 dark:border-[#1C2742] pt-4">
            {/* Category Filter Bar + Search */}
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter prompts by category">
              {PROMPT_CATEGORY_OPTIONS.map((opt) => {
                const active = activeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveFilter(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#2E7BFF] text-white'
                        : 'border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-slate-600 dark:text-[#A5B4CF] hover:border-[#2E7BFF]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`text-[10px] tabular-nums ${
                        active ? 'text-white/85' : 'text-slate-400 dark:text-[#6B7D9E]'
                      }`}
                    >
                      {categoryCounts[opt.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {prompts.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#66789A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search saved prompts..."
                  className="w-full h-9 pl-8.5 pr-8 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    aria-label="Clear prompt search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {filteredPrompts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] py-4">
                {prompts.length === 0
                  ? 'No saved prompts yet. Save recurring workflows like code reviews, research templates, or creative writing starters.'
                  : `No saved prompts match ${
                      activeFilter === 'all' ? 'your search' : `the "${PROMPT_CATEGORY_OPTIONS.find((c) => c.id === activeFilter)?.label}" category`
                    }.`}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredPrompts.map((pr) => {
                  const cat = inferPromptCategory(pr);
                  const catLabel =
                    PROMPT_CATEGORY_OPTIONS.find((o) => o.id === cat)?.label ?? 'General';
                  return (
                    <div
                      key={pr.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] hover:border-[#2E7BFF]/50 p-3 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onUsePrompt(pr);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {pr.title}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF] shrink-0">
                            {catLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#8E9FBE] line-clamp-2 mt-0.5">
                          {pr.content}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePrompt(pr.id)}
                        className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                        aria-label={`Delete prompt ${pr.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
