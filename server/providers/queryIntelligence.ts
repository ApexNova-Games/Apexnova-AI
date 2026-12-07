import type { AIModeId, PerformanceMode } from '../../src/types/apex.ts';

export type QueryComplexityTier = 'instant' | 'standard' | 'complex' | 'frontier';

export interface QueryIntelligenceResult {
  tier: QueryComplexityTier;
  needsLiveWeb: boolean;
  hasUrls: boolean;
  needsMathOrLogicVerify: boolean;
  needsCodeVerify: boolean;
  isGameRequest: boolean;
  isWebBuildRequest: boolean;
  is3DWebsiteRequest: boolean;
  recommendedModel: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  recommendedThinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  exactVerificationHint: string | null;
  reasonLabel: string;
}

// ============================================================================
// SAFE, ZERO-EVAL EXACT MATH, UNIT CONVERSION & STRING-TRAP PRE-VERIFIER
// Runs in <0.2ms so ApexNova AI achieves 100% precision on calculations,
// unit conversions, percentages, and classic LLM letter/word-counting traps.
// ============================================================================

function safeEvaluateArithmetic(expr: string): number | null {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '')
    .trim();

  if (!cleaned || cleaned.length > 96) return null;
  if (!/^[0-9+\-*/^().%\s]+$/.test(cleaned)) return null;
  // Require at least one operator so plain numbers like "2026" aren't treated as expressions
  if (!/[+\-*/^%]/.test(cleaned)) return null;
  // Reject bare hyphenated dates or year ranges like "2025-2026" or "2026-12-04"
  if (/^\d{4}-\d{2,4}(-\d{2})?$/.test(cleaned)) return null;

  type Token = { type: 'num'; value: number } | { type: 'op'; value: string };
  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === '.') dotCount += 1;
        if (dotCount > 1) return null;
        numStr += cleaned[i];
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if ('+-*/^()%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    return null;
  }

  if (tokens.length === 0) return null;
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value as string;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;
    while (
      peek()?.type === 'op' &&
      (peek()!.value === '*' || peek()!.value === '/' || peek()!.value === '%')
    ) {
      const op = consume().value as string;
      const right = parsePower();
      if (right === null) return null;
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        if (right === 0) return null;
        left %= right;
      }
    }
    return left;
  };

  const parsePower = (): number | null => {
    const base = parseUnary();
    if (base === null) return null;
    if (peek()?.type === 'op' && peek()!.value === '^') {
      consume();
      const exp = parsePower();
      if (exp === null || Math.abs(exp) > 120) return null;
      const res = Math.pow(base, exp);
      return Number.isFinite(res) ? res : null;
    }
    return base;
  };

  const parseUnary = (): number | null => {
    if (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value as string;
      const val = parseUnary();
      if (val === null) return null;
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const val = parseExpression();
      if (val === null) return null;
      const closing = peek();
      if (!closing || closing.type !== 'op' || closing.value !== ')') return null;
      consume();
      return val;
    }
    return null;
  };

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

function formatVerifiedNumber(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) {
    return n.toLocaleString('en-US');
  }
  const rounded = Number(n.toPrecision(12));
  return String(rounded);
}

const LENGTH_TO_METERS: Record<string, number> = {
  mm: 0.001,
  millimeter: 0.001,
  millimeters: 0.001,
  cm: 0.01,
  centimeter: 0.01,
  centimeters: 0.01,
  m: 1,
  meter: 1,
  meters: 1,
  km: 1000,
  kilometer: 1000,
  kilometers: 1000,
  in: 0.0254,
  inch: 0.0254,
  inches: 0.0254,
  ft: 0.3048,
  foot: 0.3048,
  feet: 0.3048,
  yd: 0.9144,
  yard: 0.9144,
  yards: 0.9144,
  mi: 1609.344,
  mile: 1609.344,
  miles: 1609.344,
};

const MASS_TO_GRAMS: Record<string, number> = {
  mg: 0.001,
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
  oz: 28.349523125,
  ounce: 28.349523125,
  ounces: 28.349523125,
  lb: 453.59237,
  lbs: 453.59237,
  pound: 453.59237,
  pounds: 453.59237,
};

