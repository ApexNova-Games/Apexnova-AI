import React, { useState } from 'react';
import { ArrowRight, Check, Copy, ExternalLink, Lock, Play, Tv, X } from 'lucide-react';

interface ApexNovaTubeLauncherModalProps {
  open: boolean;
  onClose: () => void;
  onOpenHere: () => void;
  tubePath: string;
  standaloneZipUrl?: string;
  onNotify: (msg: string) => void;
  onPlaySound?: (kind: 'copy' | 'success') => void;
}

export const ApexNovaTubeLauncherModal: React.FC<ApexNovaTubeLauncherModalProps> = ({
  open,
  onClose,
  onOpenHere,
  tubePath,
  onNotify,
  onPlaySound,
}) => {
  const [urlCopied, setUrlCopied] = useState(false);

  if (!open) return null;

  const fullTubeUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${tubePath}` : tubePath;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Tube Launcher"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-slate-900 dark:text-[#F4F7FC] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2E7BFF] to-[#1D64E8] flex items-center justify-center text-white shadow-lg shrink-0">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold font-display">ApexNova Tube</h3>
              <p className="text-xs text-slate-500 dark:text-[#9BB0D4]">
                Official ApexNova video platform synced live with your AI workspace, channels, and custom published links.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-slate-200 dark:border-[#1E2B4A] inline-flex items-center justify-center text-slate-500 dark:text-[#9BB0D4] hover:border-[#2E7BFF]"
            aria-label="Close ApexNova Tube Launcher"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onOpenHere}
            className="w-full p-3.5 rounded-2xl border border-[#2E7BFF]/45 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/15 hover:border-[#2E7BFF] text-left flex items-center justify-between gap-3 transition-colors"
          >
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Play className="w-4 h-4 text-[#2E7BFF]" />
                <span>Open ApexNova Tube Here</span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-[#9BB0D4]">
                Browse videos, Shorts, channels, Tube Studio, and uploads up to 150 MB with real-time sync.
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#2E7BFF] shrink-0" />
          </button>

          <div className="p-3.5 rounded-2xl border border-[#2E7BFF]/35 bg-slate-50 dark:bg-[#0D152B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ExternalLink className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                <span>Published Tube Link</span>
              </div>
              <div className="text-[11px] font-mono text-[#1D64E8] dark:text-[#7EB0FF] truncate">
                {fullTubeUrl}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(fullTubeUrl).catch(() => undefined);
                  setUrlCopied(true);
                  onPlaySound?.('copy');
                  onNotify('Copied your ApexNova Tube link!');
                  window.setTimeout(() => setUrlCopied(false), 2000);
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#2E7BFF]"
                title="Copy your ApexNova Tube URL"
              >
                {urlCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{urlCopied ? 'Copied' : 'Copy'}</span>
              </button>
              <a
                href={tubePath}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Tab</span>
              </a>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/70 dark:bg-[#0D152B]/70 flex items-center gap-2.5 text-[11px] text-slate-600 dark:text-[#9BB0D4]">
            <Lock className="w-4 h-4 text-[#2E7BFF] shrink-0" />
            <span>
              Source downloads are disabled for visitors to protect ApexNova Tube from copying.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
