type SucraseTransformFn = typeof import('sucrase').transform;
let cachedSucraseTransform: SucraseTransformFn | null = null;

async function getSucraseTransform(): Promise<SucraseTransformFn> {
  if (cachedSucraseTransform) return cachedSucraseTransform;
  const mod = await import('sucrase');
  cachedSucraseTransform = mod.transform;
  return mod.transform;
}

export type SandboxLogLevel = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'table' | 'result' | 'system';

export interface SandboxTableData {
  columns: string[];
  rows: Array<Record<string, string>>;
}

export interface SandboxLogEntry {
  id: string;
  level: SandboxLogLevel;
  text: string;
  timestampMs: number;
  table?: SandboxTableData;
}

export type SandboxRunStatus = 'idle' | 'running' | 'success' | 'error' | 'timeout' | 'stopped';

export interface SandboxRunSummary {
  status: SandboxRunStatus;
  durationMs: number;
  errorMessage?: string;
  truncated?: boolean;
}

export interface SandboxExecutionHandle {
  stop: () => void;
}

const RUNNABLE_JS_TS_LANGS = new Set([
  'js',
  'javascript',
  'ts',
  'typescript',
  'mjs',
  'cjs',
  'node',
]);

const TYPESCRIPT_LANGS = new Set(['ts', 'typescript']);

export function isRunnableJsTsLanguage(language: string): boolean {
  const norm = (language || '').toLowerCase().trim();
  return RUNNABLE_JS_TS_LANGS.has(norm);
}

export function isTypeScriptLanguage(language: string): boolean {
  const norm = (language || '').toLowerCase().trim();
  return TYPESCRIPT_LANGS.has(norm);
}

export interface TranspileResult {
  code: string;
  warnings: string[];
  error?: string;
}

/**
 * Strips/rewrites top-level ES module syntax that cannot run inside an AsyncFunction body
 * while preserving line structure for readable stack traces.
 */
function normalizeModuleSyntaxForSandbox(jsCode: string): { code: string; warnings: string[] } {
  const warnings: string[] = [];
  const lines = jsCode.split('\n');
  const outLines: string[] = [];

  for (const line of lines) {
    // Side-effect or external import statements cannot be resolved in an offline browser sandbox
    const importMatch = line.match(/^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]\s*;?\s*$/);
    if (importMatch) {
      const pkg = importMatch[1];
      warnings.push(
        `Skipped external import "${pkg}" — the offline sandbox runs standard JavaScript/TypeScript APIs without npm network installs.`
      );
      outLines.push(`/* skipped external import: ${pkg} */`);
      continue;
    }

    // Rewrite `export default <expr>` to `exports.default = <expr>`
    if (/^\s*export\s+default\s+/.test(line)) {
      outLines.push(line.replace(/^(\s*)export\s+default\s+/, '$1exports.default = '));
      continue;
    }

    // Rewrite `export const/let/var/function/async function/class` to plain declarations
    if (/^\s*export\s+(?:async\s+)?(?:const|let|var|function|class)\b/.test(line)) {
      outLines.push(line.replace(/^(\s*)export\s+/, '$1'));
      continue;
    }

    // Comment out bare `export { ... }` re-export lists
    if (/^\s*export\s*\{[^}]*\}\s*;?\s*$/.test(line)) {
      outLines.push(`/* ${line.trim()} */`);
      continue;
    }

    outLines.push(line);
  }

  return { code: outLines.join('\n'), warnings };
}

/**
 * Transpiles TypeScript (or validates JavaScript) cleanly in the browser using lazy-loaded Sucrase.
 */
export async function transpileForSandbox(
  sourceCode: string,
  isTypeScript: boolean
): Promise<TranspileResult> {
  const trimmed = sourceCode.trim();
  if (!trimmed) {
    return { code: '', warnings: [], error: 'Code snippet is empty.' };
  }

  try {
    const transformed = isTypeScript
      ? (await getSucraseTransform())(sourceCode, {
          transforms: ['typescript'],
          disableESTransforms: true,
        }).code
      : sourceCode;

    const normalized = normalizeModuleSyntaxForSandbox(transformed);
    return {
      code: normalized.code,
      warnings: normalized.warnings,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      code: '',
      warnings: [],
      error: `TypeScript compile error: ${message}`,
    };
  }
}

/**
 * Safely encodes a JS string literal for inline script embedding so sequences like
 * `</script>` or Unicode line separators can never break out of the script element.
 */
function safeJsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function generateRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Builds an isolated HTML document for `<iframe sandbox="allow-scripts">` (opaque null origin,
 * zero host DOM/storage access, and strict CSP blocking all outbound network calls).
 */
