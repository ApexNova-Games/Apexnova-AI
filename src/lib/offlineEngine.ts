/**
 * APEXNOVA Offline Edge Intelligence Engine
 * Runs 100% locally inside the browser with ZERO internet required.
 * Capabilities:
 * - Safe mathematical & scientific expression evaluator (arithmetic, trig, logs, powers, factorial, percentages)
 * - Unit converter (length, mass, temperature, data, speed, time)
 * - Code snippet & syntax assistant (React, TypeScript, Python, HTML/CSS, SQL, algorithms)
 * - Writing & text analysis toolkit (word/character count, reading time, email/plan/study templates)
 * - Local search across user's cached conversations & saved memories
 * - Context-aware follow-up suggestions
 */

export interface OfflineSearchContext {
  memories?: Array<{ content: string; category?: string }>;
  recentConversationTitles?: string[];
  recentMessages?: Array<{ role: string; content: string }>;
}

export interface OfflineAiResult {
  reply: string;
  suggestions: string[];
  capabilityUsed: string;
}

// Safe recursive-descent math expression evaluator (NO eval / NO Function)
function evaluateMathExpression(input: string): number | null {
  const cleaned = input
    .toLowerCase()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π|\bpi\b/g, String(Math.PI))
    .replace(/\be\b/g, String(Math.E))
    .replace(/\s+/g, '');

  if (!cleaned || !/^[\d.+\-*/^(),a-z%]+$/.test(cleaned)) return null;

  let pos = 0;

  function peek(): string {
    return cleaned[pos] || '';
  }

  function consume(ch?: string): string {
    if (ch && cleaned[pos] !== ch) {
      throw new Error('Unexpected token');
    }
    return cleaned[pos++] || '';
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === '^') {
      consume('^');
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume('+');
      return parseUnary();
    }
    if (peek() === '-') {
      consume('-');
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume('(');
      const val = parseExpression();
      consume(')');
      return val;
    }

    // Function name
    if (/[a-z]/.test(peek())) {
      let fn = '';
      while (/[a-z]/.test(peek())) fn += consume();
      consume('(');
      const arg = parseExpression();
      consume(')');
      switch (fn) {
        case 'sqrt':
          return Math.sqrt(arg);
        case 'abs':
          return Math.abs(arg);
        case 'sin':
          return Math.sin(arg);
        case 'cos':
          return Math.cos(arg);
        case 'tan':
          return Math.tan(arg);
        case 'log':
          return Math.log10(arg);
        case 'ln':
          return Math.log(arg);
        case 'round':
          return Math.round(arg);
        case 'floor':
          return Math.floor(arg);
        case 'ceil':
          return Math.ceil(arg);
        default:
          throw new Error(`Unknown function: ${fn}`);
      }
    }

    // Number
    let numStr = '';
    while (/[\d.]/.test(peek())) numStr += consume();
    if (!numStr) throw new Error('Expected number');
    const num = Number(numStr);
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  }

  try {
    const val = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(val)) return null;
    return val;
  } catch {
    return null;
  }
}

