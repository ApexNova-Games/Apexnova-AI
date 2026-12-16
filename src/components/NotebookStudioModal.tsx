import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  BrainCircuit,
  FileBarChart2,
  FileText,
  Film,
  Globe,
  Headphones,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Plus,
  Presentation,
  Sparkles,
  X,
} from 'lucide-react';
import type { SavedAnswer, UploadedDocRecord } from '../types/apex';

interface NotebookStudioModalProps {
  open: boolean;
  onClose: () => void;
  uploadedDocs: UploadedDocRecord[];
  savedAnswers: SavedAnswer[];
  onTriggerUpload: () => void;
  onGenerateInChat: (prompt: string, mode?: 'study' | 'creative' | 'research' | 'coding') => void;
  onOpenCreateStudio: (tab: 'video' | 'visual' | 'music' | 'studio3d' | 'presentations') => void;
}

const STUDIO_CARDS: Array<{
  id: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  action: 'chat' | 'studio';
  studioTab?: 'video' | 'visual' | 'music' | 'studio3d' | 'presentations';
  mode?: 'study' | 'creative' | 'research' | 'coding';
  promptTemplate: string;
}> = [
  {
    id: 'audio',
    label: 'Audio Overview',
    subtitle: '2-host podcast summary & audio script',
    icon: Headphones,
    accent: 'text-sky-500 bg-sky-500/12 border-sky-500/30',
    action: 'chat',
    mode: 'creative',
    promptTemplate:
      'Create an engaging two-host Audio Overview podcast script unpacking all key insights, trade-offs, and concrete takeaways from these selected sources.',
  },
  {
    id: 'slides',
    label: 'Slide Deck',
    subtitle: 'Presentations & structured outline',
    icon: Presentation,
    accent: 'text-emerald-500 bg-emerald-500/12 border-emerald-500/30',
    action: 'studio',
    studioTab: 'presentations',
    promptTemplate: 'Open Presentations Studio from Notebook sources.',
  },
  {
    id: 'video',
    label: 'Video Overview',
    subtitle: 'Storyboard & visual reel generator',
    icon: Film,
    accent: 'text-rose-500 bg-rose-500/12 border-rose-500/30',
    action: 'studio',
    studioTab: 'video',
    promptTemplate: 'Open Cinema Reel Studio from Notebook sources.',
  },
  {
    id: 'mindmap',
    label: 'Mind Map',
    subtitle: 'Visual concept graph & relationships',
    icon: BrainCircuit,
    accent: 'text-violet-500 bg-violet-500/12 border-violet-500/30',
    action: 'chat',
    mode: 'study',
    promptTemplate:
      'Build a structured hierarchical Mind Map (plus a Mermaid mindmap code block) mapping core concepts, branches, and dependencies from these sources.',
  },
  {
    id: 'reports',
    label: 'Reports',
    subtitle: 'Executive briefing with citations',
    icon: FileBarChart2,
    accent: 'text-amber-500 bg-amber-500/12 border-amber-500/30',
    action: 'chat',
    mode: 'research',
    promptTemplate:
      'Write an executive synthesis Report with key findings, comparison tables, open questions, and action items based on these selected sources.',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    subtitle: 'Spaced-repetition study deck',
    icon: Layers,
    accent: 'text-cyan-500 bg-cyan-500/12 border-cyan-500/30',
    action: 'chat',
    mode: 'study',
    promptTemplate:
      'Generate 15 high-yield Flashcards (Front question -> Back concise answer + memory hook) from these sources.',
  },
  {
    id: 'quiz',
    label: 'Quiz',
    subtitle: 'Timed practice questions & answers',
    icon: HelpCircle,
    accent: 'text-indigo-500 bg-indigo-500/12 border-indigo-500/30',
    action: 'chat',
    mode: 'study',
    promptTemplate:
      'Create a 10-question progressive difficulty Quiz (multiple choice + short answer) with an answer key and explanations grounded in these sources.',
  },
  {
    id: 'infographic',
    label: 'Infographic',
    subtitle: 'Structured data graphic & visual cues',
    icon: ImageIcon,
    accent: 'text-pink-500 bg-pink-500/12 border-pink-500/30',
    action: 'chat',
    mode: 'creative',
    promptTemplate:
      'Design a complete, self-contained HTML/SVG Infographic visualizing the statistics, timeline, and core pillars from these sources.',
  },
  {
    id: 'sites',
    label: 'Sites',
    subtitle: 'Publishable interactive web microsite',
    icon: Globe,
    accent: 'text-[#2E7BFF] bg-[#2E7BFF]/12 border-[#2E7BFF]/30',
    action: 'chat',
    mode: 'coding',
    promptTemplate:
      'Build a responsive, complete single-file ```html website summarizing and exploring these selected sources interactively with search and dark/light theme.',
  },
  {
    id: 'comics',
    label: 'Comics',
    subtitle: 'Illustrated storyboard panel script',
    icon: Sparkles,
    accent: 'text-orange-500 bg-orange-500/12 border-orange-500/30',
    action: 'chat',
    mode: 'creative',
    promptTemplate:
      'Create a 6-panel educational Comic Strip script (visual scene direction + dialogue bubbles) explaining the core ideas from these sources clearly and memorably.',
  },
];

