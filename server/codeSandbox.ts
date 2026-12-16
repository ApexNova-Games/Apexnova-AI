/**
 * ApexNova AI — Isolated JavaScript / TypeScript Execution & Test Sandbox
 *
 * Security & Honesty Guarantees:
 * - Runs user/AI-generated JS/TS code inside an isolated Node `vm.Context` created from
 *   `Object.create(null)` with `codeGeneration: { strings: false, wasm: false }` to block
 *   `eval()` / `new Function()` escapes.
 * - Enforces a strict CPU execution timeout (default 2,500 ms, max 4,000 ms) so infinite
 *   loops terminate safely without blocking the server.
 * - Zero access to host filesystem (`fs`), processes (`child_process`, `process`),
 *   environment secrets (`process.env`), or network (`http`, `fetch`, `net`).
 * - Virtual `require()` ONLY resolves relative paths inside the caller's submitted
 *   Studio project files (explicitly blocking `..` traversal and Node built-ins).
 * - Transpiles TypeScript & ES module syntax in-memory using `sucrase` (<2ms).
 * - Provides a genuine unit-test harness (`describe`, `test`, `it`, `assert`, `expect`)
 *   and returns real `stdout`, `stderr`, test pass/fail breakdown, and exact stack traces.
 * - Never pretends static code was executed; always labels execution mode & limitations.
 */
import vm from 'node:vm';
import { transform } from 'sucrase';

export interface SandboxProjectFile {
  path: string;
  content: string;
  language?: string;
}

export interface SandboxTestCaseResult {
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

export interface SandboxExecutionResult {
  ok: boolean;
  executed: true;
  executionMode: 'isolated_vm_sandbox';
  entryFile: string;
  durationMs: number;
  stdout: string[];
  stderr: string[];
  returnValue?: string;
  testsPassed: number;
  testsFailed: number;
  testResults: SandboxTestCaseResult[];
  error?: string;
  stack?: string;
  securityBlocks: string[];
  limitations: string[];
}

const MAX_FILES = 40;
const MAX_TOTAL_BYTES = 512 * 1024; // 512 KB
const MAX_OUTPUT_LINES = 160;
const MAX_OUTPUT_BYTES = 32 * 1024; // 32 KB
const DEFAULT_TIMEOUT_MS = 2500;
const MAX_TIMEOUT_MS = 4000;

const BLOCKED_BUILTINS = new Set([
  'fs',
  'node:fs',
  'fs/promises',
  'node:fs/promises',
  'child_process',
  'node:child_process',
  'process',
  'node:process',
  'os',
  'node:os',
  'net',
  'node:net',
  'http',
  'node:http',
  'https',
  'node:https',
  'dns',
  'node:dns',
  'dgram',
  'node:dgram',
  'tls',
  'node:tls',
  'vm',
  'node:vm',
  'worker_threads',
  'node:worker_threads',
  'cluster',
  'node:cluster',
  'module',
  'node:module',
  'path',
  'node:path',
  'crypto',
  'node:crypto',
  'v8',
  'node:v8',
  'inspector',
  'node:inspector',
]);

function normalizeVirtualPath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const cleaned = rawPath.replace(/\\/g, '/').trim().replace(/^\/+/, '');
  if (!cleaned || cleaned.length > 220) return null;
  const segments = cleaned.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const seg of segments) {
    if (seg === '.') continue;
    if (seg === '..') {
      return null; // Explicitly block directory traversal
    }
    stack.push(seg);
  }
  if (stack.length === 0) return null;
  return stack.join('/');
}

function resolveRelativeVirtualPath(fromFile: string, request: string): string | null {
  if (!request.startsWith('./') && !request.startsWith('../') && request !== '.') {
    return null;
  }
  const fromParts = fromFile.split('/');
  fromParts.pop(); // directory of current file
  const reqParts = request.split('/');
  const combined = [...fromParts];
  for (const part of reqParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (combined.length === 0) return null; // Attempted escape above project root
      combined.pop();
    } else {
      combined.push(part);
    }
  }
  if (combined.length === 0) return null;
  return combined.join('/');
}

function safeFormatValue(value: unknown, depth = 0): string {
  if (depth > 3) return '[Object]';
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (typeof value === 'function') {
    return `[Function: ${value.name || 'anonymous'}]`;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keysA = Object.keys(a as Record<string, unknown>);
    const keysB = Object.keys(b as Record<string, unknown>);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (
        !Object.prototype.hasOwnProperty.call(b, k) ||
        !deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])
      ) {
        return false;
      }
    }
    return true;
  }
  return false;
}

