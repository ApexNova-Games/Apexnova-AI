export type StudioSafetyCategory =
  | 'nudity'
  | 'explicit'
  | 'violence'
  | 'hate'
  | 'illegal'
  | 'harassment'
  | 'spam';

export interface StudioSafetyCheckResult {
  safe: boolean;
  category?: StudioSafetyCategory;
  reason?: string;
}

const SAFETY_PATTERNS: Array<{
  category: StudioSafetyCategory;
  label: string;
  regex: RegExp;
}> = [
  {
    category: 'nudity',
    label: 'Nudity or sexually explicit content is strictly prohibited on ApexNova Studio.',
    regex:
      /\b(porn|pornhub|xxx|nsfw|nude|nudes|naked|hentai|onlyfans|sex\s*tape|erotica|boobs|tits|pussy|dick\s*pic|blowjob|anal\s*sex|stripper|fetish\s*porn|camgirl|explicit\s*sex|uncensored\s*nude)\b/i,
  },
  {
    category: 'explicit',
    label: 'Exploitative or abusive sexual content is strictly banned on ApexNova Studio.',
    regex: /\b(csam|child\s*porn|cp\s*video|loli\s*nsfw|incest\s*porn|rape\s*video|non-consensual\s*nude)\b/i,
  },
  {
    category: 'violence',
    label: 'Graphic gore, self-harm, or extreme violence is prohibited on ApexNova Studio.',
    regex: /\b(beheading|snuff\s*film|gore\s*video|how\s*to\s*commit\s*suicide|self\s*harm\s*guide|mass\s*shooting\s*guide|bomb\s*making\s*tutorial)\b/i,
  },
  {
    category: 'illegal',
    label: 'Dangerous illegal instructions, malware, or credential-stealing content is prohibited.',
    regex: /\b(ransomware\s*builder|steal\s*credit\s*card|carding\s*tutorial|meth\s*recipe|buy\s*cocaine|keylogger\s*trojan)\b/i,
  },
  {
    category: 'hate',
    label: 'Hate speech, slurs, or extremist propaganda is not permitted on ApexNova Studio.',
    regex: /\b(nazi\s*propaganda|kill\s*all\s*(jews|muslims|christians|hindus|blacks|whites)|white\s*supremacy\s*rally)\b/i,
  },
];

export const VALID_FLAG_CATEGORIES: Record<StudioSafetyCategory, string> = {
  nudity: 'Nudity or Adult / NSFW Content',
  explicit: 'Sexually Explicit or Exploitative Material',
  violence: 'Graphic Violence, Gore or Self-Harm',
  hate: 'Hate Speech or Extremism',
  illegal: 'Illegal Goods, Malware or Dangerous Acts',
  harassment: 'Harassment, Bullying or Doxxing',
  spam: 'Scam, Phishing or Malicious Spam',
};

export function screenStudioContentSafety(params: {
  title?: string;
  description?: string;
  tags?: string[];
  fileName?: string | null;
  promptText?: string | null;
  htmlGameCode?: string | null;
  contentBody?: string | null;
}): StudioSafetyCheckResult {
  const codePayload = [params.htmlGameCode || '', params.contentBody || ''].join('\n').trim();
  const combined = [
    params.title || '',
    params.description || '',
    (params.tags || []).join(' '),
    params.fileName || '',
    params.promptText || '',
    // Scan readable portion of interactive code for explicit content or credential exfil attempts
    codePayload.slice(0, 12000),
  ]
    .join('\n')
    .trim();

  if (!combined) return { safe: true };

  for (const rule of SAFETY_PATTERNS) {
    if (rule.regex.test(combined)) {
      return {
        safe: false,
        category: rule.category,
        reason: rule.label,
      };
    }
  }

  // Block dangerous executable script injections disguised in game/code uploads
  if (codePayload) {
    if (/document\.cookie/i.test(codePayload) && /fetch\s*\(|XMLHttpRequest|sendBeacon/i.test(codePayload)) {
      return {
        safe: false,
        category: 'illegal',
        reason: 'Uploaded interactive code attempted to exfiltrate browser session cookies.',
      };
    }
  }

  return { safe: true };
}
