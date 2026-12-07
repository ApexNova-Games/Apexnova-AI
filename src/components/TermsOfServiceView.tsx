import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { BRAND_CONFIG, type WebsiteRoute } from '../config/brand';
import {
  LEGAL_AGE_RATING,
  LEGAL_ANDROID_PACKAGE,
  LEGAL_EFFECTIVE_DATE,
  TERMS_KEY_COMMITMENTS,
  TERMS_OF_SERVICE_ARTICLES,
} from '../lib/legalDocuments';
import { TERMS_VERSION } from '../types/apex';
import { ApexLogo } from './ApexLogo';

export interface TermsOfServiceViewProps {
  onNavigate: (nextRoute: WebsiteRoute) => void;
  onLaunchApp: () => void;
  onOpenPrivacy?: () => void;
}

export const TermsOfServiceView: React.FC<TermsOfServiceViewProps> = ({
  onNavigate,
  onLaunchApp,
  onOpenPrivacy,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(TERMS_OF_SERVICE_ARTICLES[0].id);
  const [copiedLink, setCopiedLink] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return TERMS_OF_SERVICE_ARTICLES;
    return TERMS_OF_SERVICE_ARTICLES.filter((article) => {
      const hay = [
        article.number,
        article.title,
        article.summary,
        ...article.paragraphs,
        ...(article.bullets || []),
        ...(article.clauses || []).flatMap((c) => [c.label, c.detail]),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [searchQuery]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
      }
      for (let i = TERMS_OF_SERVICE_ARTICLES.length - 1; i >= 0; i--) {
        const el = document.getElementById(`tos-${TERMS_OF_SERVICE_ARTICLES[i].id}`);
        if (el && el.getBoundingClientRect().top <= 160) {
          setActiveId(TERMS_OF_SERVICE_ARTICLES[i].id);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const jumpToArticle = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(`tos-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyTermsUrl = async () => {
    try {
      const url = `${window.location.origin}/terms`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#060B18] text-slate-900 dark:text-[#E7EEFC] transition-colors">
      {/* Subtle Top Reading Progress Hairline */}
      <div className="sticky top-[61px] z-30 h-[2px] w-full bg-slate-200/70 dark:bg-[#141E36]">
        <div
          className="h-full bg-gradient-to-r from-[#2E7BFF] via-[#8B5CF6] to-[#EC4899] transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Editorial Document Masthead */}
      <div className="border-b border-slate-200 dark:border-[#16203A] bg-white/80 dark:bg-[#080F22]/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-[#9AA9C6] hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Official Website</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTermsUrl}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] hover:border-purple-500/60 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] hover:border-purple-500/60 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
              <button
                type="button"
                onClick={onLaunchApp}
                className="min-h-[38px] px-4 rounded-lg bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#DB2777] hover:brightness-110 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <span>Open AI Workspace</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#8E9FBE]">
              <ApexLogo size={20} />
              <span className="font-medium text-slate-700 dark:text-[#C5D2E8]">{BRAND_CONFIG.productName}</span>
              <span aria-hidden="true">·</span>
              <span>Master Legal Agreement</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Version {TERMS_VERSION}</span>
              <span aria-hidden="true">·</span>
              <span>Effective {LEGAL_EFFECTIVE_DATE}</span>
              <span aria-hidden="true">·</span>
              <span>Age Rating {LEGAL_AGE_RATING}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12] [text-wrap:balance]">
              ApexNova AI Terms of Service
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-[#9AA9C6] leading-relaxed max-w-2xl">
              Complete, source-verified rules governing the ApexNova AI workspace, Offline Edge AI, Guest Mode, BYOK API keys, ApexNova Studio and its 8-strike safety shield, Multiplayer Servers and WebRTC calls, phone push alerts, Google Maps in chat, Google Play Billing &amp; AdMob on Android, and verified UPI and Web3 payments.
            </p>
          </div>

          {/* Search Within Terms */}
          <div className="mt-8 max-w-xl">
            <label htmlFor="tos-search" className="sr-only">
              Search Terms of Service
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tos-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clauses (e.g. 13+, BYOK, Play Billing, AdMob, 8 strikes, Google Maps, UPI, delete)..."
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-[#FAF9F6] dark:bg-[#060B18] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/40 focus:border-purple-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {searchQuery.trim() && (
              <p className="mt-2 text-xs text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                Showing {filteredArticles.length} of {TERMS_OF_SERVICE_ARTICLES.length} articles matching &ldquo;{searchQuery.trim()}&rdquo;
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Key Commitments Summary Strip (Hairline Definition Grid) */}
      {!searchQuery.trim() && (
        <section className="border-b border-slate-200 dark:border-[#16203A] bg-[#F4F2EC]/60 dark:bg-[#070D1D]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Key Commitments at a Glance
              </h2>
              <span className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                Plain-language summary — full {TERMS_OF_SERVICE_ARTICLES.length} binding articles follow below
              </span>
            </div>
            <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-slate-200 dark:border-[#182340]">
              {TERMS_KEY_COMMITMENTS.map((item) => (
                <div
                  key={item.topic}
                  className="p-5 border-r border-b border-slate-200 dark:border-[#182340] bg-white/70 dark:bg-[#091024]/70"
                >
                  <dt className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                    {item.topic}
                  </dt>
                  <dd className="mt-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                    {item.policy}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {/* Main Two-Column Asymmetric Reading Layout (70% Editorial Body / 30% Sticky Index) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Primary Reading Column */}
          <article className="lg:col-span-8 space-y-12 max-w-[68ch]">
            {filteredArticles.length === 0 ? (
              <div className="py-12 border-t border-b border-slate-200 dark:border-[#182340] text-center space-y-3">
                <p className="text-base font-medium text-slate-900 dark:text-white">
                  No clauses matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <p className="text-sm text-slate-500 dark:text-[#8E9FBE]">
                  Try searching for Studio, BYOK, Play Billing, AdMob, Maps, UPI, crypto, deletion, or ownership.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[38px] px-4 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold text-slate-800 dark:text-white hover:border-purple-500 transition-colors"
                >
                  Show All {TERMS_OF_SERVICE_ARTICLES.length} Articles
                </button>
              </div>
            ) : (
              filteredArticles.map((article) => (
                <section
                  key={article.id}
                  id={`tos-${article.id}`}
                  className="scroll-mt-28 pb-10 border-b border-slate-200/90 dark:border-[#16203A] last:border-b-0"
                >
                  <div className="text-xs font-medium text-purple-700 dark:text-purple-400 tabular-nums mb-1.5">
                    Article {article.number}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight [text-wrap:balance]">
                    {article.number}. {article.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-500 dark:text-[#8E9FBE] italic">
                    {article.summary}
                  </p>

                  <div className="mt-5 space-y-4 text-[15px] sm:text-base text-slate-700 dark:text-[#C5D2E8] leading-[1.75]">
                    {article.paragraphs.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                  </div>

                  {article.bullets && article.bullets.length > 0 && (
                    <ul className="mt-4 list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-slate-700 dark:text-[#C5D2E8] leading-[1.7]">
                      {article.bullets.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  )}

                  {article.clauses && article.clauses.length > 0 && (
                    <dl className="mt-6 space-y-4 pt-5 border-t border-slate-200/70 dark:border-[#16203A]">
                      {article.clauses.map((clause) => (
                        <div key={clause.label} className="space-y-1">
                          <dt className="text-sm font-semibold text-slate-950 dark:text-white">
                            {clause.label}
                          </dt>
                          <dd className="text-sm text-slate-600 dark:text-[#9AA9C6] leading-[1.7]">
                            {clause.detail}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {article.externalLinks && article.externalLinks.length > 0 && (
                    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                      {article.externalLinks.map((link) => (
                        <a
                          key={link.href}
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </section>
              ))
            )}

            {/* Document Footer Sign-Off */}
            <div className="pt-4 space-y-4 text-sm text-slate-600 dark:text-[#9AA9C6]">
              <p className="font-medium text-slate-900 dark:text-white">
                {BRAND_CONFIG.copyright}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => (onOpenPrivacy ? onOpenPrivacy() : onNavigate('/privacy'))}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Read Privacy Policy (/privacy)
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <a
                  href="/delete-account"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Account &amp; Data Deletion (/delete-account)
                </a>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Contact Support
                </button>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Return to Official Website
                </button>
              </div>
            </div>
          </article>

          {/* Sticky Right-Hand Table of Contents & Legal Quick Facts */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-8">
            <nav
              aria-label="Terms of Service chapters"
              className="border-t border-slate-200 dark:border-[#182340] pt-5"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                Document Contents ({TERMS_OF_SERVICE_ARTICLES.length} Articles)
              </div>
              <ol className="space-y-1 max-h-[55vh] overflow-y-auto pr-1">
                {TERMS_OF_SERVICE_ARTICLES.map((article) => {
                  const isActive = activeId === article.id;
                  return (
                    <li key={article.id}>
                      <button
                        type="button"
                        onClick={() => jumpToArticle(article.id)}
                        className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-baseline gap-2.5 ${
                          isActive
                            ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold'
                            : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/40 dark:hover:bg-[#101930]'
                        }`}
                      >
                        <span className="tabular-nums opacity-70 shrink-0">{article.number}.</span>
                        <span className="leading-snug">{article.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="border-t border-slate-200 dark:border-[#182340] pt-5 space-y-3 text-xs text-slate-600 dark:text-[#9AA9C6]">
              <div className="font-semibold text-slate-900 dark:text-white">
                Direct Legal &amp; Safety Contact
              </div>
              <p className="leading-relaxed">
                Questions about ApexNova Studio strikes, copyright notices, Google Play/UPI/crypto billing, or account deletion requests go directly to the founder desk.
              </p>
              <dl className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Email</dt>
                  <dd>
                    <a
                      href={BRAND_CONFIG.contact.emailHref}
                      className="text-slate-900 dark:text-white hover:text-[#2E7BFF] font-medium"
                    >
                      {BRAND_CONFIG.contact.email}
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Effective</dt>
                  <dd className="text-slate-900 dark:text-white font-medium">
                    {LEGAL_EFFECTIVE_DATE}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Android App ID</dt>
                  <dd className="font-mono text-[11px] text-slate-900 dark:text-white">
                    {LEGAL_ANDROID_PACKAGE}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Revision</dt>
                  <dd className="tabular-nums text-slate-900 dark:text-white font-medium">
                    v{TERMS_VERSION}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
