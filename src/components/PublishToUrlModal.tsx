import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  X,
} from 'lucide-react';
import {
  checkPublishSlugApi,
  publishCustomPageApi,
  sanitizeSlugInput,
  type PublishedPageItem,
  type PublishedPageKind,
} from '../lib/publishClient';

interface PublishToUrlModalProps {
  open: boolean;
  onClose: () => void;
  idToken: string | null;
  displayName?: string;
  initialTitle?: string;
  initialDescription?: string;
  initialSlug?: string;
  kind: PublishedPageKind;
  htmlContent?: string | null;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  linkedCreationId?: string | null;
  onRequireSignIn?: () => void;
  onPublished?: (page: PublishedPageItem) => void;
  onNotify?: (msg: string) => void;
}

export const PublishToUrlModal: React.FC<PublishToUrlModalProps> = ({
  open,
  onClose,
  idToken,
  displayName,
  initialTitle = '',
  initialDescription = '',
  initialSlug = '',
  kind,
  htmlContent = null,
  mediaUrl = null,
  thumbnailUrl = null,
  linkedCreationId = null,
  onRequireSignIn,
  onPublished,
  onNotify,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [slug, setSlug] = useState(
    initialSlug ? sanitizeSlugInput(initialSlug) : sanitizeSlugInput(initialTitle)
  );
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    available: boolean;
    reason: string | null;
  } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedPage, setPublishedPage] = useState<PublishedPageItem | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setDescription(initialDescription);
      setSlug(initialSlug ? sanitizeSlugInput(initialSlug) : sanitizeSlugInput(initialTitle));
      setError(null);
      setPublishedPage(null);
      setCopied(false);
    }
  }, [open, initialTitle, initialDescription, initialSlug]);

  useEffect(() => {
    if (!open || !slug || slug.length < 3) {
      setAvailability(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setChecking(true);
      try {
        const res = await checkPublishSlugApi(slug);
        if (!cancelled) {
          setAvailability({ available: res.available, reason: res.reason });
        }
      } catch {
        if (!cancelled) setAvailability(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, slug]);

  if (!open) return null;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://apexnova-ai.ai.studio';
  const liveUrl = `${origin}/${slug || 'your-link'}`;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idToken) {
      onRequireSignIn?.();
      setError('Please sign in to publish a custom live URL.');
      return;
    }
    const cleanSlug = sanitizeSlugInput(slug);
    if (cleanSlug.length < 3) {
      setError('Choose a URL name of at least 3 letters, numbers, or hyphens.');
      return;
    }
    if (title.trim().length < 2) {
      setError('Please enter a title for your published page.');
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const page = await publishCustomPageApi({
        idToken,
        displayName,
        slug: cleanSlug,
        title: title.trim(),
        description: description.trim(),
        kind,
        htmlContent,
        mediaUrl,
        thumbnailUrl,
        linkedCreationId,
        isPublished: true,
      });
      setPublishedPage(page);
      onPublished?.(page);
      onNotify?.(`Published live at ${origin}/${page.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publishing failed.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Publish to custom ApexNova URL"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-slate-900 dark:text-[#F1F5F3] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#7EB0FF] flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Publish to Your Own URL</h3>
              <p className="text-xs text-slate-500 dark:text-[#9BB0D4]">
                Give this {kind} a live shareable link on ApexNova.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-[#1E2B4A] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close Publish modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {publishedPage ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>Your link is live!</span>
              </div>
              <div className="text-xs font-mono text-slate-900 dark:text-white break-all bg-white/80 dark:bg-[#050914] rounded-lg px-3 py-2 border border-emerald-500/25">
                {origin}/{publishedPage.slug}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-[#9AA9C6]">
                Anyone with this link can open it directly. Note: custom subdomains require wildcard DNS at the domain host, so ApexNova gives you clean root links at <span className="font-mono">/{publishedPage.slug}</span>.
              </p>
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${origin}/${publishedPage.slug}`).catch(() => undefined);
                  setCopied(true);
                  onNotify?.('Copied live link!');
                  window.setTimeout(() => setCopied(false), 1800);
                }}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>
              <a
                href={`/${publishedPage.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open Live Link</span>
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="space-y-3.5">
            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] mb-1">
                Custom URL Slug
              </label>
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#050914] overflow-hidden focus-within:border-[#2E7BFF]">
                <span className="px-3 py-2.5 text-xs font-mono text-slate-500 dark:text-[#7E90B0] border-r border-slate-200 dark:border-[#1E2B4A] truncate max-w-[52%]">
                  {origin.replace(/^https?:\/\//, '')}/
                </span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(sanitizeSlugInput(e.target.value))}
                  placeholder="my-cool-app"
                  className="flex-1 min-w-0 bg-transparent px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                />
                {checking && <Loader2 className="w-3.5 h-3.5 animate-spin mr-3 text-[#2E7BFF]" />}
              </div>
              {availability && !checking && (
                <p
                  className={`mt-1 text-[11px] font-medium ${
                    availability.available
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {availability.available
                    ? `Available: ${liveUrl}`
                    : availability.reason || 'Unavailable slug.'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="My Awesome Creation"
                maxLength={140}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#050914] px-3 text-sm focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-[#9AA9C6] mb-1">
                Description (optional)
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Tell visitors what you built or uploaded..."
                className="w-full rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#050914] px-3 py-2 text-xs focus:outline-none focus:border-[#2E7BFF]"
              />
            </div>

            {!idToken && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>Sign in to claim your custom URL permanently.</span>
                {onRequireSignIn && (
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="px-2.5 py-1 rounded-lg bg-[#2E7BFF] text-white font-semibold whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishing || slug.length < 3 || title.trim().length < 2}
                className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {publishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-4 h-4" />
                    <span>Publish Live</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
