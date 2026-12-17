import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Columns2,
  Cpu,
  Crown,
  Eye,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { APEX_EASE } from './MotionPrimitives';
import type { AIProviderId, ModelDefinition, ProviderStatus } from '../types/apex';
import type { GuestQuotaInfo } from '../lib/aiClient';
import { fetchOpenRouterCatalog } from '../lib/byokOpenRouterClient';

type SubscriptionTierId = 'free' | 'starter' | 'plus' | 'pro' | 'ultra' | 'sovereign' | 'founder';

const TIER_RANK: Record<SubscriptionTierId, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  pro: 3,
  ultra: 4,
  sovereign: 5,
  founder: 6,
};

const TIER_BADGE_LABEL: Record<string, string> = {
  starter: 'Starter',
  plus: 'Plus',
  pro: 'Pro',
  ultra: 'Ultra',
  sovereign: 'Max',
};

interface ProviderModelSelectorProps {
  open: boolean;
  onClose: () => void;
  activeProvider: AIProviderId;
  activeModel: string;
  providers: ProviderStatus[];
  models: ModelDefinition[];
  isOwner: boolean;
  currentTier?: SubscriptionTierId;
  hasOpenRouterByok: boolean;
  hasGeminiByok: boolean;
  hasOpenAIByok: boolean;
  maskedOpenRouterKey?: string;
  maskedGeminiKey?: string;
  maskedOpenAIKey?: string;
  guestQuota: GuestQuotaInfo | null;
  onSelectProviderAndModel: (provider: AIProviderId, modelId: string) => void;
  onOpenByokModal: (provider: AIProviderId) => void;
  onOpenShop?: () => void;
}

type CatalogFilter =
  | 'all'
  | 'fast'
  | 'coding'
  | 'reasoning'
  | 'vision'
  | 'web_search'
  | 'pinnacle'
  | 'free';

const PROVIDER_TABS: Array<{ id: AIProviderId; label: string; subtitle: string }> = [
  { id: 'openrouter', label: 'OpenRouter', subtitle: 'Primary · 474+ Models' },
  { id: 'apexnova', label: 'Gemini', subtitle: 'Google Multimodal' },
  { id: 'openai', label: 'OpenAI', subtitle: 'GPT & Reasoning' },
];

const FILTER_CHIPS: Array<{ id: CatalogFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'fast', label: 'Fast' },
  { id: 'coding', label: 'Coding' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'vision', label: 'Vision' },
  { id: 'web_search', label: 'Web Search' },
  { id: 'pinnacle', label: 'Pinnacle' },
  { id: 'free', label: 'Free' },
];

