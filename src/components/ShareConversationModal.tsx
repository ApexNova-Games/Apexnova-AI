import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MessageCircle,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  createPublicConversationShare,
  revokePublicConversationShare,
  type CreatedShareResult,
} from '../lib/shareService';
import { playUiSound } from '../lib/soundEffects';
import type { AIModeId, ChatMessage } from '../types/apex';

interface ShareConversationModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  mode: AIModeId;
  model: string;
  messages: ChatMessage[];
  onOpenSharedPreview?: (shareId: string) => void;
  onNotify?: (msg: string) => void;
}

type PostTone = 'hype' | 'creator' | 'punchy';

function buildPersuasivePost(tone: PostTone, cleanTitle: string, shareUrl: string): string {
  const hasSpecificTitle =
    cleanTitle &&
    cleanTitle.toLowerCase() !== 'new chat' &&
    cleanTitle.toLowerCase() !== 'current conversation' &&
    cleanTitle.toLowerCase() !== 'apexnova ai conversation';

  const topicLine = hasSpecificTitle
    ? `"${cleanTitle.slice(0, 72)}"`
    : 'something wild with ApexNova AI';

  if (tone === 'creator') {
    return `Just created ${topicLine} on ApexNova AI! Build playable HTML5 games & full websites in seconds, explore live Google Maps right inside chat, upload to ApexNova Studio, chat & call friends on Multiplayer Servers, and even run Offline Edge AI with zero paid API keys. Try it free now:\n${shareUrl}\n\n#APEXNOVAAI #AIBuilder #CreatorStudio #Innovation`;
  }

  if (tone === 'punchy') {
    return `Check out ${topicLine} built with ApexNova AI — live Google Maps in chat, instant game & website builder, Multiplayer Servers, phone call alerts & ApexNova Studio, all in one super-app! Try it free:\n${shareUrl}\n#APEXNOVAAI #AI`;
  }

  return `Everyone needs to see this! I just made ${topicLine} using ApexNova AI — the next-gen AI super-app that does what no other AI can: build live playable games & websites, search Google Maps inside chat, host Multiplayer Servers with real phone ringtones & push alerts, upload anything safe on ApexNova Studio, and work offline! Jump in free right here:\n${shareUrl}\n\n#APEXNOVAAI #FutureOfAI #Tech #GameDev`;
}

