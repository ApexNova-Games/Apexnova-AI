import type { ExperiencePreferences } from '../types/apex';

export interface WallpaperPreset {
  id: string;
  label: string;
  description: string;
  previewCss: string;
  lightBackgroundCss: string;
  darkBackgroundCss: string;
}

const DOODLE_SVG_LIGHT = encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'><g fill='none' stroke='#64748b' stroke-opacity='0.14' stroke-width='1.5'><circle cx='28' cy='28' r='10'/><path d='M90 22l12 8-12 8z'/><rect x='115' y='88' width='22' height='16' rx='4'/><path d='M24 118c10-12 22-12 32 0'/><path d='M70 76l8-14 8 14z'/><circle cx='128' cy='32' r='6'/><path d='M58 134h24'/></g></svg>`
);

const DOODLE_SVG_DARK = encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'><g fill='none' stroke='#94a3b8' stroke-opacity='0.11' stroke-width='1.5'><circle cx='28' cy='28' r='10'/><path d='M90 22l12 8-12 8z'/><rect x='115' y='88' width='22' height='16' rx='4'/><path d='M24 118c10-12 22-12 32 0'/><path d='M70 76l8-14 8 14z'/><circle cx='128' cy='32' r='6'/><path d='M58 134h24'/></g></svg>`
);

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'none',
    label: 'Default Clean',
    description: 'Clean adaptive ApexNova canvas',
    previewCss: 'linear-gradient(135deg, #0b1224, #142244)',
    lightBackgroundCss: '',
    darkBackgroundCss: '',
  },
  {
    id: 'doodle_chat',
    label: 'Classic Chat Doodles',
    description: 'Subtle WhatsApp-style watermark doodles',
    previewCss: `linear-gradient(135deg, #0b1a16, #112b24)`,
    lightBackgroundCss: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}") repeat, linear-gradient(180deg, #EFEAE2 0%, #E7E1D7 100%)`,
    darkBackgroundCss: `url("data:image/svg+xml,${DOODLE_SVG_DARK}") repeat, linear-gradient(180deg, #0B141A 0%, #091016 100%)`,
  },
  {
    id: 'aurora_mesh',
    label: 'Aurora Glow',
    description: 'Deep sapphire & violet nebula mesh',
    previewCss: 'radial-gradient(circle at 20% 20%, #2E7BFF, #6D4AFF 55%, #070B18)',
    lightBackgroundCss:
      'radial-gradient(circle at 18% 12%, rgba(46,123,255,0.14), transparent 45%), radial-gradient(circle at 85% 24%, rgba(168,85,247,0.12), transparent 48%), #F8FAFD',
    darkBackgroundCss:
      'radial-gradient(circle at 18% 12%, rgba(46,123,255,0.22), transparent 46%), radial-gradient(circle at 85% 24%, rgba(168,85,247,0.2), transparent 48%), #060913',
  },
  {
    id: 'emerald_calm',
    label: 'Emerald Calm',
    description: 'Clean forest teal atmosphere',
    previewCss: 'radial-gradient(circle at 20% 20%, #10b981, #065f46 65%, #051814)',
    lightBackgroundCss:
      'radial-gradient(circle at 15% 15%, rgba(16,185,129,0.14), transparent 45%), radial-gradient(circle at 80% 80%, rgba(20,184,166,0.12), transparent 50%), #F3FBF8',
    darkBackgroundCss:
      'radial-gradient(circle at 15% 15%, rgba(16,185,129,0.22), transparent 46%), radial-gradient(circle at 80% 80%, rgba(20,184,166,0.16), transparent 50%), #05110E',
  },
  {
    id: 'midnight_grid',
    label: 'OLED Grid',
    description: 'Crisp precision engineering grid',
    previewCss: 'linear-gradient(135deg, #050812, #121D3A)',
    lightBackgroundCss:
      'linear-gradient(to right, rgba(46,123,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(46,123,255,0.06) 1px, transparent 1px), #F8FAFD',
    darkBackgroundCss:
      'linear-gradient(to right, rgba(46,123,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(46,123,255,0.08) 1px, transparent 1px), #040711',
  },
  {
    id: 'sunset_rose',
    label: 'Rose Horizon',
    description: 'Warm coral & amber studio gradient',
    previewCss: 'linear-gradient(135deg, #f43f5e, #f59e0b)',
    lightBackgroundCss:
      'radial-gradient(circle at 14% 18%, rgba(244,63,94,0.12), transparent 46%), radial-gradient(circle at 88% 76%, rgba(245,158,11,0.12), transparent 46%), #FFF9F8',
    darkBackgroundCss:
      'radial-gradient(circle at 14% 18%, rgba(244,63,94,0.2), transparent 48%), radial-gradient(circle at 88% 76%, rgba(245,158,11,0.14), transparent 48%), #12080E',
  },
];

