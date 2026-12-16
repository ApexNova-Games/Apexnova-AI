import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { fetchLatestNews, type LiveNewsArticle } from '../lib/aiClient';

interface NewsFeedModalProps {
  open: boolean;
  onClose: () => void;
  onAnalyzeInChat: (prompt: string) => void;
  onDeepResearch?: (topic: string) => void;
}

const TOPICS = [
  { id: 'top', label: 'Top Stories' },
  { id: 'technology', label: 'Technology & AI' },
  { id: 'world', label: 'World' },
  { id: 'business', label: 'Business' },
  { id: 'science', label: 'Science' },
  { id: 'sports', label: 'Sports' },
];

export const NewsFeedModal: React.FC<NewsFeedModalProps> = ({
  open,
  onClose,
  onAnalyzeInChat,
  onDeepResearch,
}) => {
  const [topic, setTopic] = useState('top');
  const [query, setQuery] = useState('');
  const [articles, setArticles] = useState<LiveNewsArticle[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async (selectedTopic: string, searchQuery: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLatestNews({
        topic: selectedTopic,
        q: searchQuery.trim() || undefined,
      });
      if (!data.ok && (!data.articles || data.articles.length === 0)) {
        setError(data.error || 'Could not reach the live news RSS feed.');
        setArticles([]);
      } else {
        setArticles(data.articles || []);
        setFetchedAt(data.fetchedAt || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load latest news.');
      setArticles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadFeed(topic, query);
    }
  }, [open, topic]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Live News Briefing"
    >
      <div className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F20] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#16213B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#2E7BFF]/14 border border-[#2E7BFF]/30 flex items-center justify-center text-[#2E7BFF] shrink-0">
              <Newspaper className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white truncate">
                Latest News &amp; Live Briefing
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
                Real-time verified Google News RSS headlines
                {fetchedAt ? ` • Updated ${new Date(fetchedAt).toLocaleTimeString()}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadFeed(topic, query)}
              disabled={loading}
              className="h-8 px-3 rounded-xl border border-slate-200 dark:border-[#223254] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] hover:border-[#2E7BFF] inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close news briefing"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-[#16213B] space-y-2.5 shrink-0 bg-slate-50/60 dark:bg-[#0B1225]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadFeed(topic, query);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search breaking news, AI updates, markets, sports..."
                className="w-full h-9 pl-8.5 pr-3 rounded-xl border border-slate-200 dark:border-[#213154] bg-white dark:bg-[#0D162C] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-9 px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {TOPICS.map((t) => {
              const active = topic === t.id && !query.trim();
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setTopic(t.id);
                    void loadFeed(t.id, '');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#2E7BFF] text-white'
                      : 'bg-white dark:bg-[#101A34] border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9BB0D4] hover:border-[#2E7BFF]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Feed Content */}
        <div className="flex-1 overflow-y-auto apex-scroll p-4 sm:p-5 space-y-2.5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-[#8E9FBE]">
              <Loader2 className="w-7 h-7 animate-spin text-[#2E7BFF]" />
              <p className="text-xs font-medium">Fetching live verified RSS headlines...</p>
            </div>
          ) : error ? (
            <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
              <p className="text-xs font-medium text-rose-700 dark:text-rose-200">{error}</p>
              <button
                type="button"
                onClick={() => void loadFeed(topic, query)}
                className="px-4 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold"
              >
                Retry Live Feed
              </button>
            </div>
          ) : articles.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 dark:text-[#7E90B0]">
              No live headlines found for this filter. Try another topic or keyword.
            </div>
          ) : (
            articles.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D162C]/80 hover:border-[#2E7BFF]/45 transition-colors space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-slate-900 dark:text-white hover:text-[#2E7BFF] leading-snug inline-flex items-start gap-1.5"
                  >
                    <span>{item.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 opacity-60" />
                  </a>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#7E90B0]">
                    <span className="font-semibold text-[#1D64E8] dark:text-[#86B6FF]">
                      {item.source || 'News Publisher'}
                    </span>
                    {item.publishedAt && (
                      <span>• {new Date(item.publishedAt).toLocaleString()}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onDeepResearch && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onDeepResearch(item.title);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#233457] bg-white dark:bg-[#131F3D] text-[11px] font-semibold text-slate-700 dark:text-[#CBD5E1] hover:border-[#2E7BFF] inline-flex items-center gap-1"
                      >
                        <Globe className="w-3 h-3 text-sky-500" />
                        <span>Deep Research</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onAnalyzeInChat(
                          `Summarize and fact-check this breaking headline with context, key implications, and verified sources:\n"${item.title}" (${item.source}) — ${item.url}`
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#2E7BFF]/15 hover:bg-[#2E7BFF]/25 text-[#1D64E8] dark:text-[#86B6FF] text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Analyze in Chat</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