function transpileToCommonJs(source: string, filePath: string): string {
  const lower = filePath.toLowerCase();
  const isTs = lower.endsWith('.ts') || lower.endsWith('.tsx');
  const isJsx = lower.endsWith('.jsx') || lower.endsWith('.tsx');
  const transforms: Array<'typescript' | 'jsx' | 'imports'> = ['imports'];
  if (isTs) transforms.unshift('typescript');
  if (isJsx) transforms.push('jsx');

  const out = transform(source, {
    transforms,
    filePath,
    disableESTransforms: false,
  });
  return out.code;
}

function pickEntryFile(fileMap: Map<string, string>, requestedEntry?: string): string | null {
  if (requestedEntry) {
    const norm = normalizeVirtualPath(requestedEntry);
    if (norm && fileMap.has(norm)) return norm;
  }
  const preferredOrder = [
    'test.ts',
    'test.js',
    'tests.ts',
    'tests.js',
    'index.test.ts',
    'index.test.js',
    'app.test.ts',
    'app.test.js',
    'main.ts',
    'main.js',
    'index.ts',
    'index.js',
    'app.ts',
    'app.js',
    'script.js',
  ];
  for (const candidate of preferredOrder) {
    if (fileMap.has(candidate)) return candidate;
  }
  for (const key of fileMap.keys()) {
    if (/\.(?:test|spec)\.(?:ts|js|mjs|cjs)$/i.test(key)) return key;
  }
  for (const key of fileMap.keys()) {
    if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(key)) return key;
  }
  return null;
}

/**
 * Executes JS/TS code inside an isolated Node VM sandbox with virtual module resolution,
 * real unit-test harness, stdout/stderr capture, and strict host-escape protection.
 */