export const ShareConversationModal: React.FC<ShareConversationModalProps> = ({
  open,
  onClose,
  title,
  mode,
  model,
  messages,
  onOpenSharedPreview,
  onNotify,
}) => {
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatedShareResult | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPost, setCopiedPost] = useState(false);
  const [instagramReady, setInstagramReady] = useState(false);
  const [tone, setTone] = useState<PostTone>('hype');
  const [customMessage, setCustomMessage] = useState('');

  const fallbackShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://apexnova.ai';
    return window.location.origin;
  }, []);

  const activeShareUrl = result?.shareUrl || fallbackShareUrl;

  const validMessageCount = useMemo(
    () =>
      messages.filter(
        (m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0
      ).length,
    [messages]
  );

  useEffect(() => {
    if (!open) {
      setError(null);
      setCopiedUrl(false);
      setCopiedPost(false);
      setInstagramReady(false);
      return;
    }
    setResult(null);
    setError(null);
    setInstagramReady(false);
  }, [open, title, messages.length]);

  useEffect(() => {
    if (!open) return;
    setCustomMessage(buildPersuasivePost(tone, title, activeShareUrl));
  }, [open, tone, title, activeShareUrl]);

  if (!open) return null;

  const handleCreateShare = async (): Promise<string> => {
    if (result?.shareUrl) return result.shareUrl;
    if (validMessageCount === 0) return fallbackShareUrl;
    setCreating(true);
    setError(null);
    try {
      const created = await createPublicConversationShare({
        title: title || 'ApexNova AI Creation',
        mode,
        model,
        messages,
      });
      setResult(created);
      playUiSound('success');
      try {
        await navigator.clipboard.writeText(created.shareUrl);
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2400);
        onNotify?.('Public share link created & copied to clipboard!');
      } catch {
        onNotify?.('Public share link created!');
      }
      return created.shareUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate public share link.');
      return fallbackShareUrl;
    } finally {
      setCreating(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(activeShareUrl);
      setCopiedUrl(true);
      playUiSound('copy');
      onNotify?.('Share link copied to clipboard!');
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      onNotify?.('Select and copy the URL above.');
    }
  };

  const handleCopyFullPost = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      setCopiedPost(true);
      playUiSound('copy');
      onNotify?.('Persuasive ApexNova AI post copied — ready to paste anywhere!');
      window.setTimeout(() => setCopiedPost(false), 2400);
    } catch {
      onNotify?.('Select and copy the message text above.');
    }
  };

  const handleInstagramShare = async () => {
    playUiSound('pop');
    try {
      await navigator.clipboard.writeText(customMessage);
      setInstagramReady(true);
      onNotify?.('Persuasive caption & link copied! Paste directly into your Instagram Post, Story, Reel, or DM.');
      window.setTimeout(() => setInstagramReady(false), 5000);
    } catch {
      onNotify?.('Copy the message above and paste it into Instagram.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || !navigator.share) return;
    playUiSound('pop');
    try {
      await navigator.share({
        title: title ? `${title} — ApexNova AI` : 'ApexNova AI',
        text: customMessage,
        url: activeShareUrl,
      });
      onNotify?.('Shared successfully!');
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleRevoke = async () => {
    if (!result) return;
    setRevoking(true);
    setError(null);
    try {
      await revokePublicConversationShare(result.shareId, result.revokeToken);
      setResult(null);
      onNotify?.('Public share link revoked.');
    } catch {
      setError('Could not revoke the link right now.');
    } finally {
      setRevoking(false);
    }
  };

  const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(customMessage)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    activeShareUrl
  )}&quote=${encodeURIComponent(customMessage)}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(customMessage)}`;
  const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#1A2644] bg-gradient-to-r from-blue-600/8 via-purple-600/8 to-pink-600/8">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Share2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Share Chat &amp; Creation to Social Media
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                {title || 'ApexNova AI Workspace'}
                {validMessageCount > 0 ? ` · ${validMessageCount} message${validMessageCount === 1 ? '' : 's'}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#16203A] hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Step 1: Public Snapshot Link Generator */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1B2745] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>{result ? 'Unique Public Chat Link Ready' : 'Shareable Link'}</span>
              </span>
              {validMessageCount > 0 && !result && (
                <button
                  type="button"
                  onClick={() => void handleCreateShare()}
                  disabled={creating}
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] hover:brightness-110 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
                >
                  {creating ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Globe className="w-3 h-3" />
                  )}
                  <span>{creating ? 'Creating...' : 'Create Chat Snapshot URL'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={activeShareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 h-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#080E1E] px-3 text-xs font-mono text-slate-800 dark:text-[#E8EEF9] focus:outline-none focus:border-purple-500"
              />
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="h-10 px-3.5 rounded-xl bg-slate-900 dark:bg-[#1B2848] hover:bg-slate-800 dark:hover:bg-[#243660] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {result && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {onOpenSharedPreview ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSharedPreview(result.shareId);
                    }}
                    className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Preview Public Page</span>
                  </button>
                ) : (
                  <a
                    href={result.shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Public Page</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void handleRevoke()}
                  disabled={revoking}
                  className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                >
                  {revoking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                  <span>Revoke Snapshot Link</span>
                </button>
              </div>
            )}
          </div>

          {/* Step 2: Pre-Filled Persuasive Social Media Message */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="apex-social-share-caption"
                className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-pink-500" />
                <span>Pre-Filled Persuasive Post</span>
              </label>

              {/* Tone Selector Buttons */}
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#111A33]">
                {(
                  [
                    { id: 'hype', label: 'Hype Launch' },
                    { id: 'creator', label: 'Creator' },
                    { id: 'punchy', label: 'Short' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      playUiSound('click');
                      setTone(preset.id);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      tone === preset.id
                        ? 'bg-white dark:bg-[#1E2C52] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-[#8E9FBE] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="apex-social-share-caption"
              rows={4}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D1529] p-3 text-xs leading-relaxed text-slate-800 dark:text-[#E2EAF7] focus:outline-none focus:border-purple-500"
            />
          </div>

          {/* Step 3: Instant Social Media Share Buttons */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Share Instantly To
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Instagram */}
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void handleInstagramShare()}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
                <span>Instagram</span>
              </a>

              {/* Facebook */}
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  playUiSound('pop');
                  void navigator.clipboard?.writeText(customMessage).catch(() => {});
                  onNotify?.('Opening Facebook share — persuasive message also copied!');
                }}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1565D8] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                </svg>
                <span>Facebook</span>
              </a>

              {/* Twitter / X */}
              <a
                href={twitterHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  playUiSound('pop');
                  onNotify?.('Opening X / Twitter with your pre-filled ApexNova AI post!');
                }}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span>X / Twitter</span>
              </a>

              {/* WhatsApp */}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  playUiSound('pop');
                  onNotify?.('Opening WhatsApp with your pre-filled ApexNova AI message!');
                }}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp</span>
              </a>
            </div>

            {instagramReady && (
              <div className="rounded-xl border border-pink-500/35 bg-pink-500/10 px-3.5 py-2.5 text-xs text-pink-700 dark:text-pink-300">
                <strong>Instagram Ready:</strong> Your persuasive caption and link are copied to your clipboard — paste directly into your Instagram Post, Story link sticker, Reel caption, or DM!
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyFullPost()}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#2E7BFF] via-[#7C3AED] to-[#EC4899] hover:brightness-110 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap"
              >
                {copiedPost ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedPost ? 'Full Post Copied!' : 'Copy Persuasive Post & Link'}</span>
              </button>

              {supportsNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:border-purple-500 text-xs font-semibold text-slate-700 dark:text-[#DCE5F5] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5 text-purple-500" />
                  <span>More Apps</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Privacy-Safe Sharing:</strong> Your account email and private conversations are never exposed unless you explicitly generate a public chat snapshot URL above.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