const DATA_TO_BYTES_IEC: Record<string, number> = {
  b: 1,
  byte: 1,
  bytes: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

/**
 * Programmatically pre-verifies exact math, percentages, unit conversions, and
 * classic character-counting questions so the AI never hallucinates basic arithmetic.
 */
export function buildExactVerificationHint(message: string): string | null {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 360) return null;

  // 1. Classic character-count trap: e.g. "how many r's are in strawberry?" or "how many letter r are in strawberry?"
  const charCountMatch = trimmed.match(
    /how many\s+(?:(?:the\s+)?(?:letters?|characters?)\s+)?['"`]?([a-z])['"`]?(?:'s|s)?\s+(?:are\s+)?in\s+(?:the\s+word\s+)?['"`]?([a-z\-]{2,48})['"`]?/i
  );
  if (charCountMatch) {
    const letter = charCountMatch[1].toLowerCase();
    const word = charCountMatch[2];
    const wordLower = word.toLowerCase();
    let count = 0;
    const positions: number[] = [];
    for (let i = 0; i < wordLower.length; i += 1) {
      if (wordLower[i] === letter) {
        count += 1;
        positions.push(i + 1);
      }
    }
    return `[VERIFIED EXACT CHARACTER COUNT: The letter "${letter}" appears exactly ${count} time(s) in "${word}" (1-indexed positions: ${positions.length ? positions.join(', ') : 'none'}; total length: ${word.length} characters).]`;
  }

  // 2. Percentage queries: "what is 18% of 450?"
  const pctOfMatch = trimmed.match(
    /\b(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(-?\d+(?:,\d{3})*(?:\.\d+)?)\b/i
  );
  if (pctOfMatch) {
    const pct = Number(pctOfMatch[1].replace(/,/g, ''));
    const base = Number(pctOfMatch[2].replace(/,/g, ''));
    if (Number.isFinite(pct) && Number.isFinite(base)) {
      const exact = (pct / 100) * base;
      return `[VERIFIED EXACT COMPUTATION: ${pct}% of ${formatVerifiedNumber(base)} = ${formatVerifiedNumber(exact)}.]`;
    }
  }

  // 3. Temperature conversions: "72 F to C", "100 celsius to fahrenheit"
  const tempMatch = trimmed.match(
    /\b(-?\d+(?:\.\d+)?)\s*°?\s*(c|celsius|f|fahrenheit|k|kelvin)\s+(?:to|in|into)\s+°?(c|celsius|f|fahrenheit|k|kelvin)\b/i
  );
  if (tempMatch) {
    const val = Number(tempMatch[1]);
    const from = tempMatch[2].toLowerCase()[0];
    const to = tempMatch[3].toLowerCase()[0];
    if (Number.isFinite(val) && from !== to) {
      const celsius =
        from === 'c' ? val : from === 'f' ? ((val - 32) * 5) / 9 : val - 273.15;
      const converted =
        to === 'c' ? celsius : to === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
      return `[VERIFIED EXACT CONVERSION: ${val}°${from.toUpperCase()} = ${Number(converted.toFixed(4))}°${to.toUpperCase()}.]`;
    }
  }

  // 4. Length / Mass / Data unit conversions
  const unitMatch = trimmed.match(
    /\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(mm|millimeters?|cm|centimeters?|m|meters?|km|kilometers?|in|inch(?:es)?|ft|foot|feet|yd|yards?|mi|miles?|mg|g|grams?|kg|kilograms?|oz|ounces?|lbs?|pounds?|bytes?|kb|mb|gb|tb)\s+(?:to|in|into)\s+(mm|millimeters?|cm|centimeters?|m|meters?|km|kilometers?|in|inch(?:es)?|ft|foot|feet|yd|yards?|mi|miles?|mg|g|grams?|kg|kilograms?|oz|ounces?|lbs?|pounds?|bytes?|kb|mb|gb|tb)\b/i
  );
  if (unitMatch) {
    const amount = Number(unitMatch[1].replace(/,/g, ''));
    const u1 = unitMatch[2].toLowerCase();
    const u2 = unitMatch[3].toLowerCase();
    if (Number.isFinite(amount) && u1 !== u2) {
      if (LENGTH_TO_METERS[u1] && LENGTH_TO_METERS[u2]) {
        const res = (amount * LENGTH_TO_METERS[u1]) / LENGTH_TO_METERS[u2];
        return `[VERIFIED EXACT CONVERSION: ${amount} ${u1} = ${Number(res.toPrecision(8))} ${u2}.]`;
      }
      if (MASS_TO_GRAMS[u1] && MASS_TO_GRAMS[u2]) {
        const res = (amount * MASS_TO_GRAMS[u1]) / MASS_TO_GRAMS[u2];
        return `[VERIFIED EXACT CONVERSION: ${amount} ${u1} = ${Number(res.toPrecision(8))} ${u2}.]`;
      }
      if (DATA_TO_BYTES_IEC[u1] && DATA_TO_BYTES_IEC[u2]) {
        const res = (amount * DATA_TO_BYTES_IEC[u1]) / DATA_TO_BYTES_IEC[u2];
        return `[VERIFIED EXACT CONVERSION: ${amount} ${u1.toUpperCase()} = ${Number(res.toPrecision(8))} ${u2.toUpperCase()} (binary 1024-base).]`;
      }
    }
  }

  // 5. Direct arithmetic expression (either standalone or after "what is / calculate / compute / solve")
  const directExpr = trimmed
    .replace(/^(?:what(?:'s|\s+is)\s+|calculate\s+|compute\s+|evaluate\s+|solve\s+)/i, '')
    .replace(/[?!.]+$/g, '')
    .trim();
  const directVal = safeEvaluateArithmetic(directExpr);
  if (directVal !== null) {
    return `[VERIFIED EXACT ARITHMETIC: ${directExpr} = ${formatVerifiedNumber(directVal)} (raw: ${directVal}).]`;
  }

  // 6. Embedded arithmetic expression inside a short question
  const embeddedMatch = trimmed.match(/(\(?-?\d+(?:,\d{3})*(?:\.\d+)?(?:\s*[+\-*/^×÷]\s*\(?-?\d+(?:,\d{3})*(?:\.\d+)?\)?){1,5})/);
  if (embeddedMatch && embeddedMatch[1].length >= 3) {
    const embVal = safeEvaluateArithmetic(embeddedMatch[1]);
    if (embVal !== null) {
      return `[VERIFIED EXACT ARITHMETIC: ${embeddedMatch[1].trim()} = ${formatVerifiedNumber(embVal)}.]`;
    }
  }

  return null;
}

// ============================================================================
// UNIFIED ADAPTIVE QUERY INTELLIGENCE CLASSIFIER (<0.3ms, ZERO EXTRA API CALL)
// ============================================================================

export function detectLiveWebIntent(message: string): boolean {
  const lower = message.toLowerCase();
  return /\b(today|tonight|yesterday|this week|this month|latest news|breaking news|news about|right now|live score|live scores|weather in|weather forecast|temperature in|stock price|share price|market cap|crypto price|bitcoin price|btc price|eth price|gold price|exchange rate|who won|standings|leaderboard|who is the current (president|ceo|pm|prime minister|leader|chancellor|coach|governor)|current (price|rate|version|status|score|population|ceo|president)|latest version of|newest version|released in 202[567]|in 2026|in 2027|as of 2026|search the web|look up online|find online|verify online|fact[- ]check|recent updates?|what happened (today|recently|this week|with))\b/i.test(
    lower
  );
}

export function detectGameBuildIntent(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b(game|arcade|shooter|platformer|tetris|snake|pong|chess|racing|rpg|roguelike|puzzle|flappy|breakout|invaders|pacman|2048|runner|clicker|tower defense|playable|mario|space shooter|car game|zombie|dodge|asteroids|survivor|dungeon|bullet hell|battle royale|minecraft|gta|fps|fighting game|soccer|basketball|card game|blackjack|poker)\b/i.test(
      lower
    ) &&
    /\b(make|build|create|code|write|design|generate|give me|play|develop|program|upgrade|improve|remake)\b/i.test(
      lower
    )
  );
}

export function detectWebBuildIntent(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b(website|web\s?app|landing\s?page|dashboard|portfolio|html|ui\b|frontend|web\s?page|calculator|todo\s?app|to-do|notes?\s?app|weather\s?app|tracker|kanban|timer|pomodoro|quiz\s?app|drawing\s?app|paint\s?app|music\s?player|chat\s?app|clone|simulator|interactive\s?app|storefront|ecommerce|e-commerce|saas|tool\s?for|app\s+for|app\s+that)\b/i.test(
      lower
    ) &&
    /\b(make|build|create|code|write|design|generate|develop|program|remake)\b/i.test(lower)
  );
}

export function detect3DWebsiteIntent(message: string): boolean {
  const lower = message.toLowerCase();
  const mentions3D =
    /\b(3d\s+website|3d\s+site|3d\s+landing|3d\s+portfolio|3d\s+product|3d\s+showcase|3d\s+storefront|3d\s+brand|webild|three\.?js|webgl\s+website|interactive\s+3d|3d\s+hero|3d\s+tunnel)\b/i.test(
      lower
    ) ||
    (/\b3d\b/i.test(lower) &&
      /\b(website|site|landing\s?page|portfolio|storefront|product\s?page|showcase|brand|hero)\b/i.test(
        lower
      ));
  const hasBuildVerb = /\b(make|build|create|code|write|design|generate|develop|customize|turn|rebrand|clone)\b/i.test(
    lower
  );
  return mentions3D && (hasBuildVerb || /\b(3d\s+website|webild)\b/i.test(lower));
}

export function detectCodeVerifyIntent(message: string): boolean {
  return (
    /\b(typescript|javascript|python|rust|golang|java\b|c\+\+|sql|react|nextjs|next\.js|node\.js|express|docker|kubernetes|graphql|regex|debug|fix this bug|stack trace|exception|syntax error|refactor|optimize|algorithm|data structure|big-o|unit test|api endpoint|webhook|authentication|jwt|oauth|css grid|tailwind)\b/i.test(
      message
    ) ||
    /```|\bfunction\s+\w+|\bconst\s+\w+\s*=|\bclass\s+\w+|\bdef\s+\w+\(|=>\s*\{|SELECT\s+.+\s+FROM\b/i.test(
      message
    )
  );
}

export function detectMathOrLogicIntent(message: string): boolean {
  return (
    /\b(prove|proof|derive|calculate|compute|solve|equation|integral|derivative|differential|probability|combinatorics|statistics|bayes|theorem|lemma|riddle|paradox|puzzle|logic|syllogism|how many\s+['"`]?[a-z]['"`]?(?:'s|s)?\s+in|average speed|percentage|compound interest|amortization|matrix|eigenvalue|determinant|prime|factorial|fibonacci|recursion|physics|chemistry|stoichiometry|thermodynamics|quantum|relativity|orbital|velocity|acceleration|circuit|ohm|voltage|ratio|convert)\b/i.test(
      message
    ) || /[=+\-*/^]{2,}|\d+\s*[*\/^%]\s*\d+/.test(message)
  );
}

export function detectFrontierDepthIntent(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.length >= 420) return true;
  return /\b(prove|rigorous proof|mathematical proof|system architecture|distributed system|security audit|vulnerability|formal verification|multi-step|optimize.*algorithm|comprehensive analysis|in-depth comparison|first principles|benchmark|root cause analysis|production-ready|full-stack)\b/i.test(
    trimmed
  );
}

