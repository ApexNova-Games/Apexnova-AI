import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Brain,
  Compass,
  Gamepad2,
  Layers,
  SearchCheck,
  Share2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  getLocalAnalyticsSnapshot,
  getTopAffinityAreas,
  recordFeatureUse,
  type ApexFeatureArea,
} from '../lib/localAnalytics';
import { nativeShareText, triggerAndroidHaptic } from '../lib/androidBackBridge';

export type DiscoverActionTarget =
  | 'genius_chat'
  | 'factcheck_research'
  | 'gameforge_studio'
  | 'creator_lab'
  | 'command_center';

export interface DiscoverItem {
  id: string;
  title: string;
  subtitle: string;
  engineLabel: string;
  area: Exclude<ApexFeatureArea, 'discover'>;
  target: DiscoverActionTarget;
  prompt: string;
  estimatedTime: string;
}

const DISCOVER_CATALOG: DiscoverItem[] = [
  {
    id: 'genius-system-design',
    title: 'Architect a Fault-Tolerant App System',
    subtitle: 'Step-by-step system architecture, failure modes, latency budget, and security checklist.',
    engineLabel: 'ApexNova Genius',
    area: 'genius',
    target: 'genius_chat',
    prompt:
      'Design a complete, production-ready architecture for a mobile-first real-time collaboration app. Include data model, offline sync conflict resolution, API security, and scaling milestones.',
    estimatedTime: '20 sec',
  },
  {
    id: 'factcheck-2026-ai-benchmarks',
    title: 'Verify Breaking Tech & Science Claims',
    subtitle: 'Live web-grounded dossier with source citations, confidence breakdown, and counter-evidence.',
    engineLabel: 'ApexNova FactCheck',
    area: 'factcheck',
    target: 'factcheck_research',
    prompt:
      'Conduct a verified research dossier comparing current mobile on-device AI accelerators and battery efficiency breakthroughs. Cite primary sources and flag unverified claims.',
    estimatedTime: '30 sec',
  },
  {
    id: 'gameforge-neon-racer',
    title: 'Build a Playable 60 FPS Arcade Game',
    subtitle: 'Full HTML5 Canvas game with touch controls, particle physics, Web Audio synth, and fullscreen play.',
    engineLabel: 'ApexNova GameForge',
    area: 'gameforge',
    target: 'gameforge_studio',
    prompt:
      'Build a complete, high-craft neon cyberpunk hover-runner game with touch & keyboard controls, progressive speed waves, shield power-ups, combo multiplier, synthesized sound effects, and local high-score board.',
    estimatedTime: '45 sec',
  },
  {
    id: 'creator-cinematic-pack',
    title: 'Direct a Cinematic Concept & Storyboard',
    subtitle: 'Generate high-resolution visual concepts, lighting direction, and ready-to-render scene frames.',
    engineLabel: 'ApexNova Creator Lab',
    area: 'creator',
    target: 'creator_lab',
    prompt:
      'Ultra-detailed cinematic wide shot of an orbital solar greenhouse floating above Earth at twilight, warm golden glass reflections, crisp volumetric light, editorial photography style.',
    estimatedTime: '15 sec',
  },
  {
    id: 'command-launch-roadmap',
    title: 'Execute a Multi-Step Launch Plan',
    subtitle: 'Autonomous goal breakdown into prioritized tasks, milestones, verification checks, and deliverables.',
    engineLabel: 'ApexNova Command Center',
    area: 'command',
    target: 'command_center',
    prompt:
      'Create a 14-day mobile app launch roadmap covering QA testing, Google Play Store closed testing, user feedback loops, and post-launch stability monitoring.',
    estimatedTime: '25 sec',
  },
  {
    id: 'genius-math-proof',
    title: 'Solve & Verify Complex Quantitative Problems',
    subtitle: 'Explicit step-by-step derivation with sanity checks, edge-case testing, and alternative proofs.',
    engineLabel: 'ApexNova Genius',
    area: 'genius',
    target: 'genius_chat',
    prompt:
      'Walk through a clear, verified financial unit-economics model for an indie mobile SaaS app with freemium tiers, store fees, churn sensitivity, and break-even user count.',
    estimatedTime: '20 sec',
  },
  {
    id: 'factcheck-health-tech',
    title: 'Evidence-Checked Literature Synthesis',
    subtitle: 'Cross-check claims against peer-reviewed journals and official guidelines with zero guesswork.',
    engineLabel: 'ApexNova FactCheck',
    area: 'factcheck',
    target: 'factcheck_research',
    prompt:
      'Synthesize the strongest peer-reviewed evidence on sleep architecture, circadian lighting, and cognitive focus for software engineers. Separate strong consensus from early findings.',
    estimatedTime: '30 sec',
  },
  {
    id: 'gameforge-tactical-defense',
    title: 'Forge a Tactical Tower-Defense Strategy Game',
    subtitle: 'Multi-wave pathfinding, upgradeable turrets, economy loop, and smooth mobile touch placement.',
    engineLabel: 'ApexNova GameForge',
    area: 'gameforge',
    target: 'gameforge_studio',
    prompt:
      'Build a polished tactical sci-fi tower defense game with 3 distinct turret classes, upgrade paths, wave preview, pause/fast-forward controls, crisp canvas visuals, and mobile tap-to-place controls.',
    estimatedTime: '45 sec',
  },
  {
    id: 'creator-brand-identity',
    title: 'Create Product Hero & Brand Visuals',
    subtitle: 'Studio-grade product mockups and campaign artwork ready for social and store listings.',
    engineLabel: 'ApexNova Creator Lab',
    area: 'creator',
    target: 'creator_lab',
    prompt:
      'Minimalist luxury product photography of a matte titanium smart ring resting on dark volcanic slate with subtle cobalt rim lighting, razor sharp macro depth of field.',
    estimatedTime: '15 sec',
  },
  {
    id: 'command-study-sprint',
    title: 'Organize an Intensive 7-Day Mastery Sprint',
    subtitle: 'Structured daily milestones, active-recall checkpoints, and project deliverables in Command Center.',
    engineLabel: 'ApexNova Command Center',
    area: 'command',
    target: 'command_center',
    prompt:
      'Build a 7-day intensive mastery plan for learning TypeScript performance profiling and modern React architecture with daily hands-on coding milestones.',
    estimatedTime: '20 sec',
  },
];

