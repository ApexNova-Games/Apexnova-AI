// Extracts the primary copy-ready deliverable (story, essay, email, script, article, plan)
// from long AI responses so users can copy the main piece cleanly in one click.

export interface ExtractedDeliverable {
  label: string;
  title: string;
  markdownText: string;
  plainText: string;
  wordCount: number;
  charCount: number;
}

const PREAMBLE_PATTERNS = [
  /^(here(?:'s| is)\s+(?:your|the|a)\b[^.!?\n]*[:!.]?\s*)$/i,
  /^(sure[,!]?\s*here(?:'s| is)\b[^.!?\n]*[:!.]?\s*)$/i,
  /^(below is\b[^.!?\n]*[:!.]?\s*)$/i,
  /^(i(?:'ve| have)\s+(?:written|created|drafted|crafted|prepared)\b[^.!?\n]*[:!.]?\s*)$/i,
];

const OUTRO_PATTERNS = [
  /^(let me know if\b[\s\S]*)$/i,
  /^(would you like me to\b[\s\S]*)$/i,
  /^(if you(?:'d| would) like\b[\s\S]*)$/i,
  /^(feel free to ask\b[\s\S]*)$/i,
  /^(hope (?:this helps|you enjoy)[\s\S]*)$/i,
  /^(want me to\b[\s\S]*)$/i,
];

export function stripMarkdownToPlainText(md: string): string {
  return md
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^---+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractMainDeliverable(content: string): ExtractedDeliverable | null {
  const raw = content.trim();
  if (raw.length < 520) return null;

  // Exclude primarily-code responses (those already have dedicated code block Copy + Studio buttons)
  const withoutCodeBlocks = raw.replace(/```[\s\S]*?```/g, '').trim();
  if (withoutCodeBlocks.length < 440 || withoutCodeBlocks.length < raw.length * 0.55) {
    return null;
  }

  // Split into paragraphs and strip conversational AI intro/outro wrappers
  const paragraphs = withoutCodeBlocks
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return null;

  let startIdx = 0;
  let endIdx = paragraphs.length;

  if (paragraphs.length > 2) {
    const first = paragraphs[0].replace(/^[*_]+|[*_]+$/g, '').trim();
    if (first.length < 180 && PREAMBLE_PATTERNS.some((re) => re.test(first))) {
      startIdx = 1;
    }
  }

  if (endIdx - startIdx > 2) {
    const last = paragraphs[endIdx - 1].replace(/^[*_]+|[*_]+$/g, '').trim();
    if (last.length < 240 && OUTRO_PATTERNS.some((re) => re.test(last))) {
      endIdx -= 1;
    }
  }

  const coreParagraphs = paragraphs.slice(startIdx, endIdx);
  if (coreParagraphs.length === 0) return null;

  const markdownText = coreParagraphs.join('\n\n').trim();
  const plainText = stripMarkdownToPlainText(markdownText);
  const words = plainText.split(/\s+/).filter(Boolean);
  if (words.length < 85) return null;

  // Detect a crisp label & title
  const headingMatch = markdownText.match(/^#{1,3}\s+(.+)$/m);
  const title = headingMatch?.[1]
    ? headingMatch[1].replace(/[*_`]/g, '').trim().slice(0, 72)
    : plainText.split(/\r?\n/)[0].slice(0, 64);

  const lower = markdownText.toLowerCase();
  let label = 'Main Content';
  if (/\b(chapter|once upon|whispered|protagonist|narrator|story|tale|epilogue)\b/.test(lower)) {
    label = 'Main Story';
  } else if (/\b(dear\s+\w+|sincerely|best regards|subject:)\b/.test(lower)) {
    label = 'Main Email / Letter';
  } else if (/\b(scene\s+\d|int\.|ext\.|fade in|voiceover|hook:|script)\b/.test(lower)) {
    label = 'Main Script';
  } else if (/\b(introduction|conclusion|thesis|essay|abstract|executive summary)\b/.test(lower)) {
    label = 'Main Document';
  }

  return {
    label,
    title,
    markdownText,
    plainText,
    wordCount: words.length,
    charCount: plainText.length,
  };
}
