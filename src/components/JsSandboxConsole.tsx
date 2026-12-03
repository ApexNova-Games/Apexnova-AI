import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { SandboxLogEntry, SandboxRunStatus } from '../lib/jsSandboxEngine';

interface JsSandboxConsoleProps {
  logs: SandboxLogEntry[];
  status: SandboxRunStatus;
  durationMs: number | null;
  errorMessage?: string;
  truncated?: boolean;
  isTypeScript: boolean;
  onClear: () => void;
  onClose: () => void;
  onAskAiToFix?: () => void;
}

export const JsSandboxConsole: React.FC<JsSandboxConsoleProps> = ({
  logs,
  status,
  durationMs,
  errorMessage,
  truncated,
  isTypeScript,
  onClear,
  onClose,
  onAskAiToFix,
}) => {
  const [copiedOutput, setCopiedOutput] = useState(false);

  const handleCopyOutput = async () => {
    const plain = logs
      .map((entry) => {
        if (entry.level === 'table' && entry.table) {
          const header = entry.table.columns.join('\t');
          const rows = entry.table.rows
            .map((r) => entry.table!.columns.map((c) => r[c] ?? '').join('\t'))
            .join('\n');
          return `[table]\n${header}\n${rows}`;
        }
        return `[${entry.level}] ${entry.text}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(plain || '(no output)');
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1600);
    } catch {
      // ignore
    }
  };

  const hasError = status === 'error' || status === 'timeout';

  return (
    <div className="border-t border-slate-200 dark:border-[#1E2B4A] bg-slate-100/80 dark:bg-[#050914]">
      {/* Console Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-3.5 py-2 border-b border-slate-200/80 dark:border-[#17223B] bg-slate-200/60 dark:bg-[#0A1022]">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-[#C5D2E8]">
            <Terminal className="w-3.5 h-3.5 text-[#2E7BFF]" />
            <span>Sandbox Console</span>
          </span>

          <span
            className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
            title="Runs inside an opaque-origin sandbox iframe with network access disabled and automatic 5-second timeout protection"
          >
            <ShieldCheck className="w-3 h-3" />
            <span>Isolated {isTypeScript ? 'TS' : 'JS'}</span>
          </span>

          {status === 'running' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2E7BFF]">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Running…</span>
            </span>
          )}

          {status === 'success' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Passed{durationMs !== null ? ` · ${durationMs} ms` : ''}</span>
            </span>
          )}

          {status === 'error' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400">
              <XCircle className="w-3.5 h-3.5" />
              <span>Error{durationMs !== null ? ` · ${durationMs} ms` : ''}</span>
            </span>
          )}

          {status === 'timeout' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Timed out{durationMs !== null ? ` · ${durationMs} ms` : ''}</span>
            </span>
          )}

          {status === 'stopped' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
              <span>Stopped{durationMs !== null ? ` · ${durationMs} ms` : ''}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {logs.length > 0 && (
            <button
              type="button"
              onClick={handleCopyOutput}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-300/60 dark:hover:bg-[#192440] transition-colors"
              title="Copy console output"
            >
              {copiedOutput ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span className="hidden sm:inline">Copy Output</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center justify-center p-1.5 rounded-md text-slate-500 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-300/60 dark:hover:bg-[#192440] transition-colors"
            title="Clear console"
            aria-label="Clear console"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center p-1.5 rounded-md text-slate-500 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-300/60 dark:hover:bg-[#192440] transition-colors"
            title="Close console"
            aria-label="Close console"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Console Log Stream */}
      <div className="max-h-72 overflow-y-auto px-3 sm:px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed space-y-1.5">
        {logs.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-[#6F82A6] italic py-1">
            {status === 'running'
              ? 'Executing snippet in isolated sandbox…'
              : 'Ran cleanly with no console output. Add console.log(...) or return a value to inspect results.'}
          </div>
        ) : (
          logs.map((entry) => {
            if (entry.level === 'table' && entry.table) {
              return (
                <div
                  key={entry.id}
                  className="my-1 overflow-x-auto rounded-lg border border-slate-300/80 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224]"
                >
                  <table className="w-full text-left border-collapse text-[11.5px] tabular-nums">
                    <thead className="bg-slate-100 dark:bg-[#111B33] border-b border-slate-200 dark:border-[#1E2B4A]">
                      <tr>
                        {entry.table.columns.map((col) => (
                          <th
                            key={col}
                            className="px-2.5 py-1.5 font-semibold text-slate-700 dark:text-[#C5D2E8] whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {entry.table.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="border-t border-slate-100 dark:border-[#15203B]"
                        >
                          {entry.table!.columns.map((col) => (
                            <td
                              key={col}
                              className="px-2.5 py-1 text-slate-800 dark:text-[#DCE6F7] whitespace-pre-wrap break-all"
                            >
                              {row[col] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }

            const rowStyle =
              entry.level === 'error'
                ? 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-300'
                : entry.level === 'warn'
                ? 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                : entry.level === 'result'
                ? 'bg-[#2E7BFF]/10 border-[#2E7BFF]/25 text-[#1D64E8] dark:text-[#86B6FF]'
                : entry.level === 'info'
                ? 'bg-sky-500/5 border-sky-500/20 text-sky-800 dark:text-sky-300'
                : entry.level === 'system'
                ? 'bg-slate-200/70 dark:bg-[#111A30] border-slate-300/60 dark:border-[#1E2B4A] text-slate-600 dark:text-[#8E9FBE]'
                : 'bg-white/80 dark:bg-[#0B1224]/90 border-slate-200/70 dark:border-[#17233E] text-slate-800 dark:text-[#E2EAF7]';

            const badgeLabel =
              entry.level === 'result'
                ? '←'
                : entry.level === 'error'
                ? 'ERR'
                : entry.level === 'warn'
                ? 'WARN'
                : entry.level === 'info'
                ? 'INFO'
                : entry.level === 'debug'
                ? 'DBG'
                : entry.level === 'system'
                ? 'SYS'
                : '›';

            return (
              <div
                key={entry.id}
                className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 ${rowStyle}`}
              >
                <span className="shrink-0 select-none text-[10px] font-bold opacity-75 pt-0.5 min-w-[26px]">
                  {badgeLabel}
                </span>
                <pre className="m-0 flex-1 whitespace-pre-wrap break-words font-mono text-[12px]">
                  {entry.text}
                </pre>
                <span className="shrink-0 select-none text-[10px] opacity-50 tabular-nums pt-0.5">
                  {entry.timestampMs}ms
                </span>
              </div>
            );
          })
        )}

        {truncated && (
          <div className="text-[11px] text-amber-600 dark:text-amber-400 pt-1">
            Output capped at 200 entries to keep the browser responsive.
          </div>
        )}
      </div>

      {/* Helpful Error Action Bar */}
      {hasError && errorMessage && onAskAiToFix && (
        <div className="flex items-center justify-between gap-2 px-3 sm:px-3.5 py-2 border-t border-red-500/20 bg-red-500/5">
          <span className="text-[11px] text-red-700 dark:text-red-300 truncate">
            Hit an issue while testing this snippet?
          </span>
          <button
            type="button"
            onClick={onAskAiToFix}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white transition-colors shrink-0"
          >
            <Sparkles className="w-3 h-3" />
            <span>Ask AI to Fix</span>
          </button>
        </div>
      )}
    </div>
  );
};
