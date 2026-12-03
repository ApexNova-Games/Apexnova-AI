import React, { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Gauge,
  RefreshCw,
  Server,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import {
  clearClientPerfSamples,
  getClientPerfSnapshot,
  subscribeClientPerf,
  subscribeLiveFps,
  type ClientPerfSnapshot,
} from '../lib/perfMonitor';

interface ServerPerfMetrics {
  uptimeSec: number;
  totalStreams: number;
  failedStreams: number;
  cancelledStreams: number;
  activeStreams: number;
  medianTtftMs: number | null;
  medianTotalMs: number | null;
  turboWarmHits: number;
  turboWarmMisses: number;
  isTurboWarm: boolean;
  rssMb: number;
  heapUsedMb: number;
}

interface PerfDiagnosticsModalProps {
  open: boolean;
  onClose: () => void;
}

export const PerfDiagnosticsModal: React.FC<PerfDiagnosticsModalProps> = ({ open, onClose }) => {
  const [clientPerf, setClientPerf] = useState<ClientPerfSnapshot>(() => getClientPerfSnapshot());
  const [fps, setFps] = useState<number | null>(null);
  const [serverPerf, setServerPerf] = useState<ServerPerfMetrics | null>(null);
  const [loadingServer, setLoadingServer] = useState(false);

  const loadServerPerf = async () => {
    setLoadingServer(true);
    try {
      const res = await apiFetch('/api/perf/metrics');
      if (res.ok) {
        const data = (await res.json()) as ServerPerfMetrics;
        setServerPerf(data);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingServer(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setClientPerf(getClientPerfSnapshot());
    void loadServerPerf();
    const unsubPerf = subscribeClientPerf(() => setClientPerf(getClientPerfSnapshot()));
    const unsubFps = subscribeLiveFps((val) => setFps(val));
    return () => {
      unsubPerf();
      unsubFps();
    };
  }, [open]);

  if (!open) return null;

  const fmtMs = (val: number | null | undefined) =>
    typeof val === 'number' ? (val >= 1000 ? `${(val / 1000).toFixed(2)}s` : `${val}ms`) : '—';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Performance and Speed Diagnostics"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1020] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#18223C] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/12 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <Gauge className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                Performance &amp; Latency Diagnostics
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Live measurements only · Zero private messages or prompt text stored
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setClientPerf(getClientPerfSnapshot());
                void loadServerPerf();
              }}
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
              title="Refresh measurements"
              aria-label="Refresh measurements"
            >
              <RefreshCw className={`w-4 h-4 ${loadingServer ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#141E36]"
              aria-label="Close diagnostics"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Primary Real-Time Targets */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                <Zap className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>Median TTFT</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-950 dark:text-white">
                {fmtMs(clientPerf.medianTtftMs ?? serverPerf?.medianTtftMs)}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                Last: {fmtMs(clientPerf.lastTtftMs)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                <Activity className="w-3.5 h-3.5 text-emerald-500" />
                <span>UI Frame Rate</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-950 dark:text-white">
                {fps !== null ? `${fps} FPS` : 'Measuring…'}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                Startup: {fmtMs(clientPerf.startupMs)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                <Server className="w-3.5 h-3.5 text-sky-500" />
                <span>API TTFB</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-950 dark:text-white">
                {fmtMs(clientPerf.medianApiTtfbMs)}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                Avg total: {fmtMs(clientPerf.medianTotalMs)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#8E9FBE]">
                <Cpu className="w-3.5 h-3.5 text-amber-500" />
                <span>JS Memory</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-950 dark:text-white">
                {clientPerf.memoryUsedMb !== null ? `${clientPerf.memoryUsedMb} MB` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-[#6B7D9E] tabular-nums">
                {clientPerf.memoryLimitMb !== null ? `of ${clientPerf.memoryLimitMb} MB` : 'Browser hidden'}
              </div>
            </div>
          </div>

          {/* Server Pipeline Health */}
          {serverPerf && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Server Streaming Runtime (Aggregate, Zero PII)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 dark:text-[#7E90B0]">Turbo Pool: </span>
                  <strong className={serverPerf.isTurboWarm ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}>
                    {serverPerf.isTurboWarm ? 'Pre-Warmed' : 'Cold'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-[#7E90B0]">Streams: </span>
                  <strong>{serverPerf.totalStreams}</strong>
                  <span className="text-slate-400"> ({serverPerf.activeStreams} active)</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-[#7E90B0]">Errors / Stops: </span>
                  <strong>{serverPerf.failedStreams}</strong> / <strong>{serverPerf.cancelledStreams}</strong>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-[#7E90B0]">Node Heap: </span>
                  <strong>{serverPerf.heapUsedMb} MB</strong>
                </div>
              </div>
            </div>
          )}

          {/* Client Session Stream Telemetry Log */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Recent Client Requests ({clientPerf.totalRequests} · {clientPerf.okRequests} ok ·{' '}
                {clientPerf.cancelledRequests} stopped · {clientPerf.failedRequests} failed)
              </div>
              {clientPerf.totalRequests > 0 && (
                <button
                  type="button"
                  onClick={clearClientPerfSamples}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {clientPerf.recentSamples.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] py-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-[#1E2B4A]">
                Send a message to record real Time-to-First-Token and total latency measurements here.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1C2742]">
                <table className="w-full text-left text-xs tabular-nums border-collapse">
                  <thead className="bg-slate-50 dark:bg-[#0E162B] text-slate-500 dark:text-[#8E9FBE]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Engine</th>
                      <th className="px-3 py-2 font-semibold">Mode</th>
                      <th className="px-3 py-2 font-semibold">TTFT</th>
                      <th className="px-3 py-2 font-semibold">Total</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientPerf.recentSamples.slice(0, 12).map((s) => (
                      <tr
                        key={s.id}
                        className="border-t border-slate-100 dark:border-[#16213D] text-slate-700 dark:text-[#D3DEF0]"
                      >
                        <td className="px-3 py-2 font-mono text-[11px]">{s.model}</td>
                        <td className="px-3 py-2 capitalize">{s.performanceMode}</td>
                        <td className="px-3 py-2 font-mono font-semibold">{fmtMs(s.ttftMs)}</td>
                        <td className="px-3 py-2 font-mono">{fmtMs(s.totalMs)}</td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              s.status === 'ok'
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : s.status === 'cancelled'
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-red-500 font-medium'
                            }
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