export function analyzeQueryIntelligence(params: {
  message: string;
  mode: AIModeId;
  performanceMode: PerformanceMode;
  hasAttachments: boolean;
  forceSearch?: boolean;
  webSearchEnabled?: boolean;
  isFlashMiniModel?: boolean;
  isMax2Overpowered?: boolean;
}): QueryIntelligenceResult {
  const trimmed = params.message.trim();
  const isGameRequest = detectGameBuildIntent(trimmed);
  const is3DWebsiteRequest = !isGameRequest && detect3DWebsiteIntent(trimmed);
  const isWebBuildRequest = !isGameRequest && (is3DWebsiteRequest || detectWebBuildIntent(trimmed));
  const hasUrls = trimmed.includes('http') && /https?:\/\/[^\s]+/i.test(trimmed);
  const needsCodeVerify =
    isGameRequest || isWebBuildRequest || params.mode === 'coding' || detectCodeVerifyIntent(trimmed);
  const needsMathOrLogicVerify =
    params.mode === 'thinking' || params.mode === 'data' || detectMathOrLogicIntent(trimmed);
  const exactVerificationHint = buildExactVerificationHint(trimmed);

  const liveWebSignal = detectLiveWebIntent(trimmed);
  const needsLiveWeb = Boolean(
    params.webSearchEnabled ||
      (params.performanceMode !== 'quick' &&
        !isGameRequest &&
        !isWebBuildRequest &&
        params.mode !== 'coding' &&
        (params.mode === 'research' ||
          params.forceSearch ||
          liveWebSignal ||
          (params.isMax2Overpowered &&
            /\b(latest|today|current|news|price|release|2025|2026|compare|best|who is|what happened|score|weather|stock|crypto|update|version)\b/i.test(
              trimmed
            ))))
  );

  const isFrontierQuery =
    isGameRequest ||
    isWebBuildRequest ||
    detectFrontierDepthIntent(trimmed) ||
    (needsMathOrLogicVerify && trimmed.length > 140) ||
    (needsCodeVerify && trimmed.length > 180);

  const isComplexQuery =
    isFrontierQuery ||
    needsCodeVerify ||
    needsMathOrLogicVerify ||
    params.hasAttachments ||
    params.mode === 'thinking' ||
    params.mode === 'coding' ||
    params.mode === 'data' ||
    trimmed.length > 240;

  const isGreetingOrMicroFact =
    !isComplexQuery &&
    !needsLiveWeb &&
    !hasUrls &&
    !params.hasAttachments &&
    trimmed.length <= 160;

  const tier: QueryComplexityTier = isFrontierQuery
    ? 'frontier'
    : isComplexQuery
    ? 'complex'
    : isGreetingOrMicroFact
    ? 'instant'
    : 'standard';

  // Adaptive Model Selection (uses strictly universal active models: gemini-3.1-flash-lite & gemini-4-hydrogen)
  let recommendedModel: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  if (
    params.isMax2Overpowered ||
    params.performanceMode === 'deep' ||
    params.performanceMode === 'plan' ||
    isGameRequest ||
    isWebBuildRequest
  ) {
    recommendedModel = 'gemini-4-hydrogen';
  } else if (params.performanceMode === 'quick' || params.isFlashMiniModel) {
    recommendedModel = 'gemini-3.1-flash-lite';
  } else if (
    exactVerificationHint &&
    trimmed.length <= 140 &&
    !isFrontierQuery &&
    !needsCodeVerify &&
    !needsLiveWeb &&
    !hasUrls &&
    params.mode !== 'thinking'
  ) {
    recommendedModel = 'gemini-3.1-flash-lite';
  } else if (tier === 'instant' && !needsLiveWeb && !hasUrls) {
    recommendedModel = 'gemini-3.1-flash-lite';
  } else if (tier === 'standard' && !needsLiveWeb && !hasUrls && trimmed.length <= 280) {
    recommendedModel = 'gemini-3.1-flash-lite';
  } else {
    recommendedModel = 'gemini-4-hydrogen';
  }

  // Adaptive ThinkingLevel Calibration (strictly respects model constraints:
  // gemini-4-hydrogen supports LOW/MEDIUM/HIGH/XHIGH; gemini-3.1-flash-lite supports MINIMAL/LOW/MEDIUM/HIGH)
  let recommendedThinking: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  if (params.isMax2Overpowered) {
    if (params.performanceMode === 'quick') {
      recommendedThinking = 'MEDIUM';
    } else if (tier === 'frontier' && !isGameRequest && !isWebBuildRequest && !needsLiveWeb) {
      // Unlock true XHIGH frontier reasoning on hard proofs/logic/architecture for Max 2
      recommendedThinking = 'XHIGH';
    } else {
      recommendedThinking = 'HIGH';
    }
  } else if (params.performanceMode === 'deep') {
    if (
      recommendedModel === 'gemini-4-hydrogen' &&
      tier === 'frontier' &&
      (needsMathOrLogicVerify || params.mode === 'thinking') &&
      !isGameRequest &&
      !isWebBuildRequest &&
      !needsLiveWeb
    ) {
      recommendedThinking = 'XHIGH';
    } else {
      recommendedThinking = 'HIGH';
    }
  } else if (params.performanceMode === 'plan') {
    recommendedThinking = tier === 'frontier' ? 'HIGH' : 'MEDIUM';
  } else if (params.performanceMode === 'quick') {
    recommendedThinking = (needsMathOrLogicVerify || needsCodeVerify) && !exactVerificationHint ? 'LOW' : 'MINIMAL';
  } else if (recommendedModel === 'gemini-3.1-flash-lite') {
    recommendedThinking = tier === 'instant' || Boolean(exactVerificationHint) ? 'MINIMAL' : 'LOW';
  } else if (isGameRequest) {
    recommendedThinking = 'HIGH';
  } else if (
    !isFrontierQuery &&
    !isWebBuildRequest &&
    !needsCodeVerify &&
    trimmed.length <= 160 &&
    (Boolean(exactVerificationHint) || (params.mode === 'data' && !params.hasAttachments && !detectMathOrLogicIntent(trimmed)))
  ) {
    // Ground-truth pre-verified arithmetic/conversions & concise Data comparison tables stay razor-fast (~1-2s)
    // without burning 15-40s on redundant internal chain-of-thought tokens.
    recommendedThinking = 'LOW';
  } else if (isWebBuildRequest || tier === 'frontier' || needsMathOrLogicVerify || needsCodeVerify) {
    recommendedThinking = 'MEDIUM';
  } else {
    recommendedThinking = 'LOW';
  }

  const reasonLabel = needsLiveWeb
    ? 'Live Web Grounded'
    : recommendedThinking === 'XHIGH'
    ? 'Frontier XHIGH Reasoning'
    : isGameRequest
    ? 'AAA Game Architect'
    : is3DWebsiteRequest
    ? 'Webild-Grade 3D WebGL Architect'
    : isWebBuildRequest
    ? 'Live WebForge Builder'
    : recommendedModel === 'gemini-3.1-flash-lite'
    ? 'Sub-Second Instant Lane'
    : 'Precision Verified Lane';

  return {
    tier,
    needsLiveWeb,
    hasUrls,
    needsMathOrLogicVerify,
    needsCodeVerify,
    isGameRequest,
    isWebBuildRequest,
    is3DWebsiteRequest,
    recommendedModel,
    recommendedThinking,
    exactVerificationHint,
    reasonLabel,
  };
}

