import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, Search, Smile, Sparkles, Wand2, X } from 'lucide-react';
import { playUiSound } from '../lib/soundEffects';

export interface StickerPayloadData {
  kind: 'sticker' | 'gif';
  emoji: string;
  label: string;
  subtext?: string;
  gradient: string;
  motionStyle: 'bounce' | 'pulse' | 'float' | 'wiggle' | 'spin-glow';
}

export const QUICK_REACTIONS = ['❤️', '😂', '🔥', '😮', '👏', '💯'] as const;

export const EMOJI_CATEGORIES: Array<{
  name: string;
  keywords: string;
  emojis: string[];
}> = [
  {
    name: 'Trending',
    keywords: 'trending fire love heart rocket lightning hundred laugh star party crown target',
    emojis: ['🔥', '💜', '💙', '💖', '🚀', '⚡', '💯', '😂', '😍', '🤩', '🙌', '🫶', '✨', '👑', '🎯', '💎'],
  },
  {
    name: 'Faces & Moods',
    keywords: 'smile happy cool party mind blown cry laugh wink nerd salute smirk angel cold devil eyes skull',
    emojis: ['😀', '😎', '🥳', '🤯', '🥹', '😭', '🤣', '😜', '🤓', '🫡', '😏', '😇', '🥶', '😈', '👀', '💀'],
  },
  {
    name: 'Hands & Hearts',
    keywords: 'thumbs up clap pray handshake muscle wave peace fingers heart love sparkle',
    emojis: ['👍', '👏', '🙏', '🤝', '💪', '👋', '✌️', '🤞', '🤟', '❤️', '🧡', '💛', '💚', '🩵', '🖤', '❤️‍🔥'],
  },
  {
    name: 'Vibes & Tech',
    keywords: 'game controller headphones movie camera laptop robot space galaxy star trophy pizza coffee wave butterfly ufo',
    emojis: ['🎮', '🎧', '🎬', '📸', '💻', '🤖', '🌌', '🌟', '🎉', '🏆', '🍕', '☕', '🌊', '🦋', '🛸', '💫'],
  },
  {
    name: 'Celebration & Places',
    keywords: 'confetti balloon gift medal map compass globe car airplane music microphone rainbow sun moon',
    emojis: ['🎊', '🎈', '🎁', '🥇', '🗺️', '🧭', '🌍', '🏎️', '✈️', '🎵', '🎤', '🌈', '☀️', '🌙', '⚡', '🎆'],
  },
];

export const SLANG_CHIPS: Array<{ text: string; tag: string }> = [
  { text: 'fr fr 🔥', tag: 'For real' },
  { text: 'no cap 💯', tag: 'Truth' },
  { text: 'W move 🏆', tag: 'Big win' },
  { text: "let's cook 👨‍🍳⚡", tag: 'Build' },
  { text: 'bet 🤝', tag: 'Agreed' },
  { text: 'sheesh ⚡', tag: 'Amazed' },
  { text: 'ngl 👀', tag: 'Honest' },
  { text: 'GOAT 🐐👑', tag: 'Greatest' },
  { text: 'vibe check 🌊✨', tag: 'Energy' },
  { text: 'say less ✅', tag: 'Got it' },
  { text: 'lowkey fire 💙💜', tag: 'Cool' },
  { text: 'main character energy 🌟', tag: 'Iconic' },
  { text: 'valid 💯', tag: 'Approved' },
  { text: 'lock in 🔒🚀', tag: 'Focus' },
];