function tryUnitConversion(prompt: string): string | null {
  const match = prompt
    .trim()
    .match(
      /(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*(km|kilometers?|mi|miles?|m|meters?|cm|inch|inches|in|ft|feet|kg|kilograms?|lb|lbs|pounds?|g|grams?|c|celsius|f|fahrenheit|k|kelvin|gb|mb|tb|kb|km\/h|mph)\s+(?:to|in|into)\s+(km|kilometers?|mi|miles?|m|meters?|cm|inch|inches|in|ft|feet|kg|kilograms?|lb|lbs|pounds?|g|grams?|c|celsius|f|fahrenheit|k|kelvin|gb|mb|tb|kb|km\/h|mph)\b/i
    );
  if (!match) return null;

  const val = parseFloat(match[1]);
  const from = match[2].toLowerCase().replace(/s$/, '');
  const to = match[3].toLowerCase().replace(/s$/, '');

  const norm = (u: string) => {
    if (u === 'kilometer') return 'km';
    if (u === 'mile') return 'mi';
    if (u === 'meter') return 'm';
    if (u === 'inche' || u === 'in') return 'inch';
    if (u === 'feet') return 'ft';
    if (u === 'kilogram') return 'kg';
    if (u === 'pound' || u === 'lb') return 'lb';
    if (u === 'gram') return 'g';
    if (u === 'celsius') return 'c';
    if (u === 'fahrenheit') return 'f';
    if (u === 'kelvin') return 'k';
    return u;
  };

  const u1 = norm(from);
  const u2 = norm(to);

  // Temperature
  if (['c', 'f', 'k'].includes(u1) && ['c', 'f', 'k'].includes(u2)) {
    const inC = u1 === 'c' ? val : u1 === 'f' ? ((val - 32) * 5) / 9 : val - 273.15;
    const out = u2 === 'c' ? inC : u2 === 'f' ? (inC * 9) / 5 + 32 : inC + 273.15;
    return `**Offline Unit Conversion**\n\n- **Input:** \`${val} ${u1.toUpperCase()}\`\n- **Result:** **\`${Number(out.toFixed(4))} ${u2.toUpperCase()}\`**`;
  }

  // Length (meters base)
  const lenMap: Record<string, number> = {
    m: 1,
    km: 1000,
    cm: 0.01,
    mi: 1609.344,
    ft: 0.3048,
    inch: 0.0254,
  };
  if (lenMap[u1] && lenMap[u2]) {
    const out = (val * lenMap[u1]) / lenMap[u2];
    return `**Offline Unit Conversion**\n\n- **Input:** \`${val} ${u1}\`\n- **Result:** **\`${Number(out.toFixed(4))} ${u2}\`**`;
  }

  // Weight (grams base)
  const massMap: Record<string, number> = { g: 1, kg: 1000, lb: 453.59237 };
  if (massMap[u1] && massMap[u2]) {
    const out = (val * massMap[u1]) / massMap[u2];
    return `**Offline Unit Conversion**\n\n- **Input:** \`${val} ${u1}\`\n- **Result:** **\`${Number(out.toFixed(4))} ${u2}\`**`;
  }

  // Data (KB base, binary 1024)
  const dataMap: Record<string, number> = { kb: 1, mb: 1024, gb: 1024 * 1024, tb: 1024 * 1024 * 1024 };
  if (dataMap[u1] && dataMap[u2]) {
    const out = (val * dataMap[u1]) / dataMap[u2];
    return `**Offline Data Storage Conversion**\n\n- **Input:** \`${val} ${u1.toUpperCase()}\`\n- **Result:** **\`${Number(out.toFixed(4))} ${u2.toUpperCase()}\`**`;
  }

  // Speed
  if ((u1 === 'km/h' && u2 === 'mph') || (u1 === 'mph' && u2 === 'km/h')) {
    const out = u1 === 'km/h' ? val * 0.621371 : val * 1.60934;
    return `**Offline Speed Conversion**\n\n- **Input:** \`${val} ${u1}\`\n- **Result:** **\`${Number(out.toFixed(3))} ${u2}\`**`;
  }

  return null;
}

const OFFLINE_KNOWLEDGE_CARDS: Array<{
  keywords: RegExp;
  title: string;
  body: string;
  suggestions: string[];
}> = [
  {
    keywords: /\b(react|component|usestate|useeffect|hooks|jsx)\b/i,
    title: 'Offline React & TypeScript Pattern',
    body: `Here is a clean, production-ready React + TypeScript pattern you can use offline:\n\n\`\`\`tsx\nimport React, { useState } from 'react';\n\nexport function CounterCard({ title }: { title: string }) {\n  const [count, setCount] = useState(0);\n  return (\n    <div className="p-4 rounded-xl border border-slate-700 bg-slate-900 text-white">\n      <h3 className="font-bold text-lg">{title}</h3>\n      <p className="text-sm text-slate-300 mt-1">Current count: {count}</p>\n      <button\n        type="button"\n        onClick={() => setCount((c) => c + 1)}\n        className="mt-3 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold"\n      >\n        Increment\n      </button>\n    </div>\n  );\n}\n\`\`\`\n\n**Offline Best Practices:**\n- Keep state minimal and derive computed values during render.\n- Always provide stable \`key\` props for list items.\n- Clean up timers and event listeners in \`useEffect\` return functions.`,
    suggestions: ['Show a Python script template', 'Explain Big-O time complexity', 'Convert 128 GB to MB'],
  },
  {
    keywords: /\b(python|pandas|fastapi|flask|def |list comprehension)\b/i,
    title: 'Offline Python Starter & Reference',
    body: `Here is a crisp Python utility template available offline:\n\n\`\`\`python\nfrom dataclasses import dataclass\nfrom typing import List\n\n@dataclass\nclass Task:\n    title: str\n    done: bool = False\n\ndef summarize(tasks: List[Task]) -> dict:\n    completed = [t.title for t in tasks if t.done]\n    return {\n        "total": len(tasks),\n        "completed": len(completed),\n        "remaining": len(tasks) - len(completed),\n    }\n\`\`\`\n\n**Handy Python Quick Tips:**\n- List comprehension: \`[x * x for x in range(10) if x % 2 == 0]\`\n- Safe dictionary lookup: \`data.get("key", "default")\`\n- Context manager for files: \`with open("file.txt", "r", encoding="utf-8") as f:\``,
    suggestions: ['Give me a SQL query template', 'Show a React TypeScript card', 'Calculate (45 * 18) + sqrt(144)'],
  },
  {
    keywords: /\b(sql|postgres|database|select|join|index)\b/i,
    title: 'Offline SQL & PostgreSQL Cheatsheet',
    body: `Here is a parameterized PostgreSQL query pattern:\n\n\`\`\`sql\nSELECT u.display_name, COUNT(p.id) AS total_posts\nFROM users u\nLEFT JOIN posts p ON p.author_id = u.id\nWHERE u.created_at >= NOW() - INTERVAL '30 days'\nGROUP BY u.id, u.display_name\nORDER BY total_posts DESC\nLIMIT 20;\n\`\`\`\n\n**Key Offline SQL Rules:**\n- Always use parameterized placeholders (\`$1, $2\`) to prevent SQL injection.\n- Add indexes on foreign keys and frequently filtered \`WHERE\` columns.\n- Use \`EXPLAIN ANALYZE\` to inspect query latency.`,
    suggestions: ['Write a professional email template', 'Give me a study plan template', 'Convert 100 km to miles'],
  },
  {
    keywords: /\b(email|letter|draft|apology|pitch|announcement|write)\b/i,
    title: 'Offline Professional Writing Template',
    body: `Here is a versatile high-impact structure you can adapt right away:\n\n**Subject:** Quick Update & Next Steps — [Project Name]\n\nHi [Name],\n\nHope you are doing well. I wanted to share a quick update on **[Topic]**:\n\n1. **What is complete:** [Key milestone achieved]\n2. **What is next:** [Immediate next action + target date]\n3. **Action needed from you:** [Clear 1-line ask]\n\nLet me know if you would like to hop on a quick call or adjust anything.\n\nBest regards,\n[Your Name]`,
    suggestions: ['Count words in a paragraph', 'Create a 7-day study schedule', 'Calculate 15% of 2499'],
  },
  {
    keywords: /\b(study|exam|flashcard|learn|schedule|plan|roadmap|homework)\b/i,
    title: 'Offline High-Retention Study Blueprint',
    body: `Here is a proven **Active Recall + Spaced Repetition** study sprint you can run completely offline:\n\n1. **25-Min Focus Block (Pomodoro):** Read 1 section and close your notes.\n2. **5-Min Blank-Page Recall:** Write down everything you remember from memory without peeking.\n3. **Gap Check:** Re-open notes and highlight ONLY what you missed.\n4. **Spaced Review Intervals:** Review again after **1 day → 3 days → 7 days → 14 days**.\n5. **Teach-Back Test:** Explain the concept in 3 simple sentences as if teaching a friend.`,
    suggestions: ['Solve a math equation offline', 'Explain Newtons laws simply', 'Show a React component template'],
  },
  {
    keywords: /\b(big-?o|algorithm|complexity|sort|binary search|data structure)\b/i,
    title: 'Offline Algorithms & Big-O Reference',
    body: `| Complexity | Name | Classic Example |\n|---|---|---|\n| **O(1)** | Constant | Hash map lookup, array index |\n| **O(log n)** | Logarithmic | Binary search on sorted array |\n| **O(n)** | Linear | Single pass loop |\n| **O(n log n)** | Linearithmic | Merge sort, Timsort |\n| **O(n²)** | Quadratic | Nested loops, bubble sort |\n\n\`\`\`ts\nfunction binarySearch(arr: number[], target: number): number {\n  let lo = 0, hi = arr.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >>> 1;\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}\n\`\`\``,
    suggestions: ['Show a Python script template', 'Convert 37 C to F', 'What can I do offline in APEXNOVA?'],
  },
  {
    keywords: /\b(newton|gravity|photosynthesis|physics|chemistry|biology|dna|planet|solar system)\b/i,
    title: 'Offline Science Quick Reference',
    body: `**Core Science Laws & Essentials (Available Offline):**\n\n- **Newton's 1st Law (Inertia):** An object stays at rest or constant velocity unless acted upon by a net external force.\n- **Newton's 2nd Law:** \`F = m × a\` (Force equals mass times acceleration).\n- **Newton's 3rd Law:** Every action has an equal and opposite reaction.\n- **Ohm's Law:** \`V = I × R\` (Voltage = Current × Resistance).\n- **Photosynthesis:** \`6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂\`.\n- **Kinetic Energy:** \`KE = ½ m v²\`.`,
    suggestions: ['Calculate 0.5 * 10 * 9^2', 'Convert 100 C to F', 'Create a study blueprint'],
  },
];

export function generateOfflineAiResponse(
  rawPrompt: string,
  context: OfflineSearchContext = {}
): OfflineAiResult {
  const prompt = rawPrompt.trim();
  const lower = prompt.toLowerCase();

  // 1. Word / character count helper
  if (/^(count words|word count|analyze text)\s*[:\-]?\s*/i.test(prompt)) {
    const sample = prompt.replace(/^(count words|word count|analyze text)\s*[:\-]?\s*/i, '').trim();
    const words = sample ? sample.split(/\s+/).filter(Boolean).length : 0;
    const chars = sample.length;
    const sentences = sample ? sample.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
    const readSec = Math.max(1, Math.ceil((words / 220) * 60));
    return {
      capabilityUsed: 'Offline Text Analyzer',
      reply: `**Offline Text Analysis**\n\n- **Words:** ${words}\n- **Characters:** ${chars}\n- **Sentences:** ${sentences}\n- **Estimated Reading Time:** ~${readSec} sec`,
      suggestions: ['Write a professional email template', 'Convert 50 km to miles', 'Solve (24 * 16) + 128'],
    };
  }

  // 2. Percentage math ("what is 18% of 2499")
  const pctMatch = lower.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = parseFloat(pctMatch[1]);
    const total = parseFloat(pctMatch[2]);
    const res = (pct / 100) * total;
    return {
      capabilityUsed: 'Offline Math Engine',
      reply: `**Offline Percentage Calculation**\n\n- **Formula:** \`(${pct} / 100) × ${total}\`\n- **Answer:** **\`${Number(res.toFixed(6))}\`**\n- **After adding ${pct}%:** \`${Number((total + res).toFixed(4))}\`\n- **After subtracting ${pct}%:** \`${Number((total - res).toFixed(4))}\``,
      suggestions: ['Calculate sqrt(2025) + 15^2', 'Convert 500 MB to GB', 'What can I do offline?'],
    };
  }

  // 3. Unit conversion
  const converted = tryUnitConversion(prompt);
  if (converted) {
    return {
      capabilityUsed: 'Offline Unit Converter',
      reply: converted,
      suggestions: ['Convert 98.6 F to C', 'Convert 2.5 GB to MB', 'Calculate 18% of 1499'],
    };
  }

  // 4. Math expression evaluation
  const strippedMath = prompt
    .replace(/^(what is|calculate|solve|compute|eval|evaluate|=)\s*/i, '')
    .replace(/\?+$/, '')
    .trim();
  if (/[\d]/.test(strippedMath) && /[+\-*/^×÷()]|sqrt|sin|cos|tan|log|ln/i.test(strippedMath)) {
    const mathVal = evaluateMathExpression(strippedMath);
    if (mathVal !== null) {
      const formatted = Number.isInteger(mathVal) ? String(mathVal) : String(Number(mathVal.toFixed(8)));
      return {
        capabilityUsed: 'Offline Scientific Calculator',
        reply: `**Offline Math Engine Result**\n\n\`\`\`text\n${strippedMath} = ${formatted}\n\`\`\`\n\nComputed 100% locally on your device with zero internet connection.`,
        suggestions: ['Calculate 20% of 4999', 'Convert 12 km to miles', 'Show an algorithm cheatsheet'],
      };
    }
  }

  // 5. Local memory & cached chat search
  const queryWords = lower
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !['what', 'with', 'that', 'this', 'from', 'about', 'offline', 'apexnova'].includes(w));

  if (queryWords.length > 0 && (context.memories?.length || context.recentMessages?.length)) {
    const matchedMemories = (context.memories || []).filter((m) =>
      queryWords.some((w) => m.content.toLowerCase().includes(w))
    );
    const matchedMsgs = (context.recentMessages || []).filter((m) =>
      queryWords.some((w) => m.content.toLowerCase().includes(w))
    );
    if (matchedMemories.length > 0 || matchedMsgs.length > 0) {
      const lines: string[] = ['**Offline Local Memory & Chat Recall**\n'];
      if (matchedMemories.length > 0) {
        lines.push('**Matching Saved Memories:**');
        matchedMemories.slice(0, 4).forEach((m) => lines.push(`- ${m.content}`));
      }
      if (matchedMsgs.length > 0) {
        lines.push('\n**Matching Cached Chat Notes:**');
        matchedMsgs.slice(0, 3).forEach((m) => {
          lines.push(`- *${m.role === 'user' ? 'You' : 'APEXNOVA'}:* ${m.content.slice(0, 220)}${m.content.length > 220 ? '…' : ''}`);
        });
      }
      lines.push('\n*Reconnect to the internet anytime to ask live cloud models with web search.*');
      return {
        capabilityUsed: 'Offline Local Recall',
        reply: lines.join('\n'),
        suggestions: ['Solve a math equation', 'Show a study blueprint', 'Write a professional email'],
      };
    }
  }

  // 6. Offline JSON validator & formatter
  const jsonPrefixMatch = prompt.match(/^(?:format|validate|pretty|minify)\s+json\s*[:\-\n]?\s*([\s\S]+)$/i);
  if (jsonPrefixMatch?.[1]) {
    const rawJson = jsonPrefixMatch[1].trim();
    try {
      const parsed = JSON.parse(rawJson);
      const formatted = JSON.stringify(parsed, null, 2);
      const keyCount =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? Object.keys(parsed).length
          : Array.isArray(parsed)
          ? parsed.length
          : 1;
      return {
        capabilityUsed: 'Offline JSON Validator & Formatter',
        reply: `**Valid JSON** (${Array.isArray(parsed) ? `${keyCount} array items` : `${keyCount} top-level fields`})\n\n\`\`\`json\n${formatted.slice(0, 6000)}\n\`\`\`\n\n*Validated 100% locally offline.*`,
        suggestions: ['Show a TypeScript interface template', 'Explain Big-O time complexity', 'Convert 256 MB to KB'],
      };
    } catch (jsonErr) {
      return {
        capabilityUsed: 'Offline JSON Validator',
        reply: `**Invalid JSON Syntax**\n\n- Error: \`${jsonErr instanceof Error ? jsonErr.message : 'Malformed JSON'}\`\n\nFix missing quotes, trailing commas, or mismatched brackets and try again.`,
        suggestions: ['Format JSON: {"status":"ready","offline":true}', 'Show a SQL query template'],
      };
    }
  }

  // 7. Built-in Offline Knowledge Cards
  for (const card of OFFLINE_KNOWLEDGE_CARDS) {
    if (card.keywords.test(prompt)) {
      return {
        capabilityUsed: card.title,
        reply: `### ${card.title}\n\n${card.body}\n\n---\n*Running locally via **APEXNOVA Offline Edge Engine** — zero internet required.*`,
        suggestions: card.suggestions,
      };
    }
  }

  // 8. Helpful Offline Capabilities Guide + Smart Local Response
  return {
    capabilityUsed: 'APEXNOVA Offline Edge Assistant',
    reply: `### APEXNOVA Offline Mode Active\n\nI received your prompt: **"${prompt.slice(0, 140)}${prompt.length > 140 ? '…' : ''}"**\n\nBecause you are currently in **Offline Mode**, cloud LLMs are paused — however, **APEXNOVA Offline Edge Engine** runs locally with zero internet for:\n\n1. **Scientific Math & Percentages** — e.g. \`(48 * 19) + sqrt(144)\` or \`18% of 2499\`\n2. **Instant Unit & Data Conversions** — e.g. \`100 km to miles\`, \`37 C to F\`, \`4 GB to MB\`\n3. **JSON Formatter & Validator** — e.g. \`format json: {"ok":true}\`\n4. **Coding Templates & Cheatsheets** — ask for **React**, **Python**, **SQL**, or **Algorithms / Big-O**\n5. **Writing, Study Plans & Text Analysis** — ask to **draft an email**, build a **study plan**, or \`count words: <your text>\`\n6. **Offline Vault & Cached Chat Search** — browse/search cached conversations, notes, checklists, drafts & Studio code snapshots\n\n*As soon as your connection returns, queued local edits sync safely to the cloud and full cloud AI resumes.*`,
    suggestions: [
      'Calculate (125 * 48) + sqrt(625)',
      'Convert 100 km to miles',
      'Format JSON: {"app":"ApexNova","offline":true}',
      'Create a high-retention study blueprint',
    ],
  };
}

