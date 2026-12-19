import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  Flag,
  Folder,
  FolderArchive,
  FolderGit2,
  Gamepad2,
  Globe,
  History,
  Laptop,
  Layers,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { PublishToUrlModal } from './PublishToUrlModal';
import type {
  GitHubSyncConfig,
  StudioAIResponse,
  StudioAction,
  StudioBuildLogEntry,
  StudioCheckpoint,
  StudioFile,
} from '../types/apex';
import {
  downloadStudioProjectZip,
  executeStudioCodeInSandbox,
  requestStudioCodeAssist,
  type StudioSandboxExecutionResult,
} from '../lib/aiClient';
import { getPromptAvoidanceRules, recordFailureLesson } from '../lib/errorLearning';
import {
  createSafeId,
  loadStudioCheckpoints,
  loadStudioFiles,
  saveStudioCheckpoints,
  saveStudioFiles,
} from '../lib/storage';
import { saveOfflineWorkspaceSnapshot } from '../lib/offlineVault';
import {
  WEB_3D_TEMPLATES,
  resolveWeb3DTemplateById,
  type Web3DTemplate,
} from '../data/web3dTemplates';

interface ApexStudioModalProps {
  open: boolean;
  onClose: () => void;
  scopeKey: string;
  initialPrompt?: string;
  gitHubConfig?: GitHubSyncConfig | null;
  onOpenGitHubSync?: (currentFiles: StudioFile[], projectName: string) => void;
  externalFiles?: { nonce: number; files: StudioFile[]; projectName?: string } | null;
  onBuildStateChange?: (
    busy: boolean,
    label: string,
    completedMessage?: string,
    progress?: number,
    logs?: StudioBuildLogEntry[]
  ) => void;
  onOpenWaitingArcade?: () => void;
  idToken?: string | null;
  displayName?: string;
  onRequireSignIn?: () => void;
}

interface ConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error' | 'pass';
  message: string;
  time: string;
}

interface PendingApproval {
  title: string;
  detail: string;
  confirmLabel: string;
  onApprove: () => void;
}