export const ANIMATED_GIF_PACK: Array<StickerPayloadData & { keywords?: string }> = [
  {
    kind: 'gif',
    emoji: '🚀',
    label: 'LAUNCH MODE',
    subtext: 'APEXNOVA TURBO',
    gradient: 'from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899]',
    motionStyle: 'float',
    keywords: 'rocket launch fast turbo hype go build',
  },
  {
    kind: 'gif',
    emoji: '🔥',
    label: 'ABSOLUTE FIRE',
    subtext: 'NO CAP 💯',
    gradient: 'from-blue-600 via-violet-600 to-pink-600',
    motionStyle: 'pulse',
    keywords: 'fire hot awesome lit flame hype',
  },
  {
    kind: 'gif',
    emoji: '👑',
    label: 'CERTIFIED GOAT',
    subtext: 'W MOVE ONLY',
    gradient: 'from-indigo-600 via-purple-600 to-pink-500',
    motionStyle: 'bounce',
    keywords: 'goat king queen crown win boss legend',
  },
  {
    kind: 'gif',
    emoji: '🤯',
    label: 'MIND BLOWN',
    subtext: 'NEXT LEVEL AI',
    gradient: 'from-sky-500 via-purple-600 to-fuchsia-600',
    motionStyle: 'pulse',
    keywords: 'mind blown wow amazed shock genius',
  },
  {
    kind: 'gif',
    emoji: '⚡',
    label: 'LOCKED IN',
    subtext: 'LET US COOK',
    gradient: 'from-cyan-500 via-blue-600 to-purple-700',
    motionStyle: 'wiggle',
    keywords: 'focus energy cook work speed lightning',
  },
  {
    kind: 'gif',
    emoji: '🎉',
    label: 'BIG CELEBRATION',
    subtext: 'GG EZ 🏆',
    gradient: 'from-violet-600 via-fuchsia-600 to-blue-500',
    motionStyle: 'bounce',
    keywords: 'party celebrate win gg congrats hooray',
  },
  {
    kind: 'gif',
    emoji: '🎮',
    label: 'GAME ON',
    subtext: 'PLAYABLE MODE',
    gradient: 'from-blue-600 via-indigo-600 to-pink-600',
    motionStyle: 'wiggle',
    keywords: 'game arcade play gaming level up',
  },
  {
    kind: 'gif',
    emoji: '😂',
    label: 'TOO FUNNY',
    subtext: 'CRYING FR',
    gradient: 'from-blue-500 via-purple-600 to-indigo-700',
    motionStyle: 'wiggle',
    keywords: 'laugh funny lol haha comedy',
  },
  {
    kind: 'sticker',
    emoji: '🫶',
    label: 'TRUSTED SQUAD',
    subtext: 'CLOSE FRIENDS 💜',
    gradient: 'from-sky-500 via-indigo-600 to-violet-700',
    motionStyle: 'pulse',
    keywords: 'love heart friends squad thanks appreciate',
  },
  {
    kind: 'sticker',
    emoji: '💎',
    label: 'PURE GENIUS',
    subtext: '1000 IQ MOVE',
    gradient: 'from-blue-600 via-indigo-500 to-purple-600',
    motionStyle: 'float',
    keywords: 'smart genius iq diamond brilliant idea',
  },
  {
    kind: 'gif',
    emoji: '🌊',
    label: 'GOOD VIBES',
    subtext: 'CHILL & FLOW',
    gradient: 'from-cyan-500 via-blue-600 to-indigo-600',
    motionStyle: 'float',
    keywords: 'chill vibes relax wave smooth',
  },
  {
    kind: 'gif',
    emoji: '☕',
    label: 'COFFEE BREAK',
    subtext: 'RECHARGING ⚡',
    gradient: 'from-indigo-600 via-violet-600 to-pink-500',
    motionStyle: 'float',
    keywords: 'coffee break tired morning work recharge',
  },
  {
    kind: 'sticker',
    emoji: '🫡',
    label: 'SAY LESS',
    subtext: 'ON IT RIGHT NOW',
    gradient: 'from-blue-600 via-purple-600 to-indigo-700',
    motionStyle: 'bounce',
    keywords: 'salute ok yes got it bet deal',
  },
  {
    kind: 'gif',
    emoji: '🌟',
    label: 'MAIN CHARACTER',
    subtext: 'ICONIC ENERGY',
    gradient: 'from-purple-600 via-pink-500 to-blue-500',
    motionStyle: 'pulse',
    keywords: 'star iconic shine glow main character',
  },
];

const CUSTOM_GRADIENTS = [
  { id: 'royal', label: 'Blue-Purple', value: 'from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899]' },
  { id: 'neon', label: 'Cyber Neon', value: 'from-cyan-500 via-blue-600 to-fuchsia-600' },
  { id: 'cosmic', label: 'Midnight Violet', value: 'from-indigo-700 via-purple-700 to-violet-500' },
  { id: 'aurora', label: 'Aurora Glow', value: 'from-blue-500 via-indigo-600 to-pink-500' },
] as const;

const EMBEDDED_STICKER_REGEX = /\[\[APEX_GIF:(\{[\s\S]*?\})\]\]/;

export function serializeStickerPayload(data: StickerPayloadData): string {
  const clean: StickerPayloadData = {
    kind: data.kind === 'gif' ? 'gif' : 'sticker',
    emoji: data.emoji,
    label: data.label,
    subtext: data.subtext,
    gradient: data.gradient,
    motionStyle: data.motionStyle,
  };
  return JSON.stringify(clean);
}

