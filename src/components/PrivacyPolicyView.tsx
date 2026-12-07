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
  LEGAL_PUBLIC_DELETION_URL,
  PRIVACY_AT_A_GLANCE,
  PRIVACY_POLICY_SECTIONS,
  PRIVACY_STORAGE_MATRIX,
  PRIVACY_THIRD_PARTY_TABLE,
} from '../lib/legalDocuments';
import { ApexLogo } from './ApexLogo';

export interface PrivacyPolicyViewProps {
  onNavigate: (nextRoute: WebsiteRoute) => void;
  onLaunchApp: () => void;
}

export const PrivacyPolicyView: React.FC<PrivacyPolicyViewProps> = ({
  onNavigate,
  onLaunchApp,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(PRIVACY_POLICY_SECTIONS[0].id);
  const [copiedLink, setCopiedLink] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PRIVACY_POLICY_SECTIONS;
    return PRIVACY_POLICY_SECTIONS.filter((section) => {
      const hay = [
        section.number,
        section.title,
        section.summary,
        ...section.paragraphs,
        ...(section.bullets || []),
        ...(section.clauses || []).flatMap((c) => [c.label, c.detail]),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [searchQuery]);

  const filteredStorageRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PRIVACY_STORAGE_MATRIX;
    return PRIVACY_STORAGE_MATRIX.filter((row) =>
      `${row.location} ${row.dataStored} ${row.retentionAndRemoval}`.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const filteredThirdPartyRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PRIVACY_THIRD_PARTY_TABLE;
    return PRIVACY_THIRD_PARTY_TABLE.filter((row) =>
      `${row.service} ${row.dataSent} ${row.purpose} ${row.avoidable}`.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  useEffect(() => {
    const trackedIds = [
      ...PRIVACY_POLICY_SECTIONS.map((s) => s.id),
      'storage-matrix',
      'third-party-table',
    ];
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
      }
      for (let i = trackedIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(`privacy-${trackedIds[i]}`);
        if (el && el.getBoundingClientRect().top <= 160) {
          setActiveId(trackedIds[i]);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const jumpToSection = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(`privacy-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyPrivacyUrl = async () => {
    try {
      const url = `${window.location.origin}/privacy`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const hasAnyMatches =
    filteredSections.length > 0 ||
    filteredStorageRows.length > 0 ||
    filteredThirdPartyRows.length > 0;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#060B18] text-slate-900 dark:text-[#E7EEFC] transition-colors">
      {/* Reading Progress Hairline */}
      <div className="sticky top-[61px] z-30 h-[2px] w-full bg-slate-200/70 dark:bg-[#141E36]">
        <div
          className="h-full bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#10B981] transition-[width] duration-150"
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
                onClick={handleCopyPrivacyUrl}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] hover:border-blue-500/60 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] hover:border-blue-500/60 text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
              <button
                type="button"
                onClick={onLaunchApp}
                className="min-h-[38px] px-4 rounded-lg bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#9333EA] hover:brightness-110 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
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
              <span>Privacy &amp; Data Safety Disclosure</span>
              <span aria-hidden="true">·</span>
              <span>Effective {LEGAL_EFFECTIVE_DATE}</span>
              <span aria-hidden="true">·</span>
              <span>Age Rating {LEGAL_AGE_RATING}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">{LEGAL_ANDROID_PACKAGE}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12] [text-wrap:balance]">
              ApexNova AI Privacy Policy
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-[#9AA9C6] leading-relaxed max-w-2xl">
              Complete, source-verified disclosure of what data ApexNova AI collects, transmits, encrypts, stores, shares with third-party providers, and deletes across Web, Android, iOS, Desktop, Microsoft Teams, and itch.io.
            </p>
          </div>

          {/* Search Within Privacy Policy */}
          <div className="mt-8 max-w-xl">
            <label htmlFor="privacy-search" className="sr-only">
              Search Privacy Policy
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="privacy-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search disclosures (e.g. BYOK, AES-256-GCM, AdMob, Firestore, UPI, WebRTC, delete)..."
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-[#FAF9F6] dark:bg-[#060B18] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors"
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
                Showing {filteredSections.length} of {PRIVACY_POLICY_SECTIONS.length} sections
                {filteredStorageRows.length > 0 ? ` · ${filteredStorageRows.length} storage row(s)` : ''}
                {filteredThirdPartyRows.length > 0 ? ` · ${filteredThirdPartyRows.length} third-party row(s)` : ''}
                {' '}matching &ldquo;{searchQuery.trim()}&rdquo;
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Plain-Language At-a-Glance Summary Strip */}
      {!searchQuery.trim() && (
        <section className="border-b border-slate-200 dark:border-[#16203A] bg-[#F4F2EC]/60 dark:bg-[#070D1D]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Privacy &amp; Data Safety at a Glance
              </h2>
              <span className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                Plain-language summary — complete 16-section legal disclosure and data tables follow below
              </span>
            </div>
            <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-slate-200 dark:border-[#182340]">
              {PRIVACY_AT_A_GLANCE.map((item) => (
                <div
                  key={item.topic}
                  className="p-5 border-r border-b border-slate-200 dark:border-[#182340] bg-white/70 dark:bg-[#091024]/70"
                >
                  <dt className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                    {item.topic}
                  </dt>
                  <dd className="mt-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                    {item.summary}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {/* Main Two-Column Asymmetric Reading Layout */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Primary Reading Column */}
          <article className="lg:col-span-8 space-y-12 max-w-[70ch]">
            {!hasAnyMatches ? (
              <div className="py-12 border-t border-b border-slate-200 dark:border-[#182340] text-center space-y-3">
                <p className="text-base font-medium text-slate-900 dark:text-white">
                  No privacy disclosures matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <p className="text-sm text-slate-500 dark:text-[#8E9FBE]">
                  Try searching for Firestore, Cloud SQL, BYOK, AdMob, Guest Mode, Google Maps, WebRTC, or deletion.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[38px] px-4 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-semibold text-slate-800 dark:text-white hover:border-blue-500 transition-colors"
                >
                  Show All {PRIVACY_POLICY_SECTIONS.length} Sections
                </button>
              </div>
            ) : (
              <>
                {filteredSections.map((section) => (
                  <section
                    key={section.id}
                    id={`privacy-${section.id}`}
                    className="scroll-mt-28 pb-10 border-b border-slate-200/90 dark:border-[#16203A]"
                  >
                    <div className="text-xs font-medium text-[#1D64E8] dark:text-[#7EB0FF] tabular-nums mb-1.5">
                      Section {section.number}
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight [text-wrap:balance]">
                      {section.number}. {section.title}
                    </h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-[#8E9FBE] italic">
                      {section.summary}
                    </p>

                    <div className="mt-5 space-y-4 text-[15px] sm:text-base text-slate-700 dark:text-[#C5D2E8] leading-[1.75]">
                      {section.paragraphs.map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))}
                    </div>

                    {section.bullets && section.bullets.length > 0 && (
                      <ul className="mt-4 list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-slate-700 dark:text-[#C5D2E8] leading-[1.7]">
                        {section.bullets.map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                      </ul>
                    )}

                    {section.clauses && section.clauses.length > 0 && (
                      <dl className="mt-6 space-y-4 pt-5 border-t border-slate-200/70 dark:border-[#16203A]">
                        {section.clauses.map((clause) => (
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

                    {section.externalLinks && section.externalLinks.length > 0 && (
                      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                        {section.externalLinks.map((link) => (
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
                ))}

                {/* Appendix A: Storage Location Matrix */}
                {filteredStorageRows.length > 0 && (
                  <section
                    id="privacy-storage-matrix"
                    className="scroll-mt-28 pb-10 border-b border-slate-200/90 dark:border-[#16203A]"
                  >
                    <div className="text-xs font-medium text-[#1D64E8] dark:text-[#7EB0FF] mb-1.5">
                      Appendix A
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
                      Exact Storage Locations, Retention &amp; Removal Matrix
                    </h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-[#8E9FBE]">
                      Every storage tier used by ApexNova AI and the exact control that removes data stored there.
                    </p>
                    <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1B2745]">
                      <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                        <thead>
                          <tr className="bg-slate-100/90 dark:bg-[#0C152B] border-b border-slate-200 dark:border-[#1B2745] text-slate-900 dark:text-white">
                            <th className="p-3 font-semibold min-w-[150px]">Storage Location</th>
                            <th className="p-3 font-semibold min-w-[220px]">Data Stored</th>
                            <th className="p-3 font-semibold min-w-[220px]">Retention &amp; How to Remove</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#16203A] bg-white/70 dark:bg-[#091024]/70">
                          {filteredStorageRows.map((row) => (
                            <tr key={row.location} className="align-top">
                              <td className="p-3 font-semibold text-slate-900 dark:text-white">
                                {row.location}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-[#A9B8D4] leading-relaxed">
                                {row.dataStored}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-[#A9B8D4] leading-relaxed">
                                {row.retentionAndRemoval}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* Appendix B: Third-Party Services & Data Flow Table */}
                {filteredThirdPartyRows.length > 0 && (
                  <section
                    id="privacy-third-party-table"
                    className="scroll-mt-28 pb-10 border-b border-slate-200/90 dark:border-[#16203A]"
                  >
                    <div className="text-xs font-medium text-[#1D64E8] dark:text-[#7EB0FF] mb-1.5">
                      Appendix B
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
                      Third-Party Services, Subprocessors &amp; Data Flows
                    </h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-[#8E9FBE]">
                      Feature-dependent external providers integrated into ApexNova AI and how to avoid each if you prefer not to use that feature.
                    </p>
                    <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1B2745]">
                      <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                        <thead>
                          <tr className="bg-slate-100/90 dark:bg-[#0C152B] border-b border-slate-200 dark:border-[#1B2745] text-slate-900 dark:text-white">
                            <th className="p-3 font-semibold min-w-[160px]">Provider / Service</th>
                            <th className="p-3 font-semibold min-w-[220px]">Data Transmitted</th>
                            <th className="p-3 font-semibold min-w-[160px]">Purpose</th>
                            <th className="p-3 font-semibold min-w-[150px]">Optional / Avoidable?</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#16203A] bg-white/70 dark:bg-[#091024]/70">
                          {filteredThirdPartyRows.map((row) => (
                            <tr key={row.service} className="align-top">
                              <td className="p-3 font-semibold text-slate-900 dark:text-white">
                                {row.service}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-[#A9B8D4] leading-relaxed">
                                {row.dataSent}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-[#A9B8D4] leading-relaxed">
                                {row.purpose}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-[#A9B8D4] leading-relaxed">
                                {row.avoidable}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Document Footer Sign-Off */}
            <div className="pt-2 space-y-4 text-sm text-slate-600 dark:text-[#9AA9C6]">
              <p className="font-medium text-slate-900 dark:text-white">
                {BRAND_CONFIG.copyright}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('/terms')}
                  className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline underline-offset-4 font-medium"
                >
                  Read Terms of Service (/terms)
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

          {/* Sticky Right-Hand Table of Contents & Privacy Contact */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-8">
            <nav
              aria-label="Privacy Policy chapters"
              className="border-t border-slate-200 dark:border-[#182340] pt-5"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                Policy Contents ({PRIVACY_POLICY_SECTIONS.length} Sections + 2 Appendices)
              </div>
              <ol className="space-y-1 max-h-[55vh] overflow-y-auto pr-1">
                {PRIVACY_POLICY_SECTIONS.map((section) => {
                  const isActive = activeId === section.id;
                  return (
                    <li key={section.id}>
                      <button
                        type="button"
                        onClick={() => jumpToSection(section.id)}
                        className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-baseline gap-2.5 ${
                          isActive
                            ? 'bg-blue-500/10 text-[#1D64E8] dark:text-[#7EB0FF] font-semibold'
                            : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/40 dark:hover:bg-[#101930]'
                        }`}
                      >
                        <span className="tabular-nums opacity-70 shrink-0">{section.number}.</span>
                        <span className="leading-snug">{section.title}</span>
                      </button>
                    </li>
                  );
                })}
                <li>
                  <button
                    type="button"
                    onClick={() => jumpToSection('storage-matrix')}
                    className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-baseline gap-2.5 ${
                      activeId === 'storage-matrix'
                        ? 'bg-blue-500/10 text-[#1D64E8] dark:text-[#7EB0FF] font-semibold'
                        : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/40 dark:hover:bg-[#101930]'
                    }`}
                  >
                    <span className="opacity-70 shrink-0">A.</span>
                    <span className="leading-snug">Storage Locations &amp; Removal Matrix</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => jumpToSection('third-party-table')}
                    className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-baseline gap-2.5 ${
                      activeId === 'third-party-table'
                        ? 'bg-blue-500/10 text-[#1D64E8] dark:text-[#7EB0FF] font-semibold'
                        : 'text-slate-600 dark:text-[#8E9FBE] hover:text-slate-950 dark:hover:text-white hover:bg-slate-200/40 dark:hover:bg-[#101930]'
                    }`}
                  >
                    <span className="opacity-70 shrink-0">B.</span>
                    <span className="leading-snug">Third-Party Services &amp; Data Flows</span>
                  </button>
                </li>
              </ol>
            </nav>

            <div className="border-t border-slate-200 dark:border-[#182340] pt-5 space-y-3 text-xs text-slate-600 dark:text-[#9AA9C6]">
              <div className="font-semibold text-slate-900 dark:text-white">
                Privacy, Data Export &amp; Account Deletion
              </div>
              <p className="leading-relaxed">
                For full Firebase Authentication account removal, server-side database/file erasure, or privacy questions, email us from your registered account address.
              </p>
              <dl className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Privacy Email</dt>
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
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Deletion Page</dt>
                  <dd>
                    <a
                      href="/delete-account"
                      target="_blank"
                      rel="noopener noreferrer"
                      title={LEGAL_PUBLIC_DELETION_URL}
                      className="text-[#1D64E8] dark:text-[#7EB0FF] hover:underline font-medium"
                    >
                      /delete-account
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
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Age Rating</dt>
                  <dd className="text-slate-900 dark:text-white font-medium">
                    {LEGAL_AGE_RATING}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-[#7E90B0]">Android App ID</dt>
                  <dd className="font-mono text-[11px] text-slate-900 dark:text-white">
                    {LEGAL_ANDROID_PACKAGE}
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
