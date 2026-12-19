import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Loader2,
  Music,
  Tv,
} from 'lucide-react';
import { fetchPublishedPageBySlugApi, type PublishedPageItem } from '../lib/publishClient';
import { apiUrl } from '../lib/apiBase';

interface PublishedPageViewerProps {
  slug: string;
  onBackToAI: () => void;
  onOpenTube: () => void;
}

export const PublishedPageViewer: React.FC<PublishedPageViewerProps> = ({
  slug,
  onBackToAI,
  onOpenTube,
}) => {
  const [page, setPage] = useState<PublishedPageItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetchPublishedPageBySlugApi(slug)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setNotFound(true);
          setPage(null);
        } else {
          setPage(res);
        }
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const currentUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/${slug}` : `/${slug}`;
  const mediaSrc = page?.mediaUrl
    ? page.mediaUrl.startsWith('/')
      ? apiUrl(page.mediaUrl)
      : page.mediaUrl
    : null;

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#050914] text-[#F1F5F3] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-[#9AA9C6]">
          <Loader2 className="w-5 h-5 animate-spin text-[#38BDF8]" />
          <span>Loading /{slug}...</span>
        </div>
      </div>
    );
  }

  if (notFound || !page) {
    return (
      <div className="min-h-[100dvh] bg-white dark:bg-[#050914] text-[#0F172A] dark:text-[#F1F5F3] flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#7EB0FF] flex items-center justify-center">
          <Globe className="w-7 h-7" />
        </div>
        <div className="space-y-1 max-w-md">
          <h1 className="text-xl font-bold">/{slug} is not published yet</h1>
          <p className="text-sm text-[#64748B] dark:text-[#9BB0D4]">
            You can claim this link and publish any video, game, website, or creation from ApexNova Tube Studio or Studio IDE.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenTube}
            className="min-h-[42px] px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <Tv className="w-4 h-4" />
            <span>Open ApexNova Tube</span>
          </button>
          <button
            type="button"
            onClick={onBackToAI}
            className="min-h-[42px] px-5 rounded-xl border border-[#CBD5D2] dark:border-[#1E2B4A] text-sm font-semibold inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to AI</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-white dark:bg-[#050914] text-[#0F172A] dark:text-[#F1F5F3]">
      <header className="h-14 px-3 sm:px-5 border-b border-[#E2E8F0] dark:border-[#1E2C28] bg-white dark:bg-[#0E1513] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToAI}
            className="min-h-[36px] px-3 rounded-lg border border-[#D8E1DE] dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to AI</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-bold truncate">{page.title}</h1>
            <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] truncate">
              by {page.ownerName} · /{page.slug} · {page.viewsCount} view{page.viewsCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(currentUrl).catch(() => undefined);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="min-h-[36px] px-3 rounded-lg border border-[#D8E1DE] dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#38BDF8]" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenTube}
            className="min-h-[36px] px-3 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Tv className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ApexNova Tube</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col min-h-0">
        {page.htmlContent && (page.kind === 'website' || page.kind === 'game' || page.kind === 'code') ? (
          <iframe
            title={page.title}
            srcDoc={page.htmlContent}
            sandbox="allow-scripts allow-forms allow-popups"
            className="w-full flex-1 min-h-[calc(100dvh-56px)] border-0 bg-white"
          />
        ) : page.kind === 'video' && mediaSrc ? (
          <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 gap-4 bg-[#070B0A]">
            <video
              src={mediaSrc}
              controls
              autoPlay
              playsInline
              className="w-full max-w-5xl max-h-[76dvh] rounded-2xl bg-black shadow-2xl"
            />
            {page.description && (
              <p className="max-w-3xl text-sm text-[#C4D5CF] text-center whitespace-pre-wrap">
                {page.description}
              </p>
            )}
          </div>
        ) : page.kind === 'audio' && mediaSrc ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 gap-5 text-center">
            <div className="w-24 h-24 rounded-2xl bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#7EB0FF] flex items-center justify-center">
              <Music className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold">{page.title}</h2>
            <audio src={mediaSrc} controls className="w-full max-w-md" />
            {page.description && <p className="max-w-xl text-sm text-[#64748B] dark:text-[#9BB0D4]">{page.description}</p>}
          </div>
        ) : page.kind === 'image' && mediaSrc ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4 bg-[#070B0A]">
            <img
              src={mediaSrc}
              alt={page.title}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[78dvh] rounded-xl object-contain"
            />
            {page.description && <p className="max-w-2xl text-sm text-[#C4D5CF] text-center">{page.description}</p>}
          </div>
        ) : (
          <div className="max-w-3xl w-full mx-auto p-6 sm:p-10 space-y-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2E7BFF] dark:text-[#7EB0FF]">
              {page.kind === 'game' ? <Gamepad2 className="w-4 h-4" /> : page.kind === 'image' ? <ImageIcon className="w-4 h-4" /> : <Film className="w-4 h-4" />}
              <span>{page.kind.toUpperCase()}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold">{page.title}</h2>
            {page.description && (
              <p className="text-base text-[#2D3E3A] dark:text-[#C4D5CF] whitespace-pre-wrap leading-relaxed">
                {page.description}
              </p>
            )}
            {page.htmlContent && (
              <pre className="rounded-xl border border-[#E2E8F0] dark:border-[#1E2B4A] bg-[#F1F5FB] dark:bg-[#090F1E] p-4 text-xs overflow-x-auto">
                {page.htmlContent}
              </pre>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {mediaSrc && (
                <a
                  href={mediaSrc}
                  download
                  className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-bold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Download File</span>
                </a>
              )}
              {page.linkedCreationId && (
                <a
                  href={`/tube/watch/${encodeURIComponent(page.linkedCreationId)}`}
                  className="min-h-[40px] px-4 rounded-xl border border-[#CBD5D2] dark:border-[#1E2B4A] text-xs font-semibold inline-flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Watch on ApexNova Tube</span>
                </a>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
