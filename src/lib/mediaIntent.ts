/**
 * Smart Chat Intent Detector for Inline Photo & Video Creation
 * Detects natural requests like "make a photo of...", "draw a...", "make a video of..."
 * while avoiding false positives on coding, game building, scripts, or how-to questions.
 */

export type DetectedChatMediaIntent =
  | {
      kind: 'photo';
      prompt: string;
      aspectRatio: '1:1' | '16:9' | '4:3' | '3:4';
      style: string;
    }
  | {
      kind: 'video';
      prompt: string;
      aspectRatio: '16:9' | '9:16' | '1:1';
      durationSec: number;
    };

const EXCLUDED_NON_MEDIA_PATTERNS = [
  /\b(video\s+game|game\s+engine|playable\s+game|html5?\s+game|build\s+(a|an|me)\s+.*game|make\s+(a|an|me)\s+.*game)\b/i,
  /\b(script|screenplay|storyboard\s+text|caption|description|title|hashtags?|ideas?|outline|essay|article|blog|tutorial|guide)\s+(for|about|of)\b/i,
  /\b(write\s+(a|an|me)\s+.*(script|code|function|component|app|website|program|html|css|python|javascript))\b/i,
  /\b(how\s+(do|can|to|does)|what\s+is|why\s+(do|does|is)|explain\s+|compare\s+|difference\s+between|list\s+\d+)\b/i,
  /\b(video\s+(player|editor|app|website|compressor|converter|downloader)|photo\s+(editor|app|gallery\s+app|website))\b/i,
];

const VIDEO_TRIGGER_REGEX =
  /\b(make|create|generate|produce|render|build|craft|shoot|animate|turn\s+this\s+into|show\s+me)\s+(me\s+)?(a\s+|an\s+|the\s+|some\s+)?(?:[\w-]+\s+){0,4}(video|movie|clip|reel|animation|trailer|short\s+film|motion\s+video|timelapse)\b/i;

const VIDEO_PREFIX_REGEX =
  /^(video|animate|clip|reel|trailer)\s+(of|about|:)\s+.{3,}/i;

const PHOTO_TRIGGER_REGEX =
  /(?:\b(make|create|generate|design|render|produce|craft|show)\s+(me\s+)?(a\s+|an\s+|the\s+|some\s+)?(?:[\w-]+\s+){0,4}(photo|photograph|picture|pic|image|img|wallpaper|poster|artwork|illustration|portrait|drawing|painting|logo|avatar|banner|thumbnail|art)\b|\b(draw|paint|sketch)\s+(me\s+)?(a\s+|an\s+|the\s+)?\w{2,})/i;

const PHOTO_PREFIX_REGEX =
  /^(photo|photograph|picture|image|pic|draw|paint|wallpaper|poster|illustration|artwork)\s+(of|for|:)\s+.{3,}/i;

function detectPhotoAspectRatio(text: string): '1:1' | '16:9' | '4:3' | '3:4' {
  if (/\b(portrait|vertical|phone\s+wallpaper|story|3:4|9:16|tall)\b/i.test(text)) return '3:4';
  if (/\b(square|1:1|avatar|profile\s+pic|icon|logo|instagram\s+post)\b/i.test(text)) return '1:1';
  if (/\b(4:3|classic|slide)\b/i.test(text)) return '4:3';
  return '16:9';
}

function detectPhotoStyle(text: string): string {
  if (/\b(anime|manga|ghibli)\b/i.test(text)) return 'Anime cinematic illustration';
  if (/\b(cyberpunk|neon|synthwave|futuristic|sci-?fi)\b/i.test(text)) return 'Neon cyberpunk concept art';
  if (/\b(pixel|retro|8-?bit|16-?bit)\b/i.test(text)) return 'Crisp retro pixel art';
  if (/\b(minimal|minimalist|flat|logo|icon)\b/i.test(text)) return 'Minimalist Swiss vector';
  if (/\b(3d|isometric|render)\b/i.test(text)) return '3D studio render illustration';
  if (/\b(watercolor|oil\s+painting|painting|sketch)\b/i.test(text)) return 'Painterly fine art illustration';
  if (/\b(photo|photograph|realistic|photorealistic|portrait|camera)\b/i.test(text)) {
    return 'Cinematic photorealistic editorial';
  }
  return 'Rich modern cinematic artwork';
}

function detectVideoAspectRatio(text: string): '16:9' | '9:16' | '1:1' {
  if (/\b(reel|tiktok|short|shorts|vertical|portrait|9:16|story|stories)\b/i.test(text)) return '9:16';
  if (/\b(square|1:1)\b/i.test(text)) return '1:1';
  return '16:9';
}

function detectVideoDuration(text: string): number {
  const secMatch = text.match(/\b(\d{1,2})\s*(sec|secs|second|seconds|s)\b/i);
  if (secMatch) {
    const parsed = Number(secMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 6 && parsed <= 18) {
      return parsed;
    }
  }
  return 8;
}

export function detectChatMediaIntent(
  rawPrompt: string,
  hasImageAttachment = false
): DetectedChatMediaIntent | null {
  const text = rawPrompt.trim();
  if (text.length < 5) return null;

  // Never hijack code/game/writing/explanation requests
  for (const excluded of EXCLUDED_NON_MEDIA_PATTERNS) {
    if (excluded.test(text)) {
      return null;
    }
  }

  // Video takes priority when explicitly requested (or when animating an attached image)
  if (
    VIDEO_TRIGGER_REGEX.test(text) ||
    VIDEO_PREFIX_REGEX.test(text) ||
    (hasImageAttachment && /\b(animate|make\s+.*video|turn\s+.*into\s+.*video|bring\s+.*to\s+life)\b/i.test(text))
  ) {
    return {
      kind: 'video',
      prompt: text,
      aspectRatio: detectVideoAspectRatio(text),
      durationSec: detectVideoDuration(text),
    };
  }

  // Photo / Image / Artwork requests
  if (PHOTO_TRIGGER_REGEX.test(text) || PHOTO_PREFIX_REGEX.test(text)) {
    return {
      kind: 'photo',
      prompt: text,
      aspectRatio: detectPhotoAspectRatio(text),
      style: detectPhotoStyle(text),
    };
  }

  return null;
}