const AREA_FILTERS: Array<{ id: 'all' | Exclude<ApexFeatureArea, 'discover'>; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'genius', label: 'Genius' },
  { id: 'factcheck', label: 'FactCheck' },
  { id: 'gameforge', label: 'GameForge' },
  { id: 'creator', label: 'Creator Lab' },
  { id: 'command', label: 'Command' },
];

function areaIcon(area: DiscoverItem['area']) {
  switch (area) {
    case 'genius':
      return Brain;
    case 'factcheck':
      return SearchCheck;
    case 'gameforge':
      return Gamepad2;
    case 'creator':
      return Wand2;
    case 'command':
      return Layers;
  }
}

function areaAccent(area: DiscoverItem['area']): string {
  switch (area) {
    case 'genius':
      return 'text-[#38BDF8] bg-[#2E7BFF]/14';
    case 'factcheck':
      return 'text-emerald-400 bg-emerald-500/14';
    case 'gameforge':
      return 'text-amber-400 bg-amber-500/14';
    case 'creator':
      return 'text-violet-400 bg-violet-500/14';
    case 'command':
      return 'text-cyan-400 bg-cyan-500/14';
  }
}

interface DiscoverHubModalProps {
  open: boolean;
  onClose: () => void;
  onLaunchDiscovery: (item: DiscoverItem) => void;
  onNotify?: (msg: string) => void;
}