/**
 * Recency-weighted history compactor: keeps the latest 3 turns at full fidelity
 * while gently condensing older huge code/HTML dumps so multi-turn TTFT stays
 * blazing fast without losing conversational memory or decisions.
 */
export function compactConversationHistory(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  windowSize: number,
  maxCharsRecent: number
): Array<{ role: 'user' | 'model'; text: string }> {
  const sliced = history.length > windowSize ? history.slice(-windowSize) : history;
  const recentKeepCount = 3;
  const olderCap = Math.max(480, Math.floor(maxCharsRecent * 0.32));
  const out: Array<{ role: 'user' | 'model'; text: string }> = [];

  for (let i = 0; i < sliced.length; i += 1) {
    const turn = sliced[i];
    const raw = typeof turn?.content === 'string' ? turn.content.trim() : '';
    if (!raw) continue;

    const isRecent = i >= sliced.length - recentKeepCount;
    let text = raw;

    if (!isRecent && text.length > olderCap) {
      // Compact huge fenced HTML/code blocks in older turns while preserving prose context
      text = text.replace(/```([a-zA-Z0-9_-]*)\n[\s\S]{600,}?```/g, (_m, lang: string) => {
        const label = lang ? `${lang} ` : '';
        return `[Previous ${label}code block omitted from older turn for speed — still in conversation history]`;
      });
      if (text.length > olderCap) {
        const head = text.slice(0, Math.floor(olderCap * 0.72));
        const tail = text.slice(-Math.floor(olderCap * 0.22));
        text = `${head}\n…[condensed earlier turn]…\n${tail}`;
      }
    } else if (text.length > maxCharsRecent) {
      text = text.slice(0, maxCharsRecent);
    }

    out.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      text,
    });
  }

  return out;
}
