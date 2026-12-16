import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Highlight, themes } from 'prism-react-renderer';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  Monitor,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  Smartphone,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { GenUIWidget, parseGenUIWidget } from './GenUIWidget';
import { JsSandboxConsole } from './JsSandboxConsole';

const ChartBlock = lazy(() =>
  import('./ChartBlock').then((m) => ({ default: m.ChartBlock }))
);
import { fetchWebImages } from '../lib/aiClient';
import {
  executeInJsSandbox,
  isRunnableJsTsLanguage,
  isTypeScriptLanguage,
  type SandboxExecutionHandle,
  type SandboxLogEntry,
  type SandboxRunStatus,
} from '../lib/jsSandboxEngine';
import { highlightReactChildren } from '../lib/textHighlight';
import type { ChartSpec, WebImageCard } from '../types/apex';

interface MarkdownRendererProps {
  content: string;
  isDark: boolean;
  onAskAiToFix?: (prompt: string) => void;
  highlightQuery?: string;
  isActiveSearchMatch?: boolean;
}

const LANG_EXTENSIONS: Record<string, { ext: string; mime: string; baseName: string }> = {
  html: { ext: 'html', mime: 'text/html;charset=utf-8', baseName: 'apexnova-website' },
  htm: { ext: 'html', mime: 'text/html;charset=utf-8', baseName: 'apexnova-website' },
  svg: { ext: 'svg', mime: 'image/svg+xml;charset=utf-8', baseName: 'apexnova-visual' },
  css: { ext: 'css', mime: 'text/css;charset=utf-8', baseName: 'styles' },
  javascript: { ext: 'js', mime: 'text/javascript;charset=utf-8', baseName: 'script' },
  js: { ext: 'js', mime: 'text/javascript;charset=utf-8', baseName: 'script' },
  jsx: { ext: 'jsx', mime: 'text/javascript;charset=utf-8', baseName: 'App' },
  typescript: { ext: 'ts', mime: 'text/typescript;charset=utf-8', baseName: 'index' },
  ts: { ext: 'ts', mime: 'text/typescript;charset=utf-8', baseName: 'index' },
  tsx: { ext: 'tsx', mime: 'text/typescript;charset=utf-8', baseName: 'App' },
  python: { ext: 'py', mime: 'text/x-python;charset=utf-8', baseName: 'main' },
  py: { ext: 'py', mime: 'text/x-python;charset=utf-8', baseName: 'main' },
  json: { ext: 'json', mime: 'application/json;charset=utf-8', baseName: 'data' },
  sql: { ext: 'sql', mime: 'application/sql;charset=utf-8', baseName: 'query' },
  bash: { ext: 'sh', mime: 'text/x-shellscript;charset=utf-8', baseName: 'script' },
  sh: { ext: 'sh', mime: 'text/x-shellscript;charset=utf-8', baseName: 'script' },
  shell: { ext: 'sh', mime: 'text/x-shellscript;charset=utf-8', baseName: 'script' },
  java: { ext: 'java', mime: 'text/x-java-source;charset=utf-8', baseName: 'Main' },
  cpp: { ext: 'cpp', mime: 'text/x-c++src;charset=utf-8', baseName: 'main' },
  c: { ext: 'c', mime: 'text/x-csrc;charset=utf-8', baseName: 'main' },
  csharp: { ext: 'cs', mime: 'text/plain;charset=utf-8', baseName: 'Program' },
  cs: { ext: 'cs', mime: 'text/plain;charset=utf-8', baseName: 'Program' },
  go: { ext: 'go', mime: 'text/plain;charset=utf-8', baseName: 'main' },
  rust: { ext: 'rs', mime: 'text/plain;charset=utf-8', baseName: 'main' },
  rs: { ext: 'rs', mime: 'text/plain;charset=utf-8', baseName: 'main' },
  php: { ext: 'php', mime: 'text/plain;charset=utf-8', baseName: 'index' },
  yaml: { ext: 'yaml', mime: 'text/yaml;charset=utf-8', baseName: 'config' },
  yml: { ext: 'yml', mime: 'text/yaml;charset=utf-8', baseName: 'config' },
  xml: { ext: 'xml', mime: 'application/xml;charset=utf-8', baseName: 'document' },
  markdown: { ext: 'md', mime: 'text/markdown;charset=utf-8', baseName: 'README' },
  md: { ext: 'md', mime: 'text/markdown;charset=utf-8', baseName: 'README' },
  csv: { ext: 'csv', mime: 'text/csv;charset=utf-8', baseName: 'dataset' },
};