export const DiscoverHubModal: React.FC<DiscoverHubModalProps> = ({
  open,
  onClose,
  onLaunchDiscovery,
  onNotify,
}) => {
  const [selectedArea, setSelectedArea] = useState<'all' | DiscoverItem['area']>('all');

  const analytics = useMemo(() => (open ? getLocalAnalyticsSnapshot() : null), [open]);

  // Deterministically rotate the Daily Spotlight based on local calendar day
  const dailySpotlight = useMemo(() => {
    const now = new Date();
    const daySeed = now.getFullYear() * 366 + now.getMonth() * 31 + now.getDate();
    return DISCOVER_CATALOG[daySeed % DISCOVER_CATALOG.length];
  }, []);

  const rankedItems = useMemo(() => {
    const affinityOrder = analytics
      ? getTopAffinityAreas(analytics)
      : (['genius', 'factcheck', 'gameforge', 'creator', 'command'] as ApexFeatureArea[]);
    const filtered =
      selectedArea === 'all'
        ? DISCOVER_CATALOG
        : DISCOVER_CATALOG.filter((item) => item.area === selectedArea);

    return [...filtered].sort((a, b) => {
      const rankA = affinityOrder.indexOf(a.area);
      const rankB = affinityOrder.indexOf(b.area);
      return rankA - rankB;
    });
  }, [analytics, selectedArea]);

  if (!open) return null;

  const handleLaunch = (item: DiscoverItem) => {
    triggerAndroidHaptic();
    recordFeatureUse(item.area, true);
    onLaunchDiscovery(item);
    onClose();
  };

  const handleShareItem = async (item: DiscoverItem) => {
    triggerAndroidHaptic();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const refParam = analytics?.referralCode ? `?ref=${encodeURIComponent(analytics.referralCode)}` : '';
    const outcome = await nativeShareText({
      title: `${item.title} — APEXNOVA AI`,
      text: `Try "${item.title}" with ${item.engineLabel} on APEXNOVA AI:`,
      url: `${origin}/${refParam}`,
    });
    if (outcome === 'copied') {
      onNotify?.('Discovery link copied to clipboard.');
    }
  };

  const SpotlightIcon = areaIcon(dailySpotlight.area);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Discover APEXNOVA AI"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-4xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1B2744] bg-white dark:bg-[#070B16] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-[#15203A] px-5 py-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E7BFF]/14 text-[#2E7BFF] shrink-0">
              <Compass className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold font-display truncate">
                Discover
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8395B5] truncate">
                Daily AI spotlights · On-device personalization · {analytics?.dailyStreak ?? 1}-day streak
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Discover Hub"
            className="min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131E38]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* Daily Spotlight Banner */}
          <section className="rounded-2xl border border-[#2E7BFF]/30 bg-gradient-to-br from-[#0F1D3D] via-[#0B152C] to-[#081022] p-4 sm:p-5 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7EB0FF]">
                  Today&apos;s Featured Workflow · {dailySpotlight.engineLabel} · {dailySpotlight.estimatedTime}
                </p>
                <h3 className="text-lg sm:text-xl font-bold font-display leading-snug">
                  {dailySpotlight.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#B8C7E0] leading-relaxed max-w-2xl">
                  {dailySpotlight.subtitle}
                </p>
              </div>
              <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2E7BFF]/20 text-[#7EB0FF]">
                <SpotlightIcon className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLaunch(dailySpotlight)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1D6BFF] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors"
              >
                <Sparkles className="h-4 w-4" />
                <span>Launch Today&apos;s Spotlight</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleShareItem(dailySpotlight)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-medium text-white/90 transition-colors"
              >
                <Share2 className="h-4 w-4" />
                <span>Share</span>
              </button>
            </div>
          </section>

          {/* Interactive Engine Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {AREA_FILTERS.map((filter) => {
              const active = selectedArea === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => {
                    triggerAndroidHaptic();
                    setSelectedArea(filter.id);
                  }}
                  className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#2E7BFF] text-white'
                      : 'border border-slate-200 dark:border-[#1B2744] bg-slate-50 dark:bg-[#0D1529] text-slate-600 dark:text-[#9BB0D3] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          {/* Personalized Discovery Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#8395B5]">
              <span className="font-semibold text-slate-700 dark:text-[#C9D7EE]">
                {selectedArea === 'all' ? 'Recommended For You' : `${AREA_FILTERS.find((f) => f.id === selectedArea)?.label} Blueprints`}
              </span>
              <span>{analytics?.enabled ? 'Sorted locally on device' : 'Default order'}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rankedItems.map((item) => {
                const Icon = areaIcon(item.area);
                return (
                  <article
                    key={item.id}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-[#1A2642] bg-slate-50/70 dark:bg-[#0B1224] p-4 transition-colors hover:border-[#2E7BFF]/45"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${areaAccent(item.area)}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#8395B5] truncate">
                            {item.engineLabel} · {item.estimatedTime}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleShareItem(item)}
                          aria-label={`Share ${item.title}`}
                          className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-[#2E7BFF] hover:bg-slate-200/60 dark:hover:bg-[#141F3A]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-[#F4F7FC] leading-snug">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-[#96A7C6] leading-relaxed">
                        {item.subtitle}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-[#16223D] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleLaunch(item)}
                        className="min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-[#142244] hover:bg-[#2E7BFF] dark:hover:bg-[#2E7BFF] text-white text-xs font-semibold transition-colors"
                      >
                        <span>Run in {item.engineLabel.replace('ApexNova ', '')}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
