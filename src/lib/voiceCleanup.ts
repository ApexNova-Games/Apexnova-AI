export type VoiceCleanupMode = 'smart_cleanup' | 'verbatim';

export interface VoiceCleanupResult {
  cleaned: string;
  raw: string;
  changed: boolean;
  appliedCorrections: number;
}

const FILLER_REGEX =
  /\b(?:um+|uh+|er+|ah+|hmm+|you know|sort of|kind of|basically|literally)\b(?=[,\s.!?]|$)/gi;

const STUTTER_WORD_REGEX = /\b([a-zA-Z]{1,14})\s+\1\b/gi;

const SELF_CORRECTION_REGEX =
  /\b(?:no wait|wait no|actually make that|scratch that|i mean|sorry i meant)\b[,:\s]*/i;

export function cleanSpokenTranscript(
  rawInput: string,
  options?: {
    mode?: VoiceCleanupMode;
    personalDictionary?: string[];
  }
): VoiceCleanupResult {
  const raw = rawInput.trim();
  const mode = options?.mode ?? 'smart_cleanup';
  if (!raw || mode === 'verbatim') {
    return { cleaned: raw, raw, changed: false, appliedCorrections: 0 };
  }

  let text = raw;
  let corrections = 0;

  // 1. Resolve spoken self-corrections (e.g. "meet at 5 wait no make that 6" -> "meet at 6" or keep post-correction phrase cleanly)
  const parts = text.split(SELF_CORRECTION_REGEX);
  if (parts.length > 1) {
    const tail = parts[parts.length - 1].trim();
    const prefix = parts[0].trim();
    if (tail.length > 0) {
      // Keep brief intro context if prefix had >=4 words and tail is short value replacement, otherwise use corrected tail
      const prefixWords = prefix.split(/\s+/).filter(Boolean);
      const tailWords = tail.split(/\s+/).filter(Boolean);
      if (prefixWords.length >= 4 && tailWords.length <= 3) {
        const droppedWords = Math.min(tailWords.length, prefixWords.length - 1);
        text = `${prefixWords.slice(0, prefixWords.length - droppedWords).join(' ')} ${tail}`.trim();
      } else {
        text = tail;
      }
      corrections += 1;
    }
  }

  // 2. Remove speech fillers & repeated stutters
  const withoutFillers = text.replace(FILLER_REGEX, '');
  if (withoutFillers !== text) {
    text = withoutFillers;
    corrections += 1;
  }

  const withoutStutters = text.replace(STUTTER_WORD_REGEX, '$1');
  if (withoutStutters !== text) {
    text = withoutStutters;
    corrections += 1;
  }

  // 3. Clean stray spacing and orphaned commas
  text = text
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/^[,;\s]+/, '')
    .replace(/,\s*,+/g, ',')
    .trim();

  // 4. Capitalize first character + after sentence boundaries cleanly
  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
    text = text.replace(/([.!?]\s+)([a-z])/g, (_, punct, ch) => `${punct}${ch.toUpperCase()}`);
  }

  // 5. Apply Personal Dictionary exact term casing (case-insensitive word match -> exact casing)
  const dict = options?.personalDictionary ?? [];
  for (const term of dict) {
    const cleanTerm = term.trim();
    if (!cleanTerm || cleanTerm.length < 2) continue;
    const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    if (re.test(text)) {
      text = text.replace(re, cleanTerm);
    }
  }

  return {
    cleaned: text || raw,
    raw,
    changed: text !== raw,
    appliedCorrections: corrections,
  };
}

export function isSensitiveInputFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  if (el instanceof HTMLInputElement) {
    const t = (el.type || '').toLowerCase();
    const ac = (el.autocomplete || '').toLowerCase();
    const name = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''}`.toLowerCase();
    if (t === 'password' || ac.includes('cc-') || ac.includes('password')) return true;
    if (/\b(api[_ -]?key|secret|token|password|passcode|pin|cvv|card)\b/.test(name)) return true;
  }
  return el.getAttribute('data-sensitive-field') === 'true';
}