export function embedStickerInText(text: string, data: StickerPayloadData): string {
  const trimmed = text.trim();
  const marker = `[[APEX_GIF:${serializeStickerPayload(data)}]]`;
  return trimmed ? `${trimmed}\n${marker}` : `${data.emoji} ${data.label}\n${marker}`;
}

export function extractEmbeddedStickerFromText(raw: string): {
  cleanText: string;
  sticker: StickerPayloadData | null;
} {
  if (!raw) return { cleanText: '', sticker: null };
  const match = raw.match(EMBEDDED_STICKER_REGEX);
  if (!match) return { cleanText: raw, sticker: null };
  const parsed = parseStickerPayload(match[1]);
  if (!parsed) return { cleanText: raw, sticker: null };
  const cleanText = raw.replace(EMBEDDED_STICKER_REGEX, '').trim();
  // Avoid duplicating auto-fallback header if user sent a GIF with no extra text
  const autoFallback = `${parsed.emoji} ${parsed.label}`;
  return {
    cleanText: cleanText === autoFallback ? '' : cleanText,
    sticker: parsed,
  };
}

export function parseStickerPayload(raw?: string | null): StickerPayloadData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StickerPayloadData>;
    if (!parsed || typeof parsed.emoji !== 'string' || typeof parsed.label !== 'string') {
      return null;
    }
    return {
      kind: parsed.kind === 'gif' ? 'gif' : 'sticker',
      emoji: parsed.emoji.slice(0, 8),
      label: parsed.label.slice(0, 32),
      subtext: typeof parsed.subtext === 'string' ? parsed.subtext.slice(0, 32) : undefined,
      gradient:
        typeof parsed.gradient === 'string' && parsed.gradient.includes('from-')
          ? parsed.gradient
          : 'from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899]',
      motionStyle:
        parsed.motionStyle === 'bounce' ||
        parsed.motionStyle === 'pulse' ||
        parsed.motionStyle === 'float' ||
        parsed.motionStyle === 'wiggle' ||
        parsed.motionStyle === 'spin-glow'
          ? parsed.motionStyle
          : 'float',
    };
  } catch {
    return null;
  }
}

