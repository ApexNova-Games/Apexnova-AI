import React, { useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  Check,
  Clock,
  Download,
  Edit3,
  Film,
  Flag,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  Maximize2,
  MessageCircle,
  Minimize2,
  Music,
  Play,
  Send,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { CreatorChannelItem, PublishedCreationItem } from '../../lib/aiClient';
import { apiUrl } from '../../lib/apiBase';
import {
  formatCompactCount,
  formatFileSize,
  formatRelativeTime,
  getCardFallbackGradient,
  getChannelAvatar,
  kindLabel,
} from './tubeTypes';

interface TubeWatchViewProps {
  item: PublishedCreationItem;
  upNext: PublishedCreationItem[];
  channel: CreatorChannelItem | null;
  currentUid: string | null;
  isOwner: boolean;
  isSubscribed: boolean;
  isLiked: boolean;
  isSaved: boolean;
  autoplay: boolean;
  onToggleAutoplay: () => void;
  onSelectVideo: (videoId: string) => void;
  onOpenChannel: (handle: string) => void;
  onToggleSubscribe: (channelId: string) => Promise<void>;
  onToggleLike: (creationId: string) => Promise<void>;
  onToggleSave: (creationId: string) => void;
  onSubmitComment: (creationId: string, text: string) => Promise<void>;
  onShare: (item: PublishedCreationItem) => void;
  onFlag: (item: PublishedCreationItem) => void;
  onEdit: (item: PublishedCreationItem) => void;
  onPublishDraft: (item: PublishedCreationItem) => Promise<void>;
  onUsePromptInAI: (promptText: string) => void;
}

export const TubeWatchView: React.FC<TubeWatchViewProps> = ({
  item,
  upNext,
  channel,
  currentUid,
  isOwner,
  isSubscribed,
  isLiked,
  isSaved,
  autoplay,
  onToggleAutoplay,
  onSelectVideo,
  onOpenChannel,
  onToggleSubscribe,
  onToggleLike,
  onToggleSave,
  onSubmitComment,
  onShare,
  onFlag,
  onEdit,
  onPublishDraft,
  onUsePromptInAI,
}) => {
  const [theater, setTheater] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentFocused, setCommentFocused] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [copiedId, setCopiedId] = useState(false);
  const [publishingDraft, setPublishingDraft] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const mediaUrl = item.mediaUrl ? (item.mediaUrl.startsWith('/') ? apiUrl(item.mediaUrl) : item.mediaUrl) : null;
  const thumbUrl = item.thumbnailUrl
    ? item.thumbnailUrl.startsWith('/')
      ? apiUrl(item.thumbnailUrl)
      : item.thumbnailUrl
    : null;
  const avatarUrl = getChannelAvatar(channel || item.channel);
  const isDraft = item.moderationStatus === 'draft';
  const subscribers = channel?.followersCount ?? item.channel.followersCount ?? 0;

  const comments = useMemo(() => {
    const list = Array.isArray(item.commentsJson) ? [...item.commentsJson] : [];
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [item.commentsJson]);

  const handleSpeedChange = (nextRate: number) => {
    setPlaybackRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
  };

  const handleEnded = () => {
    if (autoplay && upNext.length > 0) {
      onSelectVideo(upNext[0].id);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;
    setSubmittingComment(true);
    try {
      await onSubmitComment(item.id, trimmed);
      setCommentText('');
      setCommentFocused(false);
    } finally {
      setSubmittingComment(false);
    }
  };

  const renderPlayer = () => {
    if (item.kind === 'video' && mediaUrl) {
      return (
        <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden group">
          <video
            ref={videoRef}
            key={mediaUrl}
            src={mediaUrl}
            poster={thumbUrl || undefined}
            controls
            autoPlay
            playsInline
            onEnded={handleEnded}
            className="w-full h-full object-contain bg-black"
          />
          <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <select
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              aria-label="Playback speed"
              className="h-8 px-2 rounded-lg bg-black/75 text-white text-xs font-medium border border-white/15 focus:outline-none"
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setTheater((t) => !t)}
              className="h-8 w-8 rounded-lg bg-black/75 hover:bg-black/90 text-white inline-flex items-center justify-center border border-white/15"
              title={theater ? 'Exit theater mode' : 'Theater mode'}
            >
              {theater ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      );
    }

    if (item.kind === 'audio' && mediaUrl) {
      return (
        <div className={`w-full aspect-video rounded-2xl bg-gradient-to-br ${getCardFallbackGradient(item.id)} border border-[#E2E8F0] dark:border-[#1E2B4A] flex flex-col items-center justify-center gap-5 p-6 text-white`}>
          {thumbUrl ? (
            <img src={thumbUrl} alt={item.title} referrerPolicy="no-referrer" className="w-36 h-36 rounded-2xl object-cover shadow-xl" />
          ) : (
            <div className="w-28 h-28 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
              <Music className="w-12 h-12 text-teal-300" />
            </div>
          )}
          <div className="text-center max-w-md">
            <div className="text-lg font-bold truncate">{item.title}</div>
            <div className="text-xs text-white/75 mt-1">{item.channel.name}</div>
          </div>
          <audio src={mediaUrl} controls onEnded={handleEnded} className="w-full max-w-md" />
        </div>
      );
    }

    if (item.kind === 'image' && (mediaUrl || thumbUrl)) {
      return (
        <div className="w-full aspect-video rounded-2xl bg-black overflow-hidden flex items-center justify-center">
          <img
            src={mediaUrl || thumbUrl || ''}
            alt={item.title}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-full object-contain"
          />
        </div>
      );
    }

    if (item.kind === 'game' && item.htmlGameCode) {
      return (
        <div className="w-full aspect-video rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E2B4A] bg-black">
          <iframe
            title={item.title}
            srcDoc={item.htmlGameCode}
            sandbox="allow-scripts"
            className="w-full h-full border-0"
          />
        </div>
      );
    }

    return (
      <div className={`w-full aspect-video rounded-2xl bg-gradient-to-br ${getCardFallbackGradient(item.id)} border border-[#E2E8F0] dark:border-[#1E2B4A] flex flex-col items-center justify-center gap-3 p-6 text-white`}>
        {item.kind === 'game' ? (
          <Gamepad2 className="w-12 h-12 text-teal-300" />
        ) : item.kind === 'image' ? (
          <ImageIcon className="w-12 h-12 text-teal-300" />
        ) : (
          <Film className="w-12 h-12 text-teal-300" />
        )}
        <div className="text-center max-w-md">
          <div className="text-lg font-bold">{item.title}</div>
          <div className="text-xs text-white/75 mt-1">
            {kindLabel(item.kind)} · {item.category}
          </div>
        </div>
        {item.promptText && (
          <button
            type="button"
            onClick={() => onUsePromptInAI(item.promptText!)}
            className="mt-2 px-4 py-2 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Prompt in ApexNova AI</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={`w-full max-w-[1680px] mx-auto px-3 sm:px-6 py-4 sm:py-5 ${theater ? 'space-y-6' : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-6'}`}>
      {/* Primary Column */}
      <div className="min-w-0 space-y-3.5">
        {renderPlayer()}

        {/* Draft owner banner */}
        {isDraft && isOwner && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-800 dark:text-amber-200 font-medium">
              Saved as Draft — only visible to you until published.
            </div>
            <button
              type="button"
              disabled={publishingDraft}
              onClick={async () => {
                setPublishingDraft(true);
                try {
                  await onPublishDraft(item);
                } finally {
                  setPublishingDraft(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1D64E8] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
            >
              {publishingDraft ? 'Publishing...' : 'Publish Live'}
            </button>
          </div>
        )}

        {/* Title */}
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F3] leading-snug">
          {item.title}
        </h1>

        {/* Channel + Actions Bar (Exact YouTube Style) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Channel Info + Subscribe */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onOpenChannel(item.channel.handle)}
              className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-[#2E7BFF] to-[#1E6BFF] text-white flex items-center justify-center font-bold text-base shrink-0"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt={item.channel.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                item.channel.avatarEmoji || item.channel.name.slice(0, 1).toUpperCase()
              )}
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onOpenChannel(item.channel.handle)}
                className="flex items-center gap-1 text-sm font-bold text-[#0F172A] dark:text-[#F1F5F3] hover:text-[#2E7BFF] truncate max-w-[200px]"
              >
                <span className="truncate">{item.channel.name}</span>
                {item.channel.isOfficial && <BadgeCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />}
              </button>
              <div className="text-xs text-[#64748B] dark:text-[#9BB0D4] tabular-nums">
                {formatCompactCount(subscribers)} subscriber{subscribers === 1 ? '' : 's'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onToggleSubscribe(item.channelId)}
              className={`ml-2 min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                isSubscribed
                  ? 'bg-[#E4EAE8] dark:bg-[#1E2B27] text-[#0F172A] dark:text-[#C5D2E8] hover:bg-[#D5DFDC] dark:hover:bg-[#273832]'
                  : 'bg-[#2E7BFF] hover:bg-[#1D64E8] text-white'
              }`}
            >
              {isSubscribed ? 'Subscribed' : 'Subscribe'}
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => void onToggleLike(item.id)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border ${
                isLiked
                  ? 'bg-[#2E7BFF]/15 border-[#2E7BFF]/50 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'bg-[#F1F5FB] dark:bg-[#122044] border-transparent hover:bg-[#E4EAE8] dark:hover:bg-[#1E2B27] text-[#0F172A] dark:text-[#C5D2E8]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
              <span className="tabular-nums">{formatCompactCount(item.likesCount)}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onShare(item);
                setCopiedId(true);
                window.setTimeout(() => setCopiedId(false), 1800);
              }}
              className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E4EAE8] dark:hover:bg-[#1E2B27] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copiedId ? <Check className="w-4 h-4 text-[#38BDF8]" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedId ? 'Copied' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(item.id)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isSaved
                  ? 'bg-[#2E7BFF]/15 text-[#1D64E8] dark:text-[#7EB0FF]'
                  : 'bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E4EAE8] dark:hover:bg-[#1E2B27] text-[#0F172A] dark:text-[#C5D2E8]'
              }`}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>

            {item.promptText && (
              <button
                type="button"
                onClick={() => onUsePromptInAI(item.promptText!)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#2E7BFF]/15 hover:text-[#1D64E8] dark:hover:text-[#7EB0FF] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Remix in AI</span>
              </button>
            )}

            {mediaUrl && (
              <a
                href={mediaUrl}
                download={item.mediaFileName || undefined}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E4EAE8] dark:hover:bg-[#1E2B27] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </a>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-[#E4EAE8] dark:hover:bg-[#1E2B27] text-[#0F172A] dark:text-[#C5D2E8] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onFlag(item)}
              className="min-h-[38px] w-[38px] rounded-full bg-[#F1F5FB] dark:bg-[#122044] hover:bg-rose-500/15 hover:text-rose-500 text-[#64748B] dark:text-[#9BB0D4] inline-flex items-center justify-center shrink-0"
              title="Report video"
              aria-label="Report video"
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expandable Description Box */}
        <div
          onClick={() => !descExpanded && setDescExpanded(true)}
          className={`rounded-xl bg-[#F1F5FB] dark:bg-[#0E1834] p-3.5 text-sm text-[#0F172A] dark:text-[#C5D2E8] ${
            descExpanded ? '' : 'cursor-pointer hover:bg-[#EAF0EE] dark:hover:bg-[#192420]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F3] mb-1.5 tabular-nums">
            <span>{formatCompactCount(item.viewsCount)} views</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(item.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#2E7BFF] dark:text-[#7EB0FF]">{item.category}</span>
            {item.mediaSizeBytes ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#64748B] dark:text-[#9BB0D4] font-normal">
                  {formatFileSize(item.mediaSizeBytes)}
                </span>
              </>
            ) : null}
          </div>

          <p className={`text-sm whitespace-pre-wrap leading-relaxed text-[#2D3E3A] dark:text-[#C4D5CF] ${descExpanded ? '' : 'line-clamp-2'}`}>
            {item.description || 'No description added.'}
          </p>

          {descExpanded && item.tagsJson?.length > 0 && (
            <div className="mt-3 text-xs text-[#2E7BFF] dark:text-[#7EB0FF] flex flex-wrap gap-2">
              {item.tagsJson.map((tag) => (
                <span key={tag}>#{tag.replace(/^#/, '')}</span>
              ))}
            </div>
          )}

          {descExpanded && item.promptText && (
            <div className="mt-3 pt-3 border-t border-[#D8E1DE] dark:border-[#1E2B4A] space-y-2">
              <div className="text-xs font-semibold text-[#64748B] dark:text-[#9BB0D4]">Linked AI Prompt</div>
              <p className="text-xs text-[#2D3E3A] dark:text-[#C4D5CF] whitespace-pre-wrap">{item.promptText}</p>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDescExpanded((v) => !v);
            }}
            className="mt-2 text-xs font-bold text-[#0F172A] dark:text-[#F1F5F3] hover:text-[#2E7BFF]"
          >
            {descExpanded ? 'Show less' : '...more'}
          </button>
        </div>

        {/* Comments Section */}
        <section className="pt-2 space-y-4">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#64748B] dark:text-[#9BB0D4]" />
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F3] tabular-nums">
              {comments.length} Comment{comments.length === 1 ? '' : 's'}
            </h2>
          </div>

          <form onSubmit={handleCommentSubmit} className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#2E7BFF]/15 text-[#2E7BFF] dark:text-[#7EB0FF] flex items-center justify-center text-xs font-bold shrink-0">
              {currentUid ? 'YOU' : '?'}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <input
                type="text"
                value={commentText}
                onFocus={() => setCommentFocused(true)}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={currentUid ? 'Add a comment...' : 'Sign in to add a comment...'}
                className="w-full bg-transparent border-b border-[#CBD5D2] dark:border-[#2A3B36] focus:border-[#2E7BFF] py-1.5 text-sm text-[#0F172A] dark:text-[#F1F5F3] placeholder:text-[#7B908A] focus:outline-none"
              />
              {(commentFocused || commentText.trim()) && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCommentText('');
                      setCommentFocused(false);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#64748B] dark:text-[#9BB0D4] hover:bg-[#F1F5FB] dark:hover:bg-[#122044]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!commentText.trim() || submittingComment}
                    className="px-4 py-1.5 rounded-full bg-[#2E7BFF] hover:bg-[#1D64E8] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingComment ? 'Posting...' : 'Comment'}</span>
                  </button>
                </div>
              )}
            </div>
          </form>

          {comments.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#9BB0D4] py-3">
              No comments yet. Be the first to share a thought.
            </p>
          ) : (
            <div className="space-y-4">
              {comments.map((c) => (
                <div key={c.id} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#E4EAE8] dark:bg-[#1B2723] text-[#0F172A] dark:text-[#C5D2E8] flex items-center justify-center text-xs font-bold shrink-0">
                    {(c.authorName || 'C').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#0F172A] dark:text-[#F1F5F3]">
                        {c.authorName}
                      </span>
                      <span className="text-[#64748B] dark:text-[#9BB0D4]">
                        {formatRelativeTime(c.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#2D3E3A] dark:text-[#C4D5CF] mt-0.5 break-words">
                      {c.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Up Next Queue */}
      <aside className="space-y-3">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F3]">Up next</h3>
          <button
            type="button"
            onClick={onToggleAutoplay}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#9BB0D4]"
          >
            <span>Autoplay</span>
            <span
              className={`w-9 h-5 rounded-full transition-colors relative inline-flex items-center ${
                autoplay ? 'bg-[#2E7BFF]' : 'bg-[#CBD5D2] dark:bg-[#2B3B36]'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                  autoplay ? 'translate-x-[18px]' : 'translate-x-[3px]'
                }`}
              />
            </span>
          </button>
        </div>

        <div className={theater ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3' : 'space-y-2.5'}>
          {upNext.map((next) => {
            const nextThumb = next.thumbnailUrl
              ? next.thumbnailUrl.startsWith('/')
                ? apiUrl(next.thumbnailUrl)
                : next.thumbnailUrl
              : null;
            return (
              <button
                key={next.id}
                type="button"
                onClick={() => onSelectVideo(next.id)}
                className={`w-full text-left group rounded-xl p-1 -m-1 hover:bg-[#F1F5FB] dark:hover:bg-[#0E1834] transition-colors ${
                  theater ? 'flex flex-col gap-2' : 'flex items-start gap-2.5'
                }`}
              >
                <div
                  className={`relative rounded-lg overflow-hidden bg-gradient-to-br ${getCardFallbackGradient(next.id)} shrink-0 ${
                    theater ? 'w-full aspect-video' : 'w-40 aspect-video'
                  }`}
                >
                  {nextThumb ? (
                    <img
                      src={nextThumb}
                      alt={next.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : next.kind === 'video' && next.mediaUrl ? (
                    <video
                      src={next.mediaUrl.startsWith('/') ? apiUrl(next.mediaUrl) : next.mediaUrl}
                      muted
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-teal-200/80">
                      <Play className="w-6 h-6" />
                    </div>
                  )}
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-white">
                    {kindLabel(next.kind)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F3] line-clamp-2 leading-snug">
                    {next.title}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] mt-1 truncate">
                    {next.channel.name}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#9BB0D4] tabular-nums flex items-center gap-1">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>
                      {formatCompactCount(next.viewsCount)} views · {formatRelativeTime(next.createdAt)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};
