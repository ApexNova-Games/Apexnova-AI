import React from 'react';
import { ExternalLink, Mail, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  PLAY_STORE_AGE_RATING_TEXT,
  PLAY_STORE_APP_NAME,
  PLAY_STORE_APP_VERSION,
  PLAY_STORE_CONTACT_EMAIL,
  PLAY_STORE_CONTACT_MAILTO,
  PLAY_STORE_PRIVACY_SECTIONS,
  getPrivacyPolicyUrl,
} from '../lib/playStoreCompliance';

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
  if (!open) return null;

  const externalPolicyUrl = getPrivacyPolicyUrl();

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="in-app-privacy-policy-title"
    >
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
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
                Privacy Policy &amp; Terms of Service
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {PLAY_STORE_APP_NAME} · Version {PLAY_STORE_APP_VERSION} · {PLAY_STORE_AGE_RATING_TEXT}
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

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm text-slate-700 dark:text-[#C5D2E8] leading-relaxed">
          <div className="rounded-xl border border-slate-200 dark:border-[#1A2542] bg-slate-50 dark:bg-[#0F172A] p-4 space-y-3 break-words">
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">Data We Collect</h3>
              <p className="mt-1">{PLAY_STORE_PRIVACY_SECTIONS.dataWeCollect}</p>
            </div>

            <div className="pt-2 border-t border-slate-200/80 dark:border-[#1B2744]">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                How to Delete Your Data
              </h3>
              <p className="mt-1">{PLAY_STORE_PRIVACY_SECTIONS.howToDelete}</p>
            </div>
          </div>

          <div className="space-y-3 text-xs sm:text-sm">
            <div>
              <h3 className="font-semibold text-slate-950 dark:text-white">
                Local-Only Storage &amp; Zero Ads
              </h3>
              <p className="mt-1 text-slate-600 dark:text-[#9BB0D4]">
                {PLAY_STORE_PRIVACY_SECTIONS.storageAndAds}
              </p>
            </div>

            <div>
              <h3 className="font-semibold text-slate-950 dark:text-white">
                Guest Mode &amp; Age Rating (13+)
              </h3>
              <p className="mt-1 text-slate-600 dark:text-[#9BB0D4]">
                {PLAY_STORE_PRIVACY_SECTIONS.guestMode} {PLAY_STORE_AGE_RATING_TEXT}. Built-in safe
                content filtering blocks explicit sexual, violent, illegal, and self-harm requests.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-[#1A2542]">
            <a
              href={externalPolicyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Open Full Privacy Policy Page</span>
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