export function buildSandboxSrcDoc(params: {
  runId: string;
  transpiledCode: string;
  maxLogs?: number;
}): string {
  const runIdLit = safeJsonForInlineScript(params.runId);
  const codeLit = safeJsonForInlineScript(params.transpiledCode);
  const maxLogs = Math.max(20, Math.min(500, params.maxLogs ?? 200));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval';" />
<title>APEXNOVA JS/TS Sandbox</title>
</head>
<body>
<script>
(function () {
  var CHANNEL = 'apexnova-js-sandbox';
  var RUN_ID = ${runIdLit};
  var USER_CODE = ${codeLit};
  var MAX_LOGS = ${maxLogs};
  var MAX_TEXT_LEN = 8000;
  var startedAt = performance.now();
  var logCount = 0;
  var truncated = false;
  var finished = false;
  var timers = Object.create(null);
  var counts = Object.create(null);

  function post(payload) {
    try {
      window.parent.postMessage(Object.assign({ channel: CHANNEL, runId: RUN_ID }, payload), '*');
    } catch (_) {}
  }

  function clampStr(str) {
    if (typeof str !== 'string') str = String(str);
    if (str.length > MAX_TEXT_LEN) {
      return str.slice(0, MAX_TEXT_LEN) + ' ... [truncated]';
    }
    return str;
  }

  function formatValue(val, depth, seen) {
    if (depth === void 0) depth = 0;
    if (!seen) seen = new WeakSet();
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    var t = typeof val;
    if (t === 'string') return depth === 0 ? val : JSON.stringify(val);
    if (t === 'number') return Object.is(val, -0) ? '-0' : String(val);
    if (t === 'boolean' || t === 'symbol') return String(val);
    if (t === 'bigint') return val.toString() + 'n';
    if (t === 'function') return '[Function' + (val.name ? ': ' + val.name : ' (anonymous)') + ']';

    if (val instanceof Error) {
      return val.stack || (val.name + ': ' + val.message);
    }
    if (val instanceof Date) {
      return isNaN(val.getTime()) ? 'Invalid Date' : val.toISOString();
    }
    if (val instanceof RegExp) {
      return val.toString();
    }

    if (typeof val === 'object') {
      if (seen.has(val)) return '[Circular]';
      if (depth >= 4) return Array.isArray(val) ? '[Array(' + val.length + ')]' : '[Object]';
      seen.add(val);
      try {
        if (val instanceof Map) {
          var mParts = [];
          var mi = 0;
          val.forEach(function (v, k) {
            if (mi++ < 40) mParts.push(formatValue(k, depth + 1, seen) + ' => ' + formatValue(v, depth + 1, seen));
          });
          if (val.size > 40) mParts.push('... +' + (val.size - 40) + ' more');
          return 'Map(' + val.size + ') { ' + mParts.join(', ') + ' }';
        }
        if (val instanceof Set) {
          var sParts = [];
          var si = 0;
          val.forEach(function (v) {
            if (si++ < 40) sParts.push(formatValue(v, depth + 1, seen));
          });
          if (val.size > 40) sParts.push('... +' + (val.size - 40) + ' more');
          return 'Set(' + val.size + ') { ' + sParts.join(', ') + ' }';
        }
        if (ArrayBuffer.isView(val)) {
          var typedArr = Array.prototype.slice.call(val, 0, 32);
          return val.constructor.name + '(' + val.length + ') [' + typedArr.join(', ') + (val.length > 32 ? ', ...' : '') + ']';
        }
        if (Array.isArray(val)) {
          var aLimit = Math.min(val.length, 60);
          var aParts = [];
          for (var i = 0; i < aLimit; i++) {
            aParts.push(formatValue(val[i], depth + 1, seen));
          }
          if (val.length > aLimit) aParts.push('... +' + (val.length - aLimit) + ' more');
          var joined = aParts.join(', ');
          return joined.length > 72 && depth === 0
            ? '[\\n  ' + aParts.join(',\\n  ') + '\\n]'
            : '[' + joined + ']';
        }
        var keys = Object.keys(val);
        var kLimit = Math.min(keys.length, 50);
        var oParts = [];
        for (var k = 0; k < kLimit; k++) {
          var key = keys[k];
          oParts.push(key + ': ' + formatValue(val[key], depth + 1, seen));
        }
        if (keys.length > kLimit) oParts.push('... +' + (keys.length - kLimit) + ' more');
        var objJoined = oParts.join(', ');
        return objJoined.length > 72 && depth === 0
          ? '{\\n  ' + oParts.join(',\\n  ') + '\\n}'
          : '{ ' + objJoined + ' }';
      } catch (e) {
        return '[Unserializable Object]';
      } finally {
        seen.delete(val);
      }
    }
    return String(val);
  }

  function emitLog(level, args, table) {
    if (logCount >= MAX_LOGS) {
      truncated = true;
      return;
    }
    logCount += 1;
    var text = '';
    if (typeof args === 'string') {
      text = args;
    } else if (Array.isArray(args)) {
      text = args.map(function (item) { return formatValue(item, 0); }).join(' ');
    }
    post({
      type: 'log',
      level: level,
      text: clampStr(text),
      timestampMs: Math.max(0, Math.round(performance.now() - startedAt)),
      table: table || undefined
    });
  }

  function buildTableData(data) {
    if (!data || typeof data !== 'object') return null;
    var entries = Array.isArray(data)
      ? data.map(function (v, idx) { return [String(idx), v]; })
      : Object.keys(data).map(function (k) { return [k, data[k]]; });
    if (entries.length === 0) return null;
    var limited = entries.slice(0, 50);
    var colSet = Object.create(null);
    var hasObjectRow = false;
    for (var i = 0; i < limited.length; i++) {
      var val = limited[i][1];
      if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
        hasObjectRow = true;
        var ks = Object.keys(val);
        for (var j = 0; j < ks.length && j < 12; j++) {
          colSet[ks[j]] = true;
        }
      }
    }
    var columns = ['(index)'].concat(hasObjectRow ? Object.keys(colSet) : ['Value']);
    var rows = limited.map(function (pair) {
      var row = { '(index)': pair[0] };
      var val = pair[1];
      if (hasObjectRow && val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
        for (var c = 1; c < columns.length; c++) {
          var col = columns[c];
          row[col] = col in val ? clampStr(formatValue(val[col], 1)) : '';
        }
      } else {
        row['Value'] = clampStr(formatValue(val, 1));
      }
      return row;
    });
    return { columns: columns, rows: rows };
  }

  var sandboxConsole = {
    log: function () { emitLog('log', Array.prototype.slice.call(arguments)); },
    info: function () { emitLog('info', Array.prototype.slice.call(arguments)); },
    warn: function () { emitLog('warn', Array.prototype.slice.call(arguments)); },
    error: function () { emitLog('error', Array.prototype.slice.call(arguments)); },
    debug: function () { emitLog('debug', Array.prototype.slice.call(arguments)); },
    dir: function (obj) { emitLog('log', [obj]); },
    clear: function () { post({ type: 'clear' }); },
    assert: function (cond) {
      if (!cond) {
        var rest = Array.prototype.slice.call(arguments, 1);
        emitLog('error', ['Assertion failed:'].concat(rest.length ? rest : ['console.assert']));
      }
    },
    time: function (label) {
      var key = label == null ? 'default' : String(label);
      timers[key] = performance.now();
    },
    timeEnd: function (label) {
      var key = label == null ? 'default' : String(label);
      if (key in timers) {
        var elapsed = (performance.now() - timers[key]).toFixed(2);
        delete timers[key];
        emitLog('info', [key + ': ' + elapsed + 'ms']);
      }
    },
    count: function (label) {
      var key = label == null ? 'default' : String(label);
      counts[key] = (counts[key] || 0) + 1;
      emitLog('info', [key + ': ' + counts[key]]);
    },
    table: function (data) {
      var tbl = buildTableData(data);
      if (tbl) {
        emitLog('table', '', tbl);
      } else {
        emitLog('log', [data]);
      }
    }
  };

  window.onerror = function (msg, _src, line, col, err) {
    var detail = err && err.stack ? err.stack : String(msg) + (line ? ' (line ' + line + (col ? ':' + col : '') + ')' : '');
    emitLog('error', [detail]);
    return true;
  };

  window.onunhandledrejection = function (ev) {
    var reason = ev && ev.reason !== undefined ? ev.reason : 'Unhandled promise rejection';
    emitLog('error', ['UnhandledPromiseRejection:', reason]);
  };

  // Block alert/confirm/prompt dialogs inside sandbox so snippets never hang or pop UI
  window.alert = function (msg) { emitLog('info', ['[alert]', msg]); };
  window.confirm = function () { return false; };
  window.prompt = function () { return null; };

  (async function executeUserSnippet() {
    var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    var exportsObj = {};
    var moduleObj = { exports: exportsObj };
    try {
      var runner = new AsyncFunction('console', 'exports', 'module', '"use strict";\\n' + USER_CODE);
      var retVal = await runner(sandboxConsole, exportsObj, moduleObj);

      // Flush pending microtasks briefly
      await Promise.resolve();

      if (retVal !== undefined) {
        emitLog('result', [retVal]);
      } else if (logCount === 0) {
        var exportedKeys = Object.keys(exportsObj);
        if (exportedKeys.length > 0) {
          emitLog('result', [exportsObj]);
        }
      }

      if (!finished) {
        finished = true;
        post({
          type: 'done',
          status: 'success',
          durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
          truncated: truncated
        });
      }
    } catch (err) {
      var errText = err instanceof Error
        ? (err.name + ': ' + err.message)
        : String(err);
      emitLog('error', [err instanceof Error && err.stack ? err.stack : errText]);
      if (!finished) {
        finished = true;
        post({
          type: 'done',
          status: 'error',
          errorMessage: clampStr(errText),
          durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
          truncated: truncated
        });
      }
    }
  })();
})();
<\/script>
</body>
</html>`;
}

/**
 * Executes JavaScript or TypeScript inside an opaque-origin sandboxed iframe (`sandbox="allow-scripts"`)
 * with strict CSP, live console streaming, and automatic timeout termination.
 */
export function executeInJsSandbox(params: {
  code: string;
  isTypeScript: boolean;
  timeoutMs?: number;
  onLog: (entry: SandboxLogEntry) => void;
  onClear?: () => void;
  onComplete: (summary: SandboxRunSummary) => void;
}): SandboxExecutionHandle {
  const startedAt = performance.now();
  const timeoutMs = Math.max(500, Math.min(15_000, params.timeoutMs ?? 5000));
  let abortedBeforeStart = false;
  let innerStop: (() => void) | null = null;

  void (async () => {
    const transpiled = await transpileForSandbox(params.code, params.isTypeScript);
    if (abortedBeforeStart) return;

    for (const warning of transpiled.warnings) {
      params.onLog({
        id: `warn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        level: 'warn',
        text: warning,
        timestampMs: 0,
      });
    }

    if (transpiled.error) {
      params.onLog({
        id: `err-${Date.now()}`,
        level: 'error',
        text: transpiled.error,
        timestampMs: Math.max(0, Math.round(performance.now() - startedAt)),
      });
      params.onComplete({
        status: 'error',
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
        errorMessage: transpiled.error,
      });
      return;
    }

    const runId = generateRunId();
    let cleanedUp = false;
    let timerHandle: number | null = null;

    const iframe = document.createElement('iframe');
    // Security boundary: allow-scripts ONLY (no allow-same-origin, no popups, no forms, no top-navigation)
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.title = 'APEXNOVA Isolated JS/TS Sandbox';
    iframe.style.display = 'none';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (timerHandle !== null) {
        window.clearTimeout(timerHandle);
        timerHandle = null;
      }
      window.removeEventListener('message', handleMessage);
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const handleMessage = (event: MessageEvent) => {
      // Strictly verify message origin (opaque null origin), iframe source identity, channel, and runId
      if (event.source !== iframe.contentWindow) return;
      if (event.origin !== 'null') return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.channel !== 'apexnova-js-sandbox' || data.runId !== runId) return;

      if (data.type === 'clear') {
        params.onClear?.();
        return;
      }

      if (data.type === 'log') {
        const validLevels: SandboxLogLevel[] = [
          'log',
          'info',
          'warn',
          'error',
          'debug',
          'table',
          'result',
          'system',
        ];
        const level: SandboxLogLevel = validLevels.includes(data.level) ? data.level : 'log';
        params.onLog({
          id: `${runId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          level,
          text: typeof data.text === 'string' ? data.text : '',
          timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0,
          table:
            data.table && Array.isArray(data.table.columns) && Array.isArray(data.table.rows)
              ? (data.table as SandboxTableData)
              : undefined,
        });
        return;
      }

      if (data.type === 'done') {
        const durationMs =
          typeof data.durationMs === 'number'
            ? data.durationMs
            : Math.max(0, Math.round(performance.now() - startedAt));
        const status: SandboxRunStatus = data.status === 'error' ? 'error' : 'success';
        const errorMessage = typeof data.errorMessage === 'string' ? data.errorMessage : undefined;
        const truncated = Boolean(data.truncated);
        cleanup();
        params.onComplete({ status, durationMs, errorMessage, truncated });
      }
    };

    window.addEventListener('message', handleMessage);

    timerHandle = window.setTimeout(() => {
      if (cleanedUp) return;
      const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
      cleanup();
      const timeoutMsg = `Execution timed out after ${(timeoutMs / 1000).toFixed(1)}s (terminated to protect your browser).`;
      params.onLog({
        id: `timeout-${runId}`,
        level: 'error',
        text: timeoutMsg,
        timestampMs: durationMs,
      });
      params.onComplete({
        status: 'timeout',
        durationMs,
        errorMessage: timeoutMsg,
      });
    }, timeoutMs);

    innerStop = () => {
      if (cleanedUp) return;
      const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
      cleanup();
      params.onLog({
        id: `stopped-${runId}`,
        level: 'system',
        text: 'Execution stopped by user.',
        timestampMs: durationMs,
      });
      params.onComplete({
        status: 'stopped',
        durationMs,
      });
    };

    iframe.srcdoc = buildSandboxSrcDoc({
      runId,
      transpiledCode: transpiled.code,
    });

    document.body.appendChild(iframe);
  })();

  return {
    stop: () => {
      abortedBeforeStart = true;
      innerStop?.();
    },
  };
}
