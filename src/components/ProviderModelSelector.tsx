import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Cpu,
  Crown,
  Eye,
  KeyRound,
  Loader2,
  Lock,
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

type CatalogFilter = 'all' | 'fast' | 'coding' | 'reasoning' | 'vision' | 'free';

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
  { id: 'free', label: 'Free' },
];

function formatContext(ctx?: number): string | null {
  if (!ctx || ctx <= 0) return null;
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(ctx % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (ctx >= 1_000) return `${Math.round(ctx / 1_000)}K ctx`;
  return `${ctx} ctx`;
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
    if (selectedTab === 'openrouter') {
      if (liveOrModels.length > 0) return liveOrModels;
      const fallback = models.filter((m) => m.provider === 'openrouter');
      const q = searchQuery.trim().toLowerCase();
      return q
        ? fallback.filter(
            (m) =>
              m.id.toLowerCase().includes(q) ||
              m.label.toLowerCase().includes(q) ||
              m.description.toLowerCase().includes(q)
          )
        : fallback;
    }
    return models.filter((m) => m.provider === selectedTab && (!m.ownerOnly || isOwner));
  }, [selectedTab, liveOrModels, models, searchQuery, isOwner]);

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
          detail: 'Authenticated private Owner OpenRouter mode',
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
            className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Choose AI Provider and Model"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-3 border-b border-slate-200/80 dark:border-[#1A2542] shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold font-display text-slate-950 dark:text-white">
                  AI Provider &amp; Model
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-[#8E9FBE]">
                  Switch cleanly between OpenRouter, Gemini, and OpenAI — no silent switching.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
                aria-label="Close selector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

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

              {/* Search & Capability Filter for OpenRouter */}
              {selectedTab === 'openrouter' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search OpenRouter models (Claude, GPT, DeepSeek, Gemini, Llama)…"
                        className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0F172A] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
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
                    <span className="text-[10px] text-slate-400 dark:text-[#7387AD] whitespace-nowrap hidden sm:inline">
                      {orSource === 'live' ? `Live · ${orTotal} models` : 'Curated list'}
                    </span>
                  </div>
                </div>
              )}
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
                  No models matched your filter. Try clearing the search box.
                </div>
              ) : (
                tabModels.map((model) => {
                  const isSelected = activeProvider === selectedTab && activeModel === model.id;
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
                    <button
                      key={`${selectedTab}:${model.id}`}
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
                      className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/10 dark:bg-[#2E7BFF]/15'
                          : isOmni
                          ? 'border-amber-400/50 bg-gradient-to-r from-amber-500/5 via-white to-blue-500/5 dark:from-amber-500/10 dark:via-[#0D1528] dark:to-[#2E7BFF]/10 hover:border-amber-400'
                          : isTierLocked
                          ? 'border-slate-200/70 dark:border-[#1A2542]/80 bg-slate-50/70 dark:bg-[#0B1222] opacity-85 hover:border-amber-400/60'
                          : 'border-slate-200/80 dark:border-[#1A2542] bg-white dark:bg-[#0D1528] hover:border-slate-300 dark:hover:border-[#2C406B]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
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
                          <span className="font-mono truncate max-w-[200px]">{model.id}</span>
                          {ctxLabel && (
                            <span className="inline-flex items-center gap-0.5">
                              <Cpu className="w-3 h-3" />
                              {ctxLabel}
                            </span>
                          )}
                          {model.supportsVision && (
                            <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-300">
                              <Eye className="w-3 h-3" />
                              Vision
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
                      </div>
                      <div className="shrink-0 mt-0.5">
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
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