export const ACCENT_SWATCHES = [
  { hex: '#2E7BFF', name: 'Apex Blue (Default)' },
  { hex: '#10B981', name: 'Emerald' },
  { hex: '#8B5CF6', name: 'Cosmic Violet' },
  { hex: '#EC4899', name: 'Neon Pink' },
  { hex: '#F59E0B', name: 'Solar Gold' },
  { hex: '#06B6D4', name: 'Cyber Cyan' },
  { hex: '#EF4444', name: 'Crimson' },
];

export const APP_ICON_STYLES: Array<{
  id: 'default' | 'nebula' | 'minimal' | 'gold';
  label: string;
  gradient: string;
}> = [
  { id: 'default', label: 'Apex Blue', gradient: 'from-[#2E7BFF] to-[#6D4AFF]' },
  { id: 'nebula', label: 'Nebula Prism', gradient: 'from-[#06B6D4] via-[#8B5CF6] to-[#EC4899]' },
  { id: 'minimal', label: 'OLED Slate', gradient: 'from-slate-800 to-slate-950' },
  { id: 'gold', label: 'Sovereign Gold', gradient: 'from-amber-400 via-amber-500 to-orange-600' },
];

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function applyCustomAccentTheme(customHex?: string): void {
  if (typeof document === 'undefined') return;
  const styleId = 'apex-custom-accent-vars';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  const hex = (customHex || '').trim();
  if (!isValidHexColor(hex) || hex.toUpperCase() === '#2E7BFF') {
    if (styleEl) styleEl.remove();
    document.documentElement.style.removeProperty('--apex-blue');
    return;
  }

  const [r, g, b] = hexToRgb(hex);
  document.documentElement.style.setProperty('--apex-blue', hex);

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `
    :root {
      --apex-custom-accent: ${hex};
      --apex-custom-accent-rgb: ${r}, ${g}, ${b};
    }
    .bg-\\[\\#2E7BFF\\] { background-color: ${hex} !important; }
    .text-\\[\\#2E7BFF\\] { color: ${hex} !important; }
    .border-\\[\\#2E7BFF\\] { border-color: ${hex} !important; }
    .hover\\:border-\\[\\#2E7BFF\\]:hover { border-color: ${hex} !important; }
    .focus\\:border-\\[\\#2E7BFF\\]:focus { border-color: ${hex} !important; }
  `;
}

export function resolveChatWallpaperStyle(
  prefs: Pick<ExperiencePreferences, 'chatWallpaperPreset' | 'chatWallpaperCustomDataUrl'>,
  isDark: boolean
): React.CSSProperties {
  const customUrl = (prefs.chatWallpaperCustomDataUrl || '').trim();
  if (customUrl && customUrl.startsWith('data:image/')) {
    return {
      backgroundImage: `${
        isDark
          ? 'linear-gradient(rgba(6, 9, 19, 0.72), rgba(6, 9, 19, 0.78)), '
          : 'linear-gradient(rgba(248, 250, 253, 0.76), rgba(248, 250, 253, 0.82)), '
      }url("${customUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    };
  }

  const preset = WALLPAPER_PRESETS.find((p) => p.id === (prefs.chatWallpaperPreset || 'none'));
  if (!preset || preset.id === 'none') return {};
  const bg = isDark ? preset.darkBackgroundCss : preset.lightBackgroundCss;
  if (!bg) return {};
  const isGrid = preset.id === 'midnight_grid';
  return {
    background: bg,
    ...(isGrid ? { backgroundSize: '36px 36px, 36px 36px, auto' } : {}),
  };
}

export async function compressWallpaperImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, or WebP image file.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode wallpaper image.'));
      el.src = objectUrl;
    });
    const maxDim = 1440;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