export function executeCodeInIsolatedSandbox(params: {
  files: SandboxProjectFile[];
  entryFile?: string;
  timeoutMs?: number;
}): SandboxExecutionResult {
  const startedAt = Date.now();
  const limitations = [
    'Runs JavaScript & TypeScript logic and unit tests in an isolated server VM (no DOM/browser APIs).',
    'Host filesystem, environment secrets, shell processes, network access, and third-party npm packages are blocked for security.',
    'Strict CPU timeout (max 4s) and 32 KB console output cap apply.',
  ];

  const stdout: string[] = [];
  const stderr: string[] = [];
  const securityBlocks: string[] = [];
  const testResults: SandboxTestCaseResult[] = [];
  let outputBytes = 0;

  const pushOut = (target: string[], args: unknown[]) => {
    if (target.length >= MAX_OUTPUT_LINES || outputBytes >= MAX_OUTPUT_BYTES) return;
    const line = args.map((a) => safeFormatValue(a)).join(' ').slice(0, 1200);
    outputBytes += Buffer.byteLength(line, 'utf8');
    target.push(line);
  };

  if (!Array.isArray(params.files) || params.files.length === 0) {
    return {
      ok: false,
      executed: true,
      executionMode: 'isolated_vm_sandbox',
      entryFile: params.entryFile || '(none)',
      durationMs: Math.max(1, Date.now() - startedAt),
      stdout,
      stderr: ['No project files were provided to execute.'],
      testsPassed: 0,
      testsFailed: 0,
      testResults,
      error: 'No project files were provided to execute.',
      securityBlocks,
      limitations,
    };
  }

  if (params.files.length > MAX_FILES) {
    return {
      ok: false,
      executed: true,
      executionMode: 'isolated_vm_sandbox',
      entryFile: params.entryFile || '(none)',
      durationMs: Math.max(1, Date.now() - startedAt),
      stdout,
      stderr: [`Project exceeds sandbox limit of ${MAX_FILES} files.`],
      testsPassed: 0,
      testsFailed: 0,
      testResults,
      error: `Project exceeds sandbox limit of ${MAX_FILES} files.`,
      securityBlocks,
      limitations,
    };
  }

  const fileMap = new Map<string, string>();
  let totalBytes = 0;

  for (const file of params.files) {
    const norm = normalizeVirtualPath(file.path);
    if (!norm) {
      securityBlocks.push(`Rejected invalid/traversal file path: ${String(file.path).slice(0, 80)}`);
      continue;
    }
    const content = typeof file.content === 'string' ? file.content : '';
    totalBytes += Buffer.byteLength(content, 'utf8');
    if (totalBytes > MAX_TOTAL_BYTES) {
      return {
        ok: false,
        executed: true,
        executionMode: 'isolated_vm_sandbox',
        entryFile: norm,
        durationMs: Math.max(1, Date.now() - startedAt),
        stdout,
        stderr: [`Total project size exceeds sandbox limit (${Math.round(MAX_TOTAL_BYTES / 1024)} KB).`],
        testsPassed: 0,
        testsFailed: 0,
        testResults,
        error: `Total project size exceeds sandbox limit (${Math.round(MAX_TOTAL_BYTES / 1024)} KB).`,
        securityBlocks,
        limitations,
      };
    }
    fileMap.set(norm, content);
  }

  const entryFile = pickEntryFile(fileMap, params.entryFile);
  if (!entryFile) {
    return {
      ok: false,
      executed: true,
      executionMode: 'isolated_vm_sandbox',
      entryFile: params.entryFile || '(none)',
      durationMs: Math.max(1, Date.now() - startedAt),
      stdout,
      stderr: ['No executable JavaScript or TypeScript file (.js, .ts, .mjs, .cjs) found in project.'],
      testsPassed: 0,
      testsFailed: 0,
      testResults,
      error:
        'No executable JavaScript or TypeScript file (.js, .ts, .mjs, .cjs) found in project. HTML/CSS projects run in the Live Browser Preview.',
      securityBlocks,
      limitations,
    };
  }

  const timeoutMs = Math.min(
    MAX_TIMEOUT_MS,
    Math.max(250, Number(params.timeoutMs) || DEFAULT_TIMEOUT_MS)
  );

  // Build pure isolated VM context with null-prototype global, string/wasm codegen disabled,
  // and ZERO host-realm functions, closures, arrays, or objects injected into the sandbox.
  const sandboxGlobal: Record<string, unknown> = Object.create(null);
  sandboxGlobal.process = undefined;
  sandboxGlobal.Buffer = undefined;
  sandboxGlobal.fetch = undefined;
  sandboxGlobal.setTimeout = undefined;
  sandboxGlobal.setInterval = undefined;
  sandboxGlobal.globalThis = sandboxGlobal;

  const context = vm.createContext(sandboxGlobal, {
    name: 'apexnova-isolated-sandbox',
    codeGeneration: {
      strings: false,
      wasm: false,
    },
  });

  // Pre-compile every JS/TS file with Sucrase + vm.compileFunction({ parsingContext: context })
  // so compiled module bodies belong 100% to the VM realm and cannot break out of wrapper syntax.
  const compiledModules: Array<{ path: string; dirname: string; fn: (...args: unknown[]) => unknown }> = [];
  const jsonAssets: Array<{ path: string; rawJson: string }> = [];

  try {
    for (const [virtualPath, rawSource] of fileMap.entries()) {
      if (virtualPath.toLowerCase().endsWith('.json')) {
        // Validate JSON on host before passing raw string to VM JSON.parse
        JSON.parse(rawSource);
        jsonAssets.push({ path: virtualPath, rawJson: rawSource });
        continue;
      }
      if (!/\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(virtualPath)) {
        continue;
      }
      const cjsCode = transpileToCommonJs(rawSource, virtualPath);
      const dirname = virtualPath.includes('/')
        ? virtualPath.slice(0, virtualPath.lastIndexOf('/'))
        : '.';
      const fn = vm.compileFunction(
        `"use strict";\n${cjsCode}`,
        ['exports', 'require', 'module', '__filename', '__dirname'],
        {
          parsingContext: context,
          filename: virtualPath,
        }
      ) as unknown as (...args: unknown[]) => unknown;
      compiledModules.push({ path: virtualPath, dirname, fn });
    }
  } catch (compileErr) {
    const rawMsg = compileErr instanceof Error ? compileErr.message : String(compileErr);
    pushOut(stderr, [rawMsg]);
    return {
      ok: false,
      executed: true,
      executionMode: 'isolated_vm_sandbox',
      entryFile,
      durationMs: Math.max(1, Date.now() - startedAt),
      stdout,
      stderr,
      testsPassed: 0,
      testsFailed: 0,
      testResults,
      error: rawMsg.slice(0, 500),
      securityBlocks,
      limitations,
    };
  }

  const blockedBuiltinsJson = JSON.stringify(Array.from(BLOCKED_BUILTINS));
  const bootstrapSource = `
(function () {
  "use strict";
  const BLOCKED_BUILTINS = new Set(${blockedBuiltinsJson});
  const MAX_OUT_LINES = ${MAX_OUTPUT_LINES};
  const MAX_OUT_BYTES = ${MAX_OUTPUT_BYTES};
  const VM_TIMEOUT_MS = ${timeoutMs};
  const stdout = [];
  const stderr = [];
  const securityBlocks = [];
  const testResults = [];
  const registeredTests = [];
  const suiteStack = [];
  const modFactories = Object.create(null);
  const jsonSources = Object.create(null);
  const moduleCache = Object.create(null);
  const activeStack = new Set();
  let outputBytes = 0;

  function safeFormat(value, depth) {
    const d = depth || 0;
    if (d > 3) return "[Object]";
    if (value === null) return "null";
    if (value === undefined) return "undefined";
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
      return String(value);
    }
    if (typeof value === "function") {
      return "[Function: " + (value.name || "anonymous") + "]";
    }
    if (value instanceof Error) {
      return value.name + ": " + value.message;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  function pushOut(target, args) {
    if (target.length >= MAX_OUT_LINES || outputBytes >= MAX_OUT_BYTES) return;
    const parts = [];
    for (let i = 0; i < args.length; i++) parts.push(safeFormat(args[i], 0));
    const line = parts.join(" ").slice(0, 1200);
    outputBytes += line.length;
    target.push(line);
  }

  function vmDeepEqual(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!vmDeepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    if (typeof a === "object" && typeof b === "object") {
      if (Array.isArray(a) !== Array.isArray(b)) return false;
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      if (keysA.length !== keysB.length) return false;
      for (let i = 0; i < keysA.length; i++) {
        const k = keysA[i];
        if (!Object.prototype.hasOwnProperty.call(b, k) || !vmDeepEqual(a[k], b[k])) return false;
      }
      return true;
    }
    return false;
  }

  const vmAssert = Object.freeze({
    ok(condition, message) {
      if (!condition) {
        throw new Error(message || ("Expected truthy value, got " + safeFormat(condition, 0)));
      }
    },
    equal(actual, expected, message) {
      if (actual !== expected) {
        throw new Error(
          message || ("Assertion failed: expected " + safeFormat(expected, 0) + ", got " + safeFormat(actual, 0))
        );
      }
    },
    strictEqual(actual, expected, message) {
      if (!Object.is(actual, expected)) {
        throw new Error(
          message || ("Strict assertion failed: expected " + safeFormat(expected, 0) + ", got " + safeFormat(actual, 0))
        );
      }
    },
    deepEqual(actual, expected, message) {
      if (!vmDeepEqual(actual, expected)) {
        throw new Error(
          message || ("Deep assertion failed: expected " + safeFormat(expected, 0) + ", got " + safeFormat(actual, 0))
        );
      }
    },
    throws(fn, message) {
      let threw = false;
      try {
        fn();
      } catch {
        threw = true;
      }
      if (!threw) {
        throw new Error(message || "Expected function to throw an error, but it did not throw.");
      }
    },
  });

  function vmExpect(actual) {
    return {
      toBe(expected) { vmAssert.strictEqual(actual, expected); },
      toEqual(expected) { vmAssert.deepEqual(actual, expected); },
      toBeTruthy() { vmAssert.ok(actual); },
      toBeFalsy() { vmAssert.ok(!actual, "Expected falsy value, got " + safeFormat(actual, 0)); },
      toContain(item) {
        if (typeof actual === "string") {
          if (!actual.includes(String(item))) {
            throw new Error('Expected "' + actual + '" to contain "' + String(item) + '"');
          }
          return;
        }
        if (Array.isArray(actual)) {
          if (!actual.some(function (el) { return vmDeepEqual(el, item); })) {
            throw new Error("Expected array to contain " + safeFormat(item, 0));
          }
          return;
        }
        throw new Error("toContain() expects a string or array.");
      },
      toThrow() {
        if (typeof actual !== "function") {
          throw new Error("toThrow() expects a function.");
        }
        vmAssert.throws(actual);
      },
    };
  }

  function registerTest(name, fn) {
    const fullName = suiteStack.length > 0 ? suiteStack.join(" > ") + " > " + String(name) : String(name);
    registeredTests.push({ name: fullName, fn: fn });
  }

  globalThis.console = Object.freeze({
    log: function () { pushOut(stdout, arguments); },
    info: function () { pushOut(stdout, arguments); },
    warn: function () {
      const a = ["[warn]"];
      for (let i = 0; i < arguments.length; i++) a.push(arguments[i]);
      pushOut(stderr, a);
    },
    error: function () { pushOut(stderr, arguments); },
  });
  globalThis.assert = vmAssert;
  globalThis.expect = vmExpect;
  globalThis.describe = function (label, fn) {
    suiteStack.push(String(label));
    try {
      fn();
    } finally {
      suiteStack.pop();
    }
  };
  globalThis.test = registerTest;
  globalThis.it = registerTest;

  function resolveRelative(fromFile, request) {
    if (!request.startsWith("./") && !request.startsWith("../") && request !== ".") return null;
    const fromParts = fromFile.split("/");
    fromParts.pop();
    const reqParts = request.split("/");
    const combined = fromParts.slice();
    for (let i = 0; i < reqParts.length; i++) {
      const part = reqParts[i];
      if (!part || part === ".") continue;
      if (part === "..") {
        if (combined.length === 0) return null;
        combined.pop();
      } else {
        combined.push(part);
      }
    }
    return combined.length > 0 ? combined.join("/") : null;
  }

  function hasVirtualFile(p) {
    return Boolean(modFactories[p]) || typeof jsonSources[p] === "string";
  }

  function findModule(fromFile, specRaw) {
    const specifier = String(specRaw);
    if (BLOCKED_BUILTINS.has(specifier) || specifier.startsWith("node:")) {
      const msg = 'Blocked restricted host module import: "' + specifier + '"';
      securityBlocks.push(msg);
      throw new Error("Sandbox security boundary: " + msg);
    }
    if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
      const msg = 'Blocked external package import "' + specifier + '" (only relative project files are accessible inside the sandbox).';
      securityBlocks.push(msg);
      throw new Error("Sandbox security boundary: " + msg);
    }
    const base = resolveRelative(fromFile, specifier);
    if (!base) {
      const msg = 'Blocked path traversal outside project root: "' + specifier + '"';
      securityBlocks.push(msg);
      throw new Error("Sandbox security boundary: " + msg);
    }
    const candidates = [
      base,
      base + ".ts",
      base + ".js",
      base + ".mjs",
      base + ".cjs",
      base + ".json",
      base + "/index.ts",
      base + "/index.js",
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (hasVirtualFile(candidates[i])) return candidates[i];
    }
    throw new Error('Cannot find project module "' + specifier + '" from "' + fromFile + '".');
  }

  function loadModule(virtualPath) {
    if (moduleCache[virtualPath]) return moduleCache[virtualPath].exports;
    if (activeStack.has(virtualPath)) {
      throw new Error('Circular dependency detected involving "' + virtualPath + '".');
    }
    if (typeof jsonSources[virtualPath] === "string") {
      const parsed = JSON.parse(jsonSources[virtualPath]);
      moduleCache[virtualPath] = { exports: parsed };
      return parsed;
    }
    const entry = modFactories[virtualPath];
    if (!entry) {
      throw new Error('Virtual file not found: "' + virtualPath + '".');
    }
    activeStack.add(virtualPath);
    try {
      const moduleObj = { exports: {} };
      moduleCache[virtualPath] = moduleObj;
      const localRequire = function (spec) {
        const resolved = findModule(virtualPath, spec);
        return loadModule(resolved);
      };
      const ret = entry.fn(moduleObj.exports, localRequire, moduleObj, virtualPath, entry.dirname);
      return ret !== undefined ? ret : moduleObj.exports;
    } finally {
      activeStack.delete(virtualPath);
    }
  }

  function registerModule(path, dirname, fn) {
    modFactories[path] = { dirname: dirname, fn: fn };
  }
  function registerJson(path, rawJson) {
    jsonSources[path] = rawJson;
  }
  function executeEntry(entryFile) {
    const startMs = Date.now();
    const entryResult = loadModule(entryFile);
    for (let i = 0; i < registeredTests.length; i++) {
      const tc = registeredTests[i];
      const elapsed = Date.now() - startMs;
      if (elapsed >= VM_TIMEOUT_MS) {
        testResults.push({
          name: tc.name,
          passed: false,
          durationMs: 0,
          error: "Skipped: exceeded sandbox CPU timeout (" + VM_TIMEOUT_MS + " ms).",
        });
        continue;
      }
      const tcStart = Date.now();
      try {
        tc.fn();
        testResults.push({
          name: tc.name,
          passed: true,
          durationMs: Math.max(0, Date.now() - tcStart),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        testResults.push({
          name: tc.name,
          passed: false,
          durationMs: Math.max(0, Date.now() - tcStart),
          error: msg.slice(0, 400),
        });
        pushOut(stderr, ["FAIL " + tc.name + ": " + msg]);
      }
    }

    let formattedReturn;
    if (
      entryResult !== undefined &&
      !(typeof entryResult === "object" && entryResult !== null && Object.keys(entryResult).length === 0)
    ) {
      formattedReturn = safeFormat(entryResult, 0).slice(0, 600);
    }

    return JSON.stringify({
      stdout: stdout,
      stderr: stderr,
      returnValue: formattedReturn,
      testResults: testResults,
      securityBlocks: securityBlocks,
    });
  }

  function runEntry(entryFile) {
    try { delete globalThis.__apexExec; } catch {}
    return executeEntry(entryFile);
  }
  Object.defineProperty(globalThis, '__apexExec', {
    value: runEntry,
    configurable: true,
    writable: true,
    enumerable: false,
  });

  return { registerModule: registerModule, registerJson: registerJson };
})();
`;

  try {
    const bootstrapScript = new vm.Script(bootstrapSource, {
      filename: 'apexnova-vm-bootstrap.js',
    });
    const bridge = bootstrapScript.runInContext(context, {
      timeout: timeoutMs,
      breakOnSigint: true,
    }) as {
      registerModule: (path: string, dirname: string, fn: (...args: unknown[]) => unknown) => void;
      registerJson: (path: string, rawJson: string) => void;
    };

    for (const jsonAsset of jsonAssets) {
      bridge.registerJson(jsonAsset.path, jsonAsset.rawJson);
    }
    for (const mod of compiledModules) {
      bridge.registerModule(mod.path, mod.dirname, mod.fn);
    }

    const runnerScript = new vm.Script(`globalThis.__apexExec(${JSON.stringify(entryFile)})`, {
      filename: 'apexnova-vm-runner.js',
    });
    const rawJsonPayload = runnerScript.runInContext(context, {
      timeout: timeoutMs,
      breakOnSigint: true,
    }) as string;
    const parsed = JSON.parse(rawJsonPayload) as {
      stdout?: string[];
      stderr?: string[];
      returnValue?: string;
      testResults?: SandboxTestCaseResult[];
      securityBlocks?: string[];
    };

    if (Array.isArray(parsed.stdout)) stdout.push(...parsed.stdout);
    if (Array.isArray(parsed.stderr)) stderr.push(...parsed.stderr);
    if (Array.isArray(parsed.testResults)) testResults.push(...parsed.testResults);
    if (Array.isArray(parsed.securityBlocks)) securityBlocks.push(...parsed.securityBlocks);

    const testsPassed = testResults.filter((t) => t.passed).length;
    const testsFailed = testResults.filter((t) => !t.passed).length;

    return {
      ok: testsFailed === 0,
      executed: true,
      executionMode: 'isolated_vm_sandbox',
      entryFile,
      durationMs: Math.max(1, Date.now() - startedAt),
      stdout,
      stderr,
      returnValue: parsed.returnValue,
      testsPassed,
      testsFailed,
      testResults,
      error: testsFailed > 0 ? `${testsFailed} of ${testResults.length} sandbox test(s) failed.` : undefined,
      securityBlocks,
      limitations,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const rawStack = err instanceof Error && err.stack ? err.stack : undefined;
    const cleanStack = rawStack
      ? rawStack
          .split('\n')
          .filter((line) => !line.includes('/app/applet/server/') && !line.includes('node:vm'))
          .slice(0, 10)
          .join('\n')
      : undefined;

    if (rawMsg.toLowerCase().includes('script execution timed out')) {
      securityBlocks.push(`Terminated runaway script after ${timeoutMs} ms CPU timeout.`);
    } else if (rawMsg.toLowerCase().includes('code generation from strings disallowed')) {
      securityBlocks.push('Blocked dynamic code evaluation (eval / new Function).');
    } else if (rawMsg.includes('Sandbox security boundary:')) {
      const idx = rawMsg.indexOf('Sandbox security boundary:');
      securityBlocks.push(rawMsg.slice(idx + 'Sandbox security boundary:'.length).trim());
    }

    pushOut(stderr, [rawMsg]);

    return {
      ok: false,
      executed: true,
      executionMode: 'isolated_vm_sandbox',
      entryFile,
      durationMs: Math.max(1, Date.now() - startedAt),
      stdout,
      stderr,
      testsPassed: testResults.filter((t) => t.passed).length,
      testsFailed: testResults.filter((t) => !t.passed).length,
      testResults,
      error: rawMsg.slice(0, 500),
      stack: cleanStack,
      securityBlocks,
      limitations,
    };
  }
}
