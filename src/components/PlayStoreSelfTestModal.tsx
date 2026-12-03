import React from 'react';
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck, X, XCircle } from 'lucide-react';
import type { PlayStoreSelfTestReport } from '../lib/playStoreCompliance';

interface PlayStoreSelfTestModalProps {
  open: boolean;
  onClose: () => void;
  report: PlayStoreSelfTestReport | null;
  running: boolean;
  onRerun: () => void;
}

export const PlayStoreSelfTestModal: React.FC<PlayStoreSelfTestModalProps> = ({
  open,
  onClose,
  report,
  running,
  onRerun,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playstore-selftest-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#1A2542] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5 text-emerald-500" />
            </div>
            <div className="min-w-0">
              <h2
                id="playstore-selftest-title"
                className="text-base font-bold font-display text-slate-950 dark:text-white truncate"
              >
                Play Store Readiness Self-Test
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {report ? report.verdict : 'Running live checks...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors shrink-0"
            aria-label="Close self-test report"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
          {running && !report ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-sm text-slate-500 dark:text-[#8E9FBE]">
              <Loader2 className="w-5 h-5 animate-spin text-[#2E7BFF]" />
              <span>Running all 6 Google Play readiness checks...</span>
            </div>
          ) : report ? (
            <>
              <div
                className={`rounded-xl border p-3.5 text-sm font-semibold flex items-center justify-between gap-2 ${
                  report.allPassed
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                }`}
              >
                <span>{report.verdict}</span>
                <span className="text-xs font-mono tabular-nums">
                  {report.tests.filter((t) => t.passed).length}/{report.tests.length} PASS
                </span>
              </div>

              <div className="space-y-2">
                {report.tests.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-[#1B2744] bg-slate-50/80 dark:bg-[#0E162B] p-3 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white break-words">
                        Test {item.id}: {item.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                          item.passed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {item.passed ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        )}
                        <span>{item.passed ? 'PASS' : 'FAIL'}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#9BB0D4] break-words">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-[#1A2542] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-[#7E90B0] truncate">
            {report ? `Checked ${new Date(report.ranAt).toLocaleTimeString()}` : ''}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={running}
              onClick={onRerun}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
              <span>Re-run</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
