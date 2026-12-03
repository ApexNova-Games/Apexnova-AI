import type { StudioFile } from '../types/apex';

const EXT_BY_LANG: Record<string, string> = {
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  js: 'js',
  javascript: 'js',
  jsx: 'jsx',
  ts: 'ts',
  typescript: 'ts',
  tsx: 'tsx',
  json: 'json',
  py: 'py',
  python: 'py',
  md: 'md',
  markdown: 'md',
  sql: 'sql',
  sh: 'sh',
  bash: 'sh',
  yaml: 'yml',
  yml: 'yml',
  svg: 'svg',
  xml: 'xml',
  go: 'go',
  rs: 'rs',
  rust: 'rs',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
};

function sanitizeExtractedPath(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^['"`(<\[]+|['"`>)\]:,]+$/g, '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || cleaned.length > 100) return null;
  if (!/^[A-Za-z0-9._/-]+\.[A-Za-z0-9]{1,8}$/.test(cleaned)) return null;
  return cleaned;
}

function detectFilenameFromContext(precedingText: string, firstLine: string): string | null {
  // Check first-line filename comment: // src/app.ts, /* styles.css */, <!-- index.html -->, # main.py
  const commentMatch = firstLine.match(
    /^(?:\/\/|\/\*|<!--|#)\s*(?:file\s*:\s*)?([A-Za-z0-9._/-]+\.[A-Za-z0-9]{1,8})/i
  );
  if (commentMatch) {
    const safe = sanitizeExtractedPath(commentMatch[1]);
    if (safe) return safe;
  }

  // Check last 2 lines before code fence for markdown heading or bold filename e.g. "### `src/App.tsx`" or "**index.html**"
  const recentLines = precedingText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-2)
    .reverse();

  for (const line of recentLines) {
    const inlineCodeMatch = line.match(/`([A-Za-z0-9._/-]+\.[A-Za-z0-9]{1,8})`/);
    if (inlineCodeMatch) {
      const safe = sanitizeExtractedPath(inlineCodeMatch[1]);
      if (safe) return safe;
    }
    const plainMatch = line.match(
      /(?:^|\s|[*#:-])([A-Za-z0-9._/-]+\.(?:html|css|scss|js|jsx|ts|tsx|json|py|md|sql|sh|yml|yaml|svg|go|rs|java|cpp|c))(?:\s|[*`:)]|$)/i
    );
    if (plainMatch) {
      const safe = sanitizeExtractedPath(plainMatch[1]);
      if (safe) return safe;
    }
  }

  return null;
}

/**
 * Extracts all fenced code blocks from an AI chat response into clean multi-file StudioFile[]
 * ready to open in ApexNova Studio or commit directly to GitHub.
 */
export function extractCodeFilesFromMarkdown(markdown: string): StudioFile[] {
  if (!markdown) return [];
  const regex = /```([A-Za-z0-9_+-]*)(?:[ \t]+([^\n`]+))?\r?\n([\s\S]*?)```/g;
  const files: StudioFile[] = [];
  const usedPaths = new Set<string>();

  let match: RegExpExecArray | null;
  let blockIndex = 0;

  while ((match = regex.exec(markdown)) !== null) {
    const rawLang = (match[1] || '').toLowerCase().trim();
    const fenceMeta = (match[2] || '').trim();
    const code = (match[3] || '').trimEnd();
    if (!code.trim()) continue;
    // Skip non-code chart/mermaid diagram blocks unless explicitly named
    if (rawLang === 'apex-chart' || rawLang === 'mermaid') continue;

    blockIndex += 1;
    const preceding = markdown.slice(Math.max(0, match.index - 260), match.index);
    const firstLine = code.split(/\r?\n/)[0]?.trim() || '';

    let candidatePath =
      sanitizeExtractedPath(fenceMeta) ||
      detectFilenameFromContext(preceding, firstLine);

    if (!candidatePath) {
      const ext = EXT_BY_LANG[rawLang] || (code.includes('<!DOCTYPE html') || code.includes('<html') ? 'html' : 'txt');
      if (ext === 'html') candidatePath = usedPaths.has('index.html') ? `page-${blockIndex}.html` : 'index.html';
      else if (ext === 'css') candidatePath = usedPaths.has('styles.css') ? `styles-${blockIndex}.css` : 'styles.css';
      else if (ext === 'js') candidatePath = usedPaths.has('app.js') ? `script-${blockIndex}.js` : 'app.js';
      else if (ext === 'ts') candidatePath = usedPaths.has('index.ts') ? `module-${blockIndex}.ts` : 'index.ts';
      else if (ext === 'tsx') candidatePath = usedPaths.has('App.tsx') ? `Component${blockIndex}.tsx` : 'App.tsx';
      else if (ext === 'py') candidatePath = usedPaths.has('main.py') ? `script_${blockIndex}.py` : 'main.py';
      else if (ext === 'json') candidatePath = usedPaths.has('data.json') ? `config-${blockIndex}.json` : 'data.json';
      else candidatePath = `snippet-${blockIndex}.${ext}`;
    }

    // Deduplicate path cleanly
    let uniquePath = candidatePath;
    let suffix = 2;
    while (usedPaths.has(uniquePath)) {
      const dot = candidatePath.lastIndexOf('.');
      uniquePath =
        dot > 0
          ? `${candidatePath.slice(0, dot)}-${suffix}${candidatePath.slice(dot)}`
          : `${candidatePath}-${suffix}`;
      suffix += 1;
    }
    usedPaths.add(uniquePath);

    files.push({
      path: uniquePath,
      language: rawLang || (uniquePath.endsWith('.html') ? 'html' : 'text'),
      content: code,
    });
  }

  return files;
}