function formatContext(ctx?: number): string | null {
  if (!ctx || ctx <= 0) return null;
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(ctx % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (ctx >= 1_000) return `${Math.round(ctx / 1_000)}K ctx`;
  return `${ctx} ctx`;
}

function formatPricePerMillion(val?: number | null, isFree?: boolean, isOmni?: boolean): string {
  if (isOmni) return 'Auto-Routed';
  if (isFree) return '$0.00 / 1M';
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'Standard';
  if (val === 0) return '$0.00 / 1M';
  return `$${val < 0.01 ? val.toFixed(4) : val.toFixed(2)} / 1M`;
}

function matchesCapabilityFilter(m: ModelDefinition, filter: CatalogFilter): boolean {
  if (filter === 'all') return true;
  const hay = `${m.id} ${m.label} ${m.description} ${(m.capabilities || []).join(' ')}`.toLowerCase();
  if (filter === 'vision') return Boolean(m.supportsVision) || /vision|multimodal|gpt-4o|gemini/i.test(hay);
  if (filter === 'reasoning') return Boolean(m.supportsReasoning) || /reason|r1|o3|o1|thinking|opus|max/i.test(hay);
  if (filter === 'web_search') return Boolean(m.supportsWebSearch) || /search|online|sonar|research|max/i.test(hay);
  if (filter === 'pinnacle') {
    return (
      m.category === 'pinnacle' ||
      m.minTier === 'sovereign' ||
      m.minTier === 'ultra' ||
      m.id === 'apexnova/max' ||
      m.id === 'apexnova/max-2'
    );
  }
  if (filter === 'free') return Boolean(m.isFreeTier || m.tier === 'free');
  if (filter === 'coding') {
    return (
      m.id === 'apexnova/max' ||
      m.id === 'apexnova/max-2' ||
      /code|coder|sonnet|gpt-4o|gpt-5|deepseek|qwen|claude|architect|studio/i.test(hay)
    );
  }
  if (filter === 'fast') {
    return (
      m.id === 'apexnova/max' ||
      m.id === 'apexnova/max-2' ||
      m.id === 'openrouter/auto' ||
      /flash|mini|haiku|instant|fast|turbo|quick/i.test(hay)
    );
  }
  return true;
}

export const ProviderModelSelector: React.FC<ProviderModelSelectorProps> = ({
  open,
  onClose,
  activeProvider,
  activeModel,
  providers,
  models,
  isOwner,
  currentTier = 'free',
  hasOpenRouterByok,
  hasGeminiByok,
  hasOpenAIByok,
  maskedOpenRouterKey,
  maskedGeminiKey,
  maskedOpenAIKey,
  guestQuota,
  onSelectProviderAndModel,
  onOpenByokModal,
  onOpenShop,
}) => {
  const [selectedTab, setSelectedTab] = useState<AIProviderId>(activeProvider);
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [liveOrModels, setLiveOrModels] = useState<ModelDefinition[]>([]);
  const [orSource, setOrSource] = useState<'live' | 'fallback'>('fallback');
  const [orTotal, setOrTotal] = useState(0);
  const [loadingOr, setLoadingOr] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [comparedModels, setComparedModels] = useState<ModelDefinition[]>([]);

  useEffect(() => {
    if (open) {
      setSelectedTab(activeProvider);
    }
  }, [open, activeProvider]);

  useEffect(() => {
    if (!open || selectedTab !== 'openrouter') return;
    let cancelled = false;
    setLoadingOr(true);
    fetchOpenRouterCatalog({
      q: searchQuery.trim() || undefined,
      capability: catalogFilter,
    })
      .then((res) => {
        if (cancelled) return;
        setLiveOrModels(res.models);
        setOrSource(res.source);
        setOrTotal(res.totalAvailable);
      })
      .catch(() => {
        if (!cancelled) setLiveOrModels([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingOr(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedTab, searchQuery, catalogFilter]);

  const handleRefreshOpenRouter = () => {
    setLoadingOr(true);
    fetchOpenRouterCatalog({
      q: searchQuery.trim() || undefined,
      capability: catalogFilter,
      refresh: true,
    })
      .then((res) => {
        setLiveOrModels(res.models);
        setOrSource(res.source);
        setOrTotal(res.totalAvailable);
      })
      .catch(() => undefined)
      .finally(() => setLoadingOr(false));
  };

  const tabModels = useMemo(() => {
    const dedup = (list: ModelDefinition[]) => {
      const seen = new Set<string>();
      const out: ModelDefinition[] = [];
      for (const m of list) {
        if (m.ownerOnly && !isOwner) continue;
        const key = `${m.provider}:${m.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(m);
      }
      return out;
    };

    if (selectedTab === 'openrouter') {
      const sourceList =
        liveOrModels.length > 0
          ? liveOrModels
          : models.filter((m) => m.provider === 'openrouter');
      const q = searchQuery.trim().toLowerCase();
      return dedup(
        sourceList.filter((m) => {
          if (!matchesCapabilityFilter(m, catalogFilter)) return false;
          if (!q) return true;
          return (
            m.id.toLowerCase().includes(q) ||
            m.label.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q)
          );
        })
      );
    }
    const q = searchQuery.trim().toLowerCase();
    return dedup(
      models.filter((m) => {
        if (m.provider !== selectedTab) return false;
        if (!matchesCapabilityFilter(m, catalogFilter)) return false;
        if (!q) return true;
        return (
          m.id.toLowerCase().includes(q) ||
          m.label.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
        );
      })
    );
  }, [selectedTab, liveOrModels, models, searchQuery, catalogFilter, isOwner]);

  const toggleComparePin = (model: ModelDefinition) => {
    setComparedModels((prev) => {
      const exists = prev.some((x) => x.provider === model.provider && x.id === model.id);
      if (exists) {
        return prev.filter((x) => !(x.provider === model.provider && x.id === model.id));
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), model];
      }
      return [...prev, model];
    });
  };

  const selectedProviderMeta = providers.find((p) => p.id === selectedTab);

  const credentialStatus = useMemo(() => {
    if (selectedTab === 'openrouter') {
      if (hasOpenRouterByok) {
        return {
          mode: 'BYOK',
          tone: 'emerald' as const,
          detail: maskedOpenRouterKey
            ? `Personal OpenRouter key (${maskedOpenRouterKey})`
            : 'Personal OpenRouter key active',
        };
      }
      if (isOwner && (selectedProviderMeta?.ownerModeAvailable || guestQuota?.ownerOpenRouterConfigured)) {
        return {
          mode: 'Owner Private',
          tone: 'blue' as const,
          detail: 'Authenticated private Owner OpenRouter mode (2-key auto-failover)',
        };
      }
      const q = guestQuota?.providerQuotas?.openrouter;
      const configured =
        guestQuota?.openrouterGuestConfigured ?? selectedProviderMeta?.guestConfigured ?? true;
      return {
        mode: 'Guest Mode',
        tone: configured ? ('slate' as const) : ('amber' as const),
        detail: !configured
          ? 'Guest key unavailable — connect your OpenRouter BYOK key'
          : q
            ? `${q.remaining} of ${q.limit} daily OpenRouter guest questions left`
            : 'Built-in OpenRouter Guest Mode active',
      };
    }

    if (selectedTab === 'openai') {
      if (hasOpenAIByok) {
        return {
          mode: 'BYOK',
          tone: 'emerald' as const,
          detail: maskedOpenAIKey
            ? `Personal OpenAI key (${maskedOpenAIKey})`
            : 'Personal OpenAI key active',
        };
      }
      if (isOwner) {
        return {
          mode: 'Owner Mode',
          tone: 'blue' as const,
          detail: 'Private server OpenAI key active',
        };
      }
      const q = guestQuota?.providerQuotas?.openai;
      const configured =
        guestQuota?.openaiGuestConfigured ?? selectedProviderMeta?.guestConfigured ?? false;
      return {
        mode: 'Guest Mode',
        tone: configured ? ('slate' as const) : ('amber' as const),
        detail: !configured
          ? 'Connect your OpenAI key (BYOK) to use GPT models'
          : q
            ? `${q.remaining} of ${q.limit} daily OpenAI guest questions left`
            : 'OpenAI Guest Mode active',
      };
    }

    if (hasGeminiByok) {
      return {
        mode: 'BYOK',
        tone: 'emerald' as const,
        detail: maskedGeminiKey
          ? `Personal Gemini key (${maskedGeminiKey})`
          : 'Personal Gemini key active',
      };
    }
    if (isOwner) {
      return {
        mode: 'Owner Mode',
        tone: 'blue' as const,
        detail: 'Owner Gemini engine active',
      };
    }
    const q = guestQuota?.providerQuotas?.gemini;
    const configured =
      guestQuota?.geminiGuestConfigured ?? selectedProviderMeta?.guestConfigured ?? true;
    return {
      mode: 'Guest Mode',
      tone: configured ? ('slate' as const) : ('amber' as const),
      detail: !configured
        ? 'Connect your Gemini key (BYOK) to use Gemini models'
        : q
          ? `${q.remaining} of ${q.limit} daily Gemini guest questions left`
          : 'Gemini Guest Mode active',
    };
  }, [
    selectedTab,
    hasOpenRouterByok,
    hasGeminiByok,
    hasOpenAIByok,
    maskedOpenRouterKey,
    maskedGeminiKey,
    maskedOpenAIKey,
    isOwner,
    selectedProviderMeta,
    guestQuota,
  ]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: APEX_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[92dvh] sm:max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Model Hub — Choose AI Provider and Model"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 pt-4 pb-3 border-b border-slate-200/80 dark:border-[#1A2542] shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold font-display text-slate-950 dark:text-white">
                  Model Hub &amp; Side-by-Side Comparison
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                  Switch cleanly between OpenRouter, Gemini, and OpenAI — zero silent switching.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCompareMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                    compareMode
                      ? 'bg-[#2E7BFF] text-white border-[#2E7BFF]'
                      : 'bg-slate-100 dark:bg-[#121D36] border-slate-200 dark:border-[#24365E] text-slate-700 dark:text-[#CBD8F0] hover:border-[#2E7BFF]'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Compare{comparedModels.length > 0 ? ` (${comparedModels.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
                  aria-label="Close selector"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Side-by-Side Comparison View */}
            {compareMode ? (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Side-by-Side Model Comparison ({comparedModels.length}/4 pinned)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                      Compare token speed class, pricing per 1M tokens, context window, and native capabilities.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {comparedModels.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setComparedModels([])}
                        className="text-xs font-semibold text-slate-500 hover:text-red-500 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#1E2B4A]"
                      >
                        Clear all
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCompareMode(false)}
                      className="text-xs font-semibold text-[#2E7BFF] px-3 py-1 rounded-lg bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20"
                    >
                      + Pin models
                    </button>
                  </div>
                </div>

                {comparedModels.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#24365E] p-8 text-center space-y-2">
                    <Columns2 className="w-7 h-7 text-[#2E7BFF] mx-auto" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      No models pinned for comparison yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-md mx-auto">
                      Click <span className="font-semibold">Pin</span> on any 2 to 4 models in the list to compare speed, pricing, context length, and capabilities side-by-side.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCompareMode(false)}
                      className="mt-2 px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
                    >
                      Browse Models to Pin
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#1E2B4A]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-[#1E2B4A]">
                          <th className="p-3 font-semibold text-slate-500 dark:text-[#8E9FBE] w-36">Spec</th>
                          {comparedModels.map((m) => (
                            <th key={`cmp-h:${m.provider}:${m.id}`} className="p-3 min-w-[170px] align-top">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-white truncate">{m.label}</div>
                                  <div className="text-[10px] font-mono text-slate-400 truncate">{m.id}</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleComparePin(m)}
                                  className="text-slate-400 hover:text-red-500 p-0.5"
                                  aria-label={`Remove ${m.label}`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-[#1A2542]">
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Provider</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-p:${m.provider}:${m.id}`} className="p-3 uppercase font-semibold text-[11px]">
                              {m.provider === 'apexnova' ? 'Gemini' : m.provider}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Speed / Class</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-s:${m.provider}:${m.id}`} className="p-3">
                              <span className="px-2 py-0.5 rounded bg-[#2E7BFF]/15 text-[#2E7BFF] font-bold text-[10px]">
                                {m.speedLabel || (m.supportsReasoning ? 'Reasoning' : 'Standard')}
                              </span>
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Context Window</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-c:${m.provider}:${m.id}`} className="p-3 font-semibold text-slate-900 dark:text-white">
                              {formatContext(m.contextLength) || '128K ctx'}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Input Price</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-pi:${m.provider}:${m.id}`} className="p-3">
                              {formatPricePerMillion(
                                m.promptPricePerMillion,
                                Boolean(m.isFreeTier || m.tier === 'free'),
                                m.id === 'apexnova/max' || m.id === 'apexnova/max-2'
                              )}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Output Price</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-po:${m.provider}:${m.id}`} className="p-3">
                              {formatPricePerMillion(
                                m.completionPricePerMillion,
                                Boolean(m.isFreeTier || m.tier === 'free'),
                                m.id === 'apexnova/max' || m.id === 'apexnova/max-2'
                              )}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Vision &amp; Media</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-v:${m.provider}:${m.id}`} className="p-3">
                              {m.supportsVision ? 'Vision ✓' : 'Text'}
                              {m.supportsImageGen ? ' · Image Gen ✓' : ''}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Web Search / Tools</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-w:${m.provider}:${m.id}`} className="p-3">
                              {m.supportsWebSearch ? 'Web ✓' : '—'} · {m.supportsTools ? 'Tools ✓' : 'No tools'}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Reasoning</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-r:${m.provider}:${m.id}`} className="p-3">
                              {m.supportsReasoning ? 'Deep Reasoning ✓' : 'Standard'}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-slate-600 dark:text-[#9BB0D4]">Action</td>
                          {comparedModels.map((m) => (
                            <td key={`cmp-a:${m.provider}:${m.id}`} className="p-3">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectProviderAndModel(m.provider, m.id);
                                  onClose();
                                }}
                                className="w-full py-1.5 px-2.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white font-semibold text-[11px] transition-colors"
                              >
                                Use Model
                              </button>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Provider Segmented Switcher */}
                <div className="px-4 sm:px-5 pt-3.5 pb-2 shrink-0 space-y-3">
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0F172A] border border-slate-200/80 dark:border-[#1B2846]">
                    {PROVIDER_TABS.map((tab) => {
                      const isActive = selectedTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSelectedTab(tab.id)}
                          className={`px-2.5 py-2 rounded-lg text-left transition-all ${
                            isActive
                              ? 'bg-white dark:bg-[#162340] text-slate-950 dark:text-white shadow-xs border border-slate-200/80 dark:border-[#2A3F6E]'
                              : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white border border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs sm:text-sm font-semibold truncate">{tab.label}</span>
                            {tab.id === 'openrouter' && (
                              <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#2E7BFF]/15 text-[#2E7BFF]">
                                Primary
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-[#7E92B8] truncate mt-0.5">
                            {tab.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Provider Credential Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/90 dark:bg-[#0F172A] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {credentialStatus.tone === 'blue' ? (
                        <Shield className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                      ) : credentialStatus.tone === 'emerald' ? (
                        <KeyRound className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-slate-500 dark:text-[#8E9FBE] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {credentialStatus.mode}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#92A4C4] truncate">
                          {credentialStatus.detail}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenByokModal(selectedTab)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2A3D66] bg-white dark:bg-[#14203B] hover:border-[#2E7BFF] text-xs font-semibold text-slate-800 dark:text-[#EAF1FF] inline-flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#2E7BFF]" />
                      <span>
                        {(selectedTab === 'openrouter' && hasOpenRouterByok) ||
                        (selectedTab === 'apexnova' && hasGeminiByok) ||
                        (selectedTab === 'openai' && hasOpenAIByok)
                          ? 'Manage BYOK'
                          : 'Connect BYOK'}
                      </span>
                    </button>
                  </div>

                  {/* Universal Search & Capability Quick-Filter Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search models by name, capability, or ID…"
                          className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                        />
                      </div>
                      {selectedTab === 'openrouter' && (
                        <button
                          type="button"
                          onClick={handleRefreshOpenRouter}
                          disabled={loadingOr}
                          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] hover:border-[#2E7BFF] text-slate-600 dark:text-[#9BB0D4] transition-colors"
                          title="Refresh live OpenRouter model catalogue"
                          aria-label="Refresh OpenRouter models"
                        >
                          <RefreshCw className={`w-4 h-4 ${loadingOr ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {FILTER_CHIPS.map((chip) => {
                          const active = catalogFilter === chip.id;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => setCatalogFilter(chip.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                active
                                  ? 'bg-[#2E7BFF] text-white'
                                  : 'bg-slate-100 dark:bg-[#121D36] text-slate-600 dark:text-[#9BB0D4] hover:text-slate-950 dark:hover:text-white'
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        })}
                      </div>
                      {selectedTab === 'openrouter' && (
                        <span className="text-[10px] text-slate-400 dark:text-[#7387AD] whitespace-nowrap hidden sm:inline">
                          {orSource === 'live' ? `Live · ${orTotal} models` : 'Curated list'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Model List */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5 pt-1 space-y-1.5">
                  {selectedTab === 'openrouter' && loadingOr && tabModels.length === 0 ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
                      <span>Loading live OpenRouter catalogue…</span>
                    </div>
                  ) : tabModels.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
                      No models matched your filter. Try clearing the search box or switching chips.
                    </div>
                  ) : (
                    tabModels.map((model) => {
                      const isSelected = activeProvider === selectedTab && activeModel === model.id;
                      const isPinnedForCompare = comparedModels.some(
                        (x) => x.provider === model.provider && x.id === model.id
                      );
                      const ctxLabel = formatContext(model.contextLength);
                      const requiredTier = (model.minTier || 'free') as SubscriptionTierId;
                      const userRank = isOwner ? TIER_RANK.founder : TIER_RANK[currentTier] ?? 0;
                      const requiredRank = TIER_RANK[requiredTier] ?? 0;
                      const hasActiveByok =
                        (selectedTab === 'openrouter' && hasOpenRouterByok) ||
                        (selectedTab === 'apexnova' && hasGeminiByok) ||
                        (selectedTab === 'openai' && hasOpenAIByok);
                      const isFounderLocked = Boolean(model.ownerOnly && !isOwner);
                      const isTierLocked =
                        isFounderLocked ||
                        (!isOwner &&
                          !hasActiveByok &&
                          requiredRank > userRank &&
                          !model.isFreeTier);
                      const isOmni = model.id === 'apexnova/max' || model.id === 'apexnova/max-2';
                      const tierLabel = TIER_BADGE_LABEL[requiredTier];
                      return (
                        <div
                          key={`${selectedTab}:${model.id}`}
                          className={`w-full rounded-xl border transition-all flex items-start justify-between gap-2 p-3 ${
                            isSelected
                              ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 dark:bg-[#2E7BFF]/15'
                              : isOmni
                              ? 'border-amber-400/50 bg-gradient-to-r from-amber-500/5 via-white to-blue-500/5 dark:from-amber-500/10 dark:via-[#0D1528] dark:to-[#2E7BFF]/10 hover:border-amber-400'
                              : isTierLocked
                              ? 'border-slate-200/70 dark:border-[#1A2542]/80 bg-slate-50/70 dark:bg-[#0B1222] opacity-85 hover:border-amber-400/60'
                              : 'border-slate-200/80 dark:border-[#1A2542] bg-white dark:bg-[#0D1528] hover:border-slate-300 dark:hover:border-[#2C406B]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isFounderLocked) return;
                              if (isTierLocked && onOpenShop) {
                                onClose();
                                onOpenShop();
                                return;
                              }
                              onSelectProviderAndModel(selectedTab, model.id);
                              onClose();
                            }}
                            className="flex-1 min-w-0 text-left space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isOmni && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                              <span className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white truncate">
                                {model.label}
                              </span>
                              {model.ownerOnly && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300">
                                  Founder OP
                                </span>
                              )}
                              {!model.ownerOnly && model.id === 'apexnova/max' && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-600 dark:text-violet-300">
                                  All 474 Auto-Switch
                                </span>
                              )}
                              {model.isFreeTier && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                                  Free
                                </span>
                              )}
                              {!model.ownerOnly && tierLabel && !model.isFreeTier && (
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                    isTierLocked
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                      : 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                                  }`}
                                >
                                  {isTierLocked ? `Unlock · ${tierLabel}` : tierLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-[#96A9CA] line-clamp-2 leading-relaxed">
                              {model.description || model.speedLabel || ''}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] text-slate-500 dark:text-[#7E92B8]">
                              <span className="font-mono truncate max-w-[190px]">{model.id}</span>
                              {ctxLabel && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Cpu className="w-3 h-3" />
                                  {ctxLabel}
                                </span>
                              )}
                              {typeof model.promptPricePerMillion === 'number' && !model.isFreeTier && (
                                <span className="text-slate-600 dark:text-[#9BB0D4] font-medium">
                                  ${model.promptPricePerMillion.toFixed(2)}/1M
                                </span>
                              )}
                              {model.supportsVision && (
                                <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-300">
                                  <Eye className="w-3 h-3" />
                                  Vision
                                </span>
                              )}
                              {model.supportsWebSearch && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-300">
                                  <Globe className="w-3 h-3" />
                                  Web
                                </span>
                              )}
                              {model.supportsTools && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Wrench className="w-3 h-3" />
                                  Tools
                                </span>
                              )}
                              {model.supportsReasoning && (
                                <span className="inline-flex items-center gap-0.5 text-violet-600 dark:text-violet-300">
                                  <Zap className="w-3 h-3" />
                                  Reasoning
                                </span>
                              )}
                            </div>
                          </button>
                          <div className="shrink-0 flex flex-col items-end gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleComparePin(model)}
                                title={isPinnedForCompare ? 'Remove from comparison' : 'Pin to compare side-by-side'}
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                                  isPinnedForCompare
                                    ? 'bg-[#2E7BFF] text-white border-[#2E7BFF]'
                                    : 'border-slate-200 dark:border-[#243459] text-slate-500 dark:text-[#8E9FBE] hover:border-[#2E7BFF] hover:text-[#2E7BFF]'
                                }`}
                              >
                                {isPinnedForCompare ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{isPinnedForCompare ? 'Pinned' : 'Pin'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isFounderLocked) return;
                                  if (isTierLocked && onOpenShop) {
                                    onClose();
                                    onOpenShop();
                                    return;
                                  }
                                  onSelectProviderAndModel(selectedTab, model.id);
                                  onClose();
                                }}
                                aria-label={`Select ${model.label}`}
                              >
                                {isSelected ? (
                                  <span className="w-6 h-6 rounded-full bg-[#2E7BFF] text-white inline-flex items-center justify-center">
                                    <Check className="w-3.5 h-3.5" />
                                  </span>
                                ) : isTierLocked ? (
                                  <span
                                    className="w-6 h-6 rounded-full bg-amber-500/15 text-amber-500 inline-flex items-center justify-center"
                                    title="Upgrade in Shop or connect BYOK to unlock"
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                  </span>
                                ) : (
                                  <span className="w-6 h-6 rounded-full border border-slate-300 dark:border-[#243459] inline-flex items-center justify-center" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

