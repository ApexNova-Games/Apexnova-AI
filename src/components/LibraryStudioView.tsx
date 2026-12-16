import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  FileText,
  Folder,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  MessageSquare,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Conversation, Project, SavedAnswer, UploadedDocRecord } from '../types/apex';

interface LibraryStudioViewProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  savedAnswers: SavedAnswer[];
  uploadedDocs: UploadedDocRecord[];
  projects: Project[];
  onSelectConversation: (conversationId: string) => void;
  onSelectProject: (projectId: string) => void;
  onUseContentInChat: (prompt: string) => void;
}

type LibraryTab = 'suggested' | 'favorites' | 'folders' | 'images' | 'all';

export const LibraryStudioView: React.FC<LibraryStudioViewProps> = ({
  open,
  onClose,
  conversations,
  savedAnswers,
  uploadedDocs,
  projects,
  onSelectConversation,
  onSelectProject,
  onUseContentInChat,
}) => {
  const [tab, setTab] = useState<LibraryTab>('suggested');
  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');

  const query = search.trim().toLowerCase();

  const imageDocs = useMemo(
    () => uploadedDocs.filter((d) => d.kind === 'image' || d.mimeType.startsWith('image/')),
    [uploadedDocs]
  );

  const pinnedConversations = useMemo(
    () => conversations.filter((c) => c.pinned),
    [conversations]
  );

  const filteredAnswers = useMemo(() => {
    if (!query) return savedAnswers;
    return savedAnswers.filter(
      (a) =>
        a.title.toLowerCase().includes(query) ||
        a.content.toLowerCase().includes(query) ||
        a.mode.toLowerCase().includes(query)
    );
  }, [savedAnswers, query]);

  const filteredDocs = useMemo(() => {
    const src = tab === 'images' ? imageDocs : uploadedDocs;
    if (!query) return src;
    return src.filter(
      (d) =>
        d.name.toLowerCase().includes(query) ||
        d.summary.toLowerCase().includes(query) ||
        d.kind.toLowerCase().includes(query)
    );
  }, [tab, imageDocs, uploadedDocs, query]);

  const filteredConversations = useMemo(() => {
    const src = tab === 'favorites' ? pinnedConversations : conversations;
    if (!query) return src;
    return src.filter(
      (c) =>
        c.title.toLowerCase().includes(query) ||
        c.lastMessagePreview.toLowerCase().includes(query)
    );
  }, [tab, pinnedConversations, conversations, query]);

  const filteredProjects = useMemo(() => {
    if (!query) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query)
    );
  }, [projects, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Library"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F20] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#16213B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#2E7BFF]/14 border border-[#2E7BFF]/30 flex items-center justify-center text-[#2E7BFF]">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                Workspace Library
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                {conversations.length} chats • {savedAnswers.length} saved answers • {uploadedDocs.length} files • {projects.length} folders
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#213154] p-0.5 bg-slate-50 dark:bg-[#0D162C]">
              <button
                type="button"
                onClick={() => setLayout('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-lg ${
                  layout === 'grid'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-500 dark:text-[#8E9FBE]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('list')}
                aria-label="List view"
                className={`p-1.5 rounded-lg ${
                  layout === 'list'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-500 dark:text-[#8E9FBE]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close library"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Filter Tabs */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-[#16213B] bg-slate-50/60 dark:bg-[#0B1225] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'suggested', label: 'Suggested' },
                { id: 'favorites', label: 'Favorites' },
                { id: 'folders', label: 'Folders' },
                { id: 'images', label: 'Images' },
                { id: 'all', label: 'All Items' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? 'bg-[#2E7BFF] text-white'
                    : 'bg-white dark:bg-[#101A34] border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9BB0D4] hover:border-[#2E7BFF]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter library items..."
              className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto apex-scroll p-5 space-y-6">
          {(tab === 'suggested' || tab === 'folders' || tab === 'all') && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                <Folder className="w-3.5 h-3.5 text-amber-500" />
                <span>Project Folders ({filteredProjects.length})</span>
              </div>
              {filteredProjects.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                  No folders matching your filter yet.
                </p>
              ) : (
                <div className={layout === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' : 'space-y-2'}>
                  {filteredProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectProject(p.id);
                        onClose();
                      }}
                      className="text-left p-3.5 rounded-2xl border border-slate-200 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D162C]/80 hover:border-[#2E7BFF] transition-colors space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: p.color || '#2E7BFF' }}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] line-clamp-2">
                        {p.description || 'Workspace folder'}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {(tab === 'suggested' || tab === 'favorites' || tab === 'all') && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                <Bookmark className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Saved Answers ({filteredAnswers.length})</span>
              </div>
              {filteredAnswers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                  Bookmark useful AI answers in chat to access them here anytime.
                </p>
              ) : (
                <div className={layout === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-2'}>
                  {filteredAnswers.slice(0, 12).map((ans) => (
                    <div
                      key={ans.id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D162C]/80 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {ans.title || 'Saved Note'}
                        </span>
                        <span className="text-[10px] font-semibold uppercase text-[#2E7BFF]">
                          {ans.mode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-[#9BB0D4] line-clamp-3">
                        {ans.content}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onUseContentInChat(`Expand on this saved note:\n${ans.content.slice(0, 1200)}`);
                          onClose();
                        }}
                        className="text-[11px] font-semibold text-[#2E7BFF] hover:underline inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Continue in Chat</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(tab === 'suggested' || tab === 'images' || tab === 'all') && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                {tab === 'images' ? (
                  <ImageIcon className="w-3.5 h-3.5 text-pink-500" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-emerald-500" />
                )}
                <span>
                  {tab === 'images' ? 'Images' : 'Uploaded Files & Docs'} ({filteredDocs.length})
                </span>
              </div>
              {filteredDocs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                  Upload PDFs, spreadsheets, images, or notes in chat or Notebook Studio to see them here.
                </p>
              ) : (
                <div className={layout === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' : 'space-y-2'}>
                  {filteredDocs.slice(0, 18).map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D162C]/80 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {doc.name}
                        </span>
                        <span className="text-[10px] font-semibold uppercase text-emerald-500 shrink-0">
                          {doc.kind}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] line-clamp-2">
                        {doc.summary || doc.extractedText || `${Math.round(doc.size / 1024)} KB`}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onUseContentInChat(
                            `Analyze this document (${doc.name}):\n${(doc.extractedText || doc.summary).slice(0, 1600)}`
                          );
                          onClose();
                        }}
                        className="text-[11px] font-semibold text-[#2E7BFF] hover:underline"
                      >
                        Analyze with AI
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(tab === 'favorites' || tab === 'all') && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                <MessageSquare className="w-3.5 h-3.5 text-violet-500" />
                <span>
                  {tab === 'favorites' ? 'Pinned Conversations' : 'All Conversations'} ({filteredConversations.length})
                </span>
              </div>
              {filteredConversations.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                  {tab === 'favorites'
                    ? 'Pin important chats in the sidebar to see them in Favorites.'
                    : 'No matching conversations yet.'}
                </p>
              ) : (
                <div className={layout === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-2'}>
                  {filteredConversations.slice(0, 20).map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onClose();
                      }}
                      className="text-left p-3.5 rounded-2xl border border-slate-200 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D162C]/80 hover:border-[#2E7BFF] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {conv.title}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {conv.messageCount} msgs
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] line-clamp-2">
                        {conv.lastMessagePreview || 'Open conversation'}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
