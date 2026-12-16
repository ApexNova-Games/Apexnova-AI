import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  Crown,
  Film,
  GraduationCap,
  Grid2x2,
  Layers,
  Mic,
  Newspaper,
  Palette,
  Play,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

export type TutorialLaunchTarget =
  | 'chat'
  | 'models'
  | 'code_studio'
  | 'music_studio'
  | 'creator_hub'
  | 'notebook'
  | 'library'
  | 'news'
  | 'social'
  | 'workspace'
  | 'ai_lab'
  | 'customize'
  | 'voice';

interface ApexTutorialModalProps {
  open: boolean;
  onClose: (markSeen?: boolean) => void;
  onLaunchTarget: (target: TutorialLaunchTarget) => void;
}

interface TutorialStep {
  id: string;
  badge: string;
  title: string;
  summary: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
  actions: Array<{ label: string; target: TutorialLaunchTarget }>;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    badge: 'Chapter 1 of 7 • Optional Guided Tour',
    title: 'Welcome to ApexNova AI — Intelligence Beyond Limits',
    summary:
      'Explore at your own pace (this tour is 100% optional and can be skipped anytime). ApexNova AI unites frontier multi-model chat, live coding IDEs, offline edge intelligence, creator studios, news, social chat, and GamePilot coaching.',
    highlights: [
      '7 specialized AI modes (Instant, Thinking, Deep Research, Coding, Study, Creative, Data Analysis).',
      'Offline-First IndexedDB Vault: read cached chats, write notes/checklists, and run local JSON/Math/Regex AI tools even offline.',
      'No API key required to start: Guest Mode runs safely via isolated server keys, or add your own OpenRouter / Gemini / OpenAI key anytime.',
    ],
    icon: Sparkles,
    gradient: 'from-[#2E7BFF] to-[#6D4AFF]',
    actions: [
      { label: 'Start Chatting', target: 'chat' },
      { label: 'Explore Model Hub', target: 'models' },
    ],
  },
  {
    id: 'models',
    badge: 'Chapter 2 of 7 • Models & Comparison',
    title: 'ApexNova Max Auto-Switch & 474+ Models',
    summary:
      'Pick a single model manually or let ApexNova Max automatically route every task—coding, vision, web search, reasoning, or creative writing—to the strongest specialized engine.',
    highlights: [
      'Filter models instantly by capability chips: Fast, Coding, Reasoning, Vision, Web Search, Pinnacle, and Free.',
      'Side-by-Side Comparison View: pin up to 4 models to compare speed, context window length, and pricing per 1M tokens.',
      'Founder-exclusive ApexNova Max 2 & open-access ApexNova Max consolidate task routing into one clean switcher.',
    ],
    icon: Cpu,
    gradient: 'from-sky-500 to-indigo-600',
    actions: [{ label: 'Open Model Hub & Compare', target: 'models' }],
  },
  {
    id: 'studios',
    badge: 'Chapter 3 of 7 • Creation Studios',
    title: 'Code IDE, AI Songs (Lyria 3), 3D Worlds & Vectors',
    summary:
      'Go far beyond plain text. Build full websites and browser games, compose vocal/instrumental songs, generate layered SVG vector graphics, and explore real-time 3D Genie 4 worlds.',
    highlights: [
      'Code Studio IDE now includes 5 workspaces: Live Preview, Analytics, Artifacts, Database Inspector, and Multi-File Code.',
      'AI Song Studio (Google Lyria 3): full tracks + vocals (Personal license by default; Commercial rights with Sovereign Max).',
      'Next-Gen AI Lab: Nano Banana 3 layered SVGs, Genie 4 interactive 3D worlds, Deep Research Agent, Decisions & Semantic Search.',
    ],
    icon: Code2,
    gradient: 'from-violet-500 to-fuchsia-600',
    actions: [
      { label: 'Open Code IDE', target: 'code_studio' },
      { label: 'Make a Song', target: 'music_studio' },
      { label: 'Open AI Lab', target: 'ai_lab' },
    ],
  },
  {
    id: 'creator',
    badge: 'Chapter 4 of 7 • Creator Channels & Promote',
    title: 'Watch, Publish & Promote Videos (/videos)',
    summary:
      'Share your AI videos, games, music, and projects in Creator Studio. Every video has its own shareable /videos/ link and community comments.',
    highlights: [
      'Dedicated video links (/videos/:id) take viewers straight to your showcase theater.',
      'Promote Button: boost published videos to reach more viewers (Google Play Billing on Android, Web UPI on browsers).',
      'Earn follower milestone trophies and grow your verified creator channel.',
    ],
    icon: Film,
    gradient: 'from-rose-500 to-orange-500',
    actions: [{ label: 'Open Creator Videos', target: 'creator_hub' }],
  },
  {
    id: 'knowledge',
    badge: 'Chapter 5 of 7 • Knowledge, News & Library',
    title: 'Notebook Studio, Organized Library & Live News',
    summary:
      'Turn uploaded PDFs, spreadsheets, and saved notes into study decks and apps, keep everything sorted in Library, and track verified breaking news.',
    highlights: [
      'Notebook Sources & Studio: generate Audio Overviews, Slide Decks, Mind Maps, Reports, Flashcards, Quizzes, Infographics, Sites & Comics.',
      'Workspace Library: browse Suggested items, Favorites, Folders, Uploaded Images, and Conversations in Grid or List layout.',
      'Latest News Briefing: live verified Google News RSS feeds across Top, Technology, World, Business, Science, and Sports.',
    ],
    icon: BookOpen,
    gradient: 'from-emerald-500 to-teal-600',
    actions: [
      { label: 'Open Notebook', target: 'notebook' },
      { label: 'Open Library', target: 'library' },
      { label: 'Read Live News', target: 'news' },
    ],
  },
  {
    id: 'social_workspace',
    badge: 'Chapter 6 of 7 • Social & Google Workspace',
    title: 'WhatsApp-Style Social Hub & All 14 Google Apps',
    summary:
      'Message friends and servers with fast filters and scheduled focus controls, and connect your entire Google Workspace securely from one hub.',
    highlights: [
      'Social Chat Hub: filter by All · Unread · Favourites · Groups, pin extra chats, customize 6 default reactions, and schedule mute/hide.',
      'Google Workspace Hub: connect Drive, Gmail, Sheets, Docs, Slides, Calendar, Tasks, Chat, Forms, Keep, Meet, Contacts, Picker & Classroom.',
      'Tokens stay strictly scoped to actions you trigger—never shared silently.',
    ],
    icon: Users,
    gradient: 'from-cyan-500 to-blue-600',
    actions: [
      { label: 'Open Social Hub', target: 'social' },
      { label: 'Google Workspace (14)', target: 'workspace' },
    ],
  },
  {
    id: 'voice_customize',
    badge: 'Chapter 7 of 7 • Voice, Music, GamePilot & Themes',
    title: 'Subtle Background Music, GamePilot & Personalization',
    summary:
      'Relax to optional subtle background music (turn off anytime in Settings), unlock ApexNova GamePilot AI gaming strategy with paid tiers, and customize colors & wallpapers freely.',
    highlights: [
      'Subtle Background Music: enable or silence calm ambient soundscapes in 1 tap from Settings (plus subscriber soundtracks in Shop tiers).',
      'ApexNova GamePilot (Premium): real Chess FEN/Lichess eval, LoL/Dota 2 telemetry, and screen-capture AI strategy coach.',
      'Make Your Own Color & Custom Wallpapers: upload any photo or pick classic chat doodles, accent hex colors, and custom icons.',
    ],
    icon: Palette,
    gradient: 'from-amber-500 to-pink-500',
    actions: [
      { label: 'Customize Theme & Music', target: 'customize' },
      { label: 'Try Voice Mode', target: 'voice' },
    ],
  },
];