/**
 * Generates 3-4 crisp, context-aware follow-up suggestions from any AI reply.
 */
export function buildSmartFollowUpSuggestions(
  userPrompt: string,
  assistantReply: string,
  mode?: string
): string[] {
  const combined = `${userPrompt} ${assistantReply}`.toLowerCase();

  if (/```|function |const |import |def |select |<html>/i.test(assistantReply) || mode === 'coding') {
    return [
      'Add unit tests and edge-case handling for this',
      'Optimize this for faster performance',
      'Explain how every part works step by step',
      'Convert this into a ready-to-run full example',
    ];
  }

  if (/\b(study|learn|exam|formula|physics|math|history|science|quiz)\b/i.test(combined) || mode === 'study') {
    return [
      'Quiz me with 5 interactive questions on this',
      'Explain this again in ultra-simple terms',
      'Turn this into concise flashcards',
      'Give me 3 real-world examples',
    ];
  }

  if (/\b(plan|strategy|business|startup|marketing|launch|announcement|idea)\b/i.test(combined)) {
    return [
      'Turn this into a 7-day action checklist',
      'Write a viral social post to promote this',
      'What are the top 3 risks and fixes?',
      'Make a persuasive pitch version',
    ];
  }

  if (/\b(story|poem|script|video|youtube|creative|design|game)\b/i.test(combined) || mode === 'creative') {
    return [
      'Make this 2x more cinematic and vivid',
      'Give me 3 alternative hooks & titles',
      'Turn this into a short video storyboard',
      'Add an unforgettable ending twist',
    ];
  }

  if (/\b(data|chart|table|compare|vs|analysis|research)\b/i.test(combined) || mode === 'research' || mode === 'data') {
    return [
      'Summarize the key takeaways in 5 bullets',
      'Put the pros and cons in a comparison table',
      'Go deeper on the most surprising insight',
      'What should I do next based on this?',
    ];
  }

  return [
    'Explain this simply with an analogy',
    'Give me 3 practical examples I can use today',
    'Turn this into a step-by-step checklist',
    'Ask me a follow-up question to go deeper',
  ];
}