export const NotebookStudioModal: React.FC<NotebookStudioModalProps> = ({
  open,
  onClose,
  uploadedDocs,
  savedAnswers,
  onTriggerUpload,
  onGenerateInChat,
  onOpenCreateStudio,
}) => {
  const allSources = useMemo(() => {
    const docItems = uploadedDocs.map((d) => ({
      id: `doc:${d.id}`,
      label: d.name,
      kind: d.kind,
      snippet: (d.extractedText || d.summary || '').slice(0, 1400),
    }));
    const answerItems = savedAnswers.slice(0, 12).map((a) => ({
      id: `ans:${a.id}`,
      label: a.title || 'Saved Answer',
      kind: 'note',
      snippet: a.content.slice(0, 1400),
    }));
    return [...docItems, ...answerItems];
  }, [uploadedDocs, savedAnswers]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  if (!open) return null;

  const activeSources =
    selectedIds.length > 0
      ? allSources.filter((s) => selectedIds.includes(s.id))
      : allSources.slice(0, 5);

  const toggleSource = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCardClick = (card: (typeof STUDIO_CARDS)[number]) => {
    onClose();
    if (card.action === 'studio' && card.studioTab) {
      onOpenCreateStudio(card.studioTab);
      return;
    }
    const sourceContext =
      activeSources.length > 0
        ? `\n\nSelected Notebook Sources (${activeSources.length}):\n` +
          activeSources
            .map((s) => `### ${s.label} (${s.kind})\n${s.snippet}`)
            .join('\n\n')
        : '\n\n(No source files attached yet — create a crisp template example and ask me for my topic.)';
    onGenerateInChat(`${card.promptTemplate}${sourceContext}`, card.mode || 'study');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Notebook Sources and Studio"
    >
      <div className="w-full max-w-5xl h-[88dvh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F20] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#16213B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#2E7BFF]/14 border border-[#2E7BFF]/30 flex items-center justify-center text-[#2E7BFF]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                Notebook Sources &amp; Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                Turn your docs and saved notes into Audio Overviews, Slide Decks, Mind Maps, Quizzes, Sites &amp; more
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Notebook Studio"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left Pane: Sources */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#16213B] flex flex-col min-h-[180px] max-h-[34dvh] md:max-h-none">
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-[#16213B] flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                Sources ({allSources.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTriggerUpload();
                }}
                className="px-2.5 py-1 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add File</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto apex-scroll p-3 space-y-1.5">
              {allSources.length === 0 ? (
                <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-[#243459] text-center space-y-2">
                  <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    No uploaded files or saved notes yet. Upload a PDF/doc or save an answer from chat.
                  </p>
                </div>
              ) : (
                allSources.map((src) => {
                  const checked =
                    selectedIds.length === 0
                      ? activeSources.some((a) => a.id === src.id)
                      : selectedIds.includes(src.id);
                  return (
                    <label
                      key={src.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#2E7BFF]/50 bg-[#2E7BFF]/8'
                          : 'border-slate-200/80 dark:border-[#1A2644] hover:border-slate-300 dark:hover:border-[#283963]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSource(src.id)}
                        className="mt-0.5 accent-[#2E7BFF]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {src.label}
                        </div>
                        <div className="text-[10px] uppercase text-slate-400 dark:text-[#7E90B0]">
                          {src.kind}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Studio Cards */}
          <div className="md:col-span-8 flex-1 overflow-y-auto apex-scroll p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                Studio Generators ({activeSources.length} active source{activeSources.length === 1 ? '' : 's'})
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {STUDIO_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleCardClick(card)}
                    className="text-left p-3.5 rounded-2xl border border-slate-200 dark:border-[#1B2848] bg-slate-50/75 dark:bg-[#0D162C]/85 hover:border-[#2E7BFF] transition-all space-y-2 group"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center ${card.accent}`}
                    >
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#2E7BFF]">
                        {card.label}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5 leading-snug">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
