import React from 'react';
import {
  BellOff,
  Check,
  Crown,
  Palette,
  Pin,
  ShieldCheck,
  SmilePlus,
  Sparkles,
  Sticker,
  Volume2,
  Wallpaper,
  X,
} from 'lucide-react';
import { isGooglePlayBillingEnvironment } from '../lib/playBillingAndAds';

interface PlusBenefitsModalProps {
  open: boolean;
  onClose: () => void;
  currentTier: string;
  onOpenCustomizer: () => void;
  onOpenShop: () => void;
}

const BENEFITS = [
  {
    icon: Palette,
    title: 'Change your theme & Make Your Own Color',
    desc: 'Pick any custom RGB/Hex accent color or curated color studio across chats, buttons, and icons.',
    color: 'text-sky-500',
  },
  {
    icon: Wallpaper,
    title: 'Custom Chat Wallpapers & Uploads',
    desc: 'Upload your own photo wallpaper or choose classic WhatsApp-style doodle patterns and nebula meshes.',
    color: 'text-emerald-500',
  },
  {
    icon: Sparkles,
    title: 'Custom App Icon Designs',
    desc: 'Switch ApexNova branding between Apex Blue, Nebula Prism, OLED Slate, and Sovereign Gold.',
    color: 'text-violet-500',
  },
  {
    icon: Pin,
    title: 'More Pinned Chats',
    desc: 'Pin extra priority AI conversations and social friend chats right to the top.',
    color: 'text-amber-500',
  },
  {
    icon: SmilePlus,
    title: 'Set Your 6 Default Reactions',
    desc: 'Customize your 6 instant one-tap emoji reactions for social messages and friends.',
    color: 'text-pink-500',
  },
  {
    icon: BellOff,
    title: 'Scheduled Mute & Hide Chats',
    desc: 'Protect your focus time by scheduling quiet hours or hiding sensitive threads on demand.',
    color: 'text-indigo-500',
  },
  {
    icon: Sticker,
    title: 'Exclusive Stickers & Custom Ringtones',
    desc: 'Send animated-style reaction stickers and assign signature call chimes & alert sounds.',
    color: 'text-cyan-500',
  },
];

export const PlusBenefitsModal: React.FC<PlusBenefitsModalProps> = ({
  open,
  onClose,
  currentTier,
  onOpenCustomizer,
  onOpenShop,
}) => {
  if (!open) return null;
  const isPlayApp = isGooglePlayBillingEnvironment();
  const hasPlus = currentTier !== 'free';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Explore ApexNova Plus Benefits"
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0A1122] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#17233E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] flex items-center justify-center text-white shadow-lg">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                ApexNova Plus &amp; Sovereign Benefits
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
                Full customization, social controls &amp; flagship AI access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close benefits modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#14203B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto apex-scroll p-5 space-y-4">
          <div className="rounded-2xl border border-[#2E7BFF]/25 bg-gradient-to-br from-[#2E7BFF]/10 via-[#6D4AFF]/10 to-transparent p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#1D64E8] dark:text-[#8BB8FF] uppercase tracking-wider">
                {hasPlus ? `Active Plan: ${currentTier}` : 'Customize Every Surface'}
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                Make ApexNova look, sound, and work the way you want.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCustomizer();
              }}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold transition-colors"
            >
              Open Studio
            </button>
          </div>

          <div className="space-y-2.5">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 p-3 rounded-2xl border border-slate-200/80 dark:border-[#192542] bg-slate-50/70 dark:bg-[#0D162C]/80"
                >
                  <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#131F3D] border border-slate-200 dark:border-[#243459] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className={`w-4 h-4 ${item.color}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </span>
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-[#8E9FBE] mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-[#1B2846] p-3.5 text-[11px] text-slate-500 dark:text-[#7E90B0] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {isPlayApp
                ? 'On Android Google Play builds, subscriptions and trials are processed exclusively via Google Play Billing inside the ApexNova Shop.'
                : 'Subscriptions can be managed or cancelled anytime inside the ApexNova Shop.'}
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#17233E] bg-slate-50/70 dark:bg-[#080E1D] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#223254] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-100 dark:hover:bg-[#14203B]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShop();
            }}
            className="px-4 py-2 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6AE8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{hasPlus ? 'Manage Plan in Shop' : 'Explore Plans in Shop'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