export const ApexTutorialModal: React.FC<ApexTutorialModalProps> = ({
  open,
  onClose,
  onLaunchTarget,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const step = TUTORIAL_STEPS[stepIdx] ?? TUTORIAL_STEPS[0];
  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova AI Full Platform Tutorial"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#1F2D50] bg-white dark:bg-[#090F20] shadow-2xl overflow-hidden">
        {/* Top Progress Strip */}
        <div className="h-1.5 w-full bg-slate-100 dark:bg-[#121C36]">
          <div
            className="h-full bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] transition-all duration-300"
            style={{ width: `${((stepIdx + 1) / TUTORIAL_STEPS.length) * 100}%` }}
          />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#16213B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${step.gradient} flex items-center justify-center text-white shadow-lg shrink-0`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#2E7BFF]">
                {step.badge}
              </div>
              <h2 className="text-sm sm:text-base font-bold font-display text-slate-900 dark:text-white truncate">
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(true)}
            aria-label="Close tutorial"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Navigation Pills */}
        <div className="px-5 py-2.5 border-b border-slate-200/70 dark:border-[#16213B] bg-slate-50/70 dark:bg-[#0B1225] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                idx === stepIdx
                  ? 'bg-[#2E7BFF] text-white'
                  : idx < stepIdx
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  : 'bg-white dark:bg-[#101A34] border border-slate-200 dark:border-[#1E2B4A] text-slate-500 dark:text-[#8E9FBE]'
              }`}
            >
              {idx + 1}. {s.id === 'welcome' ? 'Start' : s.id === 'models' ? 'Models' : s.id === 'studios' ? 'Studios' : s.id === 'creator' ? 'Videos' : s.id === 'knowledge' ? 'News & Docs' : s.id === 'social_workspace' ? 'Social & 14 Apps' : 'Voice & Theme'}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto apex-scroll p-5 space-y-4">
          <p className="text-sm text-slate-700 dark:text-[#D5E1F8] leading-relaxed">
            {step.summary}
          </p>

          <div className="space-y-2.5">
            {step.highlights.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200/80 dark:border-[#1A2644] bg-slate-50/70 dark:bg-[#0D162C]/80"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="text-xs sm:text-[13px] text-slate-700 dark:text-[#CBD5E1] leading-relaxed">
                  {item}
                </span>
              </div>
            ))}
          </div>

          {/* Try-It-Now Shortcuts */}
          {step.actions.length > 0 && (
            <div className="pt-1 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#7E90B0]">
                Try this feature right now
              </div>
              <div className="flex flex-wrap gap-2">
                {step.actions.map((act) => (
                  <button
                    key={act.target}
                    type="button"
                    onClick={() => {
                      onClose(true);
                      onLaunchTarget(act.target);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-xs font-semibold text-[#1D64E8] dark:text-[#86B6FF] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#16213B] bg-slate-50/70 dark:bg-[#080E1D] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onClose(true)}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 dark:text-[#8E9FBE] hover:text-slate-800 dark:hover:text-white"
          >
            Skip Tutorial
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#223254] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#14203B] inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={() => onClose(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2E7BFF] to-[#6D4AFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-md"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Finish &amp; Start Exploring</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1))}
                className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <span>Next Chapter</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
