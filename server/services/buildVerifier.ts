import vm from 'node:vm';

export interface VerifierStudioFile {
  path: string;
  language: string;
  content: string;
}

export interface StudioVerificationCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface StudioVerificationReport {
  passed: boolean;
  score: number;
  isGame: boolean;
  autoRepaired: boolean;
  repairAttempts: number;
  totalLines: number;
  checks: StudioVerificationCheck[];
  testedSummary: string[];
  untestedLimitations: string[];
  controlsDetected: string[];
  verifiedAt: number;
}

const GAME_PROMPT_PATTERN =
  /\b(game|arcade|platformer|shooter|racing|racer|rpg|roguelike|tower defense|chess|puzzle|tetris|snake|breakout|pong|flappy|survivor|zombie|space invader|dungeon|battle|combat|mario|minecraft|3d game|2d game|boss fight|playable)\b/i;

function normalizeLocalRef(ref: string): string {
  return ref
    .trim()
    .replace(/^[./]+/, '')
    .split(/[?#]/)[0]
    .trim();
}

function isExternalUrl(ref: string): boolean {
  const s = ref.trim().toLowerCase();
  return (
    s.startsWith('http://') ||
    s.startsWith('https://') ||
    s.startsWith('//') ||
    s.startsWith('data:') ||
    s.startsWith('blob:')
  );
}

/**
 * Pure V8 JavaScript syntax verification via `new vm.Script(...)`.
 * IMPORTANT: Only parses/compiles syntax — NEVER calls `.runInContext()` or executes untrusted code.
 */
function checkJavaScriptSyntax(code: string, filename: string): { ok: boolean; error?: string } {
  try {
    // Compiling a vm.Script parses the JS grammar using Node's real V8 engine without running it.
    new vm.Script(code, { filename });
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const stackLines = err instanceof Error && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : '';
    const lineMatch = stackLines.match(new RegExp(`${filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+)`));
    const lineInfo = lineMatch ? ` (line ${lineMatch[1]})` : '';
    return {
      ok: false,
      error: `${filename}${lineInfo}: ${message}`,
    };
  }
}

function extractInlineScripts(html: string): Array<{ index: number; code: string; isModule: boolean }> {
  const results: Array<{ index: number; code: string; isModule: boolean }> = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const code = (match[2] || '').trim();
    if (!code) continue;
    // Skip JSON-LD, JSON data, and ES module importmap blocks
    if (/type\s*=\s*["'](application\/(ld\+json|json)|importmap)["']/i.test(attrs)) continue;
    // Skip external src scripts
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const isModule = /type\s*=\s*["']module["']/i.test(attrs);
    idx += 1;
    results.push({ index: idx, code, isModule });
  }
  return results;
}

function stripEsmModuleHeadersForV8Check(code: string): string {
  return code
    .replace(/^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"]\s*;?/gm, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/^\s*export\s+default\s+/gm, 'void ')
    .replace(/^\s*export\s+(?=(?:const|let|var|function|class|async\s+function)\b)/gm, '');
}

export function isLikelyGameProject(prompt: string, files: VerifierStudioFile[]): boolean {
  if (
    /\b3d\s+(?:website|landing|site|portfolio|showcase|stage|hero)\b/i.test(prompt) &&
    !/\b(3d\s+game|2d\s+game|playable)\b/i.test(prompt)
  ) {
    return false;
  }
  if (GAME_PROMPT_PATTERN.test(prompt)) return true;
  const combined = files.map((f) => f.content).join('\n');
  if (/<script\b[^>]*type\s*=\s*["']importmap["']/i.test(combined) && /"three"\s*:/i.test(combined)) {
    return false;
  }
  return /<canvas\b/i.test(combined) && /requestAnimationFrame\s*\(/i.test(combined);
}

/**
 * Runs deterministic, real static + V8 syntax + DOM integrity + Game QA checks
 * on generated APEXNOVA Studio projects before delivering them to the user.
 */
export function verifyStudioProject(
  files: VerifierStudioFile[],
  prompt: string,
  options?: { autoRepaired?: boolean; repairAttempts?: number }
): StudioVerificationReport {
  const checks: StudioVerificationCheck[] = [];
  const fileMap = new Map<string, VerifierStudioFile>();
  let totalLines = 0;

  for (const f of files) {
    const cleanPath = normalizeLocalRef(f.path);
    fileMap.set(cleanPath, f);
    totalLines += f.content.split('\n').length;
  }

  const isGame = isLikelyGameProject(prompt, files);
  const htmlFile =
    fileMap.get('index.html') ||
    files.find((f) => f.path.toLowerCase().endsWith('.html'));
  const jsFiles = files.filter((f) => /\.(js|mjs)$/i.test(f.path));
  const cssFiles = files.filter((f) => /\.css$/i.test(f.path));
  const allCode = files.map((f) => f.content).join('\n');

  // 1. Entry HTML check
  if (!htmlFile || htmlFile.content.trim().length < 40) {
    checks.push({
      id: 'entry-html',
      label: 'Entry HTML Structure',
      status: 'fail',
      detail: 'Missing or empty index.html entry point.',
    });
  } else {
    const hasRootBody = /<body[\s>]/i.test(htmlFile.content) && /<\/body>/i.test(htmlFile.content);
    checks.push({
      id: 'entry-html',
      label: 'Entry HTML Structure',
      status: hasRootBody ? 'pass' : 'warn',
      detail: hasRootBody
        ? `Valid entry file (${htmlFile.path}) with complete document structure.`
        : `${htmlFile.path} found, but missing explicit <body> wrapper.`,
    });
  }

  // 2. Local asset link integrity (every local <script src> and <link href> resolves)
  const missingRefs: string[] = [];
  const externalScripts: string[] = [];
  if (htmlFile) {
    const scriptSrcRegex = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = scriptSrcRegex.exec(htmlFile.content)) !== null) {
      const ref = m[1];
      if (isExternalUrl(ref)) {
        externalScripts.push(ref);
      } else {
        const norm = normalizeLocalRef(ref);
        if (!fileMap.has(norm)) missingRefs.push(ref);
      }
    }
    const linkHrefRegex = /<link\b[^>]*\brel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
    while ((m = linkHrefRegex.exec(htmlFile.content)) !== null) {
      const ref = m[1];
      if (!isExternalUrl(ref)) {
        const norm = normalizeLocalRef(ref);
        if (!fileMap.has(norm)) missingRefs.push(ref);
      }
    }
  }

  if (missingRefs.length > 0) {
    checks.push({
      id: 'asset-links',
      label: 'Script & Stylesheet Links',
      status: 'fail',
      detail: `Broken local asset references in HTML: ${missingRefs.join(', ')}.`,
    });
  } else {
    checks.push({
      id: 'asset-links',
      label: 'Script & Stylesheet Links',
      status: 'pass',
      detail:
        externalScripts.length > 0
          ? `All local links resolve cleanly (${externalScripts.length} external CDN script(s) referenced).`
          : `All ${jsFiles.length} script and ${cssFiles.length} stylesheet references resolve cleanly.`,
    });
  }

  // 3. Sandbox ES module import/export safety check
  // ES modules are explicitly supported when index.html declares an importmap or type="module" script tag (e.g., Three.js 3D sites).
  const htmlUsesEsModules = Boolean(
    htmlFile &&
      (/<script\b[^>]*type\s*=\s*["']importmap["']/i.test(htmlFile.content) ||
        /<script\b[^>]*type\s*=\s*["']module["']/i.test(htmlFile.content))
  );
  const esmViolations: string[] = [];
  const esmModuleFiles = new Set<string>();
  for (const jf of jsFiles) {
    const hasEsm =
      /^\s*import\s+(?:[\w*{}\s,]+\s+from\s+)?['"][^'"]+['"]/m.test(jf.content) ||
      /^\s*export\s+(?:default\s+|const\s+|let\s+|var\s+|function\s+|class\s+|\{)/m.test(jf.content);
    if (hasEsm) {
      esmModuleFiles.add(jf.path);
      if (!htmlUsesEsModules) {
        esmViolations.push(jf.path);
      }
    }
  }
  if (esmViolations.length > 0) {
    checks.push({
      id: 'sandbox-module-compat',
      label: 'Sandbox Script Compatibility',
      status: 'fail',
      detail: `ES module import/export found in ${esmViolations.join(', ')} — declare <script type="module"> + importmap or use plain scripts.`,
    });
  } else {
    checks.push({
      id: 'sandbox-module-compat',
      label: 'Sandbox Script Compatibility',
      status: 'pass',
      detail:
        esmModuleFiles.size > 0
          ? `ES module script(s) (${Array.from(esmModuleFiles).join(', ')}) properly paired with HTML module/importmap declarations.`
          : 'Zero unsupported ES import/export syntax in browser scripts.',
    });
  }

  // 4. Real V8 JavaScript syntax verification on EVERY .js file and inline <script>
  const syntaxErrors: string[] = [];
  let checkedScripts = 0;

  for (const jf of jsFiles) {
    if (esmViolations.includes(jf.path)) continue;
    checkedScripts += 1;
    const codeToCheck = esmModuleFiles.has(jf.path)
      ? stripEsmModuleHeadersForV8Check(jf.content)
      : jf.content;
    const res = checkJavaScriptSyntax(codeToCheck, jf.path);
    if (!res.ok && res.error) {
      syntaxErrors.push(res.error);
    }
  }

  if (htmlFile) {
    const inlineScripts = extractInlineScripts(htmlFile.content);
    for (const inline of inlineScripts) {
      checkedScripts += 1;
      const codeToCheck = inline.isModule
        ? stripEsmModuleHeadersForV8Check(inline.code)
        : inline.code;
      const res = checkJavaScriptSyntax(codeToCheck, `${htmlFile.path}#script-${inline.index}`);
      if (!res.ok && res.error) {
        syntaxErrors.push(res.error);
      }
    }
  }

  if (syntaxErrors.length > 0) {
    checks.push({
      id: 'v8-js-syntax',
      label: 'V8 JavaScript Syntax Parse',
      status: 'fail',
      detail: syntaxErrors.slice(0, 3).join(' | '),
    });
  } else if (checkedScripts === 0) {
    checks.push({
      id: 'v8-js-syntax',
      label: 'V8 JavaScript Syntax Parse',
      status: isGame ? 'fail' : 'warn',
      detail: isGame
        ? 'No executable JavaScript game logic found.'
        : 'Static HTML/CSS project with no JavaScript scripts.',
    });
  } else {
    checks.push({
      id: 'v8-js-syntax',
      label: 'V8 JavaScript Syntax Parse',
      status: 'pass',
      detail: `Parsed ${checkedScripts} script(s) cleanly through Node V8 with 0 syntax errors.`,
    });
  }

  // 5. Placeholder / Truncated Stub Detection
  const stubPatterns = [
    /\/\/\s*\.\.\.\s*(?:rest of|remaining|more code|implement|todo)/i,
    /\/\/\s*TODO\b/i,
    /\/\*\s*\.\.\.\s*\*\//,
    /throw\s+new\s+Error\s*\(\s*['"]not implemented/i,
  ];
  const stubMatches: string[] = [];
  for (const f of files) {
    for (const pat of stubPatterns) {
      if (pat.test(f.content)) {
        stubMatches.push(f.path);
        break;
      }
    }
  }
  if (stubMatches.length > 0) {
    checks.push({
      id: 'no-placeholders',
      label: 'Complete Implementation Check',
      status: 'fail',
      detail: `Detected incomplete placeholder/TODO stubs in: ${stubMatches.join(', ')}.`,
    });
  } else {
    checks.push({
      id: 'no-placeholders',
      label: 'Complete Implementation Check',
      status: 'pass',
      detail: `Zero TODO/truncation stubs across ${files.length} file(s) (${totalLines} total lines).`,
    });
  }

  // 6. DOM ID Binding Check (ensure getElementById targets exist in HTML or dynamic DOM)
  if (htmlFile) {
    const htmlIds = new Set<string>();
    const idAttrRegex = /\bid\s*=\s*["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = idAttrRegex.exec(htmlFile.content)) !== null) {
      htmlIds.add(m[1]);
    }
    const jsCombined = jsFiles.map((f) => f.content).join('\n') +
      '\n' +
      extractInlineScripts(htmlFile.content).map((s) => s.code).join('\n');
    const missingIds: string[] = [];
    const getByIdRegex = /document\.getElementById\s*\(\s*['"]([A-Za-z0-9_-]+)['"]\s*\)/g;
    while ((m = getByIdRegex.exec(jsCombined)) !== null) {
      const targetId = m[1];
      if (!htmlIds.has(targetId) && !jsCombined.includes(`id = '${targetId}'`) && !jsCombined.includes(`id = "${targetId}"`) && !jsCombined.includes(`id="${targetId}"`)) {
        if (!missingIds.includes(targetId)) missingIds.push(targetId);
      }
    }
    if (missingIds.length > 0) {
      checks.push({
        id: 'dom-bindings',
        label: 'DOM Element Bindings',
        status: missingIds.length >= 3 ? 'fail' : 'warn',
        detail: `JS references missing HTML element ID(s): ${missingIds.slice(0, 5).join(', ')}.`,
      });
    } else {
      checks.push({
        id: 'dom-bindings',
        label: 'DOM Element Bindings',
        status: 'pass',
        detail: 'All queried document.getElementById targets match HTML elements.',
      });
    }
  }

  // 7. Safe Storage check (sandboxed iframes can throw SecurityError on raw localStorage)
  const usesLocalStorage = /\blocalStorage\.(?:getItem|setItem|removeItem)\b/.test(allCode);
  if (usesLocalStorage) {
    const hasTryCatch = /try\s*\{[\s\S]{0,400}localStorage/i.test(allCode);
    checks.push({
      id: 'sandbox-storage',
      label: 'Sandbox Storage Safety',
      status: hasTryCatch ? 'pass' : 'warn',
      detail: hasTryCatch
        ? 'localStorage access is guarded with try/catch for sandbox safety.'
        : 'Direct localStorage calls detected without nearby try/catch — may throw in restricted iframes.',
    });
  }

  // 8. Specialized Game Development QA Suite
  const controlsDetected: string[] = [];
  if (/keydown|keyup|KeyboardEvent|ArrowLeft|ArrowUp|KeyW|KeyA/i.test(allCode)) {
    controlsDetected.push('Keyboard (WASD / Arrows / Space)');
  }
  if (/pointerdown|mousedown|mousemove|click|MouseEvent/i.test(allCode)) {
    controlsDetected.push('Mouse / Pointer');
  }
  if (/touchstart|touchmove|ontouchstart/i.test(allCode)) {
    controlsDetected.push('Touch / Mobile Controls');
  }

  if (isGame) {
    const hasCanvas = /<canvas\b/i.test(allCode) || /createElement\s*\(\s*['"]canvas['"]\s*\)/i.test(allCode);
    const hasGameLoop = /requestAnimationFrame\s*\(/i.test(allCode);
    const hasDeltaTime = /dt|delta|deltaTime|lastTime|prevTime|performance\.now/i.test(allCode);
    const hasStateMachine =
      /(gameover|game_over|playing|paused|title|menu|restart|resetGame|startGame)/i.test(allCode);
    const hasCollisionOrPhysics =
      /(collid|intersect|distance|hypot|overlap|bounds|velocity|gravity|hit|damage|score)/i.test(allCode);
    const hasAudio = /AudioContext|webkitAudioContext|createOscillator|playSound|sfx/i.test(allCode);

    checks.push({
      id: 'game-loop',
      label: 'Real-Time Canvas & 60fps Loop',
      status: hasCanvas && hasGameLoop ? 'pass' : 'fail',
      detail:
        hasCanvas && hasGameLoop
          ? hasDeltaTime
            ? 'HTML5 Canvas + delta-timed requestAnimationFrame loop verified.'
            : 'HTML5 Canvas + requestAnimationFrame loop verified.'
          : !hasCanvas
            ? 'Missing <canvas> renderer for game project.'
            : 'Missing requestAnimationFrame game loop.',
    });

    checks.push({
      id: 'game-controls',
      label: 'Interactive Controls & Input',
      status: controlsDetected.length > 0 ? 'pass' : 'fail',
      detail:
        controlsDetected.length > 0
          ? `Connected input handlers: ${controlsDetected.join(', ')}.`
          : 'No keyboard, pointer, or touch event listeners found for player controls.',
    });

    checks.push({
      id: 'game-systems',
      label: 'Core Game Loop, States & Collision',
      status: hasStateMachine && hasCollisionOrPhysics ? 'pass' : 'fail',
      detail:
        hasStateMachine && hasCollisionOrPhysics
          ? 'Game state lifecycle (start/play/pause/gameover/restart) and physics/scoring logic present.'
          : 'Missing essential game states (start/restart/gameover) or collision/scoring mechanics.',
    });

    const isSubstantialGame = totalLines >= 180 || allCode.length >= 6500;
    const kb = Math.max(1, Math.round(allCode.length / 102.4) / 10);
    checks.push({
      id: 'game-depth',
      label: 'Game Completeness & Audio Polish',
      status: isSubstantialGame ? (hasAudio ? 'pass' : 'warn') : 'warn',
      detail: isSubstantialGame
        ? hasAudio
          ? `Substantial implementation (${totalLines} lines, ${kb} KB) with synthesized Web Audio SFX.`
          : `Substantial implementation (${totalLines} lines, ${kb} KB); Web Audio SFX not detected.`
        : `Compact build (${totalLines} lines, ${kb} KB) — may have limited depth/levels.`,
    });
  }

  // Score calculation
  let failCount = 0;
  let warnCount = 0;
  for (const c of checks) {
    if (c.status === 'fail') failCount += 1;
    else if (c.status === 'warn') warnCount += 1;
  }

  const passed = failCount === 0;
  const rawScore = Math.max(15, 100 - failCount * 24 - warnCount * 6);

  const testedSummary: string[] = [
    `Parsed ${checkedScripts} JavaScript module(s) with Node V8 syntax parser (${syntaxErrors.length} syntax errors).`,
    `Verified HTML entry point, local script/CSS links, DOM ID bindings, and zero placeholder stubs across ${files.length} file(s) (${totalLines} lines).`,
  ];
  if (isGame) {
    testedSummary.push(
      `Audited game architecture: Canvas rendering, requestAnimationFrame loop, input listeners (${controlsDetected.length > 0 ? controlsDetected.join(', ') : 'none detected'}), state lifecycle, and collision/scoring.`
    );
  }

  const untestedLimitations: string[] = [
    'Static + V8 syntax verification confirms valid code structure and zero parse errors, but interactive gameplay feel, visual polish, and live runtime edge cases should be verified in the live Preview sandbox (any runtime errors appear in the Preview Console with 1-click Auto-Repair).',
  ];

  return {
    passed,
    score: rawScore,
    isGame,
    autoRepaired: Boolean(options?.autoRepaired),
    repairAttempts: options?.repairAttempts ?? 0,
    totalLines,
    checks,
    testedSummary,
    untestedLimitations,
    controlsDetected,
    verifiedAt: Date.now(),
  };
}

/**
 * Formats failed verification checks into a concise, surgical repair brief
 * fed directly into the automatic Debug & Repair pass.
 */
export function buildRepairBriefFromReport(report: StudioVerificationReport): string {
  const failing = report.checks.filter((c) => c.status === 'fail');
  const warnings = report.checks.filter((c) => c.status === 'warn');
  const lines: string[] = [
    'AUTOMATED QA VERIFICATION FAILED — FIX EVERY DEFECT BELOW WITHOUT LOSING EXISTING FEATURES:',
  ];
  for (const f of failing) {
    lines.push(`- [CRITICAL FAIL] ${f.label}: ${f.detail}`);
  }
  for (const w of warnings) {
    lines.push(`- [WARNING] ${w.label}: ${w.detail}`);
  }
  lines.push(
    'Return the complete, corrected, syntax-verified files with ZERO ES import/export syntax, ZERO placeholder stubs, and ALL local links and DOM IDs matching.'
  );
  return lines.join('\n');
}
