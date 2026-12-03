// Real internal performance monitoring for APEXNOVA AI.
// Stores ONLY anonymized timing & runtime metrics in memory — never logs private user prompts or replies.

export interface StreamPerfSample {
  id: string;
  timestamp: number;
  model: string;
  performanceMode: 'quick' | 'balanced' | 'plan' | 'deep';
  apiTtfbMs: number;
  ttftMs: number | null;
  totalMs: number;
  status: 'ok' | 'error' | 'cancelled';
}

export interface ClientPerfSnapshot {
  startupMs: number | null;
  domInteractiveMs: number | null;
  memoryUsedMb: number | null;
  memoryLimitMb: number | null;
  totalRequests: number;
  okRequests: number;
  failedRequests: number;
  cancelledRequests: number;
  medianTtftMs: number | null;
  lastTtftMs: number | null;
  medianTotalMs: number | null;
  medianApiTtfbMs: number | null;
  recentSamples: StreamPerfSample[];
}

const MAX_SAMPLES = 40;
const samples: StreamPerfSample[] = [];
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function recordStreamPerfSample(sample: Omit<StreamPerfSample, 'id' | 'timestamp'>): void {
  samples.unshift({
    ...sample,
    id: `perf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  });
  if (samples.length > MAX_SAMPLES) {
    samples.length = MAX_SAMPLES;
  }
  notify();
}

export function clearClientPerfSamples(): void {
  samples.length = 0;
  notify();
}

export function subscribeClientPerf(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

export function getClientPerfSnapshot(): ClientPerfSnapshot {
  let startupMs: number | null = null;
  let domInteractiveMs: number | null = null;
  let memoryUsedMb: number | null = null;
  let memoryLimitMb: number | null = null;

  if (typeof window !== 'undefined' && typeof performance !== 'undefined') {
    const navEntries = performance.getEntriesByType?.('navigation') as
      | PerformanceNavigationTiming[]
      | undefined;
    const nav = navEntries?.[0];
    if (nav) {
      if (nav.loadEventEnd > 0) {
        startupMs = Math.round(nav.loadEventEnd - nav.startTime);
      } else if (nav.domContentLoadedEventEnd > 0) {
        startupMs = Math.round(nav.domContentLoadedEventEnd - nav.startTime);
      }
      if (nav.domInteractive > 0) {
        domInteractiveMs = Math.round(nav.domInteractive - nav.startTime);
      }
    }

    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    };
    if (perfWithMem.memory) {
      memoryUsedMb = Math.round((perfWithMem.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10;
      memoryLimitMb = Math.round((perfWithMem.memory.jsHeapSizeLimit / (1024 * 1024)) * 10) / 10;
    }
  }

  const okList = samples.filter((s) => s.status === 'ok');
  const ttfts = okList
    .map((s) => s.ttftMs)
    .filter((v): v is number => typeof v === 'number' && v >= 0);
  const totals = okList.map((s) => s.totalMs).filter((v) => v >= 0);
  const apiTtfbs = samples.map((s) => s.apiTtfbMs).filter((v) => v >= 0);

  return {
    startupMs,
    domInteractiveMs,
    memoryUsedMb,
    memoryLimitMb,
    totalRequests: samples.length,
    okRequests: okList.length,
    failedRequests: samples.filter((s) => s.status === 'error').length,
    cancelledRequests: samples.filter((s) => s.status === 'cancelled').length,
    medianTtftMs: median(ttfts),
    lastTtftMs: ttfts[0] ?? null,
    medianTotalMs: median(totals),
    medianApiTtfbMs: median(apiTtfbs),
    recentSamples: [...samples],
  };
}

export function subscribeLiveFps(onFps: (fps: number) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  let rafId = 0;
  let frames = 0;
  let windowStart = performance.now();

  const tick = (now: number) => {
    frames += 1;
    const elapsed = now - windowStart;
    if (elapsed >= 750) {
      onFps(Math.min(144, Math.round((frames * 1000) / elapsed)));
      frames = 0;
      windowStart = now;
    }
    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);
  return () => {
    window.cancelAnimationFrame(rafId);
  };
}