const DEFAULT_STUDIO_FILES: StudioFile[] = [
  {
    path: 'index.html',
    language: 'html',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ApexNova Studio Starter</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="shell">
    <header class="hero">
      <p class="eyebrow">APEXNOVA STUDIO</p>
      <h1>Build anything at Principal-Engineer speed.</h1>
      <p class="sub">Describe a website, interactive SaaS dashboard, full-stack UI, or playable HTML5 game in the AI Build Assistant on the left. Every change creates a restorable Checkpoint.</p>
      <div class="actions">
        <button id="pulseBtn" class="btn-primary">Run Live Counter</button>
        <span id="counterVal" class="counter">0 clicks</span>
      </div>
    </header>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
  },
  {
    path: 'styles.css',
    language: 'css',
    content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: radial-gradient(circle at top, #132145 0%, #060913 70%);
  color: #f4f7fc;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}
.shell { max-width: 680px; width: 100%; }
.hero {
  background: rgba(12, 19, 38, 0.88);
  border: 1px solid rgba(56, 130, 255, 0.25);
  border-radius: 20px;
  padding: 40px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
}
.eyebrow { color: #5aa3ff; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; margin-bottom: 12px; }
h1 { font-size: clamp(28px, 4vw, 40px); line-height: 1.15; margin-bottom: 14px; }
.sub { color: #9eb0d0; line-height: 1.6; margin-bottom: 28px; }
.actions { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.btn-primary {
  background: #2e7bff; color: #fff; border: none; border-radius: 12px;
  padding: 12px 20px; font-size: 14px; font-weight: 600; cursor: pointer;
  transition: transform 0.12s ease, background 0.15s ease;
}
.btn-primary:hover { background: #1e6bff; transform: translateY(-1px); }
.counter { font-family: ui-monospace, monospace; font-size: 14px; color: #7dd3fc; }`,
  },
  {
    path: 'app.js',
    language: 'javascript',
    content: `const btn = document.getElementById('pulseBtn');
const counter = document.getElementById('counterVal');
let count = 0;

if (btn && counter) {
  btn.addEventListener('click', () => {
    count += 1;
    counter.textContent = count + (count === 1 ? ' click' : ' clicks');
    console.log('ApexNova Studio counter updated:', count);
  });
}`,
  },
];

const STARTER_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: '3D Product Website',
    prompt:
      'Build a Webild-grade interactive Three.js 3D product launch website for a luxury wireless smartwatch with a composite multi-part 3D watch model, giant display typography layered behind the 3D canvas, RoomEnvironment metallic reflections, 3 finish swatches, and responsive spec sections.',
  },
  {
    label: 'SaaS Landing Page',
    prompt:
      'Build a sleek, conversion-ready SaaS startup landing page with an animated hero, interactive monthly/annual pricing switcher, live ROI calculator, FAQ accordion, and working waitlist form.',
  },
  {
    label: 'Playable Space Game',
    prompt:
      'Build a smooth 60fps HTML5 Canvas Neon Starfighter arcade game with keyboard & touch controls, enemy waves, particle explosions, synthesized Web Audio sound effects, and local high score.',
  },
  {
    label: 'Analytics Dashboard',
    prompt:
      'Build an interactive Financial & KPI Analytics Dashboard with live Canvas charts, timeframe filters, sortable transaction table, dark/light theme switcher, and CSV export button.',
  },
];

const QUICK_ACTIONS: Array<{ id: StudioAction; label: string; defaultPrompt: string }> = [
  { id: 'edit', label: 'Apply Edit', defaultPrompt: 'Update the current project files cleanly with my requested changes.' },
  { id: 'generate', label: 'Build Fresh', defaultPrompt: 'Build this project cleanly from scratch with polished responsive design.' },
  { id: 'debug', label: 'Debug & Fix', defaultPrompt: 'Find and fix all bugs, edge cases, and runtime errors in the project.' },
  { id: 'refactor', label: 'Refactor', defaultPrompt: 'Refactor the codebase for cleaner architecture, performance, and accessibility.' },
  { id: 'tests', label: 'Write Tests', defaultPrompt: 'Write comprehensive runnable unit tests covering edge cases and core logic.' },
  { id: 'audit', label: 'Security Audit', defaultPrompt: 'Audit the project for XSS, accessibility, and performance issues, and fix them.' },
  { id: 'explain', label: 'Explain Code', defaultPrompt: 'Explain the architecture, data flow, and key design choices in this codebase.' },
];

function bundleStudioPreviewHtml(files: StudioFile[], runVerification = false): string {
  const htmlFile =
    files.find((f) => f.path.toLowerCase() === 'index.html') ||
    files.find((f) => f.path.toLowerCase().endsWith('.html'));

  const cssFiles = files.filter((f) => f.path.toLowerCase().endsWith('.css'));
  const jsFiles = files.filter(
    (f) =>
      (f.path.toLowerCase().endsWith('.js') || f.path.toLowerCase().endsWith('.mjs')) &&
      !f.path.toLowerCase().includes('test')
  );

  const consoleBridge = `<script>
(function(){
  // Safe in-memory localStorage / sessionStorage polyfill inside opaque sandboxed iframe
  function ensureStorage(name){
    try {
      var s = window[name];
      s.setItem('__apex_probe__', '1');
      s.removeItem('__apex_probe__');
    } catch(e){
      var store = Object.create(null);
      var mem = {
        getItem: function(k){ return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
        setItem: function(k, v){ store[String(k)] = String(v); },
        removeItem: function(k){ delete store[String(k)]; },
        clear: function(){ store = Object.create(null); },
        key: function(i){ var ks = Object.keys(store); return ks[i] || null; },
        get length(){ return Object.keys(store).length; }
      };
      try { Object.defineProperty(window, name, { value: mem, configurable: true, writable: true }); } catch(e2){}
    }
  }
  ensureStorage('localStorage');
  ensureStorage('sessionStorage');

  window.addEventListener('keydown', function(e){
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Spacebar'].indexOf(e.key) !== -1) {
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('pointerdown', function(){
    try { window.focus(); } catch(e){}
  }, { passive: true });

  var errCount = 0;
  function send(level, args) {
    try {
      var msg = Array.prototype.slice.call(args).map(function(a){
        if (typeof a === 'object') { try { return JSON.stringify(a); } catch(e){ return String(a); } }
        return String(a);
      }).join(' ');
      parent.postMessage({ type: 'apexnova-studio-console', level: level, message: msg }, '*');
    } catch(e){}
  }
  var origLog = console.log, origWarn = console.warn, origErr = console.error;
  console.log = function(){ send('log', arguments); origLog.apply(console, arguments); };
  console.warn = function(){ send('warn', arguments); origWarn.apply(console, arguments); };
  console.error = function(){ errCount++; send('error', arguments); origErr.apply(console, arguments); };
  window.addEventListener('error', function(ev){
    errCount++;
    send('error', [ev.message + (ev.lineno ? ' (line ' + ev.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(ev){
    errCount++;
    send('error', ['Unhandled Promise Rejection: ' + (ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason))]);
  });
  ${
    runVerification
      ? `window.addEventListener('load', function(){
    setTimeout(function(){
      var bodyTextLen = (document.body && document.body.innerText ? document.body.innerText.trim().length : 0);
      var interactiveCount = document.querySelectorAll('button,a,input,select,textarea,canvas').length;
      var brokenImgs = Array.prototype.slice.call(document.querySelectorAll('img')).filter(function(i){ return !i.complete || i.naturalWidth === 0; }).length;
      var overflowX = document.documentElement.scrollWidth > window.innerWidth + 4;
      send(errCount === 0 ? 'pass' : 'error', ['[Sandbox Verify] Runtime errors: ' + errCount + ' | Rendered chars: ' + bodyTextLen + ' | Interactive controls: ' + interactiveCount]);
      if (brokenImgs > 0) send('warn', ['[Sandbox Verify] ' + brokenImgs + ' image(s) failed to load.']);
      if (overflowX) send('warn', ['[Sandbox Verify] Horizontal overflow detected at current viewport width.']);
      if (errCount === 0 && brokenImgs === 0 && !overflowX && bodyTextLen > 0) {
        send('pass', ['[Sandbox Verify] All DOM, responsiveness & script checks passed cleanly.']);
      }
    }, 320);
  });`
      : ''
  }
})();
</script>`;

  const inlineStyles = cssFiles.map((f) => `<style data-file="${f.path}">\n${f.content}\n</style>`).join('\n');
  const inlineScripts = jsFiles
    .map((f) => `<script data-file="${f.path}">\n${f.content}\n</script>`)
    .join('\n');

  if (!htmlFile) {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">${consoleBridge}${inlineStyles}</head><body style="background:#060913;color:#e2e8f0;font-family:sans-serif;padding:24px;"><h3>No index.html in workspace</h3><p>Add an index.html file or ask ApexNova Studio to build a web app.</p>${inlineScripts}</body></html>`;
  }

  // Inline referenced CSS & JS files IN-PLACE so exact HTML <script> dependency order is preserved!
  let html = htmlFile.content;
  const inlinedCss = new Set<string>();
  const inlinedJs = new Set<string>();

  for (const css of cssFiles) {
    const escaped = css.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<link[^>]+href=["'](?:\\./|/)?${escaped}["'][^>]*>`, 'gi');
    if (regex.test(html)) {
      inlinedCss.add(css.path);
      html = html.replace(
        regex,
        () => `<style data-file="${css.path}">\n${css.content}\n</style>`
      );
    }
  }

  const isEsmSource = (src: string) =>
    /^\s*import\s+(?:[\w*{}\s,]+\s+from\s+)?['"][^'"]+['"]/m.test(src) ||
    /^\s*export\s+(?:default\s+|const\s+|let\s+|var\s+|function\s+|class\s+|\{)/m.test(src);

  for (const js of jsFiles) {
    const escaped = js.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `<script([^>]+)src=["'](?:\\./|/)?${escaped}["']([^>]*)>\\s*</script>`,
      'gi'
    );
    if (regex.test(html)) {
      inlinedJs.add(js.path);
      html = html.replace(regex, (fullMatch) => {
        const useModule = /type\s*=\s*["']module["']/i.test(fullMatch) || isEsmSource(js.content);
        const typeAttr = useModule ? ' type="module"' : '';
        return `<script${typeAttr} data-file="${js.path}">\n${js.content}\n</script>`;
      });
    }
  }

  const remainingStyles = cssFiles
    .filter((f) => !inlinedCss.has(f.path))
    .map((f) => `<style data-file="${f.path}">\n${f.content}\n</style>`)
    .join('\n');

  const remainingScripts = jsFiles
    .filter((f) => !inlinedJs.has(f.path))
    .map((f) => {
      const typeAttr = isEsmSource(f.content) ? ' type="module"' : '';
      return `<script${typeAttr} data-file="${f.path}">\n${f.content}\n</script>`;
    })
    .join('\n');

  if (html.includes('</head>')) {
    html = html.replace('</head>', () => `${consoleBridge}\n${remainingStyles}\n</head>`);
  } else {
    html = `${consoleBridge}\n${remainingStyles}\n${html}`;
  }

  if (remainingScripts) {
    if (html.includes('</body>')) {
      html = html.replace('</body>', () => `${remainingScripts}\n</body>`);
    } else {
      html = `${html}\n${remainingScripts}`;
    }
  }

  return html;
}

export const ApexStudioModal: React.FC<ApexStudioModalProps> = ({
  open,
  onClose,
  scopeKey,
  initialPrompt,
  gitHubConfig,
  onOpenGitHubSync,
  externalFiles,
  onBuildStateChange,
  onOpenWaitingArcade,
  idToken = null,
  displayName,
  onRequireSignIn,
}) => {
  const [files, setFiles] = useState<StudioFile[]>(() => {
    const saved = loadStudioFiles(scopeKey);
    return saved && saved.length > 0 ? saved : DEFAULT_STUDIO_FILES;
  });
  const [checkpoints, setCheckpoints] = useState<StudioCheckpoint[]>(() =>
    loadStudioCheckpoints(scopeKey)
  );
  const [expandedCheckpointId, setExpandedCheckpointId] = useState<string | null>(null);
  const [activePath, setActivePath] = useState<string>('index.html');
  const [projectName, setProjectName] = useState('apexnova-studio-app');
  const [rightMode, setRightMode] = useState<'preview' | 'code' | 'split' | 'analytics' | 'artifacts' | 'database'>('preview');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewKey, setPreviewKey] = useState(0);
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [verifyOnReload, setVerifyOnReload] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const [sandboxRunning, setSandboxRunning] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<StudioSandboxExecutionResult | null>(null);

  // Copilot / AI Builder state
  const [copilotPrompt, setCopilotPrompt] = useState(initialPrompt || '');
  const [copilotAction, setCopilotAction] = useState<StudioAction>('edit');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [lastAIResult, setLastAIResult] = useState<StudioAIResponse | null>(null);
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);
  const [restoredNotice, setRestoredNotice] = useState<string | null>(null);

  // File creation & UI feedback
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [show3DTemplatesDrawer, setShow3DTemplatesDrawer] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [editedFilesExpanded, setEditedFilesExpanded] = useState(false);
  const [buildElapsedSec, setBuildElapsedSec] = useState(0);
  const [mobilePane, setMobilePane] = useState<'chat' | 'workspace'>('chat');

  useEffect(() => {
    if (!copilotLoading) {
      setBuildElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setBuildElapsedSec(Math.max(1, Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [copilotLoading]);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const lastExternalNonceRef = useRef<number>(0);

  const handleLoad3DTemplate = async (tpl: Web3DTemplate) => {
    const resolved = await resolveWeb3DTemplateById(tpl.id).catch(() => tpl);
    const clonedFiles = resolved.files.map((f) => ({ ...f }));
    setFiles(clonedFiles);
    setActivePath(clonedFiles.some((f) => f.path === 'scene.js') ? 'scene.js' : 'index.html');
    setProjectName(resolved.id);
    setRightMode('preview');
    setConsoleLogs([]);
    setPreviewKey((k) => k + 1);
    setCopilotPrompt(resolved.promptHint);
    setCopilotAction('edit');
    setShow3DTemplatesDrawer(false);
    const cp: StudioCheckpoint = {
      id: createSafeId('cp'),
      label: `3D Template: ${tpl.name}`,
      summary: tpl.tagline,
      prompt: tpl.promptHint,
      createdAt: Date.now(),
      changedPaths: clonedFiles.map((f) => f.path),
      files: clonedFiles,
    };
    setCheckpoints((prev) => [cp, ...prev.slice(0, 19)]);
    setRestoredNotice(`Loaded 3D Website Template: ${tpl.name}`);
  };

  // Sync native Fullscreen API state (supports standard + webkit prefix)
  useEffect(() => {
    const syncFullscreenState = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement ||
        null;
      setIsNativeFullscreen(Boolean(fsEl && previewStageRef.current && fsEl === previewStageRef.current));
    };
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
    };
  }, []);

  const handleRunInVmSandbox = async () => {
    if (sandboxRunning) return;
    setSandboxRunning(true);
    setShowConsole(true);
    const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const entryCandidate =
      /\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(activePath) ? activePath : undefined;

    try {
      const res = await executeStudioCodeInSandbox({
        files,
        entryFile: entryCandidate,
        timeoutMs: 2500,
      });
      setSandboxResult(res);
      const nextEntries: ConsoleEntry[] = [
        {
          id: `vm_hdr_${Date.now()}`,
          level: res.ok ? 'pass' : 'error',
          message: `[Isolated VM Sandbox · ${res.entryFile} · ${res.durationMs}ms] ${
            res.ok
              ? res.testResults.length > 0
                ? `PASSED (${res.testsPassed}/${res.testResults.length} tests)`
                : 'Executed cleanly with 0 runtime errors'
              : res.error || 'Execution failed'
          }`,
          time: nowTime(),
        },
        ...res.stdout.map((line, i) => ({
          id: `vm_out_${Date.now()}_${i}`,
          level: 'log' as const,
          message: line,
          time: nowTime(),
        })),
        ...res.testResults.map((tc, i) => ({
          id: `vm_tc_${Date.now()}_${i}`,
          level: tc.passed ? ('pass' as const) : ('error' as const),
          message: `${tc.passed ? 'PASS' : 'FAIL'} ${tc.name} (${tc.durationMs}ms)${
            tc.error ? ` — ${tc.error}` : ''
          }`,
          time: nowTime(),
        })),
        ...res.stderr.map((line, i) => ({
          id: `vm_err_${Date.now()}_${i}`,
          level: 'error' as const,
          message: line,
          time: nowTime(),
        })),
      ];
      setConsoleLogs((prev) => [...prev, ...nextEntries].slice(-120));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Isolated VM Sandbox request failed.';
      setConsoleLogs((prev) =>
        [
          ...prev,
          {
            id: `vm_fail_${Date.now()}`,
            level: 'error' as const,
            message: `[Isolated VM Sandbox] ${msg}`,
            time: nowTime(),
          },
        ].slice(-120)
      );
    } finally {
      setSandboxRunning(false);
    }
  };

  const handleTogglePreviewFullscreen = async () => {
    const docWithWebkit = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const activeFsEl = document.fullscreenElement || docWithWebkit.webkitFullscreenElement || null;

    // Exit active native fullscreen or portal fallback
    if (activeFsEl) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (docWithWebkit.webkitExitFullscreen) {
          await docWithWebkit.webkitExitFullscreen();
        }
      } catch {
        // Ignore exit error
      }
      setIsNativeFullscreen(false);
      setPreviewFullscreen(false);
      return;
    }

    if (previewFullscreen) {
      setPreviewFullscreen(false);
      return;
    }

    // Ensure preview pane is mounted before requesting native Fullscreen API
    if (rightMode === 'code') {
      setRightMode('preview');
      setPreviewFullscreen(true);
      return;
    }

    const stageEl = previewStageRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (stageEl) {
      try {
        if (typeof stageEl.requestFullscreen === 'function') {
          await stageEl.requestFullscreen();
          setIsNativeFullscreen(true);
          return;
        }
        if (typeof stageEl.webkitRequestFullscreen === 'function') {
          await stageEl.webkitRequestFullscreen();
          setIsNativeFullscreen(true);
          return;
        }
      } catch {
        // Gracefully fall back to viewport portal fullscreen when blocked by outer iframe policy
      }
    }
    setPreviewFullscreen(true);
  };

  useEffect(() => {
    const saved = loadStudioFiles(scopeKey);
    if (saved && saved.length > 0) {
      setFiles(saved);
      setActivePath(saved.find((f) => f.path === 'index.html')?.path || saved[0].path);
    }
    setCheckpoints(loadStudioCheckpoints(scopeKey));
  }, [scopeKey]);

  useEffect(() => {
    if (
      externalFiles &&
      externalFiles.nonce > lastExternalNonceRef.current &&
      externalFiles.files.length > 0
    ) {
      lastExternalNonceRef.current = externalFiles.nonce;
      setFiles(externalFiles.files);
      const nextActive =
        externalFiles.files.find((f) => f.path.toLowerCase() === 'index.html')?.path ||
        externalFiles.files[0].path;
      setActivePath(nextActive);
      if (externalFiles.projectName) {
        setProjectName(externalFiles.projectName);
      }
      const importedCheckpoint: StudioCheckpoint = {
        id: createSafeId('cp'),
        label: `Imported from Chat`,
        summary: `Loaded ${externalFiles.files.length} file(s) from conversation`,
        prompt: externalFiles.projectName || 'Chat import',
        files: externalFiles.files.map((f) => ({ ...f })),
        changedPaths: externalFiles.files.map((f) => f.path),
        createdAt: Date.now(),
      };
      setCheckpoints((prev) => [importedCheckpoint, ...prev].slice(0, 20));
      setConsoleLogs([]);
      setPreviewKey((k) => k + 1);
    }
  }, [externalFiles]);

  useEffect(() => {
    if (initialPrompt && open) {
      setCopilotPrompt(initialPrompt);
      setCopilotAction('generate');
    }
  }, [initialPrompt, open]);

  useEffect(() => {
    saveStudioFiles(scopeKey, files);
    void saveOfflineWorkspaceSnapshot({
      id: `studio_${scopeKey}`,
      scopeKey,
      title: projectName || 'ApexNova Studio Project',
      files,
      updatedAt: Date.now(),
      unsynced: true,
    });
  }, [scopeKey, files, projectName]);

  useEffect(() => {
    saveStudioCheckpoints(scopeKey, checkpoints);
  }, [scopeKey, checkpoints]);

  // Listen for console/runtime/verification messages from sandboxed iframe
  useEffect(() => {
    if (!open) return;
    const onMessage = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'apexnova-studio-console') {
        const level: ConsoleEntry['level'] =
          ev.data.level === 'error' || ev.data.level === 'warn' || ev.data.level === 'pass'
            ? ev.data.level
            : 'log';
        const entry: ConsoleEntry = {
          id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          level,
          message: String(ev.data.message ?? '').slice(0, 600),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        };
        setConsoleLogs((prev) => [...prev.slice(-39), entry]);
        if (level === 'error' || level === 'pass') {
          setShowConsole(true);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) || files[0],
    [files, activePath]
  );

  const bundledHtml = useMemo(
    () => bundleStudioPreviewHtml(files, verifyOnReload),
    [files, verifyOnReload]
  );

  const errorCount = useMemo(
    () => consoleLogs.filter((c) => c.level === 'error').length,
    [consoleLogs]
  );

  const [buildProgress, setBuildProgress] = useState(0);
  const [buildLogs, setBuildLogs] = useState<StudioBuildLogEntry[]>([]);
  const buildTimersRef = useRef<number[]>([]);

  const clearBuildTimers = () => {
    for (const id of buildTimersRef.current) {
      window.clearTimeout(id);
    }
    buildTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearBuildTimers();
  }, []);

  if (!open) return null;

  const updateActiveFileContent = (nextContent: string) => {
    if (!activeFile) return;
    setFiles((prev) =>
      prev.map((f) => (f.path === activeFile.path ? { ...f, content: nextContent } : f))
    );
  };

  const handleAddFile = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFileName.trim().replace(/^\/+/, '').replace(/\.\./g, '');
    if (!clean) return;
    if (files.some((f) => f.path === clean)) {
      setActivePath(clean);
      setCreatingFile(false);
      setNewFileName('');
      return;
    }
    const ext = clean.split('.').pop()?.toLowerCase() || 'txt';
    const langMap: Record<string, string> = {
      html: 'html',
      css: 'css',
      js: 'javascript',
      ts: 'typescript',
      tsx: 'typescript',
      py: 'python',
      json: 'json',
      md: 'markdown',
    };
    const next: StudioFile = {
      path: clean,
      language: langMap[ext] || ext,
      content: '',
    };
    setFiles((prev) => [...prev, next]);
    setActivePath(clean);
    setCreatingFile(false);
    setNewFileName('');
  };

  const requestDeleteFile = (path: string) => {
    if (files.length <= 1) return;
    setPendingApproval({
      title: `Delete "${path}"?`,
      detail: 'Human-in-the-Loop confirmation: deleting a file removes it from the active workspace (you can still restore earlier Checkpoints).',
      confirmLabel: `Delete ${path}`,
      onApprove: () => {
        const remaining = files.filter((f) => f.path !== path);
        setFiles(remaining);
        if (activePath === path && remaining[0]) {
          setActivePath(remaining[0].path);
        }
        setPendingApproval(null);
      },
    });
  };

  const executeCopilotRun = async (action: StudioAction, finalPrompt: string, clearInput: boolean) => {
    clearBuildTimers();
    setCopilotLoading(true);
    setCopilotError(null);
    setPendingApproval(null);

    const nowStamp = () =>
      new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const actionVerb =
      action === 'generate'
        ? 'Building fresh project'
        : action === 'debug'
        ? 'Diagnosing & fixing errors'
        : action === 'refactor'
        ? 'Refactoring architecture'
        : action === 'audit'
        ? 'Auditing codebase'
        : action === 'tests'
        ? 'Writing automated tests'
        : action === 'explain'
        ? 'Explaining architecture'
        : 'Applying studio edits';

    const stagePlan: Array<{ delayMs: number; pct: number; label: string; log: string }> = [
      {
        delayMs: 0,
        pct: 12,
        label: `${actionVerb} — parsing prompt & ${action === 'generate' ? 'clean blueprint' : `${files.length} workspace file(s)`}`,
        log: `Analyzed prompt (${finalPrompt.slice(0, 64)}${finalPrompt.length > 64 ? '…' : ''})`,
      },
      {
        delayMs: 1400,
        pct: 32,
        label: 'Architecting multi-file structure, state engine & controls…',
        log: 'Designed module layout, responsive viewport & interaction architecture',
      },
      {
        delayMs: 3600,
        pct: 58,
        label: 'Synthesizing complete runnable HTML, CSS & JavaScript…',
        log: 'Generating full runnable source code with zero placeholders',
      },
      {
        delayMs: 6800,
        pct: 78,
        label: 'Running static syntax checks & sandbox asset validation…',
        log: 'Verifying script execution order, DOM bindings & responsive layout',
      },
      {
        delayMs: 10500,
        pct: 90,
        label: 'Finalizing bundle & preparing restorable Checkpoint…',
        log: 'Packaging multi-file output for instant live sandbox preview',
      },
    ];

    let liveLogs: StudioBuildLogEntry[] = [
      { id: createSafeId('log'), time: nowStamp(), message: stagePlan[0].log, status: 'active' },
    ];
    setBuildProgress(stagePlan[0].pct);
    setBuildLogs(liveLogs);
    onBuildStateChange?.(true, stagePlan[0].label, undefined, stagePlan[0].pct, liveLogs);

    for (let s = 1; s < stagePlan.length; s++) {
      const stage = stagePlan[s];
      const timerId = window.setTimeout(() => {
        liveLogs = [
          ...liveLogs.map((l) => (l.status === 'active' ? { ...l, status: 'done' as const } : l)),
          { id: createSafeId('log'), time: nowStamp(), message: stage.log, status: 'active' },
        ];
        setBuildProgress(stage.pct);
        setBuildLogs(liveLogs);
        onBuildStateChange?.(true, stage.label, undefined, stage.pct, liveLogs);
      }, stage.delayMs);
      buildTimersRef.current.push(timerId);
    }

    let completedMsg = '';
    try {
      const recentErrors = consoleLogs
        .filter((c) => c.level === 'error')
        .map((c) => c.message);

      const res = await requestStudioCodeAssist({
        action,
        prompt: finalPrompt,
        files: action === 'generate' ? [] : files,
        activeFilePath: activeFile?.path,
        consoleErrors: recentErrors,
        avoidanceLessons: getPromptAvoidanceRules(scopeKey, ['game', 'code']),
      });

      clearBuildTimers();
      setLastAIResult(res);

      let updatedFileCount = files.length;
      if (res.files && res.files.length > 0) {
        let nextFiles: StudioFile[];
        if (action === 'generate') {
          nextFiles = res.files;
          const nextActive =
            res.files.find((f) => f.path === 'index.html')?.path || res.files[0].path;
          setActivePath(nextActive);
        } else {
          const map = new Map<string, StudioFile>(files.map((f) => [f.path, f]));
          for (const updated of res.files) {
            map.set(updated.path, updated);
          }
          nextFiles = Array.from(map.values());
          if (res.changedPaths[0]) {
            setActivePath(res.changedPaths[0]);
          }
        }
        updatedFileCount = nextFiles.length;
        setFiles(nextFiles);

        const nextCheckpoint: StudioCheckpoint = {
          id: createSafeId('cp'),
          label: `Checkpoint ${checkpoints.length + 1}`,
          summary: res.summary || 'Updated application code',
          prompt: finalPrompt.slice(0, 140),
          files: nextFiles.map((f) => ({ ...f })),
          changedPaths:
            res.changedPaths.length > 0 ? res.changedPaths : res.files.map((f) => f.path),
          createdAt: Date.now(),
        };
        setCheckpoints((prev) => [nextCheckpoint, ...prev].slice(0, 20));
        setConsoleLogs([]);
        setVerifyOnReload(true);
        setPreviewKey((k) => k + 1);
      }
      if (clearInput) {
        setCopilotPrompt('');
      }
      completedMsg = res.summary
        ? `Studio build finished: ${res.summary}`
        : 'Your ApexNova Studio build is ready!';

      const qaSummary = res.verification
        ? res.verification.passed
          ? ` · QA ${res.verification.score}/100 passed${res.verification.autoRepaired ? ' (auto-repaired)' : ''}`
          : ` · QA ${res.verification.score}/100 (review alerts)`
        : '';

      liveLogs = [
        ...liveLogs.map((l) => (l.status === 'active' ? { ...l, status: 'done' as const } : l)),
        {
          id: createSafeId('log'),
          time: nowStamp(),
          message: `Build complete — ${updatedFileCount} file(s) V8-checked${qaSummary}`,
          status: 'done',
        },
      ];
      setBuildProgress(100);
      setBuildLogs(liveLogs);
      onBuildStateChange?.(false, '', completedMsg, 100, liveLogs);
    } catch (err) {
      clearBuildTimers();
      const errMsg = err instanceof Error ? err.message : 'ApexNova Studio failed to respond.';
      setCopilotError(errMsg);
      liveLogs = [
        ...liveLogs.map((l) => (l.status === 'active' ? { ...l, status: 'error' as const } : l)),
        { id: createSafeId('log'), time: nowStamp(), message: `Build failed: ${errMsg}`, status: 'error' },
      ];
      setBuildLogs(liveLogs);
      onBuildStateChange?.(false, '', undefined, buildProgress, liveLogs);
    } finally {
      clearBuildTimers();
      setCopilotLoading(false);
    }
  };

  const runCopilot = async (actionOverride?: StudioAction, promptOverride?: string) => {
    const action = actionOverride ?? copilotAction;
    const presetDefault =
      QUICK_ACTIONS.find((q) => q.id === action)?.defaultPrompt || 'Update the project cleanly.';
    const finalPrompt = (promptOverride ?? copilotPrompt).trim() || presetDefault;
    const clearInput = !promptOverride;

    // Human-in-the-Loop approval gate before wiping an already-modified multi-file workspace with Build Fresh
    if (action === 'generate' && checkpoints.length > 0) {
      setPendingApproval({
        title: 'Approve fresh app rebuild?',
        detail: `Building fresh will replace all ${files.length} current files. Your current work remains safe in Checkpoint history.`,
        confirmLabel: 'Approve & Build Fresh',
        onApprove: () => {
          void executeCopilotRun(action, finalPrompt, clearInput);
        },
      });
      return;
    }

    await executeCopilotRun(action, finalPrompt, clearInput);
  };

  const handleRestoreCheckpoint = (cp: StudioCheckpoint) => {
    if (!cp.files.length) return;
    setFiles(cp.files.map((f) => ({ ...f })));
    const nextActive = cp.files.find((f) => f.path === 'index.html')?.path || cp.files[0].path;
    setActivePath(nextActive);
    setConsoleLogs([]);
    setVerifyOnReload(false);
    setPreviewKey((k) => k + 1);
    setRestoredNotice(`Restored ${cp.label}`);
    window.setTimeout(() => setRestoredNotice(null), 2400);
  };

  const handleRunSandboxVerify = () => {
    setConsoleLogs([]);
    setShowConsole(true);
    setVerifyOnReload(true);
    setPreviewKey((k) => k + 1);
  };

  const handleDownloadSingleHtml = () => {
    const cleanHtml = bundleStudioPreviewHtml(files, false);
    const blob = new Blob([cleanHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'apexnova-app'}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadStudioProjectZip(projectName, files);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'ZIP export failed.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyActive = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleOpenPreviewTab = () => {
    const cleanHtml = bundleStudioPreviewHtml(files, false);
    const blob = new Blob([cleanHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const viewportWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px] mx-auto border-x border-slate-300 dark:border-[#1E2B4A]'
      : viewport === 'tablet'
      ? 'max-w-[768px] mx-auto border-x border-slate-300 dark:border-[#1E2B4A]'
      : 'w-full';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#060913] text-slate-900 dark:text-[#F4F7FC]"
      role="dialog"
      aria-modal="true"
      aria-label="ApexNova Split-Screen App Studio"
    >
      {/* AI Studio-Inspired Top Bar (Preserving Exact ApexNova Palette) */}
      <header className="shrink-0 h-14 px-3 sm:px-4 border-b border-slate-200 dark:border-[#18223C] bg-white dark:bg-[#090F1E] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#D9E3F5] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Chat</span>
          </button>
          <div className="w-7 h-7 rounded-lg bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#68A2FF] flex items-center justify-center shrink-0">
            <Code2 className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-sm whitespace-nowrap truncate">
            APEXNOVA Studio
          </span>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            aria-label="Project name"
            className="hidden md:block w-44 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] text-xs font-mono text-slate-700 dark:text-[#C5D2E8] focus:outline-none focus:border-[#2E7BFF]"
          />
        </div>

        {/* Right Actions: Verify, GitHub Sync, HTML, ZIP */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRunSandboxVerify}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 text-xs font-semibold whitespace-nowrap transition-colors"
            title="Run automated DOM, script & responsiveness verification in sandbox"
          >
            <Play className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Verify Sandbox</span>
          </button>

          {onOpenGitHubSync && (
            <button
              type="button"
              onClick={() => onOpenGitHubSync(files, projectName)}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                gitHubConfig
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:border-emerald-500'
                  : 'border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-slate-700 dark:text-[#D9E3F5]'
              }`}
              title={
                gitHubConfig
                  ? `Connected to ${gitHubConfig.owner}/${gitHubConfig.repo} (${gitHubConfig.branch})`
                  : 'Connect & push files to GitHub'
              }
            >
              <FolderGit2 className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
              <span className="hidden md:inline max-w-[140px] truncate">
                {gitHubConfig ? `${gitHubConfig.repo} · ${gitHubConfig.branch}` : 'GitHub Sync'}
              </span>
              <span className="md:hidden">GitHub</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadSingleHtml}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold text-slate-700 dark:text-[#D9E3F5] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#2E7BFF]" />
            <span>HTML</span>
          </button>

          <button
            type="button"
            onClick={() => setPublishModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#2E7BFF]/15 hover:bg-[#2E7BFF]/25 border border-[#2E7BFF]/45 text-[#1D64E8] dark:text-[#7EB0FF] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            title="Publish this app or website to a live custom ApexNova URL"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Publish</span>
          </button>

          <button
            type="button"
            disabled={downloadingZip}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
          >
            {downloadingZip ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FolderArchive className="w-3.5 h-3.5" />
            )}
            <span>ZIP</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#8E9FBE] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141F3A]"
            aria-label="Close ApexNova Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* AI Studio Split-Screen Workbench: Left = Build Assistant & Checkpoints, Right = Preview / Code / Split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT PANE: Conversational AI Builder + Version Checkpoints + HITL Gate */}
        <aside className={`shrink-0 lg:w-[375px] xl:w-[410px] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#18223C] bg-white dark:bg-[#090F1E] flex-col lg:max-h-none ${mobilePane === 'chat' ? 'flex flex-1 lg:flex-initial' : 'hidden lg:flex'}`}>
          <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 dark:border-[#16213D] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[#2E7BFF] shrink-0" />
              <span className="font-display text-sm font-bold truncate">Code Titan Builder</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-[#7E90B0] tabular-nums">
              {checkpoints.length} checkpoint{checkpoints.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Scrollable Build Timeline & Checkpoints */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {restoredNotice && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{restoredNotice}</span>
              </div>
            )}

            {/* Human-in-the-Loop (HITL) Approval Gate */}
            {pendingApproval && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {pendingApproval.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#C5D2E8] leading-relaxed">
                      {pendingApproval.detail}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={pendingApproval.onApprove}
                    className="h-8 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
                  >
                    {pendingApproval.confirmLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingApproval(null)}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#243459] text-xs font-medium text-slate-600 dark:text-[#9EB0CE]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {copilotError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{copilotError}</span>
              </div>
            )}

            {copilotLoading && (
              <div className="rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1D64E8] dark:text-[#7EB0FF]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      Running for{' '}
                      <span className="tabular-nums">
                        {buildElapsedSec >= 60
                          ? `${Math.floor(buildElapsedSec / 60)}m ${buildElapsedSec % 60}s`
                          : `${buildElapsedSec}s`}
                      </span>
                    </span>
                    {onOpenWaitingArcade && (
                      <button
                        type="button"
                        onClick={onOpenWaitingArcade}
                        className="p-1 rounded-md hover:bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]"
                        title="Play mini-game while building"
                        aria-label="Play mini-game while building"
                      >
                        <Gamepad2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <span className="text-xs font-mono font-bold text-[#1D64E8] dark:text-[#7EB0FF] tabular-nums">
                    {buildProgress}%
                  </span>
                </div>

                {/* Animated Progress Bar */}
                <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-[#162344] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2E7BFF] via-sky-400 to-emerald-400 transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(8, Math.min(100, buildProgress))}%` }}
                  />
                </div>

                {/* Step-by-Step Build Pipeline Logs */}
                {buildLogs.length > 0 && (
                  <div className="rounded-lg border border-slate-200/80 dark:border-[#1E2E54] bg-white/80 dark:bg-[#081022] p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                    {buildLogs.map((entry) => (
                      <div key={entry.id} className="flex items-start gap-2 text-[11px] leading-snug">
                        {entry.status === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : entry.status === 'error' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 text-[#2E7BFF] animate-spin shrink-0 mt-0.5" />
                        )}
                        <span className="font-mono text-[10px] text-slate-400 dark:text-[#6E80A3] shrink-0 mt-0.5">
                          {entry.time}
                        </span>
                        <span
                          className={
                            entry.status === 'active'
                              ? 'font-medium text-slate-900 dark:text-white'
                              : entry.status === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-600 dark:text-[#9AA9C6]'
                          }
                        >
                          {entry.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {onOpenWaitingArcade && (
                  <button
                    type="button"
                    onClick={onOpenWaitingArcade}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Gamepad2 className="w-4 h-4" />
                    <span>Play Mini-Game While Building</span>
                  </button>
                )}
              </div>
            )}

            {/* Live Sandbox Runtime Error Auto-Diagnose & Repair Banner */}
            {errorCount > 0 && !copilotLoading && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Preview detected {errorCount} runtime error{errorCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] font-mono text-red-700/90 dark:text-red-200/90 line-clamp-2">
                  {consoleLogs.find((c) => c.level === 'error')?.message}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const firstErr = consoleLogs.find((c) => c.level === 'error')?.message || 'Runtime crash';
                    recordFailureLesson(scopeKey, {
                      category: lastAIResult?.verification?.isGame ? 'game' : 'code',
                      symptom: firstErr,
                      avoidanceRule: `Prevent sandbox runtime error: ${firstErr.slice(0, 140)}`,
                    });
                    setCopilotAction('debug');
                    void runCopilot(
                      'debug',
                      `Diagnose the root cause and fix all captured sandbox runtime errors cleanly: ${firstErr}`
                    );
                  }}
                  className="w-full h-8 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Diagnose &amp; Repair Error</span>
                </button>
              </div>
            )}

            {/* Latest AI Summary + Automated QA Verification Report + 1-Click Next Upgrades */}
            {lastAIResult && (
              <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0D152B] p-3.5 space-y-2.5">
                {lastAIResult.changedPaths && lastAIResult.changedPaths.length > 0 && (
                  <div className="rounded-lg border border-slate-200/80 dark:border-[#1E2B4A] bg-white/70 dark:bg-[#081022] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setEditedFilesExpanded((v) => !v)}
                      className="w-full px-2.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FileCode2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
                        <span className="tabular-nums">
                          Edited {lastAIResult.changedPaths.length} file
                          {lastAIResult.changedPaths.length === 1 ? '' : 's'}
                        </span>
                      </span>
                      {editedFilesExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {editedFilesExpanded && (
                      <div className="border-t border-slate-200/80 dark:border-[#1E2B4A] px-2.5 py-1.5 space-y-1">
                        {lastAIResult.changedPaths.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              setActivePath(p);
                              setRightMode('code');
                              setMobilePane('workspace');
                            }}
                            className="block w-full text-left font-mono text-[11px] text-[#1D64E8] dark:text-[#7EB0FF] hover:underline truncate"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{lastAIResult.summary}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-[#C5D2E8] whitespace-pre-wrap leading-relaxed">
                  {lastAIResult.explanation}
                </p>

                {/* Real Server-Side V8 Syntax & Game QA Verification Card */}
                {lastAIResult.verification && (
                  <div className="rounded-lg border border-slate-200/90 dark:border-[#1E2B4A] bg-white/80 dark:bg-[#080F20] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                          lastAIResult.verification.passed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lastAIResult.verification.passed
                            ? lastAIResult.verification.autoRepaired
                              ? 'Auto-Repaired & V8 Verified'
                              : 'Automated V8 QA Passed'
                            : 'QA Flagged Issues'}
                        </span>
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-[#9EB0CE] tabular-nums">
                        {lastAIResult.verification.score}/100 · {lastAIResult.verification.totalLines} lines
                      </span>
                    </div>

                    <div className="space-y-1">
                      {lastAIResult.verification.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex items-start gap-1.5 text-[11px] leading-snug"
                        >
                          <span
                            className={`mt-0.5 font-mono font-bold shrink-0 ${
                              chk.status === 'pass'
                                ? 'text-emerald-500'
                                : chk.status === 'warn'
                                ? 'text-amber-500'
                                : 'text-red-500'
                            }`}
                          >
                            {chk.status === 'pass' ? '✓' : chk.status === 'warn' ? '!' : '✕'}
                          </span>
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">
                              {chk.label}:
                            </span>{' '}
                            <span className="text-slate-600 dark:text-[#9EB0CE]">{chk.detail}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {lastAIResult.controlsGuide && lastAIResult.controlsGuide.length > 0 && (
                      <div className="text-[10px] text-slate-500 dark:text-[#8E9FBE] pt-1 border-t border-slate-200/70 dark:border-[#16213D]">
                        <strong className="text-slate-700 dark:text-slate-200">Detected Controls:</strong>{' '}
                        {lastAIResult.controlsGuide.join(' · ')}
                      </div>
                    )}

                    {lastAIResult.verification.untestedLimitations[0] && (
                      <p className="text-[10px] text-slate-500 dark:text-[#7E90B0] leading-relaxed">
                        {lastAIResult.verification.untestedLimitations[0]}
                      </p>
                    )}
                  </div>
                )}

                {lastAIResult.nextSuggestions.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#1A2540] space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-[#7E90B0]">
                      Suggested Next Steps
                    </div>
                    {lastAIResult.nextSuggestions.slice(0, 3).map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={copilotLoading}
                        onClick={() => {
                          setCopilotAction('edit');
                          void runCopilot('edit', s);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#1F2D4D] bg-white dark:bg-[#0A1124] hover:border-[#2E7BFF] text-xs text-slate-700 dark:text-[#D9E3F5] transition-colors"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Version Checkpoints (AI Studio style: Flag + View changes + Restore) */}
            {checkpoints.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                  <History className="w-3.5 h-3.5" />
                  <span>Version Checkpoints</span>
                </div>
                {checkpoints.map((cp) => {
                  const expanded = expandedCheckpointId === cp.id;
                  return (
                    <div
                      key={cp.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0C1427] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Flag className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {cp.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedCheckpointId(expanded ? null : cp.id)}
                            className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-[#9EB0CE] hover:bg-slate-200/70 dark:hover:bg-[#172340]"
                          >
                            {expanded ? 'Hide changes' : 'View changes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRestoreCheckpoint(cp)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-[#243459] hover:border-[#2E7BFF] text-[11px] font-semibold text-slate-700 dark:text-[#E2EAF7]"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#9EB0CE] line-clamp-2">
                        {cp.summary}
                      </p>
                      {expanded && (
                        <div className="pt-1.5 border-t border-slate-200/80 dark:border-[#1A2540] space-y-1 text-[11px] font-mono text-slate-500 dark:text-[#8E9FBE]">
                          <div>
                            Prompt: <span className="font-sans text-slate-700 dark:text-[#C5D2E8]">{cp.prompt}</span>
                          </div>
                          <div>Changed: {cp.changedPaths.join(', ')}</div>
                          <div className="text-[10px]">
                            Saved {new Date(cp.createdAt).toLocaleTimeString()} · {cp.files.length} total file(s)
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0D152B] p-3.5 text-xs text-slate-600 dark:text-[#9AA9C6] leading-relaxed">
                  Describe any app, website, dashboard, or HTML5 game below. <strong className="text-slate-900 dark:text-white">Code Titan</strong> builds multi-file code, previews it live on the right, verifies the sandbox, and creates a restorable <strong className="text-slate-900 dark:text-white">Checkpoint</strong> after every turn.
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#2E7BFF] dark:text-[#68A2FF]">
                      3D Website Blueprints (Webild-Grade)
                    </span>
                    <span className="text-[10px] text-slate-400">1-Click Live 3D</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {WEB_3D_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        disabled={copilotLoading}
                        onClick={() => handleLoad3DTemplate(tpl)}
                        className="group p-2.5 rounded-xl border border-slate-200 dark:border-[#1C2742] hover:border-[#2E7BFF] text-left transition-colors overflow-hidden relative"
                      >
                        <div
                          className="h-1.5 w-full rounded-full mb-2"
                          style={{ background: tpl.previewGradient }}
                        />
                        <div className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">
                          {tpl.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-[#8E9FBE] mt-0.5 line-clamp-2">
                          {tpl.category}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {STARTER_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={copilotLoading}
                      onClick={() => {
                        setCopilotAction('generate');
                        void runCopilot('generate', preset.prompt);
                      }}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-[#1C2742] hover:border-[#2E7BFF] text-left text-xs font-medium text-slate-700 dark:text-[#D9E3F5] transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quick 3D Template Switcher Bar (Always Accessible Even With Active Checkpoints) */}
          <div className="shrink-0 px-3 pt-2 border-t border-slate-200/80 dark:border-[#16213D] bg-slate-50/70 dark:bg-[#080D1B]">
            <button
              type="button"
              onClick={() => setShow3DTemplatesDrawer((v) => !v)}
              className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-[11px] font-semibold text-slate-700 dark:text-[#C5D2E8] flex items-center justify-between transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>3D Website Templates ({WEB_3D_TEMPLATES.length})</span>
              </span>
              <span className="text-[10px] text-[#2E7BFF]">{show3DTemplatesDrawer ? 'Hide' : 'Browse'}</span>
            </button>
            {show3DTemplatesDrawer && (
              <div className="mt-2 grid grid-cols-2 gap-1.5 pb-1">
                {WEB_3D_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleLoad3DTemplate(tpl)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] bg-white dark:bg-[#0D152B] text-left transition-colors"
                  >
                    <div
                      className="h-1 w-full rounded-full mb-1.5"
                      style={{ background: tpl.previewGradient }}
                    />
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">
                      {tpl.name}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Left Pane Bottom Prompt Composer */}
          <div className="shrink-0 p-3 border-t border-slate-200 dark:border-[#16213D] bg-slate-50/70 dark:bg-[#080D1B] space-y-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {QUICK_ACTIONS.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  onClick={() => setCopilotAction(qa.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    copilotAction === qa.id
                      ? 'bg-[#2E7BFF] text-white'
                      : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9AA9C6] hover:border-[#2E7BFF]'
                  }`}
                >
                  {qa.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runCopilot();
              }}
              className="rounded-xl border border-slate-300 dark:border-[#243459] bg-white dark:bg-[#0B1224] focus-within:border-[#2E7BFF] p-2 space-y-2"
            >
              <textarea
                rows={3}
                value={copilotPrompt}
                onChange={(e) => setCopilotPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    void runCopilot();
                  }
                }}
                placeholder={
                  copilotAction === 'generate'
                    ? 'Describe the website, game, or app to build from scratch...'
                    : copilotAction === 'debug'
                    ? 'Describe the bug (or run blank to auto-diagnose console errors)...'
                    : 'Tell APEXNOVA Studio what to change or add... (Ctrl+Enter)'
                }
                className="w-full bg-transparent px-1 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-400 dark:text-[#66789A]">
                  Code Titan · {files.length} files
                </span>
                <button
                  type="submit"
                  disabled={copilotLoading}
                  className="h-8 px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {copilotLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowUp className="w-3.5 h-3.5" />
                  )}
                  <span>Run {QUICK_ACTIONS.find((q) => q.id === copilotAction)?.label}</span>
                </button>
              </div>
            </form>
          </div>
        </aside>

        {/* RIGHT PANE: AI Studio-Style Preview / Code / Split Workspace */}
        <div className={`flex-1 min-w-0 min-h-0 flex-col bg-slate-100 dark:bg-[#050811] ${mobilePane === 'workspace' ? 'flex' : 'hidden lg:flex'}`}>
          {/* Workspace Sub-Toolbar: Preview | Code | Split + Viewports + Console */}
          <div className="shrink-0 h-11 px-3 border-b border-slate-200 dark:border-[#16213D] bg-slate-50 dark:bg-[#0A1022] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D152B] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setRightMode('preview')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rightMode === 'preview'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setRightMode('code')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rightMode === 'code'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => setRightMode('split')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rightMode === 'split'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Split</span>
              </button>
              <button
                type="button"
                onClick={() => setRightMode('analytics')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rightMode === 'analytics'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Analytics</span>
              </button>
              <button
                type="button"
                onClick={() => setRightMode('artifacts')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rightMode === 'artifacts'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Artifacts</span>
              </button>
              <button
                type="button"
                onClick={() => setRightMode('database')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rightMode === 'database'
                    ? 'bg-[#2E7BFF] text-white'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Database</span>
              </button>
            </div>

            {/* Viewport & Sandbox Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              {(rightMode === 'preview' || rightMode === 'split') && (
                <div className="hidden sm:flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0D152B] p-0.5">
                  {(
                    [
                      { id: 'desktop', icon: Laptop, label: 'Desktop' },
                      { id: 'tablet', icon: Tablet, label: 'Tablet' },
                      { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                    ] as const
                  ).map((vp) => {
                    const Icon = vp.icon;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        onClick={() => setViewport(vp.id)}
                        title={vp.label}
                        aria-label={`${vp.label} preview`}
                        className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                          viewport === vp.id
                            ? 'bg-[#2E7BFF]/15 text-[#2E7BFF]'
                            : 'text-slate-500 dark:text-[#7E90B0] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={sandboxRunning}
                onClick={() => void handleRunInVmSandbox()}
                title="Execute JavaScript/TypeScript code & unit tests inside isolated server VM sandbox"
                className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                {sandboxRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{sandboxRunning ? 'Running VM...' : 'Run in VM Sandbox'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowConsole((v) => !v)}
                className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                  errorCount > 0
                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                    : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-200/70 dark:hover:bg-[#16223F]'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  Console{consoleLogs.length > 0 ? ` (${consoleLogs.length})` : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setConsoleLogs([]);
                  setVerifyOnReload(false);
                  setPreviewKey((k) => k + 1);
                }}
                title="Reload preview"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3C2] hover:bg-slate-200/70 dark:hover:bg-[#16223F]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void handleTogglePreviewFullscreen()}
                aria-pressed={isNativeFullscreen || previewFullscreen}
                title={
                  isNativeFullscreen || previewFullscreen
                    ? 'Exit preview Fullscreen'
                    : 'Toggle preview Fullscreen (Fullscreen API)'
                }
                className={`h-8 px-2.5 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  isNativeFullscreen || previewFullscreen
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {isNativeFullscreen || previewFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Exit Fullscreen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Fullscreen</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenPreviewTab}
                title="Open live preview in new tab"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3C2] hover:bg-slate-200/70 dark:hover:bg-[#16223F]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Code + Preview + Analytics + Artifacts + Database Main Canvas */}
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {/* Code Panel (File Tabs + Editor) */}
            {(rightMode === 'code' || rightMode === 'split') && activeFile && (
              <div
                className={`flex flex-col min-h-0 min-w-0 bg-white dark:bg-[#060A15] ${
                  rightMode === 'split'
                    ? 'flex-1 border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#18223C]'
                    : 'flex-1'
                }`}
              >
                {/* File Tabs Strip */}
                <div className="shrink-0 px-2.5 py-1.5 border-b border-slate-200 dark:border-[#16213D] bg-slate-50 dark:bg-[#080E1C] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {files.map((file) => {
                      const active = file.path === activeFile.path;
                      return (
                        <div
                          key={file.path}
                          className={`group inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-mono shrink-0 transition-colors ${
                            active
                              ? 'bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#7EB0FF] font-semibold'
                              : 'text-slate-600 dark:text-[#9EB0D0] hover:bg-slate-200/60 dark:hover:bg-[#121D36]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActivePath(file.path)}
                            className="inline-flex items-center gap-1"
                          >
                            <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{file.path}</span>
                          </button>
                          {files.length > 1 && (
                            <button
                              type="button"
                              onClick={() => requestDeleteFile(file.path)}
                              className="opacity-60 hover:text-red-500 ml-0.5"
                              aria-label={`Delete ${file.path}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setCreatingFile((v) => !v)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#15203A] shrink-0"
                      title="Add file"
                      aria-label="Add file"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyActive()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-[#94A3C2] hover:bg-slate-200/70 dark:hover:bg-[#16223F] shrink-0"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {creatingFile && (
                  <form
                    onSubmit={handleAddFile}
                    className="px-3 py-2 border-b border-slate-200 dark:border-[#15203A] flex items-center gap-2 bg-slate-50 dark:bg-[#0A1124]"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      placeholder="New filename (e.g. utils.js, game.css)..."
                      className="flex-1 h-8 px-2.5 rounded-lg border border-[#2E7BFF] bg-white dark:bg-[#0B1224] text-xs font-mono focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-lg bg-[#2E7BFF] text-white text-xs font-semibold"
                    >
                      Create
                    </button>
                  </form>
                )}

                <textarea
                  value={activeFile.content}
                  onChange={(e) => updateActiveFileContent(e.target.value)}
                  spellCheck={false}
                  aria-label={`Code editor for ${activeFile.path}`}
                  className="flex-1 w-full p-4 bg-white dark:bg-[#060A15] text-slate-900 dark:text-[#E5EEFA] font-mono text-xs sm:text-[13px] leading-6 resize-none focus:outline-none"
                />
              </div>
            )}

            {/* Live Sandboxed Preview (Native Fullscreen API Stage) */}
            {(rightMode === 'preview' || rightMode === 'split') && (
              <div
                ref={previewStageRef}
                className={`flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col ${
                  isNativeFullscreen ? 'bg-[#040712] w-screen h-screen' : 'bg-white dark:bg-[#050811]'
                }`}
              >
                {isNativeFullscreen && (
                  <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 bg-[#090F20] border-b border-[#1E2B4A] text-white">
                    <div className="flex items-center gap-2 min-w-0">
                      <Play className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                      <span className="text-sm font-semibold font-display truncate">
                        APEXNOVA Studio Fullscreen · {projectName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewKey((k) => k + 1)}
                        className="h-8 px-3 rounded-lg bg-[#14203E] hover:bg-[#1D2D54] text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Restart</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePreviewFullscreen()}
                        className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Exit Fullscreen</span>
                      </button>
                    </div>
                  </div>
                )}
                <iframe
                  key={previewKey}
                  ref={iframeRef}
                  title="ApexNova Studio Live Preview"
                  srcDoc={bundledHtml}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
                  allow="fullscreen; autoplay; gamepad"
                  allowFullScreen
                  className={`flex-1 h-full border-0 bg-[#050811] ${
                    isNativeFullscreen ? 'w-full' : viewportWidthClass
                  }`}
                />
              </div>
            )}

            {/* Analytics Panel */}
            {rightMode === 'analytics' && (
              <div className="flex-1 min-h-0 overflow-y-auto apex-scroll p-5 space-y-5 bg-white dark:bg-[#060A15]">
                <div>
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                    Project Code &amp; QA Analytics
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    Real metrics computed directly from {projectName} source files, checkpoints, and sandbox logs.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0B1225]">
                    <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Source Files</div>
                    <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{files.length}</div>
                  </div>
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0B1225]">
                    <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Total Lines</div>
                    <div className="text-xl font-bold text-[#2E7BFF] mt-0.5">
                      {files.reduce((acc, f) => acc + f.content.split(/\r?\n/).length, 0)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0B1225]">
                    <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Checkpoints</div>
                    <div className="text-xl font-bold text-emerald-500 mt-0.5">{checkpoints.length}</div>
                  </div>
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0B1225]">
                    <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">Bundle Weight</div>
                    <div className="text-xl font-bold text-violet-500 mt-0.5">
                      {(new Blob([bundledHtml]).size / 1024).toFixed(1)} KB
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                    File Size Breakdown
                  </div>
                  {files.map((f) => {
                    const kb = (f.content.length / 1024).toFixed(1);
                    const totalChars = Math.max(1, files.reduce((a, x) => a + x.content.length, 0));
                    const pct = Math.max(4, Math.round((f.content.length / totalChars) * 100));
                    return (
                      <div key={f.path} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{f.path}</span>
                          <span className="text-slate-500 dark:text-[#8E9FBE] tabular-nums">
                            {f.content.split(/\r?\n/).length} lines • {kb} KB ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-[#131E38] overflow-hidden">
                          <div className="h-full bg-[#2E7BFF] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Artifacts Panel */}
            {rightMode === 'artifacts' && (
              <div className="flex-1 min-h-0 overflow-y-auto apex-scroll p-5 space-y-4 bg-white dark:bg-[#060A15]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                      Build Artifacts &amp; Exports
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                      Download individual project files, the self-contained HTML build, or the full ZIP archive.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([bundledHtml], { type: 'text/html' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${projectName || 'apexnova-app'}-bundle.html`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3 py-2 rounded-xl border border-[#2E7BFF]/40 bg-[#2E7BFF]/10 text-[#1D64E8] dark:text-[#86B6FF] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Single HTML</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadStudioProjectZip(projectName, files)}
                      className="px-3 py-2 rounded-xl bg-[#2E7BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <FolderArchive className="w-3.5 h-3.5" />
                      <span>Export ZIP</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {files.map((f) => (
                    <div
                      key={f.path}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0B1225] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">
                          {f.path}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                          {f.language.toUpperCase()} • {(f.content.length / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([f.content], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = f.path.split('/').pop() || 'file.txt';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243459] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] hover:border-[#2E7BFF]"
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Database Inspector Panel */}
            {rightMode === 'database' && (
              <div className="flex-1 min-h-0 overflow-y-auto apex-scroll p-5 space-y-4 bg-white dark:bg-[#060A15]">
                <div>
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                    Database &amp; Storage Inspector
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    Inspect Cloud SQL schema tables powering ApexNova alongside local device storage keys.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { table: 'users & user_entitlements', desc: 'Firebase UID profiles, subscription tiers, credit balances & founder status' },
                    { table: 'published_creations & creator_channels', desc: 'Creator videos, games, comments, moderation flags & promotion records' },
                    { table: 'chat_servers & server_messages', desc: 'Direct 1-on-1 DMs, group servers, reactions & WebRTC signaling' },
                    { table: 'purchases', desc: 'Google Play Billing & Web UPI verified order records' },
                  ].map((tbl) => (
                    <div
                      key={tbl.table}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0B1225] space-y-1"
                    >
                      <div className="text-xs font-mono font-bold text-[#2E7BFF]">{tbl.table}</div>
                      <p className="text-[11px] text-slate-600 dark:text-[#9BB0D4]">{tbl.desc}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#7E90B0]">
                    Browser LocalStorage Keys ({typeof window !== 'undefined' ? Object.keys(window.localStorage).filter((k) => k.startsWith('apexnova')).length : 0})
                  </div>
                  <div className="max-h-52 overflow-y-auto apex-scroll space-y-1">
                    {typeof window !== 'undefined' &&
                      Object.keys(window.localStorage)
                        .filter((k) => k.startsWith('apexnova'))
                        .slice(0, 25)
                        .map((k) => (
                          <div
                            key={k}
                            className="flex items-center justify-between text-[11px] font-mono px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0D162C]"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-200">{k}</span>
                            <span className="text-slate-400 shrink-0 ml-2">
                              {((window.localStorage.getItem(k) || '').length / 1024).toFixed(1)} KB
                            </span>
                          </div>
                        ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Console & Automated Sandbox Verification Output */}
          {showConsole && (
            <div className="shrink-0 h-40 border-t border-slate-200 dark:border-[#18223C] bg-slate-50 dark:bg-[#080D1B] flex flex-col">
              <div className="px-3 py-1.5 border-b border-slate-200 dark:border-[#16213D] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-slate-700 dark:text-[#C5D2E8] flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-[#2E7BFF]" />
                    <span>Runtime &amp; Sandbox Verification Console</span>
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                      sandboxResult
                        ? sandboxResult.ok
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-500/15 text-red-700 dark:text-red-300'
                        : 'bg-slate-200/80 dark:bg-[#16213D] text-slate-600 dark:text-[#94A3C2]'
                    }`}
                  >
                    {sandboxResult
                      ? `Executed in Isolated VM (${sandboxResult.durationMs}ms${
                          sandboxResult.testResults.length > 0
                            ? ` · ${sandboxResult.testsPassed}/${sandboxResult.testResults.length} tests`
                            : ''
                        })`
                      : 'Static / Browser Preview Only (Not Yet VM-Executed)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {sandboxResult && !sandboxResult.ok && (
                    <button
                      type="button"
                      disabled={copilotLoading}
                      onClick={() => {
                        const diag = [
                          sandboxResult.error,
                          sandboxResult.stack,
                          ...sandboxResult.stderr.slice(0, 4),
                        ]
                          .filter(Boolean)
                          .join('\n');
                        setCopilotAction('debug');
                        void runCopilot(
                          'debug',
                          `Fix the real Isolated VM Sandbox execution failure in ${sandboxResult.entryFile}:\n${diag}`
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Fix Real Sandbox Error</span>
                    </button>
                  )}
                  {errorCount > 0 && (
                    <button
                      type="button"
                      disabled={copilotLoading}
                      onClick={() => {
                        setCopilotAction('debug');
                        void runCopilot(
                          'debug',
                          'Fix the captured runtime console errors immediately and verify all event handlers and DOM references.'
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Bug className="w-3.5 h-3.5" />
                      <span>Auto-Fix {errorCount} Error{errorCount === 1 ? '' : 's'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleLogs([]);
                      setSandboxResult(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-xs space-y-1">
                {consoleLogs.length === 0 ? (
                  <div className="text-slate-400 dark:text-[#66789A]">
                    No console output yet. Click &quot;Verify Sandbox&quot; to test DOM, scripts, and responsiveness.
                  </div>
                ) : (
                  consoleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-start gap-2 ${
                        entry.level === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : entry.level === 'warn'
                          ? 'text-amber-600 dark:text-amber-400'
                          : entry.level === 'pass'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-700 dark:text-[#B4C3DF]'
                      }`}
                    >
                      <span className="text-[10px] text-slate-400 dark:text-[#66789A] shrink-0 tabular-nums">
                        {entry.time}
                      </span>
                      <span className="break-all">{entry.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* True Portal Fullscreen Preview Stage */}
      {previewFullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-[#040712] flex flex-col w-screen h-[100dvh]">
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 bg-[#090F20] border-b border-[#1E2B4A] text-white">
              <div className="flex items-center gap-2 min-w-0">
                <Play className="w-4 h-4 text-[#2E7BFF] shrink-0" />
                <span className="text-sm font-semibold font-display truncate">
                  APEXNOVA Studio Fullscreen · {projectName}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewKey((k) => k + 1)}
                  className="h-9 px-3 rounded-lg bg-[#14203E] hover:bg-[#1D2D54] text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFullscreen(false)}
                  className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <X className="w-4 h-4" />
                  <span>Exit Fullscreen</span>
                </button>
              </div>
            </div>
            <iframe
              key={`studio-fs-${previewKey}`}
              title="ApexNova Studio Fullscreen Preview"
              srcDoc={bundledHtml}
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
              allow="fullscreen; autoplay; gamepad"
              allowFullScreen
              className="flex-1 w-full h-full border-0 bg-[#040712] block"
            />
          </div>,
          document.body
        )}

      {/* Mobile-friendly Bottom Tab Bar (Chat, Preview, Files, Database, Stats) */}
      <nav
        aria-label="Studio workspace views"
        className="lg:hidden shrink-0 h-14 border-t border-slate-200 dark:border-[#18223C] bg-white dark:bg-[#090F1E] grid grid-cols-5"
      >
        {(
          [
            { id: 'chat', label: 'Chat', icon: MessageSquare, active: mobilePane === 'chat' },
            { id: 'preview', label: 'Preview', icon: Eye, active: mobilePane === 'workspace' && rightMode === 'preview' },
            { id: 'code', label: 'Files', icon: Folder, active: mobilePane === 'workspace' && rightMode === 'code' },
            { id: 'database', label: 'Database', icon: Database, active: mobilePane === 'workspace' && rightMode === 'database' },
            { id: 'analytics', label: 'Stats', icon: BarChart3, active: mobilePane === 'workspace' && rightMode === 'analytics' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'chat') {
                  setMobilePane('chat');
                } else {
                  setRightMode(item.id);
                  setMobilePane('workspace');
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                item.active
                  ? 'text-[#2E7BFF] dark:text-[#68A2FF]'
                  : 'text-slate-500 dark:text-[#7E90B0]'
              }`}
            >
              {item.active && (
                <span className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-[#2E7BFF]" />
              )}
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Publish to Custom Live URL Modal */}
      <PublishToUrlModal
        open={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        idToken={idToken}
        displayName={displayName}
        initialTitle={projectName.replace(/[-_]+/g, ' ')}
        initialSlug={projectName}
        kind="website"
        htmlContent={bundleStudioPreviewHtml(files, false)}
        onRequireSignIn={onRequireSignIn}
      />
    </div>
  );
};