export const StickerCardRenderer: React.FC<{
  payload: StickerPayloadData;
  compact?: boolean;
}> = ({ payload, compact = false }) => {
  const animProps =
    payload.motionStyle === 'bounce'
      ? { y: [0, -7, 0] }
      : payload.motionStyle === 'wiggle'
        ? { rotate: [-7, 7, -7] }
        : payload.motionStyle === 'pulse'
          ? { scale: [1, 1.14, 1] }
          : { y: [0, -4, 0], rotate: [-2, 2, -2] };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${payload.gradient} text-white border border-white/25 shadow-[0_10px_28px_rgba(109,74,255,0.38)] select-none ${
        compact ? 'px-3 py-2.5' : 'px-4 py-3.5 max-w-[240px]'
      }`}
    >
      <div className="absolute -top-6 -right-6 w-20 h-20 rounded-full bg-white/15 blur-xl pointer-events-none" />
      <div className="relative flex items-center gap-3">
        <motion.span
          animate={animProps}
          transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
          className={compact ? 'text-2xl leading-none' : 'text-4xl leading-none drop-shadow'}
        >
          {payload.emoji}
        </motion.span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-black/25 text-white/95">
              {payload.kind === 'gif' ? 'GIF' : 'STICKER'}
            </span>
          </div>
          <div className={`${compact ? 'text-xs' : 'text-sm'} font-black tracking-tight truncate mt-0.5`}>
            {payload.label}
          </div>
          {payload.subtext && (
            <div className="text-[10px] font-semibold text-white/85 truncate">{payload.subtext}</div>
          )}
        </div>
      </div>
    </div>
  );
};

interface StickerGifStudioProps {
  onInsertText: (text: string) => void;
  onSendSticker: (payload: StickerPayloadData) => void;
  onClose: () => void;
  allowStickers?: boolean;
  initialTab?: 'emojis' | 'slang' | 'gifs' | 'maker';
}

export const StickerGifStudio: React.FC<StickerGifStudioProps> = ({
  onInsertText,
  onSendSticker,
  onClose,
  allowStickers = true,
  initialTab = 'emojis',
}) => {
  const [tab, setTab] = useState<'emojis' | 'slang' | 'gifs' | 'maker'>(
    !allowStickers && (initialTab === 'gifs' || initialTab === 'maker') ? 'emojis' : initialTab
  );
  const [search, setSearch] = useState('');
  const [customEmoji, setCustomEmoji] = useState('⚡');
  const [customLabel, setCustomLabel] = useState('APEX VIBES');
  const [customSubtext, setCustomSubtext] = useState('BLUE & PURPLE');
  const [customGrad, setCustomGrad] = useState<string>(CUSTOM_GRADIENTS[0].value);
  const [customMotion, setCustomMotion] = useState<StickerPayloadData['motionStyle']>('bounce');

  useEffect(() => {
    if (!allowStickers && (initialTab === 'gifs' || initialTab === 'maker')) {
      setTab('emojis');
    } else {
      setTab(initialTab);
    }
  }, [initialTab, allowStickers]);

  const query = search.trim().toLowerCase();

  const filteredEmojiCategories = useMemo(() => {
    if (!query) return EMOJI_CATEGORIES;
    return EMOJI_CATEGORIES.filter(
      (cat) =>
        cat.name.toLowerCase().includes(query) ||
        cat.keywords.toLowerCase().includes(query) ||
        cat.emojis.some((e) => e.includes(query))
    );
  }, [query]);

  const filteredSlang = useMemo(() => {
    if (!query) return SLANG_CHIPS;
    return SLANG_CHIPS.filter(
      (s) => s.text.toLowerCase().includes(query) || s.tag.toLowerCase().includes(query)
    );
  }, [query]);

  const filteredGifs = useMemo(() => {
    if (!query) return ANIMATED_GIF_PACK;
    return ANIMATED_GIF_PACK.filter((g) =>
      `${g.label} ${g.subtext || ''} ${g.emoji} ${g.keywords || ''}`.toLowerCase().includes(query)
    );
  }, [query]);

  const previewCustom: StickerPayloadData = {
    kind: 'sticker',
    emoji: customEmoji || '✨',
    label: (customLabel || 'CUSTOM STICKER').toUpperCase(),
    subtext: customSubtext || undefined,
    gradient: customGrad,
    motionStyle: customMotion,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ duration: 0.16 }}
      className="w-[min(370px,calc(100vw-24px))] rounded-2xl border border-indigo-400/35 bg-[#0D132B] text-white shadow-[0_20px_60px_rgba(79,70,229,0.45)] overflow-hidden"
    >
      {/* Top Tabs */}
      <div className="flex items-center justify-between px-2.5 py-2 border-b border-indigo-400/20 bg-gradient-to-r from-[#2E7BFF]/20 via-[#6D4AFF]/20 to-[#EC4899]/20">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('emojis')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
              tab === 'emojis'
                ? 'bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow'
                : 'text-indigo-200/80 hover:bg-white/10'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            Emojis
          </button>
          {allowStickers && (
            <button
              type="button"
              onClick={() => setTab('gifs')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tab === 'gifs'
                  ? 'bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow'
                  : 'text-indigo-200/80 hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              GIFs
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('slang')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
              tab === 'slang'
                ? 'bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow'
                : 'text-indigo-200/80 hover:bg-white/10'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Slang
          </button>
          {allowStickers && (
            <button
              type="button"
              onClick={() => setTab('maker')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap ${
                tab === 'maker'
                  ? 'bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white shadow'
                  : 'text-indigo-200/80 hover:bg-white/10'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              Make
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-white/15 text-indigo-200"
          aria-label="Close emoji and GIF picker"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Search Input (WhatsApp / Instagram style) */}
      {tab !== 'maker' && (
        <div className="px-3 pt-2.5 pb-1">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-indigo-300/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'gifs'
                  ? 'Search animated GIFs (fire, launch, goat, party)...'
                  : tab === 'slang'
                    ? 'Search slang packs...'
                    : 'Search emojis & moods (fire, game, heart)...'
              }
              className="w-full h-8 pl-8 pr-7 rounded-xl bg-white/8 border border-indigo-400/25 text-xs text-white placeholder:text-indigo-200/50 focus:outline-none focus:border-purple-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-indigo-200/70 hover:text-white"
                aria-label="Clear picker search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Content */}
      <div className="p-3 max-h-[290px] overflow-y-auto space-y-3">
        {tab === 'emojis' && (
          <div className="space-y-3">
            {filteredEmojiCategories.length === 0 ? (
              <p className="text-center text-xs text-indigo-200/70 py-6">
                No emojis matched &ldquo;{search}&rdquo;. Try &ldquo;fire&rdquo;, &ldquo;heart&rdquo;, or &ldquo;game&rdquo;.
              </p>
            ) : (
              filteredEmojiCategories.map((cat) => (
                <div key={cat.name}>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/80 mb-1.5">
                    {cat.name}
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {cat.emojis.map((em, idx) => (
                      <button
                        key={`${cat.name}-${em}-${idx}`}
                        type="button"
                        onClick={() => {
                          playUiSound('click');
                          onInsertText(em);
                        }}
                        className="h-8 rounded-lg hover:bg-indigo-500/25 flex items-center justify-center text-lg transition active:scale-90"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'slang' && (
          <div className="space-y-2">
            <p className="text-[11px] text-indigo-200/75">
              Tap any slang pack to drop it straight into your message:
            </p>
            {filteredSlang.length === 0 ? (
              <p className="text-center text-xs text-indigo-200/70 py-6">
                No slang matched &ldquo;{search}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {filteredSlang.map((item) => (
                  <button
                    key={item.text}
                    type="button"
                    onClick={() => {
                      playUiSound('pop');
                      onInsertText(item.text + ' ');
                    }}
                    className="text-left px-2.5 py-2 rounded-xl bg-white/5 hover:bg-gradient-to-r hover:from-[#2E7BFF]/30 hover:to-[#EC4899]/30 border border-indigo-400/20 transition"
                  >
                    <div className="text-xs font-bold text-white truncate">{item.text}</div>
                    <div className="text-[10px] text-indigo-300/75">{item.tag}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'gifs' && allowStickers && (
          <>
            {filteredGifs.length === 0 ? (
              <p className="text-center text-xs text-indigo-200/70 py-6">
                No GIFs matched &ldquo;{search}&rdquo;. Try &ldquo;launch&rdquo;, &ldquo;fire&rdquo;, or &ldquo;goat&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filteredGifs.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      playUiSound('pop');
                      onSendSticker(item);
                      onClose();
                    }}
                    className="text-left hover:scale-[1.03] active:scale-95 transition"
                  >
                    <StickerCardRenderer payload={item} compact />
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'maker' && allowStickers && (
          <div className="space-y-3">
            <div className="flex justify-center">
              <StickerCardRenderer payload={previewCustom} />
            </div>

            <div className="grid grid-cols-4 gap-2">
              <input
                type="text"
                value={customEmoji}
                onChange={(e) => setCustomEmoji(e.target.value.slice(0, 4))}
                placeholder="🔥"
                className="col-span-1 px-2.5 py-2 rounded-xl bg-white/5 border border-indigo-400/25 text-center text-lg focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value.slice(0, 26))}
                placeholder="Sticker title"
                className="col-span-3 px-3 py-2 rounded-xl bg-white/5 border border-indigo-400/25 text-xs font-bold text-white focus:outline-none focus:border-indigo-400"
              />
            </div>

            <input
              type="text"
              value={customSubtext}
              onChange={(e) => setCustomSubtext(e.target.value.slice(0, 28))}
              placeholder="Subtext (optional)"
              className="w-full px-3 py-2 rounded-xl bg-white/5 border border-indigo-400/25 text-xs text-white focus:outline-none focus:border-indigo-400"
            />

            <div className="flex items-center gap-1.5 flex-wrap">
              {CUSTOM_GRADIENTS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setCustomGrad(g.value)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold bg-gradient-to-r ${g.value} text-white border ${
                    customGrad === g.value ? 'border-white scale-105' : 'border-transparent opacity-75'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                value={customMotion}
                onChange={(e) =>
                  setCustomMotion(e.target.value as StickerPayloadData['motionStyle'])
                }
                className="px-2.5 py-2 rounded-xl bg-white/5 border border-indigo-400/25 text-xs text-white focus:outline-none"
              >
                <option value="bounce" className="bg-[#0D132B]">Bounce</option>
                <option value="pulse" className="bg-[#0D132B]">Pulse</option>
                <option value="float" className="bg-[#0D132B]">Float</option>
                <option value="wiggle" className="bg-[#0D132B]">Wiggle</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  playUiSound('success');
                  onSendSticker(previewCustom);
                  onClose();
                }}
                className="flex-1 py-2 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#6D4AFF] to-[#EC4899] text-xs font-bold text-white shadow-lg hover:brightness-110 transition"
              >
                Attach Sticker
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};
