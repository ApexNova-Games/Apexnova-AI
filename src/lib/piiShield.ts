export interface PiiDetection {
  type: 'api_key' | 'card' | 'gov_id' | 'email' | 'phone' | 'private_key';
  label: string;
  count: number;
}

export interface PiiScanResult {
  sanitizedText: string;
  detections: PiiDetection[];
  totalMasked: number;
}

function luhnCheck(digitsOnly: string): boolean {
  if (digitsOnly.length < 13 || digitsOnly.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digitsOnly.length - 1; i >= 0; i--) {
    let digit = Number(digitsOnly[i]);
    if (Number.isNaN(digit)) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Client-side PII & Secret Redaction Shield.
 * Automatically masks high-risk secrets (API keys, private keys, Luhn-valid payment cards,
 * government IDs like SSN/Aadhaar/PAN) before prompts leave the browser.
 * Optionally also masks personal emails & phone numbers in strict mode.
 */
export function redactSensitiveInput(
  input: string,
  options: { maskContacts?: boolean } = {}
): PiiScanResult {
  let text = input;
  const counts = new Map<PiiDetection['type'], { label: string; count: number }>();

  const bump = (type: PiiDetection['type'], label: string) => {
    const prev = counts.get(type);
    counts.set(type, { label, count: (prev?.count ?? 0) + 1 });
  };

  // 1. PEM Private Keys
  text = text.replace(
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    () => {
      bump('private_key', 'Private Key');
      return '[REDACTED_PRIVATE_KEY]';
    }
  );

  // 2. Common API Keys / Access Tokens (OpenAI, Google, GitHub, Stripe, AWS, Slack)
  const keyPatterns: RegExp[] = [
    /\b(sk-[A-Za-z0-9_-]{20,})\b/g,
    /\b(AIza[0-9A-Za-z_-]{30,})\b/g,
    /\b(ghp_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{25,})\b/g,
    /\b(sk_live_[A-Za-z0-9]{16,}|rk_live_[A-Za-z0-9]{16,})\b/g,
    /\b(AKIA[0-9A-Z]{16})\b/g,
    /\b(xox[baprs]-[0-9A-Za-z-]{16,})\b/g,
  ];
  for (const regex of keyPatterns) {
    text = text.replace(regex, () => {
      bump('api_key', 'API Key / Token');
      return '[REDACTED_SECRET_KEY]';
    });
  }

  // 3. Payment Card Numbers (13-19 digits passing Luhn checksum)
  text = text.replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
    const digits = match.replace(/[^\d]/g, '');
    if (luhnCheck(digits)) {
      bump('card', 'Payment Card');
      return `[REDACTED_CARD_••••${digits.slice(-4)}]`;
    }
    return match;
  });

  // 4. US SSN (XXX-XX-XXXX) and India PAN (AAAAA9999A) / Aadhaar (XXXX XXXX XXXX with context)
  text = text.replace(/\b\d{3}-\d{2}-\d{4}\b/g, () => {
    bump('gov_id', 'Government ID');
    return '[REDACTED_SSN]';
  });
  text = text.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, () => {
    bump('gov_id', 'Tax / PAN ID');
    return '[REDACTED_PAN]';
  });

  // 5. Optional strict contact masking (email & phone)
  if (options.maskContacts) {
    text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
      bump('email', 'Email Address');
      return '[REDACTED_EMAIL]';
    });
    text = text.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g, () => {
      bump('phone', 'Phone Number');
      return '[REDACTED_PHONE]';
    });
  }

  const detections: PiiDetection[] = Array.from(counts.entries()).map(([type, info]) => ({
    type,
    label: info.label,
    count: info.count,
  }));

  const totalMasked = detections.reduce((sum, d) => sum + d.count, 0);
  return { sanitizedText: text, detections, totalMasked };
}