function inferDownloadMeta(language: string, code: string): { filename: string; mime: string } {
  const norm = language.toLowerCase().trim();
  const mapped = LANG_EXTENSIONS[norm] ?? {
    ext: norm && /^[a-z0-9]{1,8}$/.test(norm) ? norm : 'txt',
    mime: 'text/plain;charset=utf-8',
    baseName: 'apexnova-code',
  };

  if (mapped.ext === 'html') {
    const titleMatch = code.match(/<title[^>]*>([^<]{2,60})<\/title>/i);
    if (titleMatch?.[1]) {
      const slug = titleMatch[1]
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
      if (slug) {
        return { filename: `${slug}.html`, mime: mapped.mime };
      }
    }
  }

  return { filename: `${mapped.baseName}.${mapped.ext}`, mime: mapped.mime };
}

function buildSandboxRuntimeShim(previewId: string): string {
  const safeId = previewId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `<script data-apex-shim="1">
(function(){
  // 1. Safe in-memory localStorage / sessionStorage polyfill for sandboxed opaque iframes
  function ensureStorage(name){
    try {
      var s = window[name];
      var k = '__apex_probe__';
      s.setItem(k, '1');
      s.removeItem(k);
    } catch (e) {
      var store = Object.create(null);
      var mem = {
        getItem: function(k){ return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
        setItem: function(k, v){ store[String(k)] = String(v); },
        removeItem: function(k){ delete store[String(k)]; },
        clear: function(){ store = Object.create(null); },
        key: function(i){ var ks = Object.keys(store); return ks[i] || null; },
        get length(){ return Object.keys(store).length; }
      };
      try {
        Object.defineProperty(window, name, { value: mem, configurable: true, writable: true });
      } catch (e2) {}
    }
  }
  ensureStorage('localStorage');
  ensureStorage('sessionStorage');

  // 2. Prevent arrow keys & spacebar from scrolling parent page while playing games + auto-focus on click/tap
  window.addEventListener('keydown', function(e){
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Spacebar'].indexOf(e.key) !== -1) {
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('pointerdown', function(){
    try { window.focus(); } catch (e) {}
  }, { passive: true });

  // 3. Report uncaught runtime errors back to ApexNova UI so user gets 1-click Auto-Fix
  function reportErr(msg){
    try {
      window.parent.postMessage({ type: 'APEX_PREVIEW_ERROR', previewId: '${safeId}', message: String(msg || 'Runtime error').slice(0, 420) }, '*');
    } catch (e) {}
  }
  window.addEventListener('error', function(ev){
    var loc = ev.lineno ? ' (line ' + ev.lineno + ')' : '';
    reportErr((ev.message || 'Script error') + loc);
  });
  window.addEventListener('unhandledrejection', function(ev){
    var r = ev.reason;
    reportErr('Unhandled rejection: ' + (r && r.message ? r.message : String(r)));
  });
})();
</script>`;
}

