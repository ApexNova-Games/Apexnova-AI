import React, { useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  FileText,
  Mail,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  PLAY_STORE_AGE_RATING_TEXT,
  PLAY_STORE_APP_NAME,
  PLAY_STORE_APP_VERSION,
  PLAY_STORE_CONTACT_EMAIL,
  PLAY_STORE_CONTACT_MAILTO,
  PLAY_STORE_PRIVACY_SECTIONS,
  PRIVACY_POLICY_EFFECTIVE_DATE,
  getAccountDeletionUrl,
  getPrivacyPolicyUrl,
  getTermsOfServiceUrl,
} from '../lib/playStoreCompliance';
import {
  LEGAL_ANDROID_PACKAGE,
  PRIVACY_POLICY_SECTIONS,
  PRIVACY_STORAGE_MATRIX,
  PRIVACY_THIRD_PARTY_TABLE,
} from '../lib/legalDocuments';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDeleteMyData?: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  open,
  onClose,
  onOpenDeleteMyData,
}) => {
  const [activeTab, setActiveTab] = useState<'summary' | 'full' | 'tables'>('summary');
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(
    PRIVACY_POLICY_SECTIONS[0]?.id ?? null
  );

  if (!open) return null;

  const externalPolicyUrl = getPrivacyPolicyUrl();
  const termsUrl = getTermsOfServiceUrl();
  const accountDeletionUrl = getAccountDeletionUrl();

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="in-app-privacy-policy-title"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#1A2542] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/12 border border-[#2E7BFF]/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5 text-[#2E7BFF]" />
            </div>
            <div className="min-w-0">
              <h2
                id="in-app-privacy-policy-title"
                className="text-base font-bold font-display text-slate-950 dark:text-white truncate"
              >
                ApexNova AI Privacy Policy
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {PLAY_STORE_APP_NAME} · Effective {PRIVACY_POLICY_EFFECTIVE_DATE} · v{PLAY_STORE_APP_VERSION} · {PLAY_STORE_AGE_RATING_TEXT} · {LEGAL_ANDROID_PACKAGE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors shrink-0"
            aria-label="Close Privacy Policy"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* View Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-[#1A2542] bg-slate-50/70 dark:bg-[#0D1528] shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'summary'
                ? 'bg-[#2E7BFF] text-white'
                : 'text-slate-600 dark:text-[#9BB0D4] hover:bg-slate-200/70 dark:hover:bg-[#15213D]'
            }`}
          >
            Key Disclosures
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('full')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'full'
                ? 'bg-[#2E7BFF] text-white'
                : 'text-slate-600 dark:text-[#9BB0D4] hover:bg-slate-200/70 dark:hover:bg-[#15213D]'
            }`}
          >
            Full Policy ({PRIVACY_POLICY_SECTIONS.length} Sections)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tables')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'tables'
                ? 'bg-[#2E7BFF] text-white'
                : 'text-slate-600 dark:text-[#9BB0D4] hover:bg-slate-200/70 dark:hover:bg-[#15213D]'
            }`}
          >
            Storage &amp; Third Parties
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
          {activeTab === 'summary' && (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-[#1A2542] bg-slate-50 dark:bg-[#0F172A] p-4 space-y-3 break-words">
                <div>
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">Data We Collect</h3>
                  <p className="mt-1 text-xs sm:text-sm">{PLAY_STORE_PRIVACY_SECTIONS.dataWeCollect}</p>
                </div>

                <div className="pt-2 border-t border-slate-200/80 dark:border-[#1B2744]">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    How to Delete Your Data
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm">{PLAY_STORE_PRIVACY_SECTIONS.howToDelete}</p>
                </div>
              </div>

              <div className="space-y-3 text-xs sm:text-sm">
                <div>
                  <h3 className="font-semibold text-slate-950 dark:text-white">
                    Bring Your Own Key (BYOK) &amp; Encrypted Key Vault
                  </h3>
                  <p className="mt-1 text-slate-600 dark:text-[#9BB0D4]">
                    {PLAY_STORE_PRIVACY_SECTIONS.byokApiKeys}
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-slate-950 dark:text-white">
                    Where Data Is Stored, Analytics &amp; Advertising
                  </h3>
                  <p className="mt-1 text-slate-600 dark:text-[#9BB0D4]">
                    {PLAY_STORE_PRIVACY_SECTIONS.storageAndAds}
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-slate-950 dark:text-white">
                    Guest Mode, Offline Mode &amp; Age Rating (13+)
                  </h3>
                  <p className="mt-1 text-slate-600 dark:text-[#9BB0D4]">
                    {PLAY_STORE_PRIVACY_SECTIONS.guestMode} {PLAY_STORE_AGE_RATING_TEXT}. Built-in safe
                    content filtering blocks explicit sexual, violent, illegal, and self-harm requests, and
                    every AI reply includes a 1-tap Report/Flag control.
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'full' && (
            <div className="space-y-2.5">
              {PRIVACY_POLICY_SECTIONS.map((section) => {
                const isExpanded = expandedSectionId === section.id;
                return (
                  <div
                    key={section.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1A2542] bg-slate-50/70 dark:bg-[#0D1426] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSectionId((prev) => (prev === section.id ? null : section.id))
                      }
                      aria-expanded={isExpanded}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 dark:hover:bg-[#131F3A] transition-colors"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white">
                        {section.number}. {section.title}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 dark:border-[#1A2542] space-y-2.5 text-xs sm:text-[13px] text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
                        {section.paragraphs.map((p, idx) => (
                          <p key={idx}>{p}</p>
                        ))}
                        {section.bullets && section.bullets.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1.5">
                            {section.bullets.map((b, idx) => (
                              <li key={idx}>{b}</li>
                            ))}
                          </ul>
                        )}
                        {section.clauses && section.clauses.length > 0 && (
                          <div className="space-y-2 pt-1.5 border-t border-slate-200/70 dark:border-[#182340]">
                            {section.clauses.map((c) => (
                              <div key={c.label}>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {c.label}
                                </div>
                                <div className="text-slate-600 dark:text-[#9BB0D4] mt-0.5">
                                  {c.detail}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'tables' && (
            <div className="space-y-5 text-xs">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  Storage Locations &amp; Removal Matrix
                </h3>
                <div className="space-y-2">
                  {PRIVACY_STORAGE_MATRIX.map((row) => (
                    <div
                      key={row.location}
                      className="rounded-xl border border-slate-200 dark:border-[#1A2542] bg-slate-50/70 dark:bg-[#0D1426] p-3 space-y-1"
                    >
                      <div className="font-semibold text-slate-950 dark:text-white">{row.location}</div>
                      <p className="text-slate-600 dark:text-[#9BB0D4]">
                        <strong className="text-slate-800 dark:text-[#DCE5F5]">Data:</strong> {row.dataStored}
                      </p>
                      <p className="text-slate-600 dark:text-[#9BB0D4]">
                        <strong className="text-slate-800 dark:text-[#DCE5F5]">Removal:</strong>{' '}
                        {row.retentionAndRemoval}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  Third-Party Services ({PRIVACY_THIRD_PARTY_TABLE.length} Feature-Dependent Integrations)
                </h3>
                <div className="space-y-2">
                  {PRIVACY_THIRD_PARTY_TABLE.map((row) => (
                    <div
                      key={row.service}
                      className="rounded-xl border border-slate-200 dark:border-[#1A2542] bg-slate-50/70 dark:bg-[#0D1426] p-3 space-y-1"
                    >
                      <div className="font-semibold text-slate-950 dark:text-white">{row.service}</div>
                      <p className="text-slate-600 dark:text-[#9BB0D4]">{row.dataSent}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                        <strong>Purpose:</strong> {row.purpose} · <strong>Avoidable:</strong> {row.avoidable}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-[#1A2542]">
            <a
              href={externalPolicyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Open Full Privacy Policy</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>

            <a
              href={termsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#DCE5F5] inline-flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
              <span>Terms of Service</span>
            </a>

            <a
              href={accountDeletionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#DCE5F5] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Account Deletion Info</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>

            <a
              href={PLAY_STORE_CONTACT_MAILTO}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#DCE5F5] inline-flex items-center gap-1.5 transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
              <span className="truncate max-w-[200px]">{PLAY_STORE_CONTACT_EMAIL}</span>
            </a>

            {onOpenDeleteMyData && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeleteMyData();
                }}
                className="min-h-[42px] px-3.5 rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/18 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete My Data</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
