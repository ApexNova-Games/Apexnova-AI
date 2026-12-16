/**
 * Validates and safely navigates to external URLs, blocking javascript:, data:, and vbscript: schemes.
 */
export function sanitizeSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://apexnova.ai');
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'http:' || proto === 'mailto:' || proto === 'tel:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function openSafeExternalUrl(rawUrl: string | null | undefined): boolean {
  const safe = sanitizeSafeExternalUrl(rawUrl);
  if (!safe || typeof document === 'undefined') return false;
  const anchor = document.createElement('a');
  anchor.href = safe;
  if (safe.startsWith('http://') || safe.startsWith('https://')) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}
