import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ApexLogo } from './ApexLogo';
import { MarkdownRenderer } from './MarkdownRenderer';
import {
  fetchPublicSharedConversation,
  type SharedConversationPayload,
} from '../lib/shareService';

interface SharedConversationViewProps {
  shareId: string;
  isDark?: boolean;
  onContinueInApp: (payload?: SharedConversationPayload | null) => void;
}

export const SharedConversationView: React.FC<SharedConversationViewProps> = ({
  shareId,
  isDark = true,
  onContinueInApp,
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SharedConversationPayload | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublicSharedConversation(shareId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFD] dark:bg-[#060913] text-slate-900 dark:text-[#F4F7FC] flex flex-col">
      {/* Sticky Public Share Header */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-slate-200/80 dark:border-[#18223A] bg-white/90 dark:bg-[#060913]/90 backdrop-blur-xl flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onContinueInApp(null)}
          className="inline-flex items-center gap-2.5 text-left min-w-0"
        >
          <ApexLogo size={28} />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
              ApexNova AI
            </div>
            <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
              Shared Conversation
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-semibold text-slate-700 dark:text-[#CBD6EC] hover:bg-slate-100 dark:hover:bg-[#151F38] inline-flex items-center gap-1.5 transition-colors"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={() => onContinueInApp(data)}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open ApexNova AI</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-[#8E9FBE]">
            <Loader2 className="w-7 h-7 animate-spin text-[#2E7BFF]" />
            <p className="text-sm font-medium">Loading shared conversation...</p>
          </div>
        ) : !data ? (
          <div className="my-16 max-w-md mx-auto rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D1426] p-7 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-[#16203A] flex items-center justify-center text-slate-500 dark:text-[#8E9FBE]">
              <Link2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                Shared Conversation Not Found
              </h1>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-[#8E9FBE]">
                This link may have been revoked by its creator or the URL is incomplete.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onContinueInApp(null)}
              className="w-full min-h-[42px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>Start a New Chat in ApexNova AI</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Title Banner */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D1426] p-5 sm:p-6 space-y-2.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#68A2FF]">
                  <MessageSquare className="w-3 h-3" />
                  {data.messages.length} messages
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#141E36] capitalize">
                  Mode: {data.mode}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#141E36]">
                  Shared {new Date(data.createdAt).toLocaleDateString()}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white leading-tight">
                {data.title}
              </h1>
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Read-only public snapshot · Personal account data excluded</span>
              </div>
            </div>

            {/* Thread Messages */}
            <div className="space-y-5">
              {data.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'flex justify-end'
                      : 'rounded-2xl border border-slate-200/80 dark:border-[#1B2742] bg-white dark:bg-[#0C1324] p-5 sm:p-6 shadow-sm'
                  }
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#2E7BFF] text-white px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-sm">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-[#94A3C2]">
                        <ApexLogo size={18} />
                        <span>ApexNova AI</span>
                      </div>
                      <MarkdownRenderer content={msg.content} isDark={isDark} />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Footer CTA */}
            <div className="pt-4 pb-10 flex justify-center">
              <button
                type="button"
                onClick={() => onContinueInApp(data)}
                className="min-h-[46px] px-6 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-md transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Continue This Conversation in ApexNova AI</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