function buildRunnableHtmlDocument(language: string, code: string, previewId = 'preview'): string {
  const norm = language.toLowerCase();
  if (norm === 'svg') {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  html, body { margin: 0; padding: 16px; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #070B16; box-sizing: border-box; }
  svg { max-width: 100%; max-height: 92vh; height: auto; }
</style>
</head>
<body>${code}</body>
</html>`;
  }

  const shim = buildSandboxRuntimeShim(previewId);
  const hasCanvasGame = /<canvas[\s>]/i.test(code);
  const baseCss = hasCanvasGame
    ? `<style data-apex-base="1">html, body { width: 100%; height: 100%; margin: 0; padding: 0; } body { overflow: hidden; touch-action: none; }</style>`
    : '';

  if (/<html[\s>]/i.test(code) || /<!doctype\s+html/i.test(code)) {
    if (/<head[^>]*>/i.test(code)) {
      return code.replace(/<head[^>]*>/i, (m) => `${m}\n${shim}\n${baseCss}`);
    }
    if (/<html[^>]*>/i.test(code)) {
      return code.replace(/<html[^>]*>/i, (m) => `${m}\n<head>${shim}${baseCss}</head>`);
    }
    return `${shim}${baseCss}\n${code}`;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${shim}
${baseCss}
<style>body { margin: 0; font-family: system-ui, -apple-system, sans-serif; }</style>
</head>
<body>${code}</body>
</html>`;
}

const CodeBlock: React.FC<{
  language: string;
  code: string;
  isDark: boolean;
  onAskAiToFix?: (prompt: string) => void;
}> = ({ language, code, isDark, onAskAiToFix }) => {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewIdRef = useRef(`pv_${Math.random().toString(36).slice(2, 10)}`);
  const fullscreenStageRef = useRef<HTMLDivElement | null>(null);
  const fullscreenIframeRef = useRef<HTMLIFrameElement | null>(null);
  const inlineIframeRef = useRef<HTMLIFrameElement | null>(null);

  const normLang = (language || 'text').toLowerCase().trim();

  const isRunnableHtml = useMemo(() => {
    if (normLang === 'html' || normLang === 'htm') {
      return /<(html|head|body|div|main|section|canvas|style|script|header|h1|form|svg)[\s>]/i.test(code);
    }
    if (normLang === 'svg') {
      return /<svg[\s>]/i.test(code);
    }
    return (
      (/<!doctype\s+html/i.test(code) && /<(body|head|script|canvas)[\s>]/i.test(code)) ||
      (/<canvas[\s>]/i.test(code) && /<script[\s>]/i.test(code))
    );
  }, [normLang, code]);

  const isCanvasGame = useMemo(() => isRunnableHtml && /<canvas[\s>]/i.test(code), [isRunnableHtml, code]);

  const isRunnableJsTs = useMemo(
    () => !isRunnableHtml && isRunnableJsTsLanguage(normLang),
    [isRunnableHtml, normLang]
  );
  const isTsLang = useMemo(() => isTypeScriptLanguage(normLang), [normLang]);

  const isBuildComplete = useMemo(() => {
    if (normLang === 'svg') return /<\/svg>/i.test(code);
    return /<\/html>/i.test(code) || (/<\/body>/i.test(code) && code.length > 200);
  }, [normLang, code]);

  const [viewMode, setViewMode] = useState<'code' | 'preview'>(() =>
    isRunnableHtml && isBuildComplete ? 'preview' : 'code'
  );
  const [hasAutoOpenedPreview, setHasAutoOpenedPreview] = useState(() => isRunnableHtml && isBuildComplete);

  // Sandboxed JS/TS live editor & runner state
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [editedCode, setEditedCode] = useState<string | null>(null);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [sandboxStatus, setSandboxStatus] = useState<SandboxRunStatus>('idle');
  const [sandboxLogs, setSandboxLogs] = useState<SandboxLogEntry[]>([]);
  const [sandboxDurationMs, setSandboxDurationMs] = useState<number | null>(null);
  const [sandboxError, setSandboxError] = useState<string | undefined>(undefined);
  const [sandboxTruncated, setSandboxTruncated] = useState(false);
  const sandboxHandleRef = useRef<SandboxExecutionHandle | null>(null);

  const activeCode = editedCode ?? code;
  const hasUserEdits = editedCode !== null && editedCode !== code;

  // Automatically reveal the live website/game preview the moment a streamed HTML build completes
  useEffect(() => {
    if (isRunnableHtml && isBuildComplete && !hasAutoOpenedPreview) {
      setViewMode('preview');
      setHasAutoOpenedPreview(true);
    }
  }, [isRunnableHtml, isBuildComplete, hasAutoOpenedPreview]);

  // Terminate any active sandbox iframe if this code block unmounts
  useEffect(() => {
    return () => {
      sandboxHandleRef.current?.stop();
      sandboxHandleRef.current = null;
    };
  }, []);

  // Listen for runtime errors reported from the live HTML/Game preview iframe
  useEffect(() => {
    if (!isRunnableHtml) return;
    const onMsg = (ev: MessageEvent) => {
      if (
        ev.data &&
        ev.data.type === 'APEX_PREVIEW_ERROR' &&
        ev.data.previewId === previewIdRef.current
      ) {
        setPreviewError(String(ev.data.message || 'Runtime script error in preview.'));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [isRunnableHtml]);

  // Lock body scroll & support Escape to exit fullscreen game stage cleanly
  useEffect(() => {
    if (!fullscreenOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        setFullscreenOpen(false);
      }
    };
    const onFsChange = () => {
      setNativeFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    // Focus iframe shortly after opening so keyboard controls work immediately
    const focusTimer = window.setTimeout(() => {
      try {
        fullscreenIframeRef.current?.contentWindow?.focus();
      } catch {
        // ignore cross-origin focus error
      }
    }, 120);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [fullscreenOpen]);

  const handleToggleNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setNativeFullscreen(false);
      } else if (fullscreenStageRef.current?.requestFullscreen) {
        await fullscreenStageRef.current.requestFullscreen();
        setNativeFullscreen(true);
      }
    } catch {
      // Browser/iframe policy may block native fullscreen; portal full-viewport stage stays active
    }
  }, []);

  const handleRunJsTs = useCallback(
    (codeToRun?: string) => {
      const targetCode = codeToRun ?? activeCode;
      sandboxHandleRef.current?.stop();
      setSandboxOpen(true);
      setSandboxLogs([]);
      setSandboxError(undefined);
      setSandboxTruncated(false);
      setSandboxDurationMs(null);
      setSandboxStatus('running');

      const handle = executeInJsSandbox({
        code: targetCode,
        isTypeScript: isTsLang,
        timeoutMs: 5000,
        onLog: (entry) => {
          setSandboxLogs((prev) => [...prev, entry]);
        },
        onClear: () => {
          setSandboxLogs([]);
        },
        onComplete: (summary) => {
          sandboxHandleRef.current = null;
          setSandboxStatus(summary.status);
          setSandboxDurationMs(summary.durationMs);
          setSandboxError(summary.errorMessage);
          setSandboxTruncated(Boolean(summary.truncated));
        },
      });
      sandboxHandleRef.current = handle;
    },
    [activeCode, isTsLang]
  );

  const handleStopJsTs = useCallback(() => {
    sandboxHandleRef.current?.stop();
    sandboxHandleRef.current = null;
  }, []);

  const handleResetEdits = useCallback(() => {
    setEditedCode(null);
  }, []);

  const handleAskAiToFixError = useCallback(() => {
    if (!onAskAiToFix || !sandboxError) return;
    const langTag = isTsLang ? 'typescript' : 'javascript';
    const prompt = [
      `When running this ${isTsLang ? 'TypeScript' : 'JavaScript'} snippet in the sandbox, I got this error:`,
      '```text',
      sandboxError.slice(0, 600),
      '```',
      'Snippet:',
      '```' + langTag,
      activeCode.trim().slice(0, 3000),
      '```',
      'Please fix the issue and return the corrected runnable snippet.',
    ].join('\n');
    onAskAiToFix(prompt);
  }, [onAskAiToFix, sandboxError, isTsLang, activeCode]);

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleRunJsTs(e.currentTarget.value);
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const nextVal = el.value.slice(0, start) + '  ' + el.value.slice(end);
      setEditedCode(nextVal);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  // Detect live Recharts visualization payload emitted in Data Analysis mode
  if (normLang === 'apexnova-chart') {
    try {
      const parsed = JSON.parse(code) as ChartSpec;
      if (parsed && Array.isArray(parsed.data) && Array.isArray(parsed.series) && parsed.xKey) {
        return (
          <Suspense
            fallback={
              <div className="my-4 h-64 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#080D1A] animate-pulse" />
            }
          >
            <ChartBlock spec={parsed} />
          </Suspense>
        );
      }
    } catch {
      // Fall through to code view while streaming incomplete JSON
    }
  }

  // Detect Generative UI interactive widget payload (calculators, checklists, comparison tables, KPI grids)
  if (normLang === 'apexnova-widget') {
    const widgetSpec = parseGenUIWidget(code);
    if (widgetSpec) {
      return <GenUIWidget spec={widgetSpec} />;
    }
  }

  const downloadMeta = useMemo(() => inferDownloadMeta(normLang, activeCode), [normLang, activeCode]);
  const srcDoc = useMemo(
    () => (isRunnableHtml ? buildRunnableHtmlDocument(normLang, code, previewIdRef.current) : ''),
    [isRunnableHtml, normLang, code]
  );

  // Clear preview error banner when code or reload changes
  useEffect(() => {
    setPreviewError(null);
  }, [code, reloadNonce]);

  const handleAskAiToFixPreviewError = useCallback(() => {
    if (!onAskAiToFix || !previewError) return;
    onAskAiToFix(
      `The live preview of the HTML ${isCanvasGame ? 'game' : 'app'} threw this runtime error:\n\`\`\`text\n${previewError}\n\`\`\`\nPlease fix the bug completely and return the full working single-file \`\`\`html document.`
    );
  }, [onAskAiToFix, previewError, isCanvasGame]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    try {
      const fileContent = isRunnableHtml && normLang !== 'svg' ? srcDoc : activeCode;
      const blob = new Blob([fileContent], { type: downloadMeta.mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = downloadMeta.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2000);
    } catch {
      // ignore
    }
  };

  const displayLang = normLang || 'text';

  return (
    <>
      <div className="my-4 rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#080D1A] shadow-sm">
        {/* Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-3.5 py-2 border-b border-slate-200 dark:border-[#1C2742] bg-slate-100/90 dark:bg-[#0E1528]">
          <div className="flex items-center gap-2 min-w-0">
            {isRunnableHtml ? (
              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-[#243358] bg-white dark:bg-[#090F1E] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'preview'
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Play className="w-3 h-3" />
                  <span>Live Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('code')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'code'
                      ? 'bg-slate-900 dark:bg-[#1B2A4A] text-white'
                      : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Code2 className="w-3 h-3" />
                  <span>Code</span>
                </button>
              </div>
            ) : (
              <span className="text-xs font-mono font-medium text-slate-600 dark:text-[#8E9FBE]">
                {displayLang}
              </span>
            )}
            <span className="hidden sm:inline text-[11px] font-mono text-slate-400 dark:text-[#66789A] truncate max-w-[180px]">
              {downloadMeta.filename}
            </span>
            {hasUserEdits && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                Edited
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {isRunnableJsTs && (
              <>
                {sandboxStatus === 'running' ? (
                  <button
                    type="button"
                    onClick={handleStopJsTs}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    title="Stop sandbox execution"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRunJsTs()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
                    title={`Run ${isTsLang ? 'TypeScript' : 'JavaScript'} in isolated sandbox (Ctrl/Cmd + Enter while editing)`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Run</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsEditingCode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isEditingCode
                      ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#78AEFF] border border-[#2E7BFF]/35'
                      : 'text-slate-600 dark:text-[#A5B4CF] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#192440]'
                  }`}
                  title={isEditingCode ? 'Return to highlighted view' : 'Edit & test this code snippet'}
                >
                  {isEditingCode ? (
                    <>
                      <Code2 className="w-3.5 h-3.5" />
                      <span>Highlight</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </>
                  )}
                </button>

                {hasUserEdits && (
                  <button
                    type="button"
                    onClick={handleResetEdits}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    title="Restore original assistant snippet"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}
              </>
            )}

            {isRunnableHtml && viewMode === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={() => setViewport((v) => (v === 'desktop' ? 'mobile' : 'desktop'))}
                  className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#192440] transition-colors shrink-0"
                  title={viewport === 'desktop' ? 'Switch to mobile preview' : 'Switch to desktop preview'}
                  aria-label="Toggle preview device width"
                >
                  {viewport === 'desktop' ? (
                    <Smartphone className="w-3.5 h-3.5" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewError(null);
                    setReloadNonce((n) => n + 1);
                  }}
                  className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#192440] transition-colors shrink-0"
                  title="Restart / reload live preview"
                  aria-label="Reload live preview"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 shadow-xs"
                  title={isCanvasGame ? 'Play game in Fullscreen' : 'Open Fullscreen preview'}
                  aria-label="Fullscreen preview"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{isCanvasGame ? 'Play Fullscreen' : 'Fullscreen'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-[#A5B4CF] hover:text-slate-900 dark:hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#192440] transition-colors whitespace-nowrap shrink-0"
              title="Copy code"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[#2E7BFF] hover:bg-[#1E6BFF] px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title={`Download ${downloadMeta.filename}`}
            >
              {downloaded ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Interactive Website / App / Game Sandbox OR Editable / Highlighted Code */}
        {isRunnableHtml && viewMode === 'preview' ? (
          <div className="bg-slate-200/70 dark:bg-[#050914] p-2 sm:p-3 space-y-2">
            <div className="flex justify-center">
              <div
                className={`bg-black rounded-xl overflow-hidden border border-slate-300 dark:border-[#1E2B4A] shadow-lg transition-all duration-200 ${
                  viewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                }`}
              >
                <iframe
                  key={reloadNonce}
                  ref={inlineIframeRef}
                  title={`Live Preview: ${downloadMeta.filename}`}
                  srcDoc={srcDoc}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
                  allow="fullscreen; autoplay; gamepad"
                  allowFullScreen
                  onLoad={() => {
                    if (isCanvasGame) {
                      try {
                        inlineIframeRef.current?.contentWindow?.focus();
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  className="w-full h-[460px] sm:h-[540px] border-0 bg-[#050914] block"
                />
              </div>
            </div>

            {previewError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span className="font-mono truncate">{previewError}</span>
                </div>
                {onAskAiToFix && (
                  <button
                    type="button"
                    onClick={handleAskAiToFixPreviewError}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Fix Error</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : isRunnableJsTs && isEditingCode ? (
          <div className="relative bg-white dark:bg-[#070C19]">
            <textarea
              value={activeCode}
              onChange={(e) => setEditedCode(e.target.value)}
              onKeyDown={handleEditorKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`Edit ${displayLang} code snippet`}
              rows={Math.min(24, Math.max(6, activeCode.split('\n').length + 1))}
              className="w-full p-3.5 text-[13px] leading-relaxed font-mono bg-transparent text-slate-900 dark:text-[#E8EEF9] focus:outline-none resize-y max-h-[540px]"
            />
            <div className="flex items-center justify-between px-3.5 py-1.5 border-t border-slate-200/80 dark:border-[#17223B] bg-slate-50/90 dark:bg-[#0B1121] text-[11px] text-slate-500 dark:text-[#7E90B0]">
              <span>Press Ctrl+Enter (or Cmd+Enter) to run in sandbox</span>
              <span className="tabular-nums">{activeCode.split('\n').length} lines</span>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto p-3.5 text-[13px] leading-relaxed font-mono max-h-[540px] overflow-y-auto">
            <Highlight
              theme={isDark ? themes.nightOwl : themes.github}
              code={activeCode.replace(/\n$/, '')}
              language={displayLang as Parameters<typeof Highlight>[0]['language']}
            >
              {({ tokens, getLineProps, getTokenProps }) => (
                <pre className="!bg-transparent !m-0 !p-0">
                  {tokens.map((line, i) => (
                    <div key={i} {...getLineProps({ line })} className="table-row">
                      <span className="table-cell pr-4 select-none text-right text-slate-400 dark:text-[#445472] text-[11px] tabular-nums">
                        {i + 1}
                      </span>
                      <span className="table-cell whitespace-pre">
                        {line.map((token, key) => (
                          <span key={key} {...getTokenProps({ token })} />
                        ))}
                      </span>
                    </div>
                  ))}
                </pre>
              )}
            </Highlight>
          </div>
        )}

        {/* Sandboxed JS/TS Execution Console */}
        {isRunnableJsTs && sandboxOpen && (
          <JsSandboxConsole
            logs={sandboxLogs}
            status={sandboxStatus}
            durationMs={sandboxDurationMs}
            errorMessage={sandboxError}
            truncated={sandboxTruncated}
            isTypeScript={isTsLang}
            onClear={() => {
              setSandboxLogs([]);
              setSandboxError(undefined);
            }}
            onClose={() => {
              handleStopJsTs();
              setSandboxOpen(false);
            }}
            onAskAiToFix={onAskAiToFix ? handleAskAiToFixError : undefined}
          />
        )}
      </div>

      {/* True Viewport Fullscreen Stage via React Portal (never trapped by message CSS containment!) */}
      {fullscreenOpen &&
        isRunnableHtml &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={fullscreenStageRef}
            className="fixed inset-0 z-[9999] bg-[#040712] flex flex-col w-screen h-[100dvh]"
            role="dialog"
            aria-modal="true"
            aria-label={`Fullscreen preview: ${downloadMeta.filename}`}
          >
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[#090F20] border-b border-[#1E2B4A] text-white">
              <div className="flex items-center gap-2 min-w-0">
                <Play className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                <span className="text-xs sm:text-sm font-semibold font-display truncate">
                  APEXNOVA Live Stage · {downloadMeta.filename}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewError(null);
                    setReloadNonce((n) => n + 1);
                  }}
                  className="h-9 px-2.5 rounded-lg bg-[#14203E] hover:bg-[#1D2D54] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  title="Restart game or app"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleNativeFullscreen()}
                  className="h-9 px-2.5 rounded-lg bg-[#14203E] hover:bg-[#1D2D54] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  title={nativeFullscreen ? 'Exit browser fullscreen' : 'Expand to true monitor fullscreen'}
                >
                  {nativeFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span className="hidden sm:inline">
                    {nativeFullscreen ? 'Windowed' : 'True Fullscreen'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-9 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(false)}
                  className="h-9 px-3 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  aria-label="Close fullscreen preview"
                >
                  <X className="w-4 h-4" />
                  <span>Exit</span>
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 relative bg-[#040712]">
              <iframe
                key={`fs-${reloadNonce}`}
                ref={fullscreenIframeRef}
                title={`Fullscreen Preview: ${downloadMeta.filename}`}
                srcDoc={srcDoc}
                sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
                allow="fullscreen; autoplay; gamepad"
                allowFullScreen
                onLoad={() => {
                  try {
                    fullscreenIframeRef.current?.contentWindow?.focus();
                  } catch {
                    // ignore
                  }
                }}
                className="w-full h-full border-0 bg-[#040712] block"
              />
            </div>
            {previewError && (
              <div className="shrink-0 bg-rose-950/95 border-t border-rose-500/40 px-4 py-2 flex items-center justify-between gap-2 text-xs text-rose-100">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="font-mono truncate">{previewError}</span>
                </div>
                {onAskAiToFix && (
                  <button
                    type="button"
                    onClick={() => {
                      setFullscreenOpen(false);
                      handleAskAiToFixPreviewError();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0"
                  >
                    Auto-Fix Error
                  </button>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

const WebImageInlineCard: React.FC<{ query: string; alt: string }> = React.memo(({ query, alt }) => {
  const [image, setImage] = useState<WebImageCard | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cleaned = query.trim();
    if (cleaned.length < 2) return;
    fetchWebImages([cleaned], 1, 1)
      .then((results) => {
        if (!cancelled && results.length > 0) {
          setImage(results[0]);
        }
      })
      .catch(() => {
        // silently omit on failure
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (!image || failed) return null;

  return (
    <a
      href={image.pageUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="my-2.5 inline-flex items-center gap-3 max-w-full sm:max-w-md rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50/90 dark:bg-[#0B1224] hover:border-[#2E7BFF]/70 p-2 pr-3.5 transition-colors no-underline group/img"
    >
      <img
        src={image.imageUrl}
        alt={alt || image.title}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-24 h-20 sm:w-28 sm:h-22 rounded-xl object-cover bg-slate-200 dark:bg-[#141E36] shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-[#F4F7FC] line-clamp-2 group-hover/img:text-[#2E7BFF] transition-colors">
          {alt || image.title}
        </div>
        <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#7E90B0]">
          <span className="truncate">{image.source}</span>
          <ExternalLink className="w-3 h-3 shrink-0" />
        </div>
      </div>
    </a>
  );
});

WebImageInlineCard.displayName = 'WebImageInlineCard';

function isSafeRemoteImageUrl(src?: string): boolean {
  if (!src) return false;
  try {
    const parsed = new URL(src);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(
  ({ content, isDark, onAskAiToFix, highlightQuery = '', isActiveSearchMatch = false }) => {
    const trimmedHighlight = highlightQuery.trim();
    const hl = (nodes: React.ReactNode): React.ReactNode =>
      trimmedHighlight ? highlightReactChildren(nodes, trimmedHighlight, isActiveSearchMatch) : nodes;

    return (
      <div className="max-w-none text-[15px] leading-[1.68] text-slate-800 dark:text-[#E8EEF9] break-words space-y-3">
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={{
            h1: ({ children }) => (
              <h1 className="text-xl sm:text-2xl font-bold font-display text-slate-950 dark:text-white mt-5 mb-2.5 tracking-tight">
                {hl(children)}
              </h1>
            ),
            h2: ({ children }) => (
              <h2 className="text-lg sm:text-xl font-semibold font-display text-slate-950 dark:text-white mt-5 mb-2 tracking-tight">
                {hl(children)}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 className="text-base sm:text-lg font-semibold font-display text-slate-900 dark:text-[#F4F7FC] mt-4 mb-1.5">
                {hl(children)}
              </h3>
            ),
            p: ({ children }) => <p className="leading-[1.7] text-slate-800 dark:text-[#E2EAF7]">{hl(children)}</p>,
            strong: ({ children }) => (
              <strong className="apex-entity-highlight font-semibold">{hl(children)}</strong>
            ),
            ul: ({ children }) => <ul className="list-disc pl-5 space-y-1.5 marker:text-[#2E7BFF]">{children}</ul>,
            ol: ({ children }) => (
              <ol className="list-decimal pl-5 space-y-1.5 marker:text-slate-500 dark:marker:text-[#8E9FBE] tabular-nums">
                {children}
              </ol>
            ),
            li: ({ children }) => <li className="leading-[1.65]">{hl(children)}</li>,
            blockquote: ({ children }) => (
              <blockquote className="my-3 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0D1426] px-4 py-3 text-slate-700 dark:text-[#C5D2E8] italic">
                {hl(children)}
              </blockquote>
            ),
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#1D64E8] dark:text-[#5B9BFF] hover:underline font-medium break-all"
              >
                <span>{hl(children)}</span>
                <ExternalLink className="w-3 h-3 shrink-0 inline" />
              </a>
            ),
            img: ({ src, alt }) => {
              if (typeof src === 'string' && src.startsWith('web-image:')) {
                const query = decodeURIComponent(src.slice('web-image:'.length)).trim();
                return <WebImageInlineCard query={query} alt={alt || query} />;
              }
              if (!isSafeRemoteImageUrl(src)) {
                return null;
              }
              return (
                <img
                  src={src}
                  alt={alt || 'Web image'}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="my-2.5 max-h-64 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] object-cover shadow-xs"
                />
              );
            },
            hr: () => <hr className="my-5 border-slate-200 dark:border-[#1C2742]" />,
            table: ({ children }) => (
              <div className="my-4 w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1C2742]">
                <table className="w-full text-left border-collapse text-sm tabular-nums">{children}</table>
              </div>
            ),
            thead: ({ children }) => (
              <thead className="bg-slate-100/90 dark:bg-[#0F172B] border-b border-slate-200 dark:border-[#1C2742]">
                {children}
              </thead>
            ),
            th: ({ children }) => (
              <th className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] whitespace-nowrap">
                {hl(children)}
              </th>
            ),
            td: ({ children }) => (
              <td className="px-3.5 py-2.5 text-sm text-slate-700 dark:text-[#D9E3F5] border-t border-slate-100 dark:border-[#17213A]">
                {hl(children)}
              </td>
            ),
            code: ({ className, children, ...props }) => {
              const match = /language-([\w-]+)/.exec(className || '');
              const text = String(children ?? '');
              const isBlock = Boolean(match) || text.includes('\n');
              if (!isBlock) {
                return (
                  <code
                    className="px-1.5 py-0.5 rounded-md text-[13px] font-mono bg-slate-100 dark:bg-[#131D36] text-slate-900 dark:text-[#A9C7FF] border border-slate-200/70 dark:border-[#1E2B4A]"
                    {...props}
                  >
                    {hl(children)}
                  </code>
                );
              }
              return (
                <CodeBlock
                  language={match?.[1] ?? 'text'}
                  code={text}
                  isDark={isDark}
                  onAskAiToFix={onAskAiToFix}
                />
              );
            },
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    );
  }
);

MarkdownRenderer.displayName = 'MarkdownRenderer';
